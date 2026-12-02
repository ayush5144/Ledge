# Architecture

> The code is always the source of truth. This file is only a reference for developers; if it disagrees with the code, follow the code.

## Layers

```
React UI (WebView)  ── invoke() ──▶  Rust core (Tauri 2)  ──▶  files on disk
      ▲                                    │
      └──────── "vault-changed" events ◀───┘ (watcher, saves)
```

- **Rust core** owns the disk: reading and writing notes (atomic write via temp file + rename), the file watcher, the SQLite index, the trash, settings and the native menu.
- **UI** owns presentation and editing state. It never touches files directly.

## Shelf on disk

- Any folder of `.md` files. Ledge adds `<shelf>/.ledge/` with a `.gitignore` for `cache/` and `trash/`.
- `.ledge/cache/index.db`: SQLite index (notes, links, tags, FTS5 full text). Rebuilt from the files by an incremental mtime scan on open and after watcher events.
- `.ledge/trash/<id>/<name>` + `<id>.json`: the Ledge Trash (see below).
- Hidden files and folders (`.git`, `.obsidian`, `node_modules`, …) are ignored.

## Index and links (`index.rs`, `parse.rs`)

- Parsed per note: YAML frontmatter, `[[wikilinks]]` (with `|alias`, `#heading`), Markdown links to `.md` files, `#tags` (body and frontmatter). Code blocks and inline code are masked first.
- Links are stored by key and resolved at query time: exact path, then file name (shortest path wins), then path suffix. Unresolved links become ghost nodes in the graph.

## Settings

- `~/Library/Application Support/com.ledge.app/config.json` (`recent` shelves + `settings`). Missing fields fall back to defaults (`Settings::default` in `vault.rs`, `DEFAULT_SETTINGS` in `api.ts`).
- Appearance settings are applied as CSS variables in `App.tsx` (`useAppearance`): fonts, line width, and `--quote-color` for the blockquote bar (`quoteColor`: "accent", a preset from `QUOTE_COLORS` in `api.ts`, or a hex colour).
- Development builds use `config-dev.json` in the same folder, so running or self-testing them never changes the installed app's recent shelves or settings.

## Workspace: panes and tabs (`layout.ts`, `store.ts`, `components/Workspace.tsx`)

- The layout is a tree: `Split { dir: row | column, children, sizes }` with `Pane { tabs, activeTab }` leaves. Tabs are `note`, `graph`, `trash` or `empty`, each with its own back/forward history.
- All layout changes are pure functions in `layout.ts` (split, close, move tab, move to edge, remap after rename, prune deleted notes); nested splits in the same direction are flattened.
- The store derives `activePath`/`view` from the active pane's active tab and saves the layout per shelf in `localStorage` (`ledge:layout:<root>`).
- Dropping a tab or a tree note on a pane edge splits there (capture-phase handlers, so the editor does not insert a link); the centre of an editor inserts a `[[link]]`.
- Drag feedback (`components/DragLabel.tsx`): the native drag image is hidden and a label follows the cursor saying what a drop will do ("Move into …", "Split right", "Insert a link here"). In the tree, the target folder gets a soft accent tint and a violet name, and the row under the pointer a solid `--accent-solid` bar with white text; pane drop zones are a soft fill, no borders.

## Editor (`components/EditorPane.tsx`, `editor/`)

- One CodeMirror 6 view per pane, created once; switching notes swaps `EditorState` (cached per path once fully loaded, so undo and cursor survive).
- The inline title follows the note whose text is on screen (`shownPath`), committed with `flushSync` just before CodeMirror swaps the text, so title and body always change in the same frame.
- Blockquotes (`>`), like Obsidian 1.15: a 2px bar in `--quote-color` (accent by default), normal text colour, no background.
- `---` by position (CommonMark): after a blank line a rule; under a text line it makes that text a heading (setext, underline hidden); on line 1 properties only if closed.
- Autosave 400 ms after typing. Saves in flight are tracked so another pane opening the same note waits for them.
- The same note in two panes: local changes are mirrored to the other views (annotated `remoteChange`, not added to their undo history, not saved twice).
- Live preview hides Markdown syntax off the active line; frontmatter (only when closed by a second `---`, like the indexer) is parsed as its own block and shown as a Properties table unless the cursor is inside it.
- List markers render as soon as a space follows them (`- `, `1. `, `- [ ] `), even on the line being typed, like Obsidian; the raw marker shows only while the cursor is inside it (`markerShown`).
- Lists, as in Obsidian 1.15: each list line gets `padding-left: N; text-indent: -N` (N measured in the editor's font) so wrapped text lines up under the item's first word; continuation lines align with the item's text. Nested levels step in 2.25em (Obsidian's `--list-indent` = .5625em × 4), by widening the indentation before the marker with `letter-spacing`, so nothing jumps when the cursor enters the line. Elements inside a line reset `text-indent` to 0 (`.cm-line > *`), or the inherited negative indent pulls bullet dots out of place.
- Callouts (`editor/callouts.ts`): a blockquote starting `> [!type] Title` is drawn as a tinted box in the type's colour with an icon (Obsidian's types and aliases; unknown types look like `note`).
- Editing keys (`editor/keys.ts`): auto-pairs `( [ { " \``` (not apostrophes), typing a pair/marker with text selected wraps it, ⌘B / ⌘I / ⌘⇧X / ⌘K formatting, ⌘Enter toggles a task, pasting a URL over a selection makes a link. `[[` gives `[[]]` with or without auto-pairing.
- External edits: on `vault-changed` for the open note, the editor reloads from disk unless it has unsaved edits.

## Backlinks (`components/BacklinksPanel.tsx`, `index.rs`)

- Linked mentions: notes whose links resolve to the open note, with the linking lines. A filter box narrows notes and lines.
- Unlinked mentions (loaded when expanded): `Index::unlinked_mentions` finds notes whose text contains the title (FTS phrase match, then a word-boundary regex outside code and links), skipping notes that already link. **Link** rewrites that occurrence as `[[Title]]` or `[[Title|text]]`.

## Trash (`trash.rs`, `components/TrashView.tsx`)

- Default: deleting moves the item to `.ledge/trash/<id>/` with metadata (original path, time, note count). Setting `deleteTo: "system"` uses the OS trash instead.
- Restore puts it back at the original path (or `name (restored)` if taken), recreating folders. Items older than `trashDays` (default 30, 0 = never) are purged when the shelf opens.
- Undo after a delete restores from the trash, so it works for folders too.

## Graph (`components/GraphCanvas.tsx`)

- `force-graph` on a canvas, styled like Obsidian: small grey dots (size grows gently with links), hairline links, grey labels drawn in graph space (they scale with zoom and fade out below ~8 px), accent colour only on hover (hovered node, its links and neighbours; the rest dims). The local graph also fills the current note with the accent.
- Physics: many-body repulsion, link distance, a gentle centre pull (`forceX`/`forceY`) so unlinked notes stay nearby, and a collision force so labels don't overlap.
- Node positions are remembered across mounts so graphs don't re-scatter. Fitting is Ledge's own (`fitTo`): it runs once there are nodes (fitting an empty graph breaks the zoom), measures the nodes' bounds and clamps the zoom to 0.2–2.5, so a note with no links shows one small dot instead of filling the panel.
- The local graph drops notes that no longer exist as soon as the note list updates.

## App name and Dock icon

- The program is named `Ledge` (`[[bin]]` in Cargo.toml, `mainBinaryName` in tauri.conf.json), so macOS shows "Ledge" in the menu bar and Dock.
- `set_dock_icon` in `lib.rs` sets the Dock icon from `icons/icon.png` at startup, so development builds (bare programs, no app bundle) show the real icon too.

## Native menu (`menu.rs`)

- Custom items emit a `menu` event with their id; `runCommand` in `App.tsx` handles menu items and keyboard shortcuts with the same ids. Undo/redo are left to the editor.

## Dev self-test bridge (`devbridge.rs`, debug builds only)

- With `LEDGE_DEV_DIR` set, the app runs `<dir>/eval.js` in its window and writes the result to `<dir>/result.txt`; `dev_snapshot` saves a PNG via `WKWebView.takeSnapshot`; `dev_focus` brings the window forward (WebKit pauses `requestAnimationFrame` in hidden windows). In dev builds the store is exposed as `window.__ledge`, the editors as `window.__ledgeViews`, and the sample shelf path as `window.__ledgeSampleVault`.
- Self-tests (`scripts/selftest/`) create and delete notes, so `_lib.js` opens the sample shelf first and refuses to run in any other shelf; each test starts from a single pane. Their cleanup (`purge`) flushes pending autosaves first (`window.__ledgeFlush`), or a save right after the delete writes the note back; `.gitignore` ignores `sample-vault/**/Selftest*` as a backstop.
- Release builds: the commands return an error and nothing is watched.
