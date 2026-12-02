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

// ---- Hanging indents for list items ----
let measureCtx: CanvasRenderingContext2D | null = null;
/** Width in px of `text` in the editor's own font. */
function textWidth(view: EditorView, text: string): number {
  if (!text) return 0;
  measureCtx ??= document.createElement("canvas").getContext("2d");
  const cs = getComputedStyle(view.contentDOM);
  measureCtx!.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  return measureCtx!.measureText(text).width;
}
const BULLET_EM = 0.8; // .cm-bullet width
/** Nested list levels step in by 2.25em, the same as Obsidian 1.15 (--list-indent = .5625em × 4).
 *  A level is one tab or two spaces (Ledge indents lists with two spaces). */
const LEVEL_EM = 2.25;
const fontPx = (view: EditorView) => parseFloat(getComputedStyle(view.contentDOM).fontSize) || 16;
const indentWidth = (view: EditorView, indent: string) => {
  const tabs = (indent.match(/\t/g) ?? []).length;
  const spaces = indent.length - tabs;
  return (tabs + spaces / 2) * LEVEL_EM * fontPx(view);
};
/** letter-spacing that makes `indent` exactly indentWidth wide. */
const indentSpacing = (view: EditorView, indent: string) =>
  (indentWidth(view, indent) - textWidth(view, indent)) / indent.length;
const CHECKBOX_PX = 21; // .cm-task-checkbox width + right margin

/**
 * How far the text of a list line starts from the left edge, given what is drawn before it:
 * raw syntax on the line being edited, or the bullet/checkbox widgets elsewhere.
 */
function listPrefixWidth(view: EditorView, lineText: string, rendered: boolean): number {
  const m = /^(\s*)((?:[-*+]|\d+[.)])\s+)?(\[[ xX]\]\s+)?/.exec(lineText)!;
  const [, indent, marker = "", task = ""] = m;
  const fontPx = parseFloat(getComputedStyle(view.contentDOM).fontSize) || 16;
  const lead = marker ? indentWidth(view, indent) : textWidth(view, indent);
  if (!rendered || !marker) return lead + textWidth(view, marker + task);
  const unordered = /^[-*+]/.test(marker);
  if (task) return lead + CHECKBOX_PX + textWidth(view, task.slice(3)); // "- " hidden, box drawn
  if (unordered) return lead + BULLET_EM * fontPx + textWidth(view, marker.slice(1)); // "•" + space
  return lead + textWidth(view, marker);
}

/**
 * List markers render as soon as they are followed by a space, even on the line being typed (like
 * Obsidian). The raw `- ` / `1. ` / `[ ]` only shows while the cursor is inside the marker itself,
 * so it can be edited. A marker with no space after it (`-`, `---`, `-5`) stays plain text.
 */
function markerShown(state: EditorState, lineFrom: number, lineText: string, focused: boolean): boolean {
  const m = /^(\s*)((?:[-*+]|\d+[.)])\s+)(\[[ xX]\]\s+)?/.exec(lineText);
  if (!m) return false;
  if (!focused) return true;
  const markerEnd = lineFrom + m[0].length;
  return !state.selection.ranges.some((r) => r.from < markerEnd && r.to >= lineFrom);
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
  /** line number -> { pad: where wrapped text starts, lead: width drawn before the text on the first row } */
  const hanging = new Map<number, { pad: number; lead: number }>();

  for (const { from, to } of view.visibleRanges) {
    tree.iterate({
      from,
      to,
      enter: (node) => {
        const name = node.name;
        if (name === "ListItem") {
          const first = doc.lineAt(node.from).number;
          const last = doc.lineAt(node.to).number;
          const firstLine = doc.line(first);
          const itemOffset = listPrefixWidth(view, firstLine.text, markerShown(state, firstLine.from, firstLine.text, focused));
          // widen the indentation in front of this item's marker (nested levels step in clearly)
          const ind = /^[ \t]+(?=(?:[-*+]|\d+[.)])\s)/.exec(firstLine.text);
          if (ind) {
            const ls = Math.round(indentSpacing(view, ind[0]) * 10) / 10;
            decos.push(
              Decoration.mark({ class: "cm-list-indent", attributes: { style: `letter-spacing: ${ls}px` } }).range(
                firstLine.from,
                firstLine.from + ind[0].length,
              ),
            );
          }
          for (let i = first; i <= last; i++) {
            const ln = doc.line(i);
            if (i === first) hanging.set(i, { pad: itemOffset, lead: itemOffset });
            else if (ln.text.trim()) {
              // Continuation lines: wrapped rows align with the item's text; the first row keeps its own spaces.
              const lead = textWidth(view, /^\s*/.exec(ln.text)![0]);
              hanging.set(i, { pad: Math.max(itemOffset, lead), lead });
            }
          }
        }
        const heading = /^ATXHeading(\d)$/.exec(name);
        if (heading) {
          decos.push(Decoration.line({ class: `cm-h cm-h${heading[1]}` }).range(doc.lineAt(node.from).from));
          return;
        }
        // "Text" followed by a line of === or --- is a heading (CommonMark setext; Obsidian does the same).
        const setext = /^SetextHeading(\d)$/.exec(name);
        if (setext) {
          const underline = node.node.getChild("HeaderMark");
          const lastText = underline ? doc.lineAt(underline.from).number - 1 : doc.lineAt(node.to).number;
          for (let i = doc.lineAt(node.from).number; i <= lastText; i++) {
            decos.push(Decoration.line({ class: `cm-h cm-h${setext[1]}` }).range(doc.line(i).from));
          }
          if (underline && !isActive(underline.from, underline.to)) {
            decos.push(Decoration.line({ class: "cm-setext-underline" }).range(doc.lineAt(underline.from).from));
            decos.push(hide.range(underline.from, underline.to));
          }
          return false;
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
        if (name === "ListMark" || name === "TaskMarker") {
          const line = doc.lineAt(node.from);
          if (!markerShown(state, line.from, line.text, focused)) return;
          if (name === "TaskMarker") {
            const checked = /x/i.test(doc.sliceString(node.from, node.to));
            decos.push(Decoration.replace({ widget: new CheckboxWidget(checked) }).range(node.from, node.to));
            if (checked) decos.push(Decoration.mark({ class: "cm-task-done" }).range(node.to, line.to));
            return;
          }
          const text = doc.sliceString(node.from, node.to);
          if (!/^[-*+]$/.test(text)) return;
          if (node.node.nextSibling?.name === "Task") {
            // "- [ ] task": the checkbox replaces the bullet.
            const end = doc.sliceString(node.to, node.to + 1) === " " ? node.to + 1 : node.to;
            decos.push(hide.range(node.from, end));
          } else {
            decos.push(Decoration.replace({ widget: new BulletWidget() }).range(node.from, node.to));
          }
          return;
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
  for (const [num, { pad, lead }] of hanging) {
    if (pad <= 0) continue;
    const r = (n: number) => Math.round(n * 10) / 10;
    decos.push(Decoration.line({ attributes: { style: `padding-left: ${r(pad)}px; text-indent: -${r(lead)}px` } }).range(doc.line(num).from));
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
