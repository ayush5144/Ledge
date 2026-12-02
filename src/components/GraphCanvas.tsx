import ForceGraph from "force-graph";
import { useEffect, useRef } from "react";
import { GraphData, GraphNode } from "../api";

export interface GNode extends GraphNode {
  x?: number;
  y?: number;
  vx?: number;
  vy?: number;
}
interface GLink {
  source: string | GNode;
  target: string | GNode;
}

interface Props {
  data: GraphData;
  activeId?: string | null;
  onOpen: (node: GNode) => void;
  /** Always show labels (local graph) instead of only when zoomed in. */
  alwaysLabels?: boolean;
  nodeScale?: number;
  repel?: number;
  linkDistance?: number;
  /** Changing this re-fits the view. */
  fitKey?: string | number;
}

function readColors() {
  const cs = getComputedStyle(document.documentElement);
  const v = (n: string) => cs.getPropertyValue(n).trim();
  return {
    node: v("--graph-node"),
    active: v("--graph-node-active"),
    ghost: v("--graph-ghost"),
    link: v("--graph-link"),
    label: v("--graph-label"),
    bg: v("--bg"),
    font: v("--font-ui"),
  };
}

const idOf = (end: string | GNode) => (typeof end === "string" ? end : end.id);

/** Last known node positions, shared by all graphs, so nodes don't re-scatter when a graph remounts or refilters. */
const positions = new Map<string, { x: number; y: number }>();

export function GraphCanvas({
  data,
  activeId,
  onOpen,
  alwaysLabels = false,
  nodeScale = 1,
  repel = 120,
  linkDistance = 50,
  fitKey,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const graphRef = useRef<ForceGraph<GNode, GLink> | null>(null);
  const hover = useRef<{ id: string | null; neighbours: Set<string> }>({ id: null, neighbours: new Set() });
  const adjacency = useRef(new Map<string, Set<string>>());
  const colors = useRef(readColors());
  const props = useRef({ activeId, onOpen, alwaysLabels, nodeScale });
  props.current = { activeId, onOpen, alwaysLabels, nodeScale };
  const needsFit = useRef(true);

  // Create the graph once.
  useEffect(() => {
    const host = hostRef.current!;
    const g = new ForceGraph<GNode, GLink>(host)
      .backgroundColor("rgba(0,0,0,0)")
      .nodeId("id")
      .nodeRelSize(1)
      .autoPauseRedraw(false)
      .cooldownTicks(200)
      .linkWidth((l) => (isHighlighted(l) ? 1.6 : 1))
      .linkColor((l) => (isHighlighted(l) ? colors.current.active : colors.current.link))
      .nodeCanvasObject((node, ctx, scale) => drawNode(node, ctx, scale))
      .nodePointerAreaPaint((node, color, ctx) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(node.x!, node.y!, radius(node) + 3, 0, 2 * Math.PI);
        ctx.fill();
      })
      .onNodeHover((node) => {
        host.style.cursor = node ? "pointer" : "";
        hover.current = { id: node?.id ?? null, neighbours: node ? adjacency.current.get(node.id) ?? new Set() : new Set() };
      })
      .onNodeClick((node) => props.current.onOpen(node))
      .onEngineStop(() => {
        const nodes = g.graphData().nodes;
        for (const n of nodes) if (n.x !== undefined && n.y !== undefined) positions.set(n.id, { x: n.x, y: n.y });
        // Fitting an empty graph breaks the zoom (it never draws again), so wait for nodes.
        if (needsFit.current && nodes.length) {
          needsFit.current = false;
          g.zoomToFit(400, 60);
        }
      });
    graphRef.current = g;
    if (import.meta.env.DEV) ((window as any).__ledgeGraphs ??= new Set()).add(g);

    const ro = new ResizeObserver(() => {
      g.width(host.clientWidth).height(host.clientHeight);
    });
    ro.observe(host);

    const onTheme = () => (colors.current = readColors());
    window.addEventListener("ledge-theme", onTheme);

    return () => {
      ro.disconnect();
      window.removeEventListener("ledge-theme", onTheme);
      g.pauseAnimation();
      if (import.meta.env.DEV) (window as any).__ledgeGraphs?.delete(g);
      g._destructor();
      graphRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function isHighlighted(l: GLink) {
    const h = hover.current.id ?? props.current.activeId;
    return !!h && (idOf(l.source) === h || idOf(l.target) === h);
  }

  function radius(n: GNode) {
    return (3 + Math.sqrt(n.degree) * 1.4) * props.current.nodeScale;
  }

  function drawNode(n: GNode, ctx: CanvasRenderingContext2D, scale: number) {
    const c = colors.current;
    const { id: hoverId, neighbours } = hover.current;
    const active = props.current.activeId;
    const focus = hoverId ?? null;
    const dimmed = focus !== null && n.id !== focus && !neighbours.has(n.id);
    const r = radius(n);

    ctx.globalAlpha = dimmed ? 0.2 : 1;
    ctx.beginPath();
    ctx.arc(n.x!, n.y!, r, 0, 2 * Math.PI);
    ctx.fillStyle = n.id === active || n.id === focus ? c.active : n.ghost ? c.ghost : c.node;
    ctx.fill();
    if (n.id === active) {
      ctx.lineWidth = 2 / scale;
      ctx.strokeStyle = c.active;
      ctx.beginPath();
      ctx.arc(n.x!, n.y!, r + 3 / scale + 1, 0, 2 * Math.PI);
      ctx.stroke();
    }

    const showLabel =
      props.current.alwaysLabels || scale > 1.4 || n.id === focus || n.id === active || (focus !== null && neighbours.has(n.id));
    if (showLabel) {
      const size = Math.max(11 / scale, 2);
      ctx.font = `${n.id === focus ? 600 : 400} ${size}px ${c.font}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillStyle = c.label;
      ctx.globalAlpha = dimmed ? 0.15 : n.ghost ? 0.6 : 0.9;
      ctx.fillText(n.title, n.x!, n.y! + r + 3 / scale);
    }
    ctx.globalAlpha = 1;
  }

  // Update data, keeping positions of nodes that already exist so the layout does not jump.
  useEffect(() => {
    const g = graphRef.current;
    if (!g) return;
    const old = new Map(g.graphData().nodes.map((n) => [n.id, n]));
    const nodes: GNode[] = data.nodes.map((n) => {
      const prev = old.get(n.id);
      if (prev) return Object.assign(prev, n);
      const known = positions.get(n.id);
      return known ? { ...n, x: known.x, y: known.y } : { ...n };
    });
    if (!old.size && nodes.length) needsFit.current = true;
    const links: GLink[] = data.links.map((l) => ({ source: l.source, target: l.target }));
    const adj = new Map<string, Set<string>>();
    for (const l of data.links) {
      if (!adj.has(l.source)) adj.set(l.source, new Set());
      if (!adj.has(l.target)) adj.set(l.target, new Set());
      adj.get(l.source)!.add(l.target);
      adj.get(l.target)!.add(l.source);
    }
    adjacency.current = adj;
    g.graphData({ nodes, links });
  }, [data]);

  useEffect(() => {
    const g = graphRef.current;
    if (!g) return;
    (g.d3Force("charge") as any)?.strength(-repel);
    (g.d3Force("link") as any)?.distance(linkDistance);
    g.d3ReheatSimulation();
  }, [repel, linkDistance]);

  useEffect(() => {
    needsFit.current = true;
    graphRef.current?.d3ReheatSimulation();
  }, [fitKey]);

  return <div ref={hostRef} className="graph-canvas" />;
}
