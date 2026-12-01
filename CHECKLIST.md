# Ledge: Build Checklist

Legend: `[x]` done · `[ ]` to do. Phases are described in `docs/PLAN.md`.

## Phase 0: Foundation
- [x] Scaffold Tauri 2 + React + TypeScript (pnpm)
- [x] Write plan (`docs/PLAN.md`) and this checklist
- [x] MIT license, README, .gitignore
- [x] Git repository and first commit
- [ ] Manual test pass of the real desktop app (open/create/rename/delete, external edits)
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

## Phase 3: Connected notes (v0.2)
- [ ] Style `#tags` in the editor; click a tag to search for it
- [ ] Tags pane with counts; click to search
- [ ] Daily notes (Cmd+D) with configurable folder and format
- [ ] Templates folder and "insert template"
- [ ] Paste and drop images into `attachments/`; render inline
- [ ] Command palette (Cmd+P)
- [ ] Renaming a note updates every link to it
- [ ] Tabs or note history
- [ ] Outline (heading) panel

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
