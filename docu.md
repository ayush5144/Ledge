# Docs change log

> The code is always the source of truth. This file is only a reference for developers; if it disagrees with the code, follow the code.

## 2026-12-01 — Project created: Ledge v0.1

- Created docs/PLAN.md and CHECKLIST.md; Tauri 2 + React scaffold, Rust core (parse.rs, index.rs, vault.rs), editor, graph
- Added README.md, LICENSE (MIT), CI workflow, sample-vault/

## 2026-12-01 — UX round: shelves, settings, drag and drop

- "Vault" renamed to "shelf" in the UI; PLAN.md gained a Terms section
- Settings, shelf switcher, Properties view, native menu, Finder import, Obsidian-style tree drag and drop
- CHECKLIST.md: Phase 2.5 added; README.md: shortcuts updated

## 2026-12-01 — Open source prep

- README.md rewritten for the public repo; CONTRIBUTING.md added
- Commits rewritten to the GitHub noreply address

## 2026-12-01 — Tabs and split panes

- New src/layout.ts (+ layout.test.ts, Vitest), components/Workspace.tsx; store.ts rewritten around the layout
- README.md: tabs/splits feature and shortcuts; CHECKLIST.md: Phase 3 tab items; CONTRIBUTING.md and CI: `pnpm test`

## 2026-12-01 — Ledge Trash and app icon

- New src-tauri/src/trash.rs, components/TrashView.tsx; delete goes to `.ledge/trash` with restore and auto-empty
- README.md: Trash feature and icon; CHECKLIST.md: trash and icon items

## 2026-12-02 — Native verification, flash fixes, project docs

- New src-tauri/src/devbridge.rs (debug-only eval, snapshot, focus), scripts/dev-eval.sh, scripts/selftest/ (delete-undo, panes, tree-drag, graph)
- EditorPane.tsx: title follows the loaded note (no title/body mismatch flash); only fully loaded states are cached (fixes raw YAML on reopened notes)
- GraphCanvas.tsx: no zoom-to-fit on empty graphs (graphs stayed blank in the native app); positions kept across mounts; RightPanel.tsx: deleted notes leave the local graph at once; backlink snippets render inline code
- styles.css: dark toast, fade/pop transitions for dialogs, menus and toasts
- Added CLAUDE.md, docs/architecture.md, docu.config.json and this file
- CHECKLIST.md: native verification and flash fixes ticked; CONTRIBUTING.md: native self-tests

## 2026-12-02 — New app icon: open book on a ledge

- assets/make_icon.py draws the icon in code (open book on a ledge, one page mid-turn); replaces the stepped-slab icon
- mockups/icons/: four concepts compared at 1024/128/64/32 px (open book, books on a ledge, folding page, book opening)
- Icons.tsx: shelf glyph is now a line-drawn open book on a ledge
- CLAUDE.md: icon command and concepts location; CHECKLIST.md and README.md: icon description

## 2026-12-02 — Flat specs icon; Obsidian-style drag feedback

- assets/make_icon.py: new icon, an open book wearing round specs on a ledge with an accent speck; flat app colours, no gradients (smile and folded-specs variants kept in mockups/icons/)
- New components/DragLabel.tsx: cursor label for drags ("Move into …", split and link actions); FileTree.tsx: hovered-row highlight; styles.css: soft fills instead of borders
- Icons.tsx: shelf glyph is now a book wearing specs
- CLAUDE.md: icon description; docs/architecture.md: drag feedback; CHECKLIST.md: icon and drag items

## 2026-12-02 — Program named "Ledge"; Dock icon set at startup

- Cargo.toml `[[bin]] name = "Ledge"` and tauri.conf.json `mainBinaryName`: menu bar and Dock show "Ledge", not "ledge"
- lib.rs `set_dock_icon`: sets the Dock icon from icons/icon.png at startup (dev builds are bare programs and showed a stale icon)
- docs/architecture.md: Dock icon note

## 2026-12-02 — Obsidian-style graph

- GraphCanvas.tsx: grey uniform-ish dots, hairline links, zoom-scaled fading labels, accent only on hover; centre and collision forces (d3-force); no ring on the current note
- GraphView.tsx: new defaults (settings key v2); styles.css: graph colours for light and dark
- docs/architecture.md: Graph section rewritten

## 2026-12-02 — Callouts, backlinks search and mentions, editing keys, logo

- New editor/callouts.ts (live-preview callouts) and editor/keys.ts (auto-pairs, wrap selection, ⌘B/⌘I/⌘⇧X/⌘K, ⌘Enter, paste link); setup.ts: `[[` works with auto-pairing; quote colour moved to `.cm-quote`
- New components/BacklinksPanel.tsx; index.rs `unlinked_mentions` + test; parse.rs `mask_links`; vault.rs command
- New assets/make_logo.py, assets/logo.svg, logo-wordmark.svg; README uses the logo; mockups/logo/
- scripts/selftest/editing.js; docs/architecture.md (Editor, Backlinks), README.md (features, shortcuts), CHECKLIST.md (Phase 3.5), CLAUDE.md (logo, self-tests)

## 2026-12-02 — Folder clicks like Obsidian

- FileTree.tsx + styles.css: clicking a folder only opens or closes it (no outline, no highlight); the selection ring shows only during keyboard navigation (`.tree.kbd`)

## 2026-12-02 — List hanging indents, lone-note graph fix, safe dev settings

- livePreview.ts: list lines get measured `padding-left`/`text-indent` (wrapped text aligns, checked against Obsidian 1.15's own code) and 2.25em per nesting level (Obsidian's `--list-indent`)
- GraphCanvas.tsx: own `fitTo` with clamped zoom; a note with no links no longer fills the local graph
- vault.rs: dev builds use `config-dev.json`; vite.config.ts/main.tsx expose the sample shelf path to self-tests
- scripts/selftest: `_lib.js` refuses non-sample shelves and starts from one pane; new `lists.js`, `markdown-audit.js`; `graph.js` checks a lone note; `editing.js` targets the right editor
- docs/architecture.md: Settings, Editor (lists), Graph, Dev self-test bridge; CLAUDE.md: self-tests, Markdown audit; CHECKLIST.md: Phase 3.5 items and measured gaps

## 2026-12-02 — Fix: bullet dots pulled to the left on list lines

- styles.css: `.cm-line > * { text-indent: 0 }` — the hanging indent's negative text-indent was inherited by the bullet (inline-block) and drew the dot left of its box (Obsidian 1.15 has the same reset)
- scripts/selftest/lists.js: now measures the bullet dot itself (top level at 0, nested at 2.25em), not just its box
- docs/architecture.md: Editor (lists) notes the reset

## 2026-12-02 — List markers render as you type (like Obsidian)

- livePreview.ts: `markerShown` — `- `, `1. ` and `[ ]` render as soon as a space follows, even on the line being typed; raw only while the cursor is inside the marker; a lone `-` / `---` stays text
- scripts/selftest/bullets.js (new, in run.sh): dash, space, typing, cursor in marker, Enter continuation, task, `---`
- docs/architecture.md: Editor (lists); CLAUDE.md: self-test list

## 2026-12-02 — `---` fixes and a one-frame title flash

- frontmatter.ts: only a closed `---` block on line 1 is properties (same rule as parse.rs); an unclosed `---` used to style the whole note as properties (grey, monospaced, looked like a code block)
- livePreview.ts: text followed by `---`/`===` renders as a heading (CommonMark setext; Obsidian has it too) and hides the underline
- EditorPane.tsx: `flushSync` commits the inline title before CodeMirror swaps the text (delete-undo self-test caught a one-frame mismatch in 2 of 5 runs; 8 of 8 pass now)
- scripts/selftest: new `rules.js`; `_lib.js` clears leftover toasts; `delete-undo.js` clicks its own Undo
- docs/architecture.md: Editor section; CLAUDE.md: self-test list

## 2026-12-02 — Self-tests wait for conditions instead of fixed timers

- scripts/selftest/_lib.js: `until()` waits for a condition (keeping the window in front, since macOS pauses painting in hidden windows); graph.js and bullets.js use it — repeat runs had shown rare "0% painted" timing failures, not app bugs
- CLAUDE.md: no change needed (test names unchanged)

## 2026-12-02 — Quote colour setting; test notes removed from the repo

- styles.css: blockquotes like Obsidian 1.15 (2px bar in `--quote-color`, normal text, no background); api.ts `quoteColor` + `QUOTE_COLORS`; vault.rs `quote_color`; App.tsx applies it; SettingsModal.tsx: Appearance → Quote colour (swatches + custom picker)
- Fixed a mistake: 16 self-test notes had been committed into sample-vault/ (cleanup raced an autosave); removed them, restored Zettelkasten, Second Brain and Welcome to their intended text
- scripts/selftest/_lib.js `purge` flushes autosaves first (main.tsx exposes `__ledgeFlush` in dev); .gitignore blocks `sample-vault/**/Selftest*`
- docs/architecture.md: Settings, Editor (blockquotes), Dev self-test bridge; CLAUDE.md: self-test cleanup; CHECKLIST.md: quote colour

## 2026-12-02 — File tree drag colours fixed

- styles.css: one drag-and-drop block replaces two conflicting ones; the hovered row is a solid `--accent-solid` (#6d5bd0) bar with white text (the violet folder-name rule used to override it, leaving an empty purple bar); the folder keeps its soft tint and violet name
- scripts/selftest/tree-drag.js: checks the hovered row's text is white
- docs/architecture.md: Workspace (drag feedback) colours
