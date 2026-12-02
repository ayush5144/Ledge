// Four Ledge crocodiles in the L-ledge style: hand-cut, one flat violet, details cut out.
import React from "react";
import { C, d, ellipse, Lens, Pt, roughen, teeth, Tile } from "./kit";

/** Map the 600x600 L-ledge drawing into the 1024 tile. */
const m = (x: number, y: number): Pt => [x * 1.22 + 148, y * 1.22 + 168];
const mm = (pts: Pt[]) => pts.map(([x, y]) => m(x, y));

/* ------------------------------------------------------------------ */
/* A. L-croc: the L-ledge logo, evolved. Foot = snout, corner = eye.   */
/* ------------------------------------------------------------------ */
export const CrocL: React.FC = () => {
  // Same outline as the reference L, with an eye bump at the inner corner and a longer snout.
  const outline = roughen(
    mm([
      [150, 70], [288, 60], [292, 236],
      // eye bump rising above the snout, at the corner
      [312, 220], [356, 220], [392, 248], [402, 292], [398, 338],
      // snout top, nostril bump, rounded tip (juts further, like the ledge)
      [540, 348], [572, 334], [598, 344], [612, 368], [604, 404],
      // underside sloping back, like the ledge
      [320, 474], [140, 486],
    ]),
    5, 7, 4,
  );
  const scutes = [
    roughen(mm([[172, 150], [280, 142], [281, 155], [173, 164]]), 2.5, 11, 4),
    roughen(mm([[170, 236], [262, 230], [263, 243], [171, 250]]), 2.5, 12, 4),
  ];
  const mouth = mm(teeth(318, 596, 400, 17, false));
  const [ex, ey] = m(344, 280);
  const [bx, by] = m(276, 290);
  return (
    <Tile>
      <path d={d(outline)} fill={C.violet} />
      {scutes.map((s, i) => <path key={i} d={d(s)} fill={C.cut} />)}
      {/* the jaw line with teeth, cut out of the snout */}
      <polyline points={mouth.map((p) => p.join(",")).join(" ")} fill="none" stroke={C.cut} strokeWidth={13} strokeLinejoin="round" strokeLinecap="round" />
      {/* nostril */}
      <ellipse cx={m(584, 358)[0]} cy={m(584, 358)[1]} rx={11} ry={7} fill={C.cut} />
      {/* specs: back lens peeking on the wall, bridge, front lens on the eye bump, arm */}
      <circle cx={bx} cy={by} r={36} fill={C.light} stroke={C.cut} strokeWidth={14} />
      <path d={`M${bx + 34},${by - 8} Q${(bx + ex) / 2},${by - 32} ${ex - 50},${ey - 10}`} stroke={C.cut} strokeWidth={12} fill="none" strokeLinecap="round" />
      <Lens x={ex} y={ey} r={50} ring={16} look={[0.3, 0.05]} />
      <path d={`M${bx - 36},${by - 6} L${bx - 104},${by - 44}`} stroke={C.cut} strokeWidth={12} strokeLinecap="round" />
    </Tile>
  );
};

/* ------------------------------------------------------------------ */
/* B. Profile: long snout, zigzag grin, specs on the eye ridge.        */
/* ------------------------------------------------------------------ */
export const CrocProfile: React.FC = () => {
  const head = roughen(
    [
      [176, 690], [184, 560], [222, 470], [292, 424],
      // eye ridge
      [352, 398], [372, 336], [420, 300], [478, 300], [522, 334], [536, 392],
      // snout top
      [700, 420], [800, 424],
      // nostril bump and tip
      [826, 404], [862, 402], [884, 424], [890, 470], [870, 500],
      // lower jaw, a little thinner, sloping back
      [700, 530], [520, 560], [380, 610], [300, 690],
    ],
    7, 21, 4,
  );
  const grin = teeth(420, 868, 482, 26, true);
  return (
    <Tile>
      {/* a ledge under the croc's chin */}
      <path d={d(roughen([[150, 700], [874, 694], [880, 740], [146, 748]], 5, 3, 5))} fill={C.deep} />
      <path d={d(head)} fill={C.violet} />
      {/* ridges along the back of the head: small notches cut into the outline */}
      {[[196, 540], [224, 486], [266, 446]].map(([x, y], i) => (
        <path key={i} d={`M${x - 16},${y + 6} L${x},${y - 14} L${x + 16},${y + 8} Z`} fill={C.tile} />
      ))}
      {/* grin: the mouth line with teeth */}
      <polyline points={grin.map((p) => p.join(",")).join(" ")} fill="none" stroke={C.cut} strokeWidth={14} strokeLinejoin="round" />
      <path d="M420,476 Q392,470 378,494" stroke={C.cut} strokeWidth={14} fill="none" strokeLinecap="round" />
      {/* nostril */}
      <ellipse cx={852} cy={420} rx={11} ry={7} fill={C.cut} />
      {/* specs: back lens peeking, front lens on the eye, arm to the back of the head */}
      <circle cx={392} cy={360} r={34} fill={C.light} stroke={C.cut} strokeWidth={13} />
      <path d="M424,352 Q440,340 452,346" stroke={C.cut} strokeWidth={11} fill="none" strokeLinecap="round" />
      <Lens x={492} y={360} r={46} ring={15} look={[0.35, 0.08]} />
      <path d="M360,356 L262,388" stroke={C.cut} strokeWidth={12} strokeLinecap="round" />
    </Tile>
  );
};

/* ------------------------------------------------------------------ */
/* C. Peeking: eyes and snout above a ledge line, specs on the eyes.   */
/* ------------------------------------------------------------------ */
export const CrocPeek: React.FC = () => {
  const head = roughen(
    [
      [170, 640], [182, 572],
      // eye domes
      ...ellipse(352, 520, 92, 96, 10, Math.PI, Math.PI * 2),
      ...ellipse(540, 524, 88, 92, 10, Math.PI, Math.PI * 2),
      // long flat snout with two nostril bumps at the end
      [660, 566], [790, 574],
      ...ellipse(826, 570, 24, 22, 5, Math.PI, Math.PI * 2),
      ...ellipse(874, 576, 22, 20, 5, Math.PI, Math.PI * 2),
      [898, 610], [896, 640],
    ],
    5, 33, 3,
  );
  return (
    <Tile>
      {/* the ledge / water line the croc peeks over */}
      <path d={d(roughen([[120, 640], [904, 634], [904, 720], [120, 726]], 5, 5, 6))} fill={C.deep} />
      {/* the ledge is a page of notes: a few written lines cut into it */}
      {[[190, 668, 300], [520, 664, 250], [190, 694, 180], [400, 692, 330]].map(([x, y, w], i) => (
        <path key={i} d={d(roughen([[x, y], [x + w, y - 3], [x + w, y + 8], [x, y + 11]], 2, 80 + i, 4))} fill={C.tile} opacity={0.6} />
      ))}
      <path d={d(head)} fill={C.violet} />
      {/* scutes between and behind the eyes */}
      {[[248, 600], [446, 596], [650, 604]].map(([x, y], i) => (
        <path key={i} d={d(roughen([[x, y], [x + 34, y - 4], [x + 36, y + 8], [x + 2, y + 12]], 2, 60 + i, 3))} fill={C.cut} />
      ))}
      {/* nostrils */}
      <ellipse cx={828} cy={560} rx={8} ry={6} fill={C.cut} />
      <ellipse cx={876} cy={566} rx={8} ry={6} fill={C.cut} />
      {/* specs on the two eye domes */}
      <path d="M408,486 Q448,452 486,488" stroke={C.cut} strokeWidth={14} fill="none" strokeLinecap="round" />
      <Lens x={352} y={500} r={62} ring={16} look={[0.4, 0.1]} />
      <Lens x={540} y={504} r={60} ring={16} look={[0.4, 0.1]} />
      <path d="M290,486 L232,452" stroke={C.cut} strokeWidth={13} strokeLinecap="round" />
    </Tile>
  );
};

/* ------------------------------------------------------------------ */
/* D. Top-down: the long tapering snout says "crocodile" at once.      */
/* ------------------------------------------------------------------ */
export const CrocTop: React.FC = () => {
  // Seen from above: wide skull at the top with two eye bumps, snout tapering down to a rounded tip.
  const head = roughen(
    [
      ...ellipse(404, 300, 86, 80, 9, Math.PI * 0.9, Math.PI * 2.0),
      ...ellipse(620, 300, 86, 80, 9, Math.PI * 1.0, Math.PI * 2.1),
      [708, 360], [676, 470], [636, 620],
      // nostril bulb at the tip
      [628, 720], ...ellipse(512, 760, 112, 104, 10, 0, Math.PI), [396, 720],
      [388, 620], [348, 470], [316, 360],
    ],
    5, 91, 3,
  );
  // teeth poking out along both sides of the snout, growing from its edge
  const edgeX = (y: number) => (y < 470 ? 708 - ((y - 360) * 32) / 110 : y < 620 ? 676 - ((y - 470) * 40) / 150 : 636 - ((y - 620) * 8) / 100);
  const sideTeeth = (side: number) =>
    [480, 525, 570, 615, 660].map((y, i) => {
      const x = 512 + side * (edgeX(y) - 512 - 6);
      return <path key={`${side}-${i}`} d={`M${x},${y - 13} L${x + side * 24},${y + 2} L${x},${y + 15} Z`} fill={C.paper} />;
    });
  return (
    <Tile>
      <g transform="translate(0,46)">
      {sideTeeth(-1)}
      {sideTeeth(1)}
      <path d={d(head)} fill={C.violet} />
      {/* scutes running down the middle of the skull */}
      {[372, 412].map((y, i) => (
        <path key={i} d={d(roughen([[488, y], [536, y - 2], [534, y + 12], [490, y + 14]], 2, 120 + i, 3))} fill={C.cut} />
      ))}
      {/* nostrils at the tip */}
      <ellipse cx={482} cy={760} rx={15} ry={11} fill={C.cut} transform="rotate(-20 482 760)" />
      <ellipse cx={542} cy={760} rx={15} ry={11} fill={C.cut} transform="rotate(20 542 760)" />
      {/* specs on the two eye bumps */}
      <path d="M470,290 Q512,262 554,290" stroke={C.cut} strokeWidth={16} fill="none" strokeLinecap="round" />
      <Lens x={404} y={300} r={70} ring={18} look={[0.05, 0.25]} />
      <Lens x={620} y={300} r={70} ring={18} look={[-0.05, 0.25]} />
      <path d="M334,290 L268,250" stroke={C.cut} strokeWidth={15} strokeLinecap="round" />
      <path d="M690,290 L756,250" stroke={C.cut} strokeWidth={15} strokeLinecap="round" />
      </g>
    </Tile>
  );
};
