# Ledge

An open-source, local-first knowledge base. Your notes are plain Markdown files in a
folder you own; Ledge adds fast search, `[[wikilinks]]`, backlinks and a graph on top.

> Status: early development (v0.1). See [CHECKLIST.md](CHECKLIST.md) and [docs/PLAN.md](docs/PLAN.md).

## Features (so far)

- Open any folder as a **shelf** (Ledge's word for a vault). Ledge only adds a `.ledge/` folder for its cache.
- Live-preview Markdown editor (CodeMirror 6): syntax hides when you're not editing that line
- `[[Wikilinks]]` with autocomplete, aliases `[[Note|text]]`, and click-to-open (creates missing notes)
- Backlinks panel and local graph for the current note
- Global graph view with filters
- Full-text search (SQLite FTS5) and a fuzzy quick switcher
- Picks up edits made outside Ledge (git, sync, other editors)
- Light and dark themes following your system

## Shortcuts

| Action | Shortcut |
|---|---|
| New note / folder | ⌘N / ⌘⇧N |
| Open shelf | ⌘⇧O |
| Settings | ⌘, |
| Quick switcher | ⌘O |
| Search | ⌘⇧F |
| Graph view | ⌘G |
| Toggle left / right panel | ⌘\ / ⌘⇧\ |
| Back / forward | ⌘⌥← / ⌘⌥→ |

## Development

Requirements: Node 20+, pnpm, Rust (stable), and the [Tauri prerequisites](https://tauri.app/start/prerequisites/).

```sh
pnpm install
pnpm tauri dev          # run the desktop app
pnpm dev                # UI only, in a browser, with an in-memory mock of sample-vault/
cd src-tauri && cargo test
```

### Layout

```
src/                React UI
  editor/           CodeMirror setup, live preview, frontmatter
  components/       Sidebar, editor pane, graph, switcher…
  dev/              Browser mock backend (dev only)
src-tauri/src/
  parse.rs          Frontmatter, wikilinks, tags
  index.rs          SQLite index: search, backlinks, graph
  vault.rs          File operations, watcher, Tauri commands
sample-vault/       Notes for trying things out
```

## License

MIT
