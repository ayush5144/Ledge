# Ledge: Plan

> An open-source, local-first knowledge base. Your notes are plain Markdown files
> in a folder you own. Ledge adds fast search, links, a graph and (soon)
> Notion-style database views on top.

## Terms

- **Shelf**: a folder of notes that Ledge opens (Obsidian calls this a "vault"). In the code it is
  still called `vault`, the generic word, to keep identifiers stable.
- **Note**: one `.md` file.

## Principles

1. **Files are the source of truth.** Every note is a `.md` file. Everything else
   (search index, backlinks, graph, views) is a cache that can be deleted and rebuilt.
2. **No lock-in.** Ledge-specific config lives in `<vault>/.ledge/`. Delete it and the
   vault is still a normal folder of Markdown.
3. **Simple first.** Fewer features, all fast and dependable.
4. **Fast.** Opening, switching, searching: everything should feel instant on 10k notes.

## Architecture

```
┌──────────────────────── WebView (React + TypeScript) ────────────────────────┐
│  Sidebar (file tree, search, tags) │ Editor (CodeMirror 6) │ Backlinks panel  │
│  Quick switcher · Command palette  │ Graph view (force-graph, canvas)        │
└───────────────────────────────▲───────────────────────────┬──────────────────┘
                     events      │                 invoke()  │
┌────────────────────────────────┴───────────────────────────▼──────────────────┐
│ Rust core (Tauri 2)                                                           │
│  vault.rs   – read/write/create/rename/delete files, safe path handling       │
│  parse.rs   – frontmatter (YAML), title, [[wikilinks]], #tags, md links       │
│  index.rs   – SQLite (FTS5) index: notes, links, tags, properties             │
│  watcher.rs – notices edits made outside Ledge (git, sync, other editors)     │
└──────────────────────────────────────────────────────────────────────────────┘
                     Disk: <vault>/**/*.md   +   <vault>/.ledge/cache/index.db
```

### Stack

| Layer | Choice |
|---|---|
| App shell | Tauri 2 |
| UI | React 19 + TypeScript + Vite, Zustand for state |
| Editor | CodeMirror 6 with live-preview decorations |
| Graph | `force-graph` (canvas + d3-force) |
| Index | SQLite via `rusqlite` (bundled, FTS5) |
| Parsing | `serde_yaml` for frontmatter, a hand-written link/tag scanner |
| Watching | `notify` + debouncer |
| License | MIT |

### Data model (index)

- `notes(path, title, mtime, frontmatter_json)`
- `notes_fts(path, title, body)`: full-text search
- `links(src, target_raw, target_path)`: target resolved by filename or path
- `tags(path, tag)`
- `properties(path, key, value)` (Phase 4)

### Link resolution

`[[Name]]` resolves to the note whose file stem equals `Name` (case-insensitive).
`[[folder/Name]]` resolves by path. If more than one note matches, prefer the
shortest path. Unresolved links show as "ghost" nodes in the graph and create
the note when clicked.

## Phases

| Phase | Name | Outcome |
|---|---|---|
| 0 | Foundation | Repo, MIT license, scaffold, docs, CI |
| 1 | Core notes (v0.1) | Usable every day: vault, file tree, editor, wikilinks, search, switcher |
| 2 | Graph (v0.1) | Global and local graph view, filters, click to open |
| 3 | Connected notes (v0.2) | Tags pane, daily notes, templates, attachments, command palette, rename updates links |
| 4 | Knowledge database (v0.3) | Property editor, saved views (table/board/list), inline edit writes back to files |
| 5 | Polish and release (v0.4) | Settings, themes, icons, signed builds, auto-update, website |
| 6 | Intelligence (v0.5+) | Local embeddings, semantic search, "ask your vault" |
| 7 | Ecosystem | Plugin API, mobile, sync guidance |

See `CHECKLIST.md` for the task-level breakdown.

## Not in scope (for now)

Real-time collaboration, a hosted sync service, a web version, block-level databases.
