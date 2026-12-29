// The loft at Mum's house: the boards round the hatch, and the three track plans that fit on them.
// Plan sizes are millimetres: x across the loft, y away from the end wall. The scene is in centimetres,
// turned so that the end wall is at the back.
import { Road, THROAT, circuitWithLoop, type Option, type Plan, type Pt } from "./network.ts";

export const LOFT = {
  width: 2225, depth: 1940,
  /** The gap in the boards, and the hatch below it: x0, y0, x1, y1. */
  gap: [617, 500, 1614, 1490], hatch: [652, 529, 1584, 1456],
  boardHeight: 598, boardThickness: 58, wall: 565, roof: 2036, ridge: 135, drawn: 2700,
} as const;

export const toScene = (x: number, y: number): Pt => [(LOFT.width / 2 - x) / 10, (y - LOFT.depth / 2) / 10];
export const fromScene = (x: number, z: number): Pt => [LOFT.width / 2 - x * 10, z * 10 + LOFT.depth / 2];

type Piece = ["straight", length: number] | ["left" | "right", radius: number, degrees: number];

/** Follows track pieces from a start, the way set track is laid. Points about a centimetre apart. */
function lay([x, y]: [number, number], heading: number, pieces: Piece[]): Pt[] {
  const out: Pt[] = [toScene(x, y)];
  let a = (heading * Math.PI) / 180;
  for (const p of pieces) {
    const turn = p[0] === "straight" ? 0 : ((p[0] === "left" ? 1 : -1) * p[2] * Math.PI) / 180;
    const length = p[0] === "straight" ? p[1] : Math.abs(turn) * p[1], n = Math.ceil(length / 10), step = length / n;
    // The chord of each short arc, so that curves close exactly.
    const chord = turn ? 2 * (p[1] as number) * Math.sin(Math.abs(turn) / n / 2) : step;
    for (let i = 0; i < n; i++) {
      a += turn / n / 2;
      x += chord * Math.cos(a);
      y += chord * Math.sin(a);
      a += turn / n / 2;
      out.push(toScene(x, y));
    }
  }
  return out;
}

/** Track moves 67 mm sideways through a set of points and the curve after it. */
const LEFT: Piece[] = [["left", 438, 22.5], ["right", 438, 22.5]], RIGHT: Piece[] = [["right", 438, 22.5], ["left", 438, 22.5]];
const bend = (side: "left" | "right", radius = 505): Piece => [side, radius, 90];

/** Plans whose track stands on a raised base, with scenery round it. D runs on plan B's track and F on plan C's. G is made of sections that can be swapped. */
export type ScenicId = "d" | "e" | "f" | "g";
export type LoftPlanId = "a" | "b" | "c" | ScenicId;
export const isScenic = (id: string): id is ScenicId => id === "d" || id === "e" || id === "f" || id === "g";
/** How far the track base stands above the boards, in millimetres. */
export const BASE: Record<LoftPlanId, number> = { a: 0, b: 0, c: 0, d: 40, e: 100, f: 40, g: 100 };
/** Where a signal stands on the boards, and the way its trains are heading in degrees. */
export interface Post { x: number; y: number; heading: number }
export interface LoftPlan extends Plan { posts: Post[] }

/** One circuit with a long passing loop and two sidings. */
function planC(): LoftPlan {
  const station: [number, number] = [1531.5, 129.5], loop: [number, number] = [188.5, 1306], yard: [number, number] = [1531.5, 1811], signal = 800;
  const shared = lay(loop, 90, [bend("right"), ["straight", 838], bend("right"), ["straight", 671], bend("right")]);
  const roads: [Pt[], Pt[]] = [
    lay(station, 180, [["straight", 838], bend("right"), ["straight", 671.5]]),
    lay(station, 180, [...RIGHT, ["straight", 503], bend("right", 438), ["straight", 335], ...LEFT]),
  ];
  const sidings = [lay(yard, 180, [...LEFT, ["straight", 504]]), lay(yard, 180, [...LEFT, ...LEFT, ["straight", 336]])];
  return {
    ...circuitWithLoop(shared, roads), track: [shared, ...roads, ...sidings], sidings,
    // Just before the level crossing.
    signals: [{ section: "shared", at: (505 * Math.PI + 838 + (loop[1] - signal)) / 10, facing: 1 }], posts: [{ x: 1990, y: signal, heading: -90 }],
    crossing: { section: "shared", at: (505 * Math.PI + 838 + (loop[1] - 719)) / 10 },
    berths: [{ section: "road0", tail: 6 }, { section: "road1", tail: 6 }],
  };
}

/** Two circuits, one inside the other, joined by two crossovers. One siding. */
function planB(signal = 1000): LoftPlan {
  const top = 1810, inner = 1743, west = 693.1, east = 1531.5;
  const outerRound = lay([west, top], 180, [bend("left"), ["straight", 670], bend("left"), ["straight", 838.4], bend("left"), ["straight", 670], bend("left")]);
  const outerTop = lay([east, top], 180, [["straight", 838.4]]);
  const across = lay([east, top], 180, LEFT), back = lay([1028.7, inner], 180, RIGHT);
  const innerTop = lay([1196.3, inner], 180, [["straight", 167.6]]);
  const innerRound = lay([1028.7, inner], 180, [["straight", 335.2], bend("left", 438), ["straight", 670], bend("left", 438), ["straight", 838], bend("left", 438), ["straight", 670], bend("left", 438), ["straight", 335.2]]);
  const sidings = [lay([255.5, 1305], -90, [...LEFT, ["straight", 335]])];
  return {
    sections: {
      outerRound: { points: outerRound, zones: ["outer"] }, outerTop: { points: outerTop, zones: ["outer"], when: ["in", 0] },
      innerRound: { points: innerRound, zones: ["inner"] }, innerTop: { points: innerTop, zones: ["inner"] },
      across: { points: across, zones: ["outer", "inner"], when: ["in", 1] }, back: { points: back, zones: ["outer", "inner"], when: ["out", 1] },
    },
    joints: [
      { stem: ["outerRound", 1], branches: [["outerTop", 0], ["across", 0]], lever: "in" },
      { stem: ["innerTop", 0], branches: [["innerRound", 1], ["across", 1]], lever: "in" },
      { stem: ["innerTop", 1], branches: [["innerRound", 0], ["back", 0]], lever: "out" },
      { stem: ["outerRound", 0], branches: [["outerTop", 1], ["back", 1]], lever: "out" },
    ],
    levers: [{ id: "in", name: "Outer line", options: ["Stay outer", "Cross to inner"] }, { id: "out", name: "Inner line", options: ["Stay inner", "Cross to outer"] }],
    track: [outerRound, outerTop, innerRound, innerTop, across, back, ...sidings], sidings,
    signals: [
      { section: "outerRound", at: (505 * Math.PI * 1.5 + 670 + 838.4 + (signal - 635)) / 10, facing: 1 },
      { section: "innerRound", at: (335.2 + 438 * Math.PI * 1.5 + 670 + 838 + (signal - 635)) / 10, facing: 1 },
    ],
    posts: [{ x: 2085, y: signal, heading: 90 }, { x: 1922, y: signal, heading: 90 }],
    // Both trains start at the station.
    berths: [{ section: "outerRound", tail: 146 }, { section: "innerRound", tail: 170 }],
  };
}

/** A line from a station to two storage roads, run end to end. */
function planA(): LoftPlan {
  const x = 331, top = 1915, station: [number, number] = [x, 574], store: [number, number] = [2011, 574];
  const main = lay(station, -90, [bend("left"), ["straight", 670], bend("left")]);
  const platform = lay([x, top], -90, [["straight", 1341]]), stores = [lay(store, 90, [["straight", 1173]]), lay(store, 90, [...RIGHT, ["straight", 838]])];
  // Laid from the points outwards, then turned round so that trains leave the station forwards.
  const siding = lay(station, 90, [...LEFT, ...LEFT, ["straight", 671]]).reverse(), far = lay(station, 90, [...LEFT, ...LEFT, ...LEFT, ["straight", 336]]);
  const loop = lay([x, 1580], -90, [...RIGHT, ["straight", 336], ...LEFT]);
  const sections: Plan["sections"] = { main: { points: main, zones: ["main"] } }, joints: Plan["joints"] = [
    { stem: ["main", 0], branches: [["leave0", 1], ["leave1", 1]], lever: "station" },
    { stem: ["main", 1], branches: [["arrive0", 0], ["arrive1", 0]], lever: "storage" },
  ];
  [platform, siding].forEach((road, i) => {
    const r = new Road(road), [stand, leave] = r.cut(r.length - THROAT), when = ["station", i as Option] as const, zone = `station${i}`;
    sections[zone] = { points: stand, zones: [zone], when };
    sections[`leave${i}`] = { points: leave, zones: ["main", zone], when };
    joints.push({ stem: [zone, 1], branches: [[`leave${i}`, 0]] });
  });
  stores.forEach((road, i) => {
    const [arrive, stand] = new Road(road).cut(THROAT), when = ["storage", i as Option] as const, zone = `store${i}`;
    sections[`arrive${i}`] = { points: arrive, zones: ["main", zone], when };
    sections[zone] = { points: stand, zones: [zone], when };
    joints.push({ stem: [`arrive${i}`, 1], branches: [[zone, 0]] });
  });
  const west = (505 * Math.PI) / 2;
  return {
    sections, joints, levers: [{ id: "station", name: "Station", options: ["Platform", "Siding"] }, { id: "storage", name: "Storage", options: ["Road 1", "Road 2"] }],
    track: [main, platform, ...stores, siding, far, loop], sidings: [far, loop],
    signals: [{ section: "main", at: (west + 950 - 836) / 10, facing: 1 }, { section: "main", at: (west + 1290 - 836) / 10, facing: -1 }],
    posts: [{ x: 950, y: 115, heading: 0 }, { x: 1290, y: 23, heading: 180 }],
    berths: [{ section: "station0", tail: 3 }, { section: "store0", tail: 3 }],
  };
}

/** One circuit through a mountain and over a viaduct, with a passing loop and a siding. */
function planE(modular = false): LoftPlan {
  const [x, y] = [272, 634.5], [sx, sy] = [1448, 1810.5], signal = 1500;
  const shared = lay([x, y], -90, [bend("left"), ["straight", 671], bend("left"), ["straight", 671], bend("left")]);
  const roads: [Pt[], Pt[]] = [
    lay([sx, sy], 180, [["straight", 671], bend("left"), ["straight", 671]]),
    lay([sx, sy], 180, [...LEFT, ["straight", 335.8], bend("left", 438), ["straight", 335.8], ...RIGHT]),
  ];
  const sidings = [lay([777.6, 1743.8], 0, [...RIGHT, ["straight", modular ? 335 : 503]])];
  // On the last curve before the station.
  const turn = Math.asin((signal - 1305.5) / 505), out = 505 * Math.cos(turn) + 1448;
  return {
    ...circuitWithLoop(shared, roads), track: [shared, ...roads, ...sidings], sidings,
    // With sections that can be swapped, it stands at the end of the part that stays put.
    signals: [{ section: "shared", at: (505 * Math.PI + 671 * 2 + (modular ? (505 * Math.PI) / 2 - 12 : 505 * turn)) / 10, facing: 1 }], posts: [modular ? { x: sx + 12, y: 1764, heading: 180 } : { x: out + 48, y: signal + 18, heading: 90 + (turn * 180) / Math.PI }],
    berths: [{ section: "road0", tail: 6 }, { section: "road1", tail: 6 }],
  };
}

const circuit = planC();
export const LOFT_PLANS: Record<LoftPlanId, LoftPlan> = { a: planA(), b: planB(), c: circuit, d: planB(1240), e: planE(), f: { ...circuit, crossing: undefined }, g: planE(true) };
