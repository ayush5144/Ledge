// Obsidian-style live preview: Markdown syntax is hidden except on the lines being edited.
import { syntaxTree } from "@codemirror/language";
import { EditorState, Range, StateEffect } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView, ViewPlugin, ViewUpdate, WidgetType } from "@codemirror/view";
import { CALLOUT_RE, CalloutHeadWidget, calloutStyle } from "./callouts";

/** Dispatch this to force decorations to rebuild (e.g. when the note list changes). */
export const refreshDecorations = StateEffect.define<null>();

export const WIKILINK_RE = /!?\[\[([^\[\]\n]+?)\]\]/g;

const hide = Decoration.replace({});

class CheckboxWidget extends WidgetType {
  constructor(readonly checked: boolean) {
    super();
  }
  eq(other: CheckboxWidget) {
    return other.checked === this.checked;
  }
  toDOM() {
    const box = document.createElement("input");
    box.type = "checkbox";
    box.className = "cm-task-checkbox";
    box.checked = this.checked;
    return box;
  }
  ignoreEvent() {
    return false;
  }
}

class BulletWidget extends WidgetType {
  eq() {
    return true;
  }
  toDOM() {
    const s = document.createElement("span");
    s.className = "cm-bullet";
    s.textContent = "•";
    return s;
  }
}

class RuleWidget extends WidgetType {
  eq() {
    return true;
  }
  toDOM() {
    const s = document.createElement("span");
    s.className = "cm-hr-widget";
    return s;
  }
}

/** Line numbers that contain a cursor or selection. Syntax stays visible on these. */
function activeLines(state: EditorState): Set<number> {
  const lines = new Set<number>();
  for (const r of state.selection.ranges) {
    const a = state.doc.lineAt(r.from).number;
    const b = state.doc.lineAt(r.to).number;
    for (let i = a; i <= b; i++) lines.add(i);
  }
  return lines;
}

export interface LinkInfo {
  isResolved: (target: string) => boolean;
}

function build(view: EditorView, info: LinkInfo, focused: boolean): DecorationSet {
  const { state } = view;
  const doc = state.doc;
  const active = focused ? activeLines(state) : new Set<number>();
  const isActive = (from: number, to: number) => {
    const a = doc.lineAt(from).number;
    const b = doc.lineAt(to).number;
    for (let i = a; i <= b; i++) if (active.has(i)) return true;
    return false;
  };
  const decos: Range<Decoration>[] = [];
  const tree = syntaxTree(state);

  for (const { from, to } of view.visibleRanges) {
    tree.iterate({
      from,
      to,
      enter: (node) => {
        const name = node.name;
        const heading = /^ATXHeading(\d)$/.exec(name);
        if (heading) {
          decos.push(Decoration.line({ class: `cm-h cm-h${heading[1]}` }).range(doc.lineAt(node.from).from));
          return;
        }
        if (name === "FencedCode") {
          const first = doc.lineAt(node.from).number;
          const last = doc.lineAt(node.to).number;
          for (let i = first; i <= last; i++) {
            const cls = ["cm-codeblock", i === first && "cm-codeblock-start", i === last && "cm-codeblock-end"]
              .filter(Boolean)
              .join(" ");
            decos.push(Decoration.line({ class: cls }).range(doc.line(i).from));
          }
          return;
        }
        if (name === "Frontmatter") {
          const first = doc.lineAt(node.from).number;
          const last = doc.lineAt(node.to).number;
          for (let i = first; i <= last; i++) {
            const cls = ["cm-frontmatter", i === first && "cm-frontmatter-start", i === last && "cm-frontmatter-end"]
              .filter(Boolean)
              .join(" ");
            decos.push(Decoration.line({ class: cls }).range(doc.line(i).from));
          }
          return false;
        }
        if (name === "Blockquote") {
          const first = doc.lineAt(node.from).number;
          const last = doc.lineAt(node.to).number;
          const head = CALLOUT_RE.exec(doc.line(first).text);
          if (!head) {
            for (let i = first; i <= last; i++) decos.push(Decoration.line({ class: "cm-quote" }).range(doc.line(i).from));
            return;
          }
          // Callout: `> [!type] Title` — a tinted box in the type's colour.
          const [, prefix, type, , title] = head;
          const style = `--callout: ${calloutStyle(type).rgb}`;
          for (let i = first; i <= last; i++) {
            const cls = ["cm-callout", i === first && "cm-callout-first", i === last && "cm-callout-last"].filter(Boolean).join(" ");
            decos.push(Decoration.line({ class: cls, attributes: { style } }).range(doc.line(i).from));
          }
          const line = doc.line(first);
          const markerFrom = line.from + prefix.length;
          const markerTo = line.to - title.length;
          if (!isActive(line.from, line.to)) {
            // Hide `[!type]` (the `> ` is hidden by the QuoteMark rule) and show the icon instead.
            const label = title.trim() ? null : type[0].toUpperCase() + type.slice(1).toLowerCase();
            decos.push(Decoration.replace({ widget: new CalloutHeadWidget(type, label) }).range(markerFrom, markerTo));
          }
          if (title.trim()) decos.push(Decoration.mark({ class: "cm-callout-title" }).range(markerTo, line.to));
          return;
        }
        if (name === "InlineCode") {
          decos.push(Decoration.mark({ class: "cm-inline-code" }).range(node.from, node.to));
        }
        if (isActive(node.from, node.to)) return;

        switch (name) {
          case "HeaderMark": {
            const parent = node.node.parent;
            if (!parent || !parent.name.startsWith("ATXHeading")) return;
            const end = doc.sliceString(node.to, node.to + 1) === " " ? node.to + 1 : node.to;
            if (node.from === parent.from) decos.push(hide.range(node.from, end));
            else decos.push(hide.range(node.from, node.to)); // closing #'s
            return;
          }
          case "EmphasisMark":
          case "StrikethroughMark":
            decos.push(hide.range(node.from, node.to));
            return;
          case "CodeMark":
            if (node.node.parent?.name === "InlineCode") decos.push(hide.range(node.from, node.to));
            return;
          case "QuoteMark": {
            const end = doc.sliceString(node.to, node.to + 1) === " " ? node.to + 1 : node.to;
            decos.push(hide.range(node.from, end));
            return;
          }
          case "Link": {
            const url = node.node.getChild("URL");
            if (!url) return;
            const marks = node.node.getChildren("LinkMark");
            if (marks.length < 2) return;
            // [text](url) -> show only "text"
            decos.push(hide.range(marks[0].from, marks[0].to));
            decos.push(Decoration.mark({ class: "cm-md-link" }).range(marks[0].to, marks[1].from));
            decos.push(hide.range(marks[1].from, node.to));
            return false;
          }
          case "TaskMarker": {
            const checked = /x/i.test(doc.sliceString(node.from, node.to));
            decos.push(Decoration.replace({ widget: new CheckboxWidget(checked) }).range(node.from, node.to));
            if (checked) {
              const line = doc.lineAt(node.from);
              decos.push(Decoration.mark({ class: "cm-task-done" }).range(node.to, line.to));
            }
            return;
          }
          case "ListMark": {
            const text = doc.sliceString(node.from, node.to);
            const next = node.node.nextSibling;
            if (!/^[-*+]$/.test(text)) return;
            if (next?.name === "Task") {
              // "- [ ] task": the checkbox replaces the bullet.
              const end = doc.sliceString(node.to, node.to + 1) === " " ? node.to + 1 : node.to;
              decos.push(hide.range(node.from, end));
            } else {
              decos.push(Decoration.replace({ widget: new BulletWidget() }).range(node.from, node.to));
            }
            return;
          }
          case "HorizontalRule":
            decos.push(Decoration.replace({ widget: new RuleWidget() }).range(node.from, node.to));
            return;
        }
      },
    });

    // Wikilinks are not part of CommonMark, so find them with a regex.
    const text = doc.sliceString(from, to);
    for (const m of text.matchAll(WIKILINK_RE)) {
      const start = from + m.index!;
      const end = start + m[0].length;
      const inner = tree.resolveInner(start + 1, 1);
      if (/Code|URL/.test(inner.name)) continue;
      const body = m[1];
      const [targetPart, alias] = splitOnce(body, "|");
      const target = targetPart.split(/[#^]/)[0].trim();
      const resolved = info.isResolved(target);
      const cls = "cm-wikilink" + (resolved ? "" : " cm-wikilink-missing");
      const open = start + (m[0].startsWith("!") ? 3 : 2);
      decos.push(Decoration.mark({ class: cls, attributes: { "data-target": target } }).range(open, end - 2));
      if (isActive(start, end)) {
        decos.push(Decoration.mark({ class: "cm-wikilink-bracket" }).range(start, open));
        decos.push(Decoration.mark({ class: "cm-wikilink-bracket" }).range(end - 2, end));
        continue;
      }
      decos.push(hide.range(start, open));
      if (alias !== undefined) decos.push(hide.range(open, open + targetPart.length + 1));
      decos.push(hide.range(end - 2, end));
    }
  }
  return Decoration.set(decos, true);
}

function splitOnce(s: string, sep: string): [string, string | undefined] {
  const i = s.indexOf(sep);
  return i < 0 ? [s, undefined] : [s.slice(0, i), s.slice(i + 1)];
}

export function livePreview(info: LinkInfo) {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = build(view, info, view.hasFocus);
      }
      update(u: ViewUpdate) {
        if (
          u.docChanged ||
          u.viewportChanged ||
          u.selectionSet ||
          u.focusChanged ||
          syntaxTree(u.startState) !== syntaxTree(u.state) ||
          u.transactions.some((t) => t.effects.some((e) => e.is(refreshDecorations)))
        ) {
          this.decorations = build(u.view, info, u.view.hasFocus);
        }
      }
    },
    {
      decorations: (v) => v.decorations,
      eventHandlers: {
        mousedown(e, view) {
          const target = e.target as HTMLElement;
          if (target instanceof HTMLInputElement && target.classList.contains("cm-task-checkbox")) {
            const pos = view.posAtDOM(target);
            const text = view.state.doc.sliceString(pos, pos + 3);
            const next = /x/i.test(text) ? "[ ]" : "[x]";
            view.dispatch({ changes: { from: pos, to: pos + 3, insert: next } });
            e.preventDefault();
            return true;
          }
          return false;
        },
      },
    },
  );
}
