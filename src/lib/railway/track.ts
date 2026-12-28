// The imagined harbour layout, in centimetres at true 00 size.
// x runs along the board, z towards the viewer. Kept free of three.js so it can be tested in Node.
import { circuitWithLoop, type Plan, type Pt } from "./network.ts";

export const RADIUS = 50;
export const HALF_STRAIGHT = 88;
export const TRACK_Y = 16;
export const BOARD = { x: 148, z: 66 };
export const TUNNEL_X = -92;
export const VIADUCT = { from: -22, to: 70 };
/** Where the station loop leaves and rejoins the main line. */
const JUNCTION = 74;
const LOOP_Z = -34;
const EASE = 36;

const smooth = (t: number) => t * t * (3 - 2 * t);

function line(a: Pt, b: Pt, step = 1): Pt[] {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
  return Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n] as const);
}

function arc(cx: number, from: number, to: number): Pt[] {
  const n = 160;
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / n;
    return [cx + RADIUS * Math.cos(a), RADIUS * Math.sin(a)] as const;
  });
}

const join = (...runs: Pt[][]) => runs.flatMap((run, i) => (i ? run.slice(1) : run));

/** Everything outside the station: right-hand curve, viaduct straight, tunnel curve. */
export const SHARED: Pt[] = join(
  line([JUNCTION, -RADIUS], [HALF_STRAIGHT, -RADIUS]),
  arc(HALF_STRAIGHT, -Math.PI / 2, Math.PI / 2),
  line([HALF_STRAIGHT, RADIUS], [-HALF_STRAIGHT, RADIUS]),
  arc(-HALF_STRAIGHT, Math.PI / 2, (3 * Math.PI) / 2),
  line([-HALF_STRAIGHT, -RADIUS], [-JUNCTION, -RADIUS]),
);

const loopZ = (x: number) => {
  const inFromEnd = Math.min(1, (JUNCTION - Math.abs(x)) / EASE);
  return -RADIUS + (LOOP_Z + RADIUS) * smooth(Math.max(0, inFromEnd));
};

export const PLATFORM_ROADS: Record<1 | 2, Pt[]> = {
  1: line([-JUNCTION, -RADIUS], [JUNCTION, -RADIUS]),
  2: line([-JUNCTION, 0], [JUNCTION, 0]).map(([x]) => [x, loopZ(x)] as const),
};

const yardZ = (x: number) => LOOP_Z + 11 * smooth(Math.min(1, Math.max(0, (x + 36) / 30)));
export const YARD: Pt[] = line([-36, 0], [44, 0]).map(([x]) => [x, yardZ(x)] as const);

/** Where the viaduct signal stands, and how far along the shared line a train meets it. */
export const SIGNAL_X = 80;
const SIGNAL_AT = HALF_STRAIGHT - JUNCTION + Math.PI * RADIUS + (HALF_STRAIGHT - SIGNAL_X);

/** The imagined harbour layout. The real loft is in loft-plan.ts. */
export const HARBOUR: Plan = {
  ...circuitWithLoop(SHARED, [PLATFORM_ROADS[1], PLATFORM_ROADS[2]]),
  track: [SHARED, PLATFORM_ROADS[1], PLATFORM_ROADS[2], YARD], sidings: [YARD],
  signals: [{ section: "shared", at: SIGNAL_AT, facing: 1 }],
  berths: [{ section: "road0", tail: 2 }, { section: "road1", tail: 2 }],
};

/** Distance from a point to the nearest running line, ignoring the yard. */
export function distanceToMainLine(x: number, z: number) {
  if (x > HALF_STRAIGHT) return Math.abs(Math.hypot(x - HALF_STRAIGHT, z) - RADIUS);
  if (x < -HALF_STRAIGHT) return Math.abs(Math.hypot(x + HALF_STRAIGHT, z) - RADIUS);
  return Math.abs(Math.abs(z) - RADIUS);
}
