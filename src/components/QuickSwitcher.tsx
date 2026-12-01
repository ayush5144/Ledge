import { useEffect, useMemo, useRef, useState } from "react";
import { NoteMeta } from "../api";
import { OpenTarget, useStore } from "../store";

/** Fuzzy score: every query character must appear in order. Higher is better; -1 = no match. */
export function fuzzyScore(query: string, text: string): number {
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  if (!q) return 0;
  const direct = t.indexOf(q);
  if (direct >= 0) return 1000 - direct * 2 - t.length * 0.1 + (direct === 0 ? 200 : 0);
  let score = 0;
  let ti = 0;
  let streak = 0;
  for (const ch of q) {
    const found = t.indexOf(ch, ti);
    if (found < 0) return -1;
    streak = found === ti ? streak + 1 : 0;
    score += 10 + streak * 5 - (found - ti);
    ti = found + 1;
  }
  return score;
}

export function QuickSwitcher() {
  const notes = useStore((s) => s.notes);
  const recentPaths = useStore((s) => s.recent);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const close = () => useStore.getState().set({ switcherOpen: false });

  const results = useMemo(() => {
    const q = query.trim();
    if (!q) {
      // Recently opened first, then everything else by modification time.
      const rank = new Map(recentPaths.map((p, i) => [p, i]));
      return [...notes]
        .sort((a, b) => (rank.get(a.path) ?? 1e9) - (rank.get(b.path) ?? 1e9) || b.mtime - a.mtime)
        .slice(0, 50);
    }
    return notes
      .map((n) => {
        const t = fuzzyScore(q, n.title);
        return { n, s: Math.max(t < 0 ? -1 : t + 50, fuzzyScore(q, n.path)) };
      })
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 50)
      .map((x) => x.n);
  }, [query, notes, recentPaths]);

  const exact = results.some((n) => n.title.toLowerCase() === query.trim().toLowerCase());
  const canCreate = query.trim() !== "" && !exact;
  const total = results.length + (canCreate ? 1 : 0);

  useEffect(() => setSelected(0), [query]);
  useEffect(() => {
    listRef.current?.querySelector(".selected")?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  const choose = (i: number, where: OpenTarget = "current") => {
    close();
    if (i < results.length) useStore.getState().openNote(results[i].path, where);
    else if (canCreate) useStore.getState().openLink(query.trim(), null, where);
  };

  const folder = (n: NoteMeta) => (n.path.includes("/") ? n.path.slice(0, n.path.lastIndexOf("/")) : "");

  return (
    <div className="overlay" onMouseDown={close}>
      <div className="switcher" onMouseDown={(e) => e.stopPropagation()}>
        <input
          autoFocus
          placeholder="Find or create a note…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setSelected((s) => Math.min(s + 1, total - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setSelected((s) => Math.max(s - 1, 0));
            } else if (e.key === "Enter") {
              e.preventDefault();
              const where: OpenTarget = e.metaKey && e.altKey ? "right" : e.metaKey || e.ctrlKey ? "tab" : "current";
              if (total) choose(selected, where);
            } else if (e.key === "Escape") close();
          }}
        />
        <div className="switcher-list" ref={listRef}>
          {results.map((n, i) => (
            <div
              key={n.path}
              className={"switcher-item" + (i === selected ? " selected" : "")}
              onMouseMove={() => setSelected(i)}
              onClick={(e) => choose(i, e.metaKey ? "tab" : "current")}
            >
              <span className="title">{n.title}</span>
              <span className="folder">{folder(n)}</span>
            </div>
          ))}
          {canCreate && (
            <div
              className={"switcher-item" + (selected === results.length ? " selected" : "")}
              onMouseMove={() => setSelected(results.length)}
              onClick={() => choose(results.length)}
            >
              <span className="title">Create “{query.trim()}”</span>
            </div>
          )}
          {total === 0 && <div className="panel-note">No notes yet.</div>}
        </div>
        <div className="switcher-footer">
          <span><kbd>↑↓</kbd> navigate</span>
          <span><kbd>↵</kbd> open</span>
          <span><kbd>⌘↵</kbd> new tab</span>
          <span><kbd>⌘⌥↵</kbd> split right</span>
          <span><kbd>esc</kbd> close</span>
        </div>
      </div>
    </div>
  );
}
