// The imagined harbour layout and the driving rules, in centimetres at true 00 size.
// x runs along the board, z towards the viewer. Kept free of three.js so it can be tested in Node.

export type Pt = readonly [x: number, z: number];
export type Platform = 1 | 2;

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

export const PLATFORM_ROADS: Record<Platform, Pt[]> = {
  1: line([-JUNCTION, -RADIUS], [JUNCTION, -RADIUS]),
  2: line([-JUNCTION, 0], [JUNCTION, 0]).map(([x]) => [x, loopZ(x)] as const),
};

const yardZ = (x: number) => LOOP_Z + 11 * smooth(Math.min(1, Math.max(0, (x + 36) / 30)));
export const YARD: Pt[] = line([-36, 0], [44, 0]).map(([x]) => [x, yardZ(x)] as const);

export class Road {
  readonly length: number;
  readonly points: Pt[];
  private readonly at: number[] = [0];
  constructor(points: Pt[]) {
    this.points = points;
    for (let i = 1; i < points.length; i++) {
      this.at.push(this.at[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    }
    this.length = this.at[this.at.length - 1];
  }
  locate(distance: number): Pt {
    const d = Math.min(this.length, Math.max(0, distance));
    let lo = 0, hi = this.at.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (this.at[mid] <= d) lo = mid; else hi = mid; }
    const t = (d - this.at[lo]) / (this.at[hi] - this.at[lo] || 1);
    const a = this.points[lo], b = this.points[hi];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }
}

/** A circuit with two ways through the station, and any sidings. */
export interface Plan { shared: Pt[]; roads: Record<Platform, Pt[]>; sidings: Pt[][]; signalAt: number }

/** Distance round the circuit at which a train on the shared line meets the viaduct signal. */
export const SIGNAL_X = 80;
export const SIGNAL_AT = HALF_STRAIGHT - JUNCTION + Math.PI * RADIUS + (HALF_STRAIGHT - SIGNAL_X);

/** The imagined harbour layout. Ben's own loft is in loft-plan.ts. */
export const HARBOUR: Plan = { shared: SHARED, roads: PLATFORM_ROADS, sidings: [YARD], signalAt: SIGNAL_AT };

/**
 * The circuit starts where the station ends, so every position on the shared line has the same
 * distance whichever platform is set. That lets the points change under a running train without
 * it jumping, as long as no part of the train is in the station.
 */
export class Circuit {
  platform: Platform = 1;
  wanted: Platform = 1;
  private readonly shared: Road;
  private readonly roads: Record<Platform, Road>;
  constructor(plan: Plan) {
    this.shared = new Road(plan.shared);
    this.roads = { 1: new Road(plan.roads[1]), 2: new Road(plan.roads[2]) };
  }
  get length() { return this.shared.length + this.roads[this.platform].length; }
  wrap(d: number) { const l = this.length; return ((d % l) + l) % l; }
  locate(distance: number): Pt {
    const d = this.wrap(distance);
    return d <= this.shared.length ? this.shared.locate(d) : this.roads[this.platform].locate(d - this.shared.length);
  }
  /** True when the whole train, from its front back to its tail, is clear of the station. */
  clearOfStation(front: number, trainLength: number) {
    const f = this.wrap(front);
    return f <= this.shared.length && f - trainLength >= 0;
  }
  /** Returns true when the points move. Like a real frame, they stay locked under a train. */
  trySetPoints(front: number, trainLength: number) {
    if (this.wanted === this.platform || !this.clearOfStation(front, trainLength)) return false;
    this.platform = this.wanted;
    return true;
  }
}

/** Distance from a point to the nearest running line, ignoring the yard. */
export function distanceToMainLine(x: number, z: number) {
  if (x > HALF_STRAIGHT) return Math.abs(Math.hypot(x - HALF_STRAIGHT, z) - RADIUS);
  if (x < -HALF_STRAIGHT) return Math.abs(Math.hypot(x + HALF_STRAIGHT, z) - RADIUS);
  return Math.abs(Math.abs(z) - RADIUS);
}

// Speeds. 60 mph in the real world is about 35 cm a second on a 1:76 layout.
export const MAX_SPEED = 44;
const ACCELERATION = 9;
const BRAKING = 16;
export const scaleMph = (cmPerSecond: number) => (Math.abs(cmPerSecond) * 76.2) / 44.704;

/** Next speed after dt seconds. A signal at danger caps the speed so the train stops short of it. */
export function nextSpeed(speed: number, throttle: number, dt: number, distanceToStop = Infinity) {
  let target = throttle * MAX_SPEED;
  if (target > 0 || speed > 0) target = Math.min(target, Math.sqrt(2 * BRAKING * 0.6 * Math.max(0, distanceToStop)));
  const slowing = Math.abs(target) < Math.abs(speed) || target * speed < 0;
  const change = (slowing ? BRAKING : ACCELERATION) * dt;
  if (speed > 0 && distanceToStop < 0.3) return Math.min(0, target);
  return Math.abs(target - speed) <= change ? target : speed + Math.sign(target - speed) * change;
}
