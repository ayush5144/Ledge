# Ledge

> The code is always the source of truth. This file is only a reference for developers; if it disagrees with the code, follow the code.

Open-source, local-first knowledge base: plain Markdown files in a folder ("shelf"), with wikilinks, backlinks, a graph, tabs and split panes. Tauri 2 (Rust) + React/TypeScript. MIT licensed, public at https://github.com/ayush5144/Ledge (early development).

## Read before changing things

- `docs/architecture.md`: layers, data model, editor, panes, trash, the dev self-test bridge
- `docs/PLAN.md`: principles and phases (files are the source of truth; nothing is locked in)
- `CHECKLIST.md`: the work queue; tick items as they ship
- `CONTRIBUTING.md`: ground rules for contributors

## Commands

- Run the app: `pnpm tauri dev`
- UI only in a browser (in-memory copy of `sample-vault/`): `pnpm dev`
- Typecheck + build UI: `pnpm build`; frontend tests: `pnpm test` (Vitest); Rust tests: `cd src-tauri && cargo test`
- Icon: drawn in code by `assets/make_icon.py`: an open book on a ledge wearing round specs, plus an accent speck. Flat colours from the app palette, no gradients. `python3 assets/make_icon.py` writes `assets/icon.svg`; render it to `assets/icon.png` at 1024×1024 (e.g. headless Chrome `--screenshot --default-background-color=00000000`), then `pnpm tauri icon assets/icon.png`. Concepts that were compared: `mockups/icons/` (`python3 mockups/icons/concepts.py`, `python3 assets/make_icon.py --variants`).
- Logo: `assets/make_logo.py` writes `assets/logo.svg` (the L-ledge mark: a hand-cut capital L whose foot is a rock ledge, specs resting on it; one flat violet) and `assets/logo-wordmark.svg`. Options compared in `mockups/logo/` (`--variants`). The app icon (book wearing specs) is separate.
- **Native self-tests** (debug builds only): start the app with `LEDGE_DEV_DIR=/tmp/ledge-dev pnpm tauri dev`, then `scripts/selftest/run.sh` (all) or `scripts/selftest/run.sh panes`. Tests: `delete-undo` (no title/body mismatch frames), `panes` (split, sync between panes, drag tab to edge, closing panes), `tree-drag` (folder highlight and move), `graph` (both graphs draw; Properties view), `editing` (auto-pairs, wrap, shortcuts, task toggle, callouts, unlinked mentions and Link). Each prints PASS or FAIL. Run them after changes to the editor, panes, file tree, graph or delete/restore.
- Ad-hoc checks in the real window: `scripts/dev-eval.sh some.js` runs JS in the app and prints the result; `await window.__TAURI_INTERNALS__.invoke("dev_snapshot", { name: "x" })` saves `$LEDGE_DEV_DIR/x.png`. The app snapshots itself, so no screen-recording permission is needed. Call `invoke("dev_focus")` first: WebKit pauses animation (graphs, transitions) in hidden windows.

## Structure

- `src/`: React UI. `store.ts` (Zustand: shelf, tree, layout, actions), `layout.ts` (pure split/pane/tab model, tested in `layout.test.ts`), `api.ts` (typed Tauri commands), `editor/` (CodeMirror setup, live preview, frontmatter parser, Properties view), `components/` (Workspace = panes and tabs, EditorPane, FileTree, GraphCanvas/GraphView, RightPanel, TrashView, SettingsModal, dialogs), `dev/mockBackend.ts` (browser-only backend)
- `src-tauri/src/`: `vault.rs` (file ops, watcher, settings, Tauri commands), `index.rs` (SQLite FTS5 index: search, backlinks, graph), `parse.rs` (frontmatter, links, tags), `trash.rs` (Ledge Trash), `menu.rs` (native menu bar), `devbridge.rs` (debug-only self-test bridge)
- `scripts/`: `dev-eval.sh`, `selftest/`
- `assets/`: icon source; `src-tauri/icons/` is generated from it
- `sample-vault/`: notes for development and tests
- `mockups/`: HTML mockups (mockups go here, never as Artifacts)
- `docs/`: project docs, kept in sync with the `/docu` skill via `docu.config.json`; change log in `docu.md`

## Conventions

- Files are the source of truth. Never store note content anywhere but the `.md` files; the index in `.ledge/cache/` must be rebuildable. Ledge only writes a file when the user edits it.
- "Shelf" in the UI; the code says `vault`.
- Every command/shortcut goes through `runCommand` in `App.tsx`; the native menu (`menu.rs`) emits the same ids.
- UX bugs count as bugs: no flashes, no layout jumps, no stale content. Check UI changes in the native window (self-tests or `dev_snapshot`), not only in the browser: WebKit timing differs from Chrome.
- Editors: one CodeMirror view per pane. File operations call `editorBridge.flush()` first so pending edits are saved; renames go through `editorBridge.renamed` so open notes keep their state.
- Commits use the GitHub noreply address set for this repo (`git config user.email`); never commit with a personal email.
