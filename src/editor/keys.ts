// Small editing conveniences, matching Obsidian: auto-pairs, wrap selection, formatting shortcuts.
import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { EditorSelection, EditorState, Extension, Prec } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";

/** Typing one of these with text selected wraps the selection instead of replacing it. */
const WRAP: Record<string, string> = { "*": "*", _: "_", "`": "`", "~": "~", "=": "=", '"': '"', "(": ")", "[": "]", "{": "}" };

const wrapSelection = EditorView.inputHandler.of((view, _from, _to, text) => {
  const close = WRAP[text];
  if (!close) return false;
  const { state } = view;
  if (state.selection.ranges.every((r) => r.empty)) return false;
  view.dispatch(
    state.changeByRange((r) => {
      if (r.empty) return { range: r };
      return {
        changes: [
          { from: r.from, insert: text },
          { from: r.to, insert: close },
        ],
        // Keep the inner text selected, so typing `*` again makes it bold.
        range: EditorSelection.range(r.from + text.length, r.to + text.length),
      };
    }),
  );
  return true;
});

/** Wrap the selection in `marker` (or remove it if already wrapped). With no selection, insert a pair. */
function toggleWrap(marker: string) {
  return (view: EditorView) => {
    const { state } = view;
    view.dispatch(
      state.changeByRange((r) => {
        const before = state.sliceDoc(r.from - marker.length, r.from);
        const after = state.sliceDoc(r.to, r.to + marker.length);
        if (before === marker && after === marker) {
          return {
            changes: [
              { from: r.from - marker.length, to: r.from },
              { from: r.to, to: r.to + marker.length },
            ],
            range: EditorSelection.range(r.from - marker.length, r.to - marker.length),
          };
        }
        return {
          changes: [
            { from: r.from, insert: marker },
            { from: r.to, insert: marker },
          ],
          range: EditorSelection.range(r.from + marker.length, r.to + marker.length),
        };
      }),
    );
    return true;
  };
}

/** ⌘K: turn the selection into [text](|), or insert [|]() with nothing selected. */
function insertLink(view: EditorView) {
  const { state } = view;
  view.dispatch(
    state.changeByRange((r) => {
      const text = state.sliceDoc(r.from, r.to);
      const insert = `[${text}]()`;
      const cursor = r.empty ? r.from + 1 : r.from + insert.length - 1;
      return { changes: { from: r.from, to: r.to, insert }, range: EditorSelection.cursor(cursor) };
    }),
  );
  return true;
}

/** ⌘Enter: tick/untick the task on this line, or turn the line into a task. */
function toggleTask(view: EditorView) {
  const { state } = view;
  const changes: { from: number; to?: number; insert: string }[] = [];
  const seen = new Set<number>();
  for (const r of state.selection.ranges) {
    const line = state.doc.lineAt(r.head);
    if (seen.has(line.number)) continue;
    seen.add(line.number);
    const task = /^(\s*(?:[-*+]|\d+[.)])\s+)\[([ xX])\]/.exec(line.text);
    if (task) {
      const at = line.from + task[1].length + 1;
      changes.push({ from: at, to: at + 1, insert: task[2] === " " ? "x" : " " });
      continue;
    }
    const bullet = /^(\s*(?:[-*+]|\d+[.)])\s+)/.exec(line.text);
    if (bullet) changes.push({ from: line.from + bullet[1].length, insert: "[ ] " });
    else {
      const indent = /^\s*/.exec(line.text)![0].length;
      changes.push({ from: line.from + indent, insert: "- [ ] " });
    }
  }
  view.dispatch({ changes });
  return true;
}

/** Pasting a URL over selected text makes it a Markdown link. */
const pasteLink = EditorView.domEventHandlers({
  paste(e, view) {
    const text = e.clipboardData?.getData("text/plain")?.trim() ?? "";
    if (!/^(https?:\/\/|mailto:)\S+$/i.test(text)) return false;
    const { state } = view;
    if (state.selection.ranges.every((r) => r.empty)) return false;
    e.preventDefault();
    view.dispatch(
      state.changeByRange((r) => {
        if (r.empty) return { changes: { from: r.from, insert: text }, range: EditorSelection.cursor(r.from + text.length) };
        const insert = `[${state.sliceDoc(r.from, r.to)}](${text})`;
        return { changes: { from: r.from, to: r.to, insert }, range: EditorSelection.cursor(r.from + insert.length) };
      }),
    );
    return true;
  },
});

export function editingKeys(): Extension[] {
  return [
    // Auto-pair brackets and backticks (not apostrophes, which would break words like "don't").
    EditorState.languageData.of(() => [{ closeBrackets: { brackets: ["(", "[", "{", '"', "`"], before: ")]}:;>.,!?" } }]),
    closeBrackets(),
    Prec.high(wrapSelection),
    pasteLink,
    Prec.high(
      keymap.of([
        ...closeBracketsKeymap,
        { key: "Mod-b", run: toggleWrap("**") },
        { key: "Mod-i", run: toggleWrap("*") },
        { key: "Mod-Shift-x", run: toggleWrap("~~") },
        { key: "Mod-k", run: insertLink },
        { key: "Mod-Enter", run: toggleTask },
      ]),
    ),
  ];
}
