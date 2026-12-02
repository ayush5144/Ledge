// "Ledge" wordmarks with spectacles built in. Drawn as monoline letters so the glasses can be
// part of the letterforms (the bowls of d and g are the lenses).
import React from "react";
import { C, d, ellipse, roughen } from "./kit";

const W = 1400;
const H = 560;
const STROKE = 38;

// Geometry shared by the monoline letters.
const BASE = 360; // baseline
const R = 78; // bowl radius
const CY = BASE - R; // bowl centre
const ASC = 110; // top of L, d

const Frame: React.FC<{ children: React.ReactNode; bg?: string; filter?: boolean }> = ({ children, bg = C.tile, filter }) => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
    <defs>
      {/* hand-cut edges: a gentle wobble on every stroke */}
      <filter id="cut" x="-5%" y="-5%" width="110%" height="110%">
        <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves={2} seed={7} result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale={9} />
      </filter>
    </defs>
    <rect width={W} height={H} fill={bg} />
    <g filter={filter ? "url(#cut)" : undefined}>{children}</g>
  </svg>
);

const line = { fill: "none", stroke: C.violet, strokeWidth: STROKE, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

const L: React.FC<{ x: number; foot?: number; rot?: number }> = ({ x, foot = 120, rot = 0 }) => (
  <path d={`M${x},${ASC} L${x},${BASE} L${x + foot},${BASE}`} {...line} transform={`rotate(${rot} ${x} ${BASE})`} />
);

const E: React.FC<{ cx: number; rot?: number }> = ({ cx, rot = 0 }) => (
  <path
    d={`M${cx - R},${CY} H${cx + R} A${R},${R} 0 1,0 ${cx + R * 0.77},${CY + R * 0.64}`}
    {...line}
    transform={`rotate(${rot} ${cx} ${CY})`}
  />
);

/** A lens: the bowl of d or g drawn as a ring with tinted glass and a glint. */
const Lens: React.FC<{ cx: number }> = ({ cx }) => (
  <g>
    <circle cx={cx} cy={CY} r={R} fill={C.light} stroke={C.violet} strokeWidth={STROKE} />
    <path d={`M${cx - R * 0.55},${CY + R * 0.05} A${R * 0.58},${R * 0.58} 0 0 1 ${cx - R * 0.05},${CY - R * 0.55}`} stroke={C.paper} strokeWidth={11} strokeLinecap="round" fill="none" />
    <circle cx={cx + R * 0.36} cy={CY + R * 0.34} r={7} fill={C.paper} opacity={0.8} />
  </g>
);

/** d + g whose bowls are a pair of glasses: the d stem is the nose piece, the g tail a temple arm. */
const DGSpecs: React.FC<{ dx: number }> = ({ dx }) => {
  const stemD = dx + R;
  const gx = stemD + STROKE / 2 + 34 + STROKE / 2 + R; // g bowl just right of the d stem, room for the bridge
  return (
    <g>
      <path d={`M${stemD},${ASC} L${stemD},${BASE}`} {...line} />
      <path d={`M${gx + R},${CY - R} L${gx + R},${BASE + 44} Q${gx + R},${BASE + 112} ${gx},${BASE + 112}`} {...line} />
      <Lens cx={dx} />
      <Lens cx={gx} />
      {/* the bridge: a small arch from the d stem over to the g lens */}
      <path d={`M${stemD + 10},${CY - 40} Q${(stemD + gx - R) / 2 + 6},${CY - 92} ${gx - R + 4},${CY - 44}`} {...line} strokeWidth={22} />
    </g>
  );
};

// Letter positions (centres), spaced from each letter's outer edges.
const SB = 44; // space between letters
const xL = 190;
const xE1 = xL + 110 + STROKE / 2 + SB * 0.55 + STROKE / 2 + R; // the L's foot already leaves air
const xD = xE1 + R + STROKE / 2 + SB + STROKE / 2 + R;
const xG = xD + R + STROKE / 2 + 34 + STROKE / 2 + R;
const xE2 = xG + R + STROKE / 2 + SB + STROKE / 2 + R;

/* A. The bowls of d and g are a pair of glasses. */
export const WordDG: React.FC = () => (
  <Frame>
    <g transform={`translate(${(W - (xE2 + R + STROKE / 2 - (xL - STROKE / 2))) / 2 - (xL - STROKE / 2)},0)`}>
      <L x={xL} foot={110} />
      <E cx={xE1} />
      <DGSpecs dx={xD} />
      <E cx={xE2} />
    </g>
  </Frame>
);

/* D. Same idea, hand-cut: wobbly edges and letters slightly askew, like the logo. */
export const WordDGCut: React.FC = () => (
  <Frame filter>
    <g transform={`translate(${(W - (xE2 + R + STROKE / 2 - (xL - STROKE / 2))) / 2 - (xL - STROKE / 2)},0)`}>
      <L x={xL} foot={110} rot={-2} />
      <E cx={xE1} rot={5} />
      <g transform={`rotate(-2.5 ${xD + 120} ${CY})`}>
        <DGSpecs dx={xD} />
      </g>
      <E cx={xE2} rot={-6} />
    </g>
  </Frame>
);

/* C. The L's foot is a shelf under the word, with round specs resting at its end. */
export const WordShelf: React.FC = () => {
  const top = 372; // shelf top = the word's baseline
  const shelfEnd = 1080;
  const shelf = roughen([[196, top], [shelfEnd, top - 8], [shelfEnd + 10, top + 32], [192, top + 40]], 5, 4, 8);
  return (
    <Frame>
      {/* the L: a hand-cut wall rising from the shelf, with air before the "edge" */}
      <path d={d(roughen([[196, 118], [262, 112], [268, top + 4], [192, top + 8]], 4, 8, 5))} fill={C.violet} />
      <path d={d(shelf)} fill={C.deep} />
      {/* "edge" sits on the shelf; the g's tail drops in front of it */}
      <text x={300} y={top} fontFamily="-apple-system, BlinkMacSystemFont, 'SF Pro Display', Inter, sans-serif" fontWeight={800} fontSize={250} letterSpacing={-6} fill={C.violet}>
        edge
      </text>
      {/* specs resting on the end of the shelf, right after the word */}
      <g transform={`rotate(-8 ${shelfEnd - 70} ${top - 44})`} fill={C.light} stroke={C.violet} strokeWidth={17} strokeLinecap="round">
        <circle cx={shelfEnd - 118} cy={top - 40} r={34} />
        <circle cx={shelfEnd - 34} cy={top - 40} r={34} />
        <path d={`M${shelfEnd - 86},${top - 50} Q${shelfEnd - 76},${top - 68} ${shelfEnd - 66},${top - 50}`} fill="none" />
        <path d={`M${shelfEnd},${top - 54} L${shelfEnd + 40},${top - 82}`} fill="none" />
      </g>
    </Frame>
  );
};

/* B. The word is the ledge: the croc's eyes in specs peek over "Ledge". */
export const WordCroc: React.FC = () => {
  const head = roughen(
    [
      [560, 228], [570, 190],
      ...ellipse(650, 160, 70, 72, 9, Math.PI, Math.PI * 2),
      ...ellipse(800, 164, 66, 68, 9, Math.PI, Math.PI * 2),
      [900, 196], [990, 200], ...ellipse(1018, 198, 18, 16, 4, Math.PI, Math.PI * 2), ...ellipse(1056, 202, 16, 14, 4, Math.PI, Math.PI * 2),
      [1080, 228],
    ],
    4, 9, 3,
  );
  const lens = (x: number, y: number, r: number) => (
    <g>
      <circle cx={x} cy={y} r={r} fill={C.light} stroke={C.tile} strokeWidth={13} />
      <circle cx={x + r * 0.4} cy={y + r * 0.1} r={r * 0.32} fill={C.tile} />
      <circle cx={x + r * 0.26} cy={y - r * 0.04} r={r * 0.09} fill={C.paper} />
    </g>
  );
  return (
    <Frame>
      {/* the croc sits behind the word, so the word is the ledge it peeks over */}
      <path d={d(head)} fill={C.violet} />
      <ellipse cx={1022} cy={190} rx={6} ry={4} fill={C.tile} />
      <ellipse cx={1058} cy={194} rx={6} ry={4} fill={C.tile} />
      <path d="M690,150 Q725,124 760,152" stroke={C.tile} strokeWidth={12} fill="none" strokeLinecap="round" />
      {lens(650, 162, 48)}
      {lens(800, 166, 46)}
      <path d="M602,152 L560,126" stroke={C.tile} strokeWidth={11} strokeLinecap="round" />
      {/* the word, in a solid band so it reads as a ledge */}
      <path d={d(roughen([[130, 226], [1270, 220], [1276, 432], [126, 438]], 5, 12, 8))} fill={C.deep} />
      <text x={700} y={384} textAnchor="middle" fontFamily="-apple-system, BlinkMacSystemFont, 'SF Pro Display', Inter, sans-serif" fontWeight={800} fontSize={190} letterSpacing={-6} fill={C.paper}>
        Ledge
      </text>
    </Frame>
  );
};
