// Shared drawing kit for the Ledge crocodile logos: palette, tile, hand-cut shapes, specs.
import React from "react";

export const C = {
  tile: "#1e1c24",
  edge: "#2c2935",
  violet: "#9d8cff",
  deep: "#6d5bd0",
  light: "#c9bfff",
  paper: "#f2f2f0",
  cut: "#1e1c24", // cut-outs show the tile colour, like the L-ledge strata
};

export type Pt = [number, number];

/** Deterministic random numbers, so the hand-cut wobble is the same on every render. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Subdivide each edge and nudge points sideways: the "cut with scissors" look. */
export function roughen(points: Pt[], amount: number, seed: number, steps = 5): Pt[] {
  const r = rng(seed);
  const out: Pt[] = [];
  for (let i = 0; i < points.length; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[(i + 1) % points.length];
    const len = Math.hypot(x1 - x0, y1 - y0) || 1;
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      let x = x0 + (x1 - x0) * t;
      let y = y0 + (y1 - y0) * t;
      if (k) {
        const off = (r() * 2 - 1) * amount;
        x += (-(y1 - y0) / len) * off;
        y += ((x1 - x0) / len) * off;
      }
      out.push([x, y]);
    }
  }
  return out;
}

export const d = (pts: Pt[]) => "M" + pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" L") + " Z";

/** Points around an ellipse (for hand-cut bumps and eyes). */
export function ellipse(cx: number, cy: number, rx: number, ry: number, n = 18, from = 0, to = Math.PI * 2): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const a = from + ((to - from) * i) / n;
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return pts;
}

/** Logo mode: draw the mark alone on a transparent background (no tile). */
export const MarkContext = React.createContext(false);

/** The squircle app tile with a soft flat drop shadow (or just the mark, in logo mode). */
export const Tile: React.FC<{ children: React.ReactNode; bg?: string }> = ({ children, bg = C.tile }) =>
  React.useContext(MarkContext) ? (
    <svg width={1024} height={1024} viewBox="120 372 800 390">{children}</svg>
  ) : (
  <svg width={1024} height={1024} viewBox="0 0 1024 1024">
    <defs>
      <clipPath id="tile">
        <rect x={100} y={100} width={824} height={824} rx={186} />
      </clipPath>
    </defs>
    <rect x={100} y={114} width={824} height={824} rx={186} fill="#000" opacity={0.3} />
    <rect x={100} y={100} width={824} height={824} rx={186} fill={bg} />
    <g clipPath="url(#tile)">{children}</g>
    <rect x={103} y={103} width={818} height={818} rx={183} fill="none" stroke={C.edge} strokeWidth={6} />
  </svg>
);

/** One round lens: a cut-out ring with a lighter lens, a pupil and a glint. */
export const Lens: React.FC<{ x: number; y: number; r: number; ring?: number; look?: Pt; frame?: string; glass?: string }> = ({
  x, y, r, ring = 16, look = [0.25, 0.1], frame = C.cut, glass = C.light,
}) => (
  <g>
    <circle cx={x} cy={y} r={r} fill={glass} stroke={frame} strokeWidth={ring} />
    <circle cx={x + look[0] * r} cy={y + look[1] * r} r={r * 0.32} fill={C.cut} />
    <circle cx={x + look[0] * r - r * 0.12} cy={y + look[1] * r - r * 0.12} r={r * 0.09} fill={C.paper} />
    <path
      d={`M${x - r * 0.62},${y - r * 0.08} A${r * 0.66},${r * 0.66} 0 0 1 ${x - r * 0.18},${y - r * 0.6}`}
      stroke={C.paper} strokeWidth={ring * 0.55} strokeLinecap="round" fill="none" opacity={0.9}
    />
  </g>
);

/** A zigzag row of teeth cut out of a jaw line, from (x0,y) to (x1,y). */
export function teeth(x0: number, x1: number, y: number, size: number, down = true): Pt[] {
  const pts: Pt[] = [[x0, y - 6]];
  const n = Math.max(2, Math.round((x1 - x0) / (size * 1.25)));
  const step = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const a = x0 + i * step;
    pts.push([a, y], [a + step / 2, y + (down ? size : -size)], [a + step, y]);
  }
  pts.push([x1, y - 6]);
  return pts;
}
