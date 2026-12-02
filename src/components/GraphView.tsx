import { useEffect, useMemo, useState } from "react";
import { api, GraphData } from "../api";
import { useStore } from "../store";
import { GNode, GraphCanvas } from "./GraphCanvas";
import { Icon } from "./Icons";

const SETTINGS_KEY = "ledge:graph-settings-v2";

interface Settings {
  showOrphans: boolean;
  showGhosts: boolean;
  nodeScale: number;
  repel: number;
  linkDistance: number;
}

const DEFAULTS: Settings = { showOrphans: true, showGhosts: true, nodeScale: 1, repel: 220, linkDistance: 60 };

/** Load the vault graph and reload it whenever the vault changes. */
export function useGraphData() {
  const revision = useStore((s) => s.revision);
  const [data, setData] = useState<GraphData>({ nodes: [], links: [] });
  useEffect(() => {
    api.graph().then(setData).catch(() => {});
  }, [revision]);
  return data;
}

export function openGraphNode(node: GNode) {
  const s = useStore.getState();
  if (node.ghost) s.openLink(node.id.replace(/^ghost:/, ""), null);
  else s.openNote(node.id);
}

export function GraphView() {
  const data = useGraphData();
  const activePath = useStore((s) => s.lastNotePath);
  const [query, setQuery] = useState("");
  const [fitKey, setFitKey] = useState(0);
  const [panelOpen, setPanelOpen] = useState(() => localStorage.getItem("ledge:graph-panel") !== "closed");
  useEffect(() => localStorage.setItem("ledge:graph-panel", panelOpen ? "open" : "closed"), [panelOpen]);
  const [settings, setSettings] = useState<Settings>(() => {
    try {
      return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") };
    } catch {
      return DEFAULTS;
    }
  });
  useEffect(() => localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)), [settings]);
  const update = (p: Partial<Settings>) => setSettings((s) => ({ ...s, ...p }));

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let nodes = data.nodes.filter((n) => settings.showGhosts || !n.ghost);
    if (q) nodes = nodes.filter((n) => n.title.toLowerCase().includes(q) || n.id.toLowerCase().includes(q));
    const ids = new Set(nodes.map((n) => n.id));
    const links = data.links.filter((l) => ids.has(l.source) && ids.has(l.target));
    if (!settings.showOrphans) {
      const linked = new Set(links.flatMap((l) => [l.source, l.target]));
      nodes = nodes.filter((n) => linked.has(n.id));
    }
    return { nodes, links };
  }, [data, query, settings.showGhosts, settings.showOrphans]);

  const noteCount = filtered.nodes.filter((n) => !n.ghost).length;

  return (
    <div className="graph-view">
      <GraphCanvas
        data={filtered}
        activeId={activePath}
        onOpen={openGraphNode}
        nodeScale={settings.nodeScale}
        repel={settings.repel}
        linkDistance={settings.linkDistance}
        fitKey={fitKey}
      />
      {!panelOpen && (
        <button className="graph-controls-toggle icon-btn" title="Graph settings" onClick={() => setPanelOpen(true)}>
          <Icon.Sliders />
        </button>
      )}
      {panelOpen && (
      <div className="graph-controls">
        <div className="graph-controls-head">
          <span>Graph settings</span>
          <button className="icon-btn" title="Hide" onClick={() => setPanelOpen(false)}>
            <Icon.Close />
          </button>
        </div>
        <div className="search-box">
          <Icon.Search />
          <input placeholder="Filter notes…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <label className="toggle">
          Orphans
          <input type="checkbox" checked={settings.showOrphans} onChange={(e) => update({ showOrphans: e.target.checked })} />
        </label>
        <label className="toggle">
          Unresolved links
          <input type="checkbox" checked={settings.showGhosts} onChange={(e) => update({ showGhosts: e.target.checked })} />
        </label>
        <label className="slider">
          Node size
          <input type="range" min={0.5} max={2.5} step={0.1} value={settings.nodeScale} onChange={(e) => update({ nodeScale: +e.target.value })} />
        </label>
        <label className="slider">
          Repel force
          <input type="range" min={40} max={700} step={10} value={settings.repel} onChange={(e) => update({ repel: +e.target.value })} />
        </label>
        <label className="slider">
          Link distance
          <input type="range" min={20} max={250} step={5} value={settings.linkDistance} onChange={(e) => update({ linkDistance: +e.target.value })} />
        </label>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span className="graph-stats">
            {noteCount} notes · {filtered.links.length} links
          </span>
          <button className="icon-btn" title="Fit to screen" onClick={() => setFitKey((k) => k + 1)}>
            <Icon.Fit />
          </button>
        </div>
      </div>
      )}
    </div>
  );
}
