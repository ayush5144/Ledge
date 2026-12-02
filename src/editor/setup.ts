import { autocompletion, Completion, CompletionContext, completionKeymap, startCompletion } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { HighlightStyle, indentUnit, syntaxHighlighting, syntaxTree } from "@codemirror/language";
import { languages } from "@codemirror/language-data";
import { highlightSelectionMatches, searchKeymap } from "@codemirror/search";
import { Annotation, EditorState, Extension, Prec } from "@codemirror/state";
import { drawSelection, dropCursor, EditorView, keymap, placeholder, rectangularSelection } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import { Frontmatter } from "./frontmatter";
import { editingKeys } from "./keys";
import { livePreview, WIKILINK_RE } from "./livePreview";
import { properties } from "./properties";

/** Marks transactions copied from another pane showing the same note (not saved or re-broadcast). */
export const remoteChange = Annotation.define<boolean>();

export type LinkTarget = "current" | "tab" | "right";

export interface EditorHooks {
  /** Note titles (and paths without .md) for autocomplete and link styling. */
  getNotes: () => { title: string; path: string }[];
  isResolved: (target: string) => boolean;
  openLink: (target: string, where: LinkTarget) => void;
  openUrl: (url: string) => void;
  /** `remote` is true when the change came from another pane showing the same note. */
  onChange: (doc: string, remote: boolean) => void;
}

const highlight = HighlightStyle.define([
  { tag: t.heading, fontWeight: "700", color: "var(--text-strong)" },
  { tag: t.strong, fontWeight: "700", color: "var(--text-strong)" },
  { tag: t.emphasis, fontStyle: "italic" },
  { tag: t.strikethrough, textDecoration: "line-through", color: "var(--text-muted)" },
  { tag: t.monospace, fontFamily: "var(--font-mono)", fontSize: "0.9em" },
  { tag: [t.link, t.url], color: "var(--accent)" },
  { tag: [t.processingInstruction, t.meta, t.contentSeparator], color: "var(--text-faint)" },
  // code inside fenced blocks
  { tag: t.keyword, color: "var(--code-keyword)" },
  { tag: [t.string, t.special(t.string)], color: "var(--code-string)" },
  { tag: [t.comment, t.lineComment, t.blockComment], color: "var(--text-faint)", fontStyle: "italic" },
  { tag: [t.number, t.bool, t.null], color: "var(--code-number)" },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: "var(--code-function)" },
  { tag: [t.typeName, t.className], color: "var(--code-type)" },
]);

const theme = EditorView.theme({
  // The outer .editor-scroll element scrolls, so the inline title scrolls with the text.
  "&": { fontSize: "var(--editor-font-size)", backgroundColor: "transparent" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "var(--font-text)", lineHeight: "1.7", overflow: "visible" },
  ".cm-content": {
    maxWidth: "var(--line-width)",
    margin: "0 auto",
    padding: "0 32px 40vh",
    caretColor: "var(--accent)",
  },
  ".cm-line": { padding: "0" },
  ".cm-cursor": { borderLeftColor: "var(--accent)", borderLeftWidth: "2px" },
  "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection": {
    backgroundColor: "var(--selection) !important",
  },
  ".cm-placeholder": { color: "var(--text-faint)" },
  ".cm-tooltip": {
    background: "var(--bg-elevated)",
    border: "1px solid var(--border)",
    borderRadius: "8px",
    boxShadow: "var(--shadow)",
    overflow: "hidden",
  },
  ".cm-tooltip-autocomplete > ul": { fontFamily: "var(--font-ui)", maxHeight: "16em" },
  ".cm-tooltip-autocomplete > ul > li": { padding: "4px 10px !important" },
  ".cm-tooltip-autocomplete > ul > li[aria-selected]": { background: "var(--accent-soft)", color: "var(--text-strong)" },
  ".cm-completionDetail": { color: "var(--text-faint)", fontStyle: "normal", marginLeft: "8px", fontSize: "0.85em" },
  ".cm-panels": { background: "var(--bg-elevated)", color: "var(--text)", borderColor: "var(--border)" },
  ".cm-searchMatch": { backgroundColor: "var(--search-match)" },
  ".cm-selectionMatch": { backgroundColor: "var(--accent-soft)" },
});

/** Autocomplete note names after `[[`. */
function wikilinkCompletions(hooks: EditorHooks) {
  return (ctx: CompletionContext) => {
    const before = ctx.matchBefore(/\[\[[^\[\]\|#\n]*$/);
    if (!before) return null;
    const from = before.from + 2;
    const notes = hooks.getNotes();
    const counts = new Map<string, number>();
    for (const n of notes) counts.set(n.title.toLowerCase(), (counts.get(n.title.toLowerCase()) ?? 0) + 1);
    const options: Completion[] = notes.map((n) => {
      // Use the full path only when two notes share a name.
      const label = counts.get(n.title.toLowerCase())! > 1 ? n.path.replace(/\.md$/i, "") : n.title;
      const folder = n.path.includes("/") ? n.path.slice(0, n.path.lastIndexOf("/")) : "";
      return {
        label,
        detail: folder,
        type: "text",
        apply: (view, _c, f, to) => {
          const after = view.state.doc.sliceString(to, to + 2);
          const insert = after === "]]" ? label : label + "]]";
          view.dispatch({
            changes: { from: f, to, insert },
            selection: { anchor: f + label.length + 2 },
          });
        },
      };
    });
    return { from, options, validFor: /^[^\[\]\|#\n]*$/ };
  };
}

/** Find a link under `pos`: a wikilink target, or a URL / relative path from a Markdown link. */
function linkAt(state: EditorState, pos: number): { wiki?: string; url?: string } | null {
  const line = state.doc.lineAt(pos);
  for (const m of line.text.matchAll(WIKILINK_RE)) {
    const s = line.from + m.index!;
    if (pos >= s && pos <= s + m[0].length) return { wiki: m[1].split("|")[0] };
  }
  let node: ReturnType<ReturnType<typeof syntaxTree>["resolveInner"]> | null = syntaxTree(state).resolveInner(pos, 1);
  while (node) {
    if (node.name === "URL" && node.parent?.name !== "Link" && node.parent?.name !== "Image")
      return { url: state.doc.sliceString(node.from, node.to) };
    if (node.name === "Link") {
      const u = node.getChild("URL");
      return u ? { url: state.doc.sliceString(u.from, u.to) } : null;
    }
    node = node.parent;
  }
  return null;
}

function linkClicks(hooks: EditorHooks) {
  return EditorView.domEventHandlers({
    mousedown(e, view) {
      if (e.button !== 0) return false;
      const el = e.target as HTMLElement;
      const rendered = !!el.closest(".cm-wikilink, .cm-md-link");
      if (!rendered && !(e.metaKey || e.ctrlKey)) return false;
      const pos = view.posAtCoords({ x: e.clientX, y: e.clientY });
      if (pos == null) return false;
      // A plain click on a rendered link follows it; on raw syntax, only Cmd/Ctrl+click does.
      const lineActive = view.hasFocus && view.state.selection.ranges.some(
        (r) => view.state.doc.lineAt(r.head).number === view.state.doc.lineAt(pos).number,
      );
      if (lineActive && !(e.metaKey || e.ctrlKey)) return false;
      const link = linkAt(view.state, pos);
      if (!link) return false;
      e.preventDefault();
      // ⌘-click opens in a new tab, ⌘⌥-click in a new pane to the right.
      const where: LinkTarget = (e.metaKey || e.ctrlKey) && e.altKey ? "right" : e.metaKey || e.ctrlKey ? "tab" : "current";
      if (link.wiki) hooks.openLink(link.wiki, where);
      else if (link.url) {
        if (/^[a-z][a-z0-9+.-]*:/i.test(link.url)) hooks.openUrl(link.url);
        else hooks.openLink(decodeURIComponent(link.url), where);
      }
      return true;
    },
  });
}

/** Typing `[[` gives `[[]]` (whether or not the first `]` was auto-paired) and opens the note picker. */
const closeWikilink = Prec.highest(
  EditorView.inputHandler.of((view, from, to, text) => {
    if (text !== "[" || from !== to || view.state.doc.sliceString(from - 1, from) !== "[") return false;
    const autoClosed = view.state.doc.sliceString(to, to + 1) === "]";
    view.dispatch({ changes: { from, to, insert: autoClosed ? "[]" : "[]]" }, selection: { anchor: from + 1 } });
    startCompletion(view);
    return true;
  }),
);

export function createExtensions(hooks: EditorHooks): Extension[] {
  return [
    history(),
    drawSelection(),
    dropCursor(),
    rectangularSelection(),
    EditorState.allowMultipleSelections.of(true),
    EditorView.lineWrapping,
    indentUnit.of("  "),
    markdown({ base: markdownLanguage, codeLanguages: languages, extensions: [Frontmatter] }),
    syntaxHighlighting(highlight),
    highlightSelectionMatches(),
    autocompletion({ override: [wikilinkCompletions(hooks)], icons: false }),
    closeWikilink,
    ...editingKeys(),
    livePreview({ isResolved: hooks.isResolved }),
    properties,
    linkClicks(hooks),
    placeholder("Start writing…"),
    keymap.of([...completionKeymap, ...defaultKeymap, ...historyKeymap, ...searchKeymap, indentWithTab]),
    EditorView.updateListener.of((u) => {
      if (!u.docChanged) return;
      const remote = u.transactions.some((t) => t.annotation(remoteChange));
      hooks.onChange(u.state.doc.toString(), remote);
    }),
    theme,
  ];
}
