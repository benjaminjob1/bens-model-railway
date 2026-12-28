// Ben's loft: the boards round the hatch, and track plan C on them.
// Plan sizes are millimetres: x across the loft, y away from the end wall. The scene is in centimetres,
// turned so that the end wall is at the back.
import type { Plan, Pt } from "./track";

export const LOFT = {
  width: 2225, depth: 1940,
  /** The gap in the boards, and the hatch below it: x0, y0, x1, y1. */
  gap: [617, 500, 1614, 1490], hatch: [652, 529, 1584, 1456],
  boardHeight: 598, boardThickness: 58, wall: 565, roof: 2036, ridge: 135, drawn: 2700,
} as const;

export const toScene = (x: number, y: number): Pt => [(LOFT.width / 2 - x) / 10, (y - LOFT.depth / 2) / 10];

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

const STATION_POINTS: [number, number] = [1531.5, 129.5], LOOP_POINTS: [number, number] = [188.5, 1306], YARD_POINTS: [number, number] = [1531.5, 1811];

const toLoop: Piece[] = [["left", 438, 22.5], ["right", 438, 22.5]];

/** Where the signal stands, just before the level crossing. */
export const LOFT_SIGNAL = { x: 1990, y: 800 };

export const LOFT_PLAN: Plan = {
  shared: lay(LOOP_POINTS, 90, [["right", 505, 90], ["straight", 838], ["right", 505, 90], ["straight", 671], ["right", 505, 90]]),
  roads: {
    1: lay(STATION_POINTS, 180, [["straight", 838], ["right", 505, 90], ["straight", 671.5]]),
    2: lay(STATION_POINTS, 180, [["right", 438, 22.5], ["left", 438, 22.5], ["straight", 503], ["right", 438, 90], ["straight", 335], ["left", 438, 22.5], ["right", 438, 22.5]]),
  },
  sidings: [
    lay(YARD_POINTS, 180, [...toLoop, ["straight", 504]]),
    lay(YARD_POINTS, 180, [...toLoop, ...toLoop, ["straight", 336]]),
  ],
  signalAt: (505 * Math.PI + 838 + (LOOP_POINTS[1] - LOFT_SIGNAL.y)) / 10,
};
