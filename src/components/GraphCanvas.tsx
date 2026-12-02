import { forceCollide, forceX, forceY } from "d3-force";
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
  /** Local graph: labels never fade out and the current note is filled with the accent. */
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

/**
 * Zoom so every node fits, within sensible limits. force-graph's own zoomToFit zooms in without
 * limit on a single node (a lone note filled the whole local graph with one giant dot).
 */
function fitTo(g: ForceGraph<GNode, GLink>, nodes: GNode[], padding = 70) {
  const placed = nodes.filter((n) => Number.isFinite(n.x) && Number.isFinite(n.y));
  if (!placed.length) return;
  const xs = placed.map((n) => n.x!);
  const ys = placed.map((n) => n.y!);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // Leave room for labels around the outermost nodes.
  const w = x1 - x0 + 60;
  const h = y1 - y0 + 60;
  const k = Math.min((g.width() - padding * 2) / w, (g.height() - padding * 2) / h);
  g.centerAt((x0 + x1) / 2, (y0 + y1) / 2, 400);
  g.zoom(Math.max(0.2, Math.min(2.5, k)), 400);
}

/** Last known node positions, shared by all graphs, so nodes don't re-scatter when a graph remounts or refilters. */
const positions = new Map<string, { x: number; y: number }>();

export function GraphCanvas({
  data,
  activeId,
  onOpen,
  alwaysLabels = false,
  nodeScale = 1,
  repel = 220,
  linkDistance = 60,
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
      .linkWidth((l) => (isHighlighted(l) ? 1.4 : 0.7))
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
          fitTo(g, nodes);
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

  // Highlights follow the hovered node only (like Obsidian); nothing is highlighted at rest.
  function isHighlighted(l: GLink) {
    const h = hover.current.id;
    return !!h && (idOf(l.source) === h || idOf(l.target) === h);
  }

  /** Node radius in graph units: small, growing gently with the number of links. */
  function radius(n: GNode) {
    return (4.5 + Math.sqrt(n.degree) * 0.8) * props.current.nodeScale;
  }

  function drawNode(n: GNode, ctx: CanvasRenderingContext2D, scale: number) {
    const c = colors.current;
    const { id: hoverId, neighbours } = hover.current;
    const local = props.current.alwaysLabels;
    const isHover = n.id === hoverId;
    const related = hoverId !== null && (isHover || neighbours.has(n.id));
    const dimmed = hoverId !== null && !related;
    const isCurrent = local && n.id === props.current.activeId;
    const r = radius(n);

    ctx.globalAlpha = dimmed ? 0.25 : 1;
    ctx.beginPath();
    ctx.arc(n.x!, n.y!, r, 0, 2 * Math.PI);
    ctx.fillStyle = isHover || isCurrent ? c.active : n.ghost ? c.ghost : c.node;
    ctx.fill();

    // Labels live in graph space, so they grow and shrink with the zoom, and fade out when tiny.
    // Text about 1.6x the dot size, as in Obsidian; fades out below ~8px on screen.
    const base = 7.5;
    const onScreen = base * scale;
    let alpha = Math.min(1, Math.max(0, (onScreen - 8) / 4));
    let size = base;
    if (local) {
      size = Math.max(base, 10.5 / scale);
      alpha = 1;
    }
    if (related) alpha = 1;
    if (alpha > 0.02) {
      ctx.font = `${isHover ? 600 : 400} ${related && !local ? Math.max(size, 11 / scale) : size}px ${c.font}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillStyle = c.label;
      ctx.globalAlpha = alpha * (dimmed ? 0.2 : n.ghost ? 0.55 : 0.9);
      ctx.fillText(n.title, n.x!, n.y! + r + 3);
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
    (g.d3Force("charge") as any)?.strength(-repel).distanceMax(700);
    (g.d3Force("link") as any)?.distance(linkDistance);
    // A gentle pull to the middle keeps unlinked notes floating nearby (Obsidian's centre force).
    g.d3Force("x", forceX(0).strength(0.07) as any);
    g.d3Force("y", forceY(0).strength(0.07) as any);
    // Keep room around each node for its label, so names don't run into each other.
    g.d3Force("collide", forceCollide(26) as any);
    g.d3ReheatSimulation();
  }, [repel, linkDistance]);

  useEffect(() => {
    needsFit.current = true;
    graphRef.current?.d3ReheatSimulation();
  }, [fitKey]);

  return <div ref={hostRef} className="graph-canvas" />;
}
