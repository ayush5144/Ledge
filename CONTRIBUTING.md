# Contributing to Ledge

Thanks for helping. Ledge is early, so the most useful contributions right now are bug reports,
small fixes and feedback on the [roadmap](CHECKLIST.md).

## Ground rules

1. **Files are the source of truth.** Never store note content anywhere except the user's `.md`
   files. Anything else (indexes, caches) must be rebuildable from those files.
2. **Don't rewrite people's Markdown.** Ledge should only change a file when the user edits it.
3. **Keep it simple.** Prefer a smaller feature that works everywhere over a big one with edge cases.

## Development

```sh
pnpm install
pnpm tauri dev                 # desktop app with hot reload
pnpm dev                       # UI only, in a browser, with a mock backend
pnpm build                     # typecheck + production build of the UI
pnpm test                      # frontend unit tests (Vitest)
cd src-tauri && cargo test     # Rust unit tests
```

### Checking the real app

Browser mode (`pnpm dev`) is quick, but WebKit in the desktop app behaves differently. For UI changes,
run the native self-tests: start the app with `LEDGE_DEV_DIR=/tmp/ledge-dev pnpm tauri dev`, then
`scripts/selftest/run.sh`. See `docs/architecture.md` (Dev self-test bridge).

## Pull requests

- Keep each PR focused on one change, and describe what it does and how you tested it.
- Run `pnpm build`, `pnpm test` and `cargo test` before opening it; CI runs them all.
- Include a screenshot or short clip for UI changes.

## Reporting bugs

Open an issue with your OS, what you did, what you expected, and what happened. If it involves a
specific note, a minimal Markdown snippet that reproduces it helps a lot.
