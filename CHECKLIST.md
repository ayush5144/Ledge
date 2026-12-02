# Ledge: Build Checklist

Legend: `[x]` done · `[ ]` to do. Phases are described in `docs/PLAN.md`.

## Phase 0: Foundation
- [x] Scaffold Tauri 2 + React + TypeScript (pnpm)
- [x] Write plan (`docs/PLAN.md`) and this checklist
- [x] MIT license, README, .gitignore
- [x] Git repository and first commit
- [x] Test pass of the real desktop app (self-tests: delete/undo, panes, tree drag, graph)
- [x] App metadata: name "Ledge", window size, identifier
- [x] Sample vault for development (`sample-vault/`)
- [x] GitHub Actions CI: typecheck, Rust build and tests

## Phase 1: Core notes (v0.1)
### Rust core
- [x] Vault state: open a folder, remember recent vaults
- [x] Safe path handling (no escaping the vault)
- [x] File operations: list tree, read, write, create note/folder, rename, delete (to trash)
- [x] Parser: frontmatter, title, `[[wikilinks]]` (alias, heading), `#tags`
- [x] SQLite index: notes, links, tags, FTS5 full text
- [x] Incremental re-index on save
- [x] File watcher for external edits → event to UI
- [x] Commands: search, backlinks, outgoing links, note list, graph data
- [x] Unit tests for parser and link resolution

### UI
- [x] Welcome screen: open vault, recent vaults
- [x] Three-pane layout: sidebar, editor, right panel (resizable, collapsible)
- [x] File tree: expand/collapse, select, new note, new folder, rename, delete, context menu
- [x] CodeMirror 6 editor with Markdown highlighting
- [x] Live preview: hide syntax off the active line (headings, bold, italic, code, links)
- [x] Task checkboxes are clickable
- [x] Autosave (debounced) + reload when the file changes on disk
- [x] `[[` autocomplete for note names
- [x] Click a rendered link (or Cmd+click raw syntax) to open it; creates the note if missing
- [x] Drag and drop files/folders in the tree to move them
- [x] YAML frontmatter shown as a muted block (not parsed as Markdown)
- [x] Browser mock backend for UI development (`pnpm dev`)
- [x] Quick switcher (Cmd+O)
- [x] Full-text search panel (Cmd+Shift+F)
- [x] Backlinks panel
- [x] Light and dark themes (follow the system)
- [x] Keyboard shortcuts: new note, switcher, search, graph, toggle panels, back/forward

## Phase 2: Graph view (v0.1)
- [x] Global graph: every note as a node, links as edges
- [x] Node size by link count; unresolved links shown as ghost nodes
- [x] Hover highlights neighbours; click opens the note
- [x] Local graph for the current note (depth 1–3)
- [x] Filters: search text, show/hide orphans, show/hide ghost nodes
- [x] Follows the theme; updates live when notes change
- [x] Obsidian-style look: grey dots, hairline links, zoom-scaled labels, accent only on hover, label spacing

## Phase 2.5: UX round (from first review)
- [x] Call a notes folder a "shelf" in the UI (code still says `vault`)
- [x] Fix drag and drop in the desktop app (Tauri's native drop handler was blocking it)
- [x] Obsidian-style drop highlight: whole folder lights up; hovering a file targets its folder
- [x] Hovering a collapsed folder while dragging opens it
- [x] Instant (optimistic) moves; editor keeps the open note, cursor and undo history on move/rename
- [x] Pending edits are saved before any move, rename or delete
- [x] Drag Markdown/text files in from Finder to import them
- [x] Drag a note into the editor to insert a `[[link]]`
- [x] Files toolbar: new note, new folder, sort order, reveal current note, collapse/expand all
- [x] Indent guides in the file tree
- [x] Keyboard navigation in the tree (arrows, Enter, F2 rename, ⌘⌫ delete)
- [x] Shelf switcher at the bottom left (recent shelves, open, create, close) + settings button
- [x] Welcome screen: create a new shelf or open a folder; remove from recent list
- [x] Settings (⌘,): on-launch behaviour + default shelf, theme, font, size, line width,
      inline title, spell check, sort order, new-note location, confirm delete
- [x] Delete confirmation + Undo for notes
- [x] Inline note title (rename by editing it); hidden when the note already starts with a matching `# Heading`
- [x] Frontmatter shown as a Properties table; click to edit the YAML
- [x] Native macOS menu bar (File / Edit / View / Window)
- [x] Window size and position remembered
- [x] Status bar: saved state, word and character count
- [x] Clickable breadcrumbs reveal the folder in the tree
- [x] Collapsible graph settings panel

## Phase 3: Connected notes (v0.2)
- [x] Tabs in every pane: ⌘T new, ⌘W close, ⌃Tab cycle, ⌘1–9 jump, middle-click close, pin, drag to reorder
- [x] Split right (⌘\\) and split down (⌘⇧\\) from the tab menu, ⋮ menu and menu bar
- [x] Drag a tab (or a note from the tree) to a pane edge to split there, with a drop preview
- [x] ⌘-click opens in a new tab, ⌘⌥-click in a split (links, tree, search, switcher)
- [x] Resizable dividers; closing a pane's last tab closes the pane
- [x] The same note in two panes stays in sync as you type (undo too)
- [x] Graph view opens as a tab; layout is remembered per shelf
- [x] Unit tests for the layout model (Vitest)
- [x] Ledge Trash (`.ledge/trash/`): Trash tab with restore, delete permanently, empty trash
- [x] Auto-empty after 7/30/90 days or never; option to use the system Trash instead
- [x] Undo after delete works for folders too (restores from the Ledge Trash)
- [x] Native self-test bridge (debug builds): run scripts and take snapshots inside the real window; `scripts/selftest/`
- [x] Fixed: title/body mismatch flash on delete, undo and note switches; graphs blank in the native app; raw YAML on reopened notes; bright toast
- [x] App icon: an open book wearing specs on a ledge, flat app colours, drawn in code; same mark in the app
- [x] Obsidian-style drag feedback: soft folder fill, solid hovered row, cursor label saying what a drop will do
- [ ] Style `#tags` in the editor; click a tag to search for it
- [ ] Tags pane with counts; click to search
- [ ] Daily notes (Cmd+D) with configurable folder and format
- [ ] Templates folder and "insert template"
- [ ] Paste and drop images into `attachments/`; render inline
- [ ] Command palette (Cmd+P)
- [ ] Renaming a note updates every link to it
- [ ] Outline (heading) panel

## Phase 3.5: Reading and writing comfort
- [x] Callouts (`> [!type] Title`) with Obsidian's types, colours and icons
- [x] Backlinks filter; linked and unlinked mentions; one-click Link for unlinked mentions
- [x] Auto-pair brackets, wrap selection, ⌘B/⌘I/⌘⇧X/⌘K, ⌘Enter task toggle, paste URL as link
- [x] Logo: the L-ledge mark (assets/logo.svg) and wordmark
- [x] Lists: hanging indents (wrapped text lines up under the first word) and 2.25em per nesting level, as in Obsidian 1.15
- [x] Local graph: a note with no links shows one small dot (own zoom-to-fit, clamped)
- [x] Dev builds keep their own settings (`config-dev.json`); self-tests only run in the sample shelf
- [x] Blockquote bar like Obsidian (2px accent, normal text) with a Quote colour setting (presets + custom)
- [ ] Render Markdown tables
- [ ] Foldable callouts (`[!note]-`)
- [ ] Measured gaps (markdown-audit, 2026-12-02), not yet rendered: `==highlight==`, math (`$…$`, `$$…$$`), footnotes (`[^1]`), `%% comments %%`, inline HTML, `![[embeds]]`
- [ ] Images: paste, drop onto a note, drop onto the tree (all measured as not working on 2026-12-02)

## Phase 4: Knowledge database (v0.3)
- [ ] Property editor above the note (text, number, date, checkbox, select, list, link)
- [ ] Properties indexed in SQLite with types
- [ ] View files (`*.ledge.yml`): source (folder/tag/query), filters, sorts, columns
- [ ] Table view with inline editing that writes back to frontmatter
- [ ] Board (kanban) view grouped by a property
- [ ] List view; embed a view in a note

## Phase 5: Polish and release (v0.4)
- [ ] Settings screen (font, font size, line width, editor options)
- [ ] App icon and branding
- [ ] macOS signing and notarisation, Windows and Linux builds
- [ ] GitHub Releases + auto-updater
- [ ] Docs site / landing page
- [ ] Performance test with a 10k-note vault

## Phase 6: Intelligence (v0.5+)
- [ ] Local embedding model (on-device) and vector index
- [ ] Semantic search
- [ ] Related-notes panel
- [ ] "Ask your vault" with an optional API key or local model

## Phase 7: Ecosystem
- [ ] Plugin API (sandboxed)
- [ ] Mobile (Tauri iOS/Android)
- [ ] Sync guides (Git, Syncthing, iCloud)
