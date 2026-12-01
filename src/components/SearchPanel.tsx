import { useEffect, useRef, useState } from "react";
import { api, SearchHit } from "../api";
import { useStore } from "../store";
import { Icon } from "./Icons";

/** Render a snippet whose matches are wrapped in \u0002 ... \u0003. */
export function Snippet({ text }: { text: string }) {
  const parts = text.split(/(\u0002[^\u0003]*\u0003)/);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith("\u0002") ? <mark key={i}>{p.slice(1, -1)}</mark> : <span key={i}>{p}</span>,
      )}
    </>
  );
}

export function SearchPanel() {
  const query = useStore((s) => s.searchQuery);
  const revision = useStore((s) => s.revision);
  const [hits, setHits] = useState<SearchHit[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  useEffect(() => {
    let stale = false;
    const t = setTimeout(() => {
      api.search(query).then((h) => !stale && setHits(h)).catch(() => !stale && setHits([]));
    }, 120);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [query, revision]);

  return (
    <>
      <div className="search-box">
        <Icon.Search />
        <input
          ref={inputRef}
          id="search-input"
          placeholder="Search notes…"
          value={query}
          onChange={(e) => useStore.getState().set({ searchQuery: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === "Enter" && hits[0]) useStore.getState().openNote(hits[0].path);
          }}
        />
      </div>
      {query.trim() && hits.length === 0 && <div className="panel-note">No matches.</div>}
      {hits.map((h) => (
        <div
          key={h.path}
          className="search-hit"
          onClick={(e) => useStore.getState().openNote(h.path, e.metaKey || e.ctrlKey ? "tab" : "current")}
        >
          <div className="title">{h.title}</div>
          {h.snippet && (
            <div className="snippet">
              <Snippet text={h.snippet} />
            </div>
          )}
        </div>
      ))}
    </>
  );
}
