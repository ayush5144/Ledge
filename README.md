<p align="center"><img src="assets/logo.svg" width="150" alt="Ledge logo: a hand-cut capital L whose foot juts out like a rock ledge, with round specs resting on it"></p>

# Ledge

[![CI](https://github.com/ayush5144/Ledge/actions/workflows/ci.yml/badge.svg)](https://github.com/ayush5144/Ledge/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-purple.svg)](LICENSE)

**An open-source, local-first knowledge base.** Your notes are plain Markdown files in a folder you
own. Ledge adds fast search, `[[wikilinks]]`, backlinks and a graph on top. Think Obsidian's file
model, fully open source, with Notion-style database views on the roadmap.

> **Status:** early development (v0.1). macOS is the main target for now; Windows and Linux builds
> come with the first release. See the [roadmap](CHECKLIST.md) and [plan](docs/PLAN.md).

## Why Ledge

- **Your files, always.** Every note is a `.md` file. Delete Ledge tomorrow and nothing is lost.
  Ledge only adds a `.ledge/` folder for its cache, which can be rebuilt at any time.
- **Works with what you have.** Open any folder, including an existing Obsidian vault.
- **Small and fast.** Built on [Tauri](https://tauri.app) and Rust, not a bundled browser.

## Features

- **Shelves**: open any folder of notes (Ledge's word for a vault); switch between recent shelves
- **Live-preview editor** (CodeMirror 6): Markdown syntax hides when you're not editing that line
- **`[[Wikilinks]]`** with autocomplete and aliases; click to open, or create the note if it's missing
- **Backlinks** and a **local graph** for the current note; a **global graph view** with filters
- **Full-text search** (SQLite FTS5) and a fuzzy **quick switcher**
- **Properties**: YAML frontmatter shown as a clean table
- **Callouts** like Obsidian (`> [!tip] Title`), with colours and icons per type
- **Backlinks** with a filter, plus **unlinked mentions** you can turn into links in one click
- Editing niceties: auto-paired brackets, wrap selection, ⌘B / ⌘I / ⌘K, ⌘Enter to tick tasks, paste a URL onto text to link it
- **File tree** with drag and drop, sorting, keyboard navigation and Finder import
- Picks up edits made outside Ledge (git, sync tools, other editors)
- **Tabs and split panes**: split right or down, drag tabs between panes, layout remembered per shelf
- **Trash** inside each shelf: restore deleted notes and folders; emptied automatically after 30 days (configurable)
- Light and dark themes, adjustable fonts and line width, native macOS menus

## Shortcuts

| Action | Shortcut |
|---|---|
| New note / folder | ⌘N / ⌘⇧N |
| Quick switcher | ⌘O |
| Search all notes | ⌘⇧F |
| Graph view | ⌘G |
| Open shelf | ⌘⇧O |
| Settings | ⌘, |
| New tab / close tab | ⌘T / ⌘W |
| Split right / down | ⌘\\ / ⌘⇧\\ |
| Open link in new tab / split | ⌘-click / ⌘⌥-click |
| Toggle sidebar / right panel | ⌘⌥[ / ⌘⌥] |
| Back / forward | ⌘⌥← / ⌘⌥→ |
| Bold / italic / strikethrough / link | ⌘B / ⌘I / ⌘⇧X / ⌘K |
| Toggle task checkbox | ⌘Enter |
| Move line up / down | ⌥↑ / ⌥↓ |

## Build from source

Requirements: Node 20+, [pnpm](https://pnpm.io), Rust (stable) and the
[Tauri prerequisites](https://tauri.app/start/prerequisites/) for your OS.

```sh
git clone https://github.com/ayush5144/Ledge.git
cd Ledge
pnpm install
pnpm tauri dev          # run the desktop app
pnpm tauri build        # build an installable app
```

For UI work without the desktop shell, `pnpm dev` runs the interface in a browser with an in-memory
copy of `sample-vault/`.

## Project layout

```
src/                React + TypeScript UI
  editor/           CodeMirror setup, live preview, frontmatter, properties
  components/       File tree, editor pane, graph, switcher, settings…
  dev/              Browser mock backend (development only)
src-tauri/src/
  parse.rs          Frontmatter, wikilinks and tags
  index.rs          SQLite index: search, backlinks, graph
  vault.rs          File operations, watcher, Tauri commands
  menu.rs           Native menu bar
sample-vault/       Notes for trying things out
```

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
