import { useEffect, useMemo, useState } from "react";
import { api, Backlink, GraphData } from "../api";
import { useStore } from "../store";
import { GraphCanvas } from "./GraphCanvas";
import { openGraphNode, useGraphData } from "./GraphView";

/** Nodes within `depth` links of `center`, in either direction. */
function neighbourhood(data: GraphData, center: string, depth: number): GraphData {
  const adj = new Map<string, string[]>();
  for (const l of data.links) {
    (adj.get(l.source) ?? adj.set(l.source, []).get(l.source)!).push(l.target);
    (adj.get(l.target) ?? adj.set(l.target, []).get(l.target)!).push(l.source);
  }
  const keep = new Set([center]);
  let frontier = [center];
  for (let d = 0; d < depth; d++) {
    const next: string[] = [];
    for (const id of frontier)
      for (const n of adj.get(id) ?? [])
        if (!keep.has(n)) {
          keep.add(n);
          next.push(n);
        }
    frontier = next;
  }
  return {
    nodes: data.nodes.filter((n) => keep.has(n.id)),
    links: data.links.filter((l) => keep.has(l.source) && keep.has(l.target)),
  };
}

export function RightPanel() {
  const activePath = useStore((s) => s.activePath);
  const revision = useStore((s) => s.revision);
  const graph = useGraphData();
  const [depth, setDepth] = useState(() => Number(localStorage.getItem("ledge:local-depth") ?? 1));
  const [backlinks, setBacklinks] = useState<Backlink[]>([]);

  useEffect(() => localStorage.setItem("ledge:local-depth", String(depth)), [depth]);

  useEffect(() => {
    if (!activePath) return setBacklinks([]);
    api.backlinks(activePath).then(setBacklinks).catch(() => setBacklinks([]));
  }, [activePath, revision]);

  const local = useMemo(
    () => (activePath ? neighbourhood(graph, activePath, depth) : { nodes: [], links: [] }),
    [graph, activePath, depth],
  );

  return (
    <>
      <div className="panel-section">
        <div className="panel-heading">
          Local graph
          <div className="depth-picker">
            {[1, 2, 3].map((d) => (
              <button key={d} className={d === depth ? "on" : ""} onClick={() => setDepth(d)} title={`Depth ${d}`}>
                {d}
              </button>
            ))}
          </div>
        </div>
        <div className="local-graph">
          {activePath && (
            <GraphCanvas
              data={local}
              activeId={activePath}
              onOpen={openGraphNode}
              alwaysLabels
              repel={180}
              linkDistance={40}
              fitKey={`${activePath}:${depth}`}
            />
          )}
        </div>
      </div>
      <div className="panel-section" style={{ flex: 1, overflow: "auto" }}>
        <div className="panel-heading">
          Backlinks <span>{backlinks.length || ""}</span>
        </div>
        {activePath && backlinks.length === 0 && <div className="panel-note">No notes link here yet.</div>}
        {backlinks.map((b) => (
          <div key={b.path} className="backlink" onClick={() => useStore.getState().openNote(b.path)}>
            <div className="title">{b.title}</div>
            {b.contexts.slice(0, 3).map((c, i) => (
              <div key={i} className="ctx">
                <LinkedText text={c} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}

/** Show [[Target|alias]] as styled link text instead of raw syntax. */
function LinkedText({ text }: { text: string }) {
  const parts = text.split(/(!?\[\[[^\]]+\]\])/);
  return (
    <>
      {parts.map((p, i) => {
        const m = /^!?\[\[([^\]|]+)(?:\|([^\]]+))?\]\]$/.exec(p);
        return m ? (
          <span key={i} className="ctx-link">
            {m[2] ?? m[1].split(/[#^]/)[0]}
          </span>
        ) : (
          <span key={i}>{p.replace(/^#+\s|^[-*+]\s(\[.\]\s)?|^>\s?/, "")}</span>
        );
      })}
    </>
  );
}
