// Shows YAML frontmatter as a tidy "Properties" table. Clicking it reveals the raw YAML to edit.
import { EditorState, Range, StateField } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView, WidgetType } from "@codemirror/view";
import { parse } from "yaml";

const FRONTMATTER = /^---[ \t]*\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)[ \t]*(?=\r?\n|$)/;

/** Range of the frontmatter block (including both fences), or null. */
export function frontmatterRange(state: EditorState): { from: number; to: number; yaml: string } | null {
  const head = state.doc.sliceString(0, Math.min(state.doc.length, 20000));
  const m = FRONTMATTER.exec(head);
  return m ? { from: 0, to: m[0].length, yaml: m[1] } : null;
}

/** Where the note body starts (just after the frontmatter), for placing the cursor. */
export function bodyStart(state: EditorState): number {
  const r = frontmatterRange(state);
  if (!r) return 0;
  const after = state.doc.sliceString(r.to, r.to + 2);
  return Math.min(state.doc.length, r.to + (after.startsWith("\r\n") ? 2 : after.startsWith("\n") ? 1 : 0));
}

function formatValue(v: unknown, el: HTMLElement) {
  if (Array.isArray(v)) {
    if (!v.length) return void (el.textContent = "—");
    for (const item of v) {
      const chip = document.createElement("span");
      chip.className = "prop-chip";
      chip.textContent = typeof item === "object" ? JSON.stringify(item) : String(item);
      el.appendChild(chip);
    }
  } else if (typeof v === "boolean") {
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = v;
    box.disabled = true;
    el.appendChild(box);
  } else if (v === null || v === undefined || v === "") {
    el.textContent = "—";
    el.classList.add("empty");
  } else if (v instanceof Date) {
    el.textContent = v.toISOString().slice(0, 10);
  } else if (typeof v === "object") {
    el.textContent = JSON.stringify(v);
  } else {
    el.textContent = String(v);
  }
}

class PropertiesWidget extends WidgetType {
  constructor(readonly yaml: string, readonly data: Record<string, unknown>) {
    super();
  }
  eq(other: PropertiesWidget) {
    return other.yaml === this.yaml;
  }
  toDOM(view: EditorView) {
    const box = document.createElement("div");
    box.className = "cm-properties";
    box.title = "Click to edit properties";
    const head = document.createElement("div");
    head.className = "prop-head";
    head.textContent = "Properties";
    box.appendChild(head);
    for (const [key, value] of Object.entries(this.data)) {
      const row = document.createElement("div");
      row.className = "prop-row";
      const k = document.createElement("div");
      k.className = "prop-key";
      k.textContent = key;
      const v = document.createElement("div");
      v.className = "prop-value";
      formatValue(value, v);
      row.append(k, v);
      box.appendChild(row);
    }
    box.addEventListener("mousedown", (e) => {
      e.preventDefault();
      // Put the cursor at the end of the first property line to reveal the YAML.
      const line = view.state.doc.line(Math.min(2, view.state.doc.lines));
      view.dispatch({ selection: { anchor: line.to } });
      view.focus();
    });
    return box;
  }
  ignoreEvent() {
    return true;
  }
}

function build(state: EditorState): DecorationSet {
  const r = frontmatterRange(state);
  if (!r) return Decoration.none;
  // Show the raw YAML while the cursor or selection is inside it.
  if (state.selection.ranges.some((sel) => sel.from <= r.to)) return Decoration.none;
  let data: unknown;
  try {
    data = parse(r.yaml);
  } catch {
    return Decoration.none; // invalid YAML: leave it visible so it can be fixed
  }
  if (data === null || data === undefined) data = {};
  if (typeof data !== "object" || Array.isArray(data)) return Decoration.none;
  const decos: Range<Decoration>[] = [
    Decoration.replace({ widget: new PropertiesWidget(r.yaml, data as Record<string, unknown>), block: true }).range(
      r.from,
      r.to,
    ),
  ];
  return Decoration.set(decos);
}

export const properties = StateField.define<DecorationSet>({
  create: build,
  update(value, tr) {
    return tr.docChanged || tr.selection ? build(tr.state) : value;
  },
  provide: (f) => EditorView.decorations.from(f),
});
