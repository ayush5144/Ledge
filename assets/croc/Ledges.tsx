// What a ledge is: a narrow, flat shelf sticking out from a vertical wall, with spectacles on it.
// Same style as the croc: hand-cut edges, flat violets, details cut out.
import React from "react";
import { C, d, ellipse, Pt, roughen, Tile } from "./kit";

/** The wall on the left and the narrow shelf jutting out of it (top face + front edge). */
const WallAndLedge: React.FC<{ y: number; reach: number; wallTop?: number; seed?: number }> = ({ y, reach, wallTop = 170, seed = 1 }) => {
  const W0 = 196, W1 = 286; // the wall: narrower, so the ledge leads
  const wall = roughen([[W0, wallTop], [W1, wallTop - 6], [W1 + 4, 930], [W0 - 4, 930]], 5, seed, 6);
  const top = roughen([[W1, y - 28], [reach, y - 22], [reach + 8, y], [W1, y + 2]], 3, seed + 1, 5);
  const front = roughen([[W1, y], [reach + 8, y], [reach + 2, y + 44], [W1, y + 56]], 3, seed + 2, 5);
  // strata cut into the wall
  const strata = [wallTop + 140, wallTop + 330, y + 170].map((sy, i) =>
    roughen([[W0 + 14, sy], [W1 - 10, sy - 5], [W1 - 9, sy + 7], [W0 + 15, sy + 11]], 2.5, seed + 10 + i, 4),
  );
  return (
    <g>
      <path d={d(wall)} fill={C.deep} />
      {strata.map((p, i) => <path key={i} d={d(p)} fill={C.tile} />)}
      <path d={d(top)} fill={C.light} />
      <path d={d(front)} fill={C.violet} />
      {/* a flat shadow under the shelf, on the wall */}
      <path d={d(roughen([[W1 + 4, y + 56], [W1 + 90, y + 52], [W1 + 4, y + 130]], 2, seed + 3, 3))} fill="#000" opacity={0.22} />
    </g>
  );
};

/** Round specs seen from the front: light frames, see-through lenses with a glint. */
const Specs: React.FC<{ x: number; y: number; r?: number; rot?: number; arm?: "up" | "none" | "down" }> = ({ x, y, r = 58, rot = 0, arm = "up" }) => {
  const gap = r * 0.5;
  const lx = x - gap / 2 - r;
  const rx = x + gap / 2 + r;
  const frame = { fill: "none", stroke: C.light, strokeWidth: r * 0.3, strokeLinecap: "round" as const };
  return (
    <g transform={`rotate(${rot} ${x} ${y})`}>
      {[lx, rx].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy={y} r={r} fill={C.tile} fillOpacity={0.6} {...frame} />
          <path d={`M${cx - r * 0.5},${y - r * 0.02} A${r * 0.55},${r * 0.55} 0 0 1 ${cx - r * 0.06},${y - r * 0.5}`} stroke={C.paper} strokeWidth={r * 0.16} strokeLinecap="round" fill="none" />
        </g>
      ))}
      <path d={`M${lx + r * 0.9},${y - r * 0.3} Q${x},${y - r * 0.95} ${rx - r * 0.9},${y - r * 0.3}`} {...frame} strokeWidth={r * 0.22} />
      {arm === "up" && <path d={`M${rx + r * 0.95},${y - r * 0.35} L${rx + r * 1.85},${y - r * 1.0}`} {...frame} strokeWidth={r * 0.22} />}
      {arm === "down" && <path d={`M${lx - r * 0.95},${y - r * 0.35} L${lx - r * 1.7},${y + r * 0.4}`} {...frame} strokeWidth={r * 0.22} />}
    </g>
  );
};

/* 1. Reading glasses left on the ledge. */
export const LedgeSpecs: React.FC = () => (
  <Tile>
    <WallAndLedge y={620} reach={800} seed={3} />
    {/* flat shadow of the specs on the shelf */}
    <Specs x={560} y={528} r={72} rot={-3} />
  </Tile>
);

/* 2. Hanging on: the specs dangle off the edge by one arm. */
export const LedgeHanging: React.FC = () => {
  const edgeX = 812;
  return (
    <Tile>
      <WallAndLedge y={440} reach={edgeX} seed={5} />
      {/* the arm hooked over the edge of the shelf */}
      <path d={`M${edgeX - 46},${414} Q${edgeX + 2},${404} ${edgeX + 10},${430} L${edgeX - 6},${574}`} fill="none" stroke={C.light} strokeWidth={14} strokeLinecap="round" strokeLinejoin="round" />
      <Specs x={edgeX - 130} y={636} r={62} rot={-24} arm="none" />
      {/* a tiny motion mark: they're swinging */}
      <path d="M560,700 q-18,14 -8,34" stroke={C.light} strokeWidth={8} fill="none" strokeLinecap="round" opacity={0.6} />
      <path d="M530,688 q-22,18 -10,44" stroke={C.light} strokeWidth={8} fill="none" strokeLinecap="round" opacity={0.35} />
    </Tile>
  );
};

/* 3. Knowledge shelf: notebooks on the ledge, specs perched on the tallest. */
export const LedgeBooks: React.FC = () => {
  const y = 660;
  const book = (x: number, w: number, h: number, fill: string, seed: number, rot = 0) => (
    <g transform={`rotate(${rot} ${x} ${y - 24})`}>
      <path d={d(roughen([[x, y - 24 - h], [x + w, y - 24 - h], [x + w, y - 24], [x, y - 24]], 3, seed, 4))} fill={fill} />
      {/* label band and page lines, cut out */}
      <path d={d(roughen([[x + 10, y - 24 - h + 40], [x + w - 10, y - 24 - h + 40], [x + w - 10, y - 24 - h + 54], [x + 10, y - 24 - h + 54]], 1.5, seed + 1, 3))} fill={C.tile} opacity={0.7} />
      <path d={d(roughen([[x + 10, y - 70], [x + w - 10, y - 70], [x + w - 10, y - 62], [x + 10, y - 62]], 1.5, seed + 2, 3))} fill={C.tile} opacity={0.5} />
    </g>
  );
  return (
    <Tile>
      <WallAndLedge y={y} reach={812} seed={9} />
      {book(352, 96, 270, C.violet, 21)}
      {book(458, 112, 330, C.light, 22)}
      {book(580, 92, 250, C.violet, 23)}
      {book(686, 90, 230, C.light, 24, 16)}
      <Specs x={514} y={y - 24 - 330 - 36} r={44} rot={-6} />
    </Tile>
  );
};

/* 4. The croc lying along the ledge, wearing its specs, tail draped down the wall. */
export const LedgeCroc: React.FC = () => {
  const y = 610; // shelf top
  const s0 = y - 26; // where the belly rests
  const body: Pt[] = roughen(
    [
      // tail: hangs down in front of the wall, thick at the shelf, thin at the tip
      [300, s0 + 30], [322, s0 + 120], [316, s0 + 220], [296, s0 + 290], [282, s0 + 300], [290, s0 + 210], [292, s0 + 110], [286, s0 + 40],
      // back with ridges, rising to the head
      [300, s0 - 40], [360, s0 - 70], [400, s0 - 60], [440, s0 - 84], [480, s0 - 70], [520, s0 - 92], [560, s0 - 78],
      // the eye bump
      ...ellipse(626, s0 - 104, 60, 62, 8, Math.PI, Math.PI * 2),
      // long snout to the end of the shelf, nostril bump
      [700, s0 - 70], [820, s0 - 60], ...ellipse(846, s0 - 62, 20, 18, 4, Math.PI, Math.PI * 2), [878, s0 - 42],
      [880, s0 - 8], [860, s0], [300, s0 + 4],
    ],
    4, 41, 3,
  );
  return (
    <Tile>
      <WallAndLedge y={y} reach={892} seed={7} />
      <path d={d(body)} fill={C.violet} />
      {/* mouth line with teeth */}
      <path d={`M690,${s0 - 30} L872,${s0 - 30}`} stroke={C.tile} strokeWidth={9} strokeLinecap="round" />
      {[714, 752, 790, 828].map((x) => <path key={x} d={`M${x},${s0 - 30} l12,16 l12,-16`} fill={C.tile} />)}
      {/* front and back legs tucked in, ridges on the back */}
      <path d={`M420,${s0} q12,-28 40,-28`} stroke={C.tile} strokeWidth={9} fill="none" strokeLinecap="round" />
      <path d={`M600,${s0} q12,-28 40,-28`} stroke={C.tile} strokeWidth={9} fill="none" strokeLinecap="round" />
      <ellipse cx={850} cy={s0 - 70} rx={7} ry={5} fill={C.tile} />
      {/* specs: back lens peeking, bridge, front lens with a pupil looking down the snout, arm back */}
      <circle cx={560} cy={s0 - 98} r={26} fill={C.paper} stroke={C.tile} strokeWidth={11} />
      <path d={`M584,${s0 - 108} Q596,${s0 - 122} 600,${s0 - 108}`} stroke={C.tile} strokeWidth={10} fill="none" strokeLinecap="round" />
      <circle cx={630} cy={s0 - 98} r={38} fill={C.paper} stroke={C.tile} strokeWidth={13} />
      <circle cx={644} cy={s0 - 94} r={13} fill={C.tile} />
      <circle cx={640} cy={s0 - 99} r={4} fill={C.paper} />
      <path d={`M536,${s0 - 102} L476,${s0 - 122}`} stroke={C.tile} strokeWidth={10} strokeLinecap="round" />
    </Tile>
  );
};
