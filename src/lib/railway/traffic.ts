// How cars and people move about the layout, in centimetres at 00 size. Kept free of three.js so it can be tested in Node.
// "Magnet" copies systems such as Magnorail: a chain of magnets under the road pulls everything on it along together.
// "Life" copies steered cars such as Faller's: each looks out for itself. People really walk.
import type { Pt } from "./network.ts";

/** A corner of a loop in plan millimetres, with the radius that rounds it off. */
export type Corner = readonly [x: number, y: number, radius: number];

/** Turns corners into a closed line, with a point about every 4 mm. */
export function rounded(corners: readonly Corner[], place: (x: number, y: number) => Pt): Pt[] {
  const n = corners.length, out: [number, number][] = [];
  const arcs = corners.map(([x, y, r], i) => {
    const way = (j: number) => { const [a, b] = corners[(j + n) % n], l = Math.hypot(a - x, b - y); return { x: (a - x) / l, y: (b - y) / l, l }; };
    const p = way(i - 1), q = way(i + 1), angle = Math.acos(Math.max(-1, Math.min(1, p.x * q.x + p.y * q.y))), cut = Math.min(r / Math.tan(angle / 2), p.l / 2, q.l / 2);
    return { x, y, p, q, cut, radius: cut * Math.tan(angle / 2), turn: Math.PI - angle };
  });
  arcs.forEach(({ x, y, p, q, cut, radius, turn }, i) => {
    const from = [x + p.x * cut, y + p.y * cut], steps = Math.max(1, Math.ceil((radius * turn) / 4)), h = radius / Math.cos(turn / 2), l = Math.hypot(p.x + q.x, p.y + q.y) || 1;
    const cx = x + ((p.x + q.x) / l) * h, cy = y + ((p.y + q.y) / l) * h, side = Math.sign(-p.x * q.y + p.y * q.x), a0 = Math.atan2(from[1] - cy, from[0] - cx);
    for (let s = 0; s <= steps; s++) { const a = a0 + (side * turn * s) / steps; out.push([cx + Math.cos(a) * radius, cy + Math.sin(a) * radius]); }
    const next = arcs[(i + 1) % n], end = [x + q.x * cut, y + q.y * cut], to = [next.x + next.p.x * next.cut, next.y + next.p.y * next.cut], long = Math.hypot(to[0] - end[0], to[1] - end[1]), parts = Math.ceil(long / 4);
    for (let s = 1; s < parts; s++) out.push([end[0] + ((to[0] - end[0]) * s) / parts, end[1] + ((to[1] - end[1]) * s) / parts]);
  });
  const line = out.filter(([x, y], i) => { const [a, b] = out[(i || out.length) - 1]; return Math.hypot(x - a, y - b) > 0.01; });
  return [...line, line[0]].map(([x, y]) => place(x, y));
}

/** A closed way to travel along. Distances carry on round it. */
export class Loop {
  readonly points: Pt[];
  readonly length: number;
  private readonly at: number[] = [0];
  constructor(points: Pt[]) {
    this.points = points;
    for (let i = 1; i < points.length; i++) this.at.push(this.at[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    this.length = this.at[this.at.length - 1];
  }
  wrap(s: number) { return ((s % this.length) + this.length) % this.length; }
  locate(distance: number): Pt {
    const d = this.wrap(distance);
    let lo = 0, hi = this.at.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (this.at[mid] <= d) lo = mid; else hi = mid; }
    const t = (d - this.at[lo]) / (this.at[hi] - this.at[lo] || 1), a = this.points[lo], b = this.points[hi];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }
  /** How sharply the way bends here, as one over the radius. Left is positive on screen from above. */
  bend(s: number) {
    const [a, b, c] = [this.locate(s - 1), this.locate(s), this.locate(s + 1)], p = Math.atan2(b[1] - a[1], b[0] - a[0]), q = Math.atan2(c[1] - b[1], c[0] - b[0]);
    return -Math.atan2(Math.sin(q - p), Math.cos(q - p));
  }
}

export interface Walk { path: Pt[]; /** Height of the surface. */ y: number; people: number }
export interface Streets {
  road?: Pt[];
  cars: number;
  /** Where the road goes over the track, and the way the track runs. */
  crossing?: { at: Pt; along: Pt };
  walks: Walk[];
}
export type Movement = "magnet" | "life";

/** Half a car, and half the crossing with its gates and a little to spare. */
export const HALF_CAR = 2.8;
const HALF_CROSSING = 5.6;
export const TOP_SPEED = 26;
const BRAKING = 20, PLANNED = 12, PICK_UP = 7, GAP = 1.6, GATES = 0.8, CLEARING = 14;

export interface Car { s: number; speed: number; gone: number; /** Real drivers differ. */ manner: number; rest: number; until: number; /** Distance to make up, to be where someone else sharing this railway has it. */ slip: number }
export interface Walker { walk: number; s: number; way: 1 | -1; aside: number; speed: number; manner: number; rest: number; until: number; /** Distance walked, for the legs, and how much they are moving. */ gone: number; stride: number; slip: number }

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export class Traffic {
  readonly road: Loop | null;
  readonly walks: { loop: Loop; y: number }[];
  readonly cars: Car[] = [];
  readonly walkers: Walker[] = [];
  /** From 0, when nothing moves, to 1. */
  throttle = 0;
  /** How far each chain of magnets has turned. */
  chain = 0;
  walkChain = 0;
  /** From 0, open to cars, to 1, shut across the road. */
  gate = 1;
  /** Stretches of the road, by distance, that are on the crossing. */
  readonly boxes: [from: number, to: number][] = [];
  private speed = 0;
  private mode: Movement = "magnet";
  private readonly rand = seeded(29);
  /** Fastest sensible speed at each centimetre, for the bends. */
  private readonly limits: number[] = [];

  constructor(streets: Streets) {
    this.road = streets.road ? new Loop(streets.road) : null;
    this.walks = streets.walks.map(({ path, y }) => ({ loop: new Loop(path), y }));
    const { road, rand } = this;
    if (road) {
      const n = Math.floor(road.length);
      for (let i = 0; i < n; i++) this.limits.push(Math.min(99, Math.sqrt(34 / Math.max(0.004, Math.abs(road.bend(i))))));
      for (let i = n * 2; i >= 0; i--) this.limits[i % n] = Math.min(this.limits[i % n], Math.sqrt(this.limits[(i + 1) % n] ** 2 + 2 * PLANNED));
      if (streets.crossing) {
        const { at, along } = streets.crossing, on = (s: number) => { const [x, z] = road.locate(s), dx = x - at[0], dz = z - at[1]; return Math.abs(dx * along[1] - dz * along[0]) < HALF_CROSSING && Math.abs(dx * along[0] + dz * along[1]) < 5; };
        for (let s = 0; s < road.length; s += 0.1) if (on(s) && !on(s - 0.1)) { let e = s; while (on(e)) e += 0.1; this.boxes.push([s, e]); }
        this.gate = 0;
      }
      // Evenly spread, starting clear of the crossing.
      const between = road.length / streets.cars, first = Array.from({ length: Math.ceil(between) }, (_, i) => i).find((o) => Array.from({ length: streets.cars }, (_, i) => o + i * between).every((s) => !this.inBox(s))) ?? 0;
      for (let i = 0; i < streets.cars; i++) this.cars.push({ s: road.wrap(first + i * between), speed: 0, gone: 0, manner: 0.84 + rand() * 0.3, rest: 0, until: 8 + rand() * 25, slip: 0 });
    }
    streets.walks.forEach(({ people }, walk) => {
      for (let i = 0; i < people; i++) this.walkers.push({ walk, s: 0, way: i % 2 ? -1 : 1, aside: i % 2 ? -0.42 : 0.42, speed: 0, manner: 0.8 + rand() * 0.45, rest: 0, until: 3 + rand() * 20, gone: rand() * 2, stride: 0, slip: 0 });
    });
    this.line();
  }

  /** Sets people out evenly, as they are fixed to the chain. */
  private line() {
    for (const w of this.walkers) { const mates = this.walkers.filter((o) => o.walk === w.walk), { length } = this.walks[w.walk].loop; w.s = (mates.indexOf(w) / mates.length) * length; }
  }
  get movement() { return this.mode; }
  set movement(mode: Movement) {
    if (mode === this.mode) return;
    this.mode = mode;
    if (mode === "magnet") { this.speed = Math.min(...this.cars.map((c) => c.speed), 99) % 99; this.line(); }
  }

  /** Nothing is on the crossing and the gates are across the road, so trains may pass. */
  get shut() { return this.gate >= 1; }
  /** Too close to the crossing to stop short of it, or on it already. */
  private using = (c: Car) => this.inBox(c.s) || c.speed ** 2 / (2 * BRAKING) > this.toBox(c.s);
  private inBox(s: number) { return this.boxes.some(([from, to]) => this.touches(s, from, to)); }
  /** Whether any of a car here is between these distances. */
  private touches(s: number, from: number, to: number) { const { road } = this, middle = (from + to) / 2, half = (to - from) / 2 + HALF_CAR; const d = road!.wrap(s - middle + road!.length / 2) - road!.length / 2; return Math.abs(d) < half; }
  /** How far the front of a car here is from the crossing. */
  private toBox(s: number) { return Math.min(...this.boxes.map(([from]) => this.road!.wrap(from - s - HALF_CAR)), Infinity); }

  /** Moves everyone on. A train that is near closes the crossing. */
  tick(dt: number, train: boolean) {
    if (this.road && this.boxes.length) {
      const busy = this.cars.some(this.using);
      if (!train) this.gate = Math.max(0, this.gate - dt / GATES); else if (!busy) this.gate = Math.min(1, this.gate + dt / GATES);
    }
    const closed = this.boxes.length > 0 && (train || this.gate > 0);
    if (this.mode === "magnet") this.pull(dt, closed); else this.drive(dt, closed);
    this.walk(dt);
    // Anyone out of step catches up or hangs back, without ever going backwards.
    for (const c of this.cars) if (c.slip) c.s = this.road!.wrap(c.s + makeUp(c, c.speed * dt, dt));
    for (const w of this.walkers) if (w.slip) w.s = this.walks[w.walk].loop.wrap(w.s + w.way * makeUp(w, w.speed * dt, dt));
  }

  /** Where everyone is now, for someone else's copy of this railway. */
  snapshot() {
    return { gate: round(this.gate), cars: this.cars.map((c) => ({ s: round(c.s), speed: round(c.speed), rest: round(c.rest), until: round(c.until) })), walkers: this.walkers.map((w) => ({ s: round(w.s), way: w.way as number, rest: round(w.rest), until: round(w.until) })) };
  }

  /** Falls in with a snapshot this many seconds old. False if it doesn't fit this layout. */
  restore({ gate, cars, walkers }: ReturnType<Traffic["snapshot"]>, age = 0) {
    if (cars.length !== this.cars.length || walkers.length !== this.walkers.length) return false;
    const off = (loop: Loop, to: number, from: number) => loop.wrap(to - from + loop.length / 2) - loop.length / 2;
    // Gates close to theirs carry on by themselves, so that they never twitch.
    if (this.boxes.length && Math.abs(gate - this.gate) > 0.6) this.gate = gate;
    cars.forEach((theirs, i) => {
      const c = this.cars[i], to = theirs.s + theirs.speed * age, slip = off(this.road!, to, c.s);
      Object.assign(c, { speed: theirs.speed, rest: theirs.rest, until: theirs.until });
      if (Math.abs(slip) < (theirs.speed > 1 ? 9 : 0.8)) c.slip = Math.abs(slip) < 0.1 ? 0 : slip; else { c.s = this.road!.wrap(to); c.slip = 0; }
    });
    if (cars.length) this.speed = cars[0].speed;
    walkers.forEach((theirs, i) => {
      const w = this.walkers[i], { loop } = this.walks[w.walk], slip = off(loop, theirs.s, w.s) * w.way;
      Object.assign(w, { rest: theirs.rest, until: theirs.until });
      if (Math.abs(slip) < 3 && theirs.way === w.way) w.slip = Math.abs(slip) < 0.1 ? 0 : slip; else { w.s = loop.wrap(theirs.s); w.slip = 0; }
    });
    return true;
  }

  /** The whole chain moves as one. It never stops with a car on the crossing. */
  private pull(dt: number, closed: boolean) {
    const { cars, road } = this;
    if (!road) return;
    const busy = cars.some(this.using), next = Math.min(...cars.map((c) => this.toBox(c.s)));
    let target = this.throttle * TOP_SPEED * 0.8;
    if (busy) target = Math.max(target, closed ? CLEARING : 4);
    else if (closed) target = Math.min(target, Math.sqrt(2 * PLANNED * Math.max(0, next - 0.4)));
    this.speed = towards(this.speed, target, dt);
    let step = this.speed * dt;
    if (closed && !busy && step > next - 0.05) { step = Math.max(0, next - 0.05); this.speed = 0; }
    this.chain = road.wrap(this.chain + step);
    for (const c of cars) { c.s = road.wrap(c.s + step); c.speed = this.speed; c.gone += step; }
  }

  /** Every driver looks ahead: bends, the car in front, the crossing, and now and then a reason to stop. */
  private drive(dt: number, closed: boolean) {
    const { cars, road } = this;
    if (!road) return;
    const steps = cars.map((c, i) => {
      const here = this.using(c), ahead = this.toBox(c.s), limit = this.limits[Math.floor(c.s) % this.limits.length];
      let target = Math.min(this.throttle * TOP_SPEED * c.manner, limit);
      if (here) target = Math.min(limit, Math.max(target, closed ? CLEARING : 4));
      else if (closed) target = Math.min(target, Math.sqrt(2 * PLANNED * Math.max(0, ahead - 0.4)));
      const front = cars.length > 1 ? road.wrap(cars[(i + 1) % cars.length].s - c.s) - HALF_CAR * 2 : Infinity;
      target = Math.min(target, Math.sqrt(2 * PLANNED * Math.max(0, front - GAP)));
      if (c.rest > 0) { c.rest -= dt; if (!here) target = 0; }
      else if (this.throttle && (c.until -= dt) < 0 && !here && ahead > 16 && limit > 20) { c.until = 18 + this.rand() * 30; c.rest = 3 + this.rand() * 4; }
      c.speed = towards(c.speed, target, dt);
      let step = Math.min(c.speed * dt, Math.max(0, front - 0.3));
      if (closed && !here && step > ahead - 0.05) step = Math.max(0, ahead - 0.05);
      return step;
    });
    cars.forEach((c, i) => { c.s = road.wrap(c.s + steps[i]); c.gone += steps[i]; });
  }

  private walk(dt: number) {
    // A brisk walk is 1.4 metres a second, which is under 2 cm at this size.
    const pace = Math.min(3.6, this.throttle * 4.6), magnet = this.mode === "magnet";
    if (magnet) this.walkChain += pace * dt;
    this.walkers.forEach((w, i) => {
      const { loop } = this.walks[w.walk];
      if (magnet) { w.s = loop.wrap(w.s + pace * dt); w.speed = pace; w.stride += (0 - w.stride) * Math.min(1, dt * 6); return; }
      let target = pace * w.manner;
      if (w.rest > 0) { w.rest -= dt; target = 0; }
      else if (pace && (w.until -= dt) < 0) { w.until = 8 + this.rand() * 22; w.rest = 2 + this.rand() * 5; }
      // Nobody walks through the person in front, who is on the same side and going the same way.
      const near = Math.min(...this.walkers.map((o, j) => (j !== i && o.walk === w.walk && o.way === w.way ? loop.wrap((o.s - w.s) * w.way) : 99)));
      if (near < 1.6) target = 0;
      w.speed += (target - w.speed) * Math.min(1, dt * 5);
      w.s = loop.wrap(w.s + w.way * w.speed * dt);
      w.gone += w.speed * dt;
      w.stride += (Math.min(1, w.speed / 1.2) - w.stride) * Math.min(1, dt * 6);
    });
  }
}

const round = (v: number) => Math.round(v * 100) / 100;
/** This moment's share of the distance to make up, on top of a step already taken. */
function makeUp(who: { slip: number }, step: number, dt: number) {
  const extra = Math.max(who.slip * Math.min(1, dt * 1.6), -step);
  who.slip = Math.abs(who.slip) < 0.02 ? 0 : who.slip - extra;
  return extra;
}

const towards = (speed: number, target: number, dt: number) => (target > speed ? Math.min(target, speed + PICK_UP * dt) : Math.max(target, speed - BRAKING * dt));

/** Height of the road as it climbs to the level of the rails at a crossing, this far from the middle of the track. */
export const climb = (away: number, low: number, high: number) => { const t = Math.min(1, Math.max(0, (away - 4.7) / 6)); return high + (low - high) * t * t * (3 - 2 * t); };
