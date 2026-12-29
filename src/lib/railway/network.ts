// How trains find their way round a layout, and keep out of each other's way. Distances are centimetres
// at 00 size. Kept free of three.js so it can be tested in Node.

export type Pt = readonly [x: number, z: number];
export type Option = 0 | 1;

/** One end of a section of track: 0 where its points start, 1 where they finish. */
type End = readonly [section: string, end: 0 | 1];

export interface Section {
  points: Pt[];
  /** Only one train at a time may be in a zone. Track that crosses or converges shares one. */
  zones: string[];
  /** The lever setting that leads here, for the diagram. */
  when?: readonly [lever: string, option: Option];
}

/** Where sections meet. With two branches it is a set of points, worked by a lever. */
export interface Joint { stem: End; branches: End[]; lever?: string }

export interface Plan {
  sections: Record<string, Section>;
  joints: Joint[];
  levers: { id: string; name: string; options: readonly [string, string] }[];
  /** Whole lengths of track as they are laid, sidings included. */
  track: Pt[][];
  /** Track that only holds parked wagons. */
  sidings: Pt[][];
  /** Facing 1 is for trains running from the start of the section to its end. */
  signals: { section: string; at: number; facing: 1 | -1 }[];
  /** Where a road crosses with working gates. */
  crossing?: { section: string; at: number };
  /** Where each train's tail stands to begin with. */
  berths: { section: string; tail: number }[];
}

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
  /** Splits the road in two. */
  cut(distance: number): [Pt[], Pt[]] {
    const middle = this.locate(distance), part = (keep: (d: number) => boolean) => this.points.filter((_, i) => keep(this.at[i]));
    return [[...part((d) => d < distance - 0.01), middle], [middle, ...part((d) => d > distance + 0.01)]];
  }
}

/** How far from the points two converging roads are too close for trains to pass. */
export const THROAT = 28;

/** A circuit with two ways through the station. The roads carry on where the shared line ends. */
export function circuitWithLoop(shared: Pt[], roads: [Pt[], Pt[]]): Pick<Plan, "sections" | "joints" | "levers"> {
  const sections: Plan["sections"] = { shared: { points: shared, zones: ["shared"] } };
  const joints: Joint[] = [
    { stem: ["shared", 1], branches: [["in0", 0], ["in1", 0]], lever: "station" },
    { stem: ["shared", 0], branches: [["out0", 1], ["out1", 1]], lever: "station" },
  ];
  roads.forEach((road, i) => {
    const [first, rest] = new Road(road).cut(THROAT), [middle, last] = new Road(rest).cut(new Road(rest).length - THROAT);
    const when = ["station", i as Option] as const, zone = `road${i}`;
    sections[`in${i}`] = { points: first, zones: ["shared", zone], when };
    sections[zone] = { points: middle, zones: [zone], when };
    sections[`out${i}`] = { points: last, zones: ["shared", zone], when };
    joints.push({ stem: [`in${i}`, 1], branches: [[zone, 0]] }, { stem: [zone, 1], branches: [[`out${i}`, 0]] });
  });
  return { sections, joints, levers: [{ id: "station", name: "Points", options: ["Platform 1", "Platform 2"] }] };
}

// Speeds. 60 mph in the real world is about 35 cm a second on a 1:76 layout.
export const MAX_SPEED = 44;
const ACCELERATION = 9;
const BRAKING = 16;
/** How hard a train brakes for something ahead: gently enough to always manage it. */
const PLANNED = BRAKING * 0.6;
/** Trains stop this far from the middle of a crossing whose gates are open to the road. */
const GATE_STOP = 10;
export const scaleMph = (cmPerSecond: number) => (Math.abs(cmPerSecond) * 76.2) / 44.704;

/** Next speed after dt seconds. Something to stop for ahead caps the speed so the train stops short of it. */
export function nextSpeed(speed: number, throttle: number, dt: number, distanceToStop = Infinity) {
  let target = throttle * MAX_SPEED;
  if (target > 0 || speed > 0) target = Math.min(target, Math.sqrt(2 * PLANNED * Math.max(0, distanceToStop)));
  const slowing = Math.abs(target) < Math.abs(speed) || target * speed < 0;
  const change = (slowing ? BRAKING : ACCELERATION) * dt;
  if (speed > 0 && distanceToStop < 0.3) return Math.min(0, target);
  return Math.abs(target - speed) <= change ? target : speed + Math.sign(target - speed) * change;
}

interface Step { id: string; dir: 1 | -1 }
export type Waiting = "signal" | "gates" | "train" | "end" | null;

const round = (v: number) => Math.round(v * 100) / 100;

/** One train on the network. Its path is the sections under it, from tail to front. */
export class Run {
  throttle = 0;
  speed = 0;
  waiting: Waiting = null;
  path: Step[] = [];
  /** Distance of the front of the train from the start of its path. */
  front = 0;
  /** The way ahead that is already promised to this train. */
  ahead: Step[] = [];
  claims = new Set<string>();
  needs: string[] = [];
  /** When it began waiting for another train, so that whoever has waited longest goes first. */
  since = Infinity;
  /** Distance still to make up, forwards or back, to be where someone else sharing this railway has it. */
  slip = 0;
  length: number;
  constructor(length: number) { this.length = length; }
  get tail() { return this.front - this.length; }
}

export class Network {
  readonly runs: Run[] = [];
  signalClear = true;
  /** Whether the crossing gates are shut across the road. Until they are, trains stop short of them. */
  gatesShut = true;
  /** Where the points lie now, and where the levers ask for them to be. */
  readonly points: Record<string, Option> = {};
  readonly wanted: Record<string, Option> = {};
  private readonly roads: Record<string, Road> = {};
  private readonly ends = new Map<string, { joint: Joint; stem: boolean }>();
  private readonly plan: Plan;
  private clock = 0;

  constructor(plan: Plan) {
    this.plan = plan;
    for (const id in plan.sections) this.roads[id] = new Road(plan.sections[id].points);
    for (const l of plan.levers) this.points[l.id] = this.wanted[l.id] = 0;
    for (const joint of plan.joints) {
      this.ends.set(joint.stem.join(), { joint, stem: true });
      for (const b of joint.branches) this.ends.set(b.join(), { joint, stem: false });
    }
  }

  /** Puts trains of these lengths at their starting places. */
  place(lengths: number[]) {
    this.runs.length = 0;
    lengths.forEach((length, i) => {
      const { section, tail } = this.plan.berths[i], run = new Run(length);
      run.path = [{ id: section, dir: 1 }];
      run.front = tail + length;
      this.runs.push(run);
      this.settle(run, true);
    });
  }

  /** Changes a train's length, keeping its front where it is if there is room behind. */
  resize(run: Run, length: number) {
    run.length = length;
    run.ahead = [];
    this.settle(run, true);
  }

  /** The place this far behind the front of the train. */
  locate(run: Run, behind: number): Pt {
    let d = run.front - behind;
    for (const [i, { id, dir }] of run.path.entries()) {
      const road = this.roads[id];
      if (d <= road.length || i === run.path.length - 1) return road.locate(dir > 0 ? d : road.length - d);
      d -= road.length;
    }
    throw new Error("A train has no path");
  }

  advance(dt: number) {
    this.clock += dt;
    // Like a real frame, points stay locked while a train is across them.
    for (const { id } of this.plan.levers) if (this.wanted[id] !== this.points[id] && !this.locked(id)) this.points[id] = this.wanted[id];
    for (const run of this.runs) {
      const way = Math.sign(run.speed) || Math.sign(run.throttle) || 1, [distance, reason] = this.look(run, way as 1 | -1);
      run.speed = way * nextSpeed(way * run.speed, way * run.throttle, dt, distance);
      run.front += this.makeUp(run, way, dt);
      this.settle(run, false);
      run.waiting = run.throttle && Math.abs(run.speed) < 0.2 && distance < 6 ? reason : null;
    }
  }

  /** How far to move now. A train that is out of step runs a little faster or slower, but never backwards. */
  private makeUp(run: Run, way: number, dt: number) {
    const step = run.speed * dt;
    if (!run.slip) return step;
    const wanted = run.slip * Math.min(1, dt * 1.6), extra = way > 0 ? Math.max(wanted, -step) : Math.min(wanted, -step);
    run.slip = Math.abs(run.slip) < 0.02 ? 0 : run.slip - extra;
    return step + extra;
  }

  /** Where the trains and points are now, for someone else's copy of this railway. */
  snapshot() {
    return { points: { ...this.points } as Record<string, number>, runs: this.runs.map((r) => ({ path: r.path.map(({ id, dir }) => [id, dir] as [string, number]), front: round(r.front), speed: round(r.speed) })) };
  }

  /** Falls in with a snapshot this many seconds old. Small differences are made up gently and large ones at once. False if it doesn't fit this layout. */
  restore({ points, runs }: ReturnType<Network["snapshot"]>, age = 0) {
    if (runs.length !== this.runs.length || runs.some((r) => !r.path.length || r.path.some(([id]) => !Object.hasOwn(this.roads, id)))) return false;
    for (const id in this.points) if (points[id] === 0 || points[id] === 1) this.points[id] = points[id];
    runs.forEach((theirs, i) => {
      const run = this.runs[i], front = theirs.front + theirs.speed * age, path = theirs.path.map(([id, dir]) => ({ id, dir: dir as 1 | -1 }));
      const upTo = (steps: Step[], n: number) => steps.slice(0, n).reduce((sum, s) => sum + this.roads[s.id].length, 0);
      const shared = path.findIndex((s) => run.path.some((o) => o.id === s.id && o.dir === s.dir));
      const mine = shared < 0 ? -1 : run.path.findIndex((o) => o.id === path[shared].id && o.dir === path[shared].dir);
      const slip = shared < 0 ? Infinity : front - upTo(path, shared) - (run.front - upTo(run.path, mine));
      run.speed = theirs.speed;
      if (Math.abs(slip) < (Math.abs(theirs.speed) > 2 ? 14 : 1)) { run.slip = Math.abs(slip) < 0.2 ? 0 : slip; return; }
      run.path = path;
      run.front = front;
      run.ahead = [];
      run.slip = 0;
      this.settle(run, true);
    });
    return true;
  }

  /** Whether a train is close enough to the crossing for its gates to be shut. */
  get nearCrossing() {
    if (!this.plan.crossing) return false;
    return this.runs.some((run) => {
      const way = Math.sign(run.speed) || Math.sign(run.throttle);
      if (Math.min(this.toCrossing(run, 1), this.toCrossing(run, -1)) < GATE_STOP + 0.6) return true;
      // Far enough away to shut them before the train would have to slow down.
      return way !== 0 && run.waiting !== "signal" && this.toCrossing(run, way as 1 | -1) < run.speed ** 2 / (2 * PLANNED) + Math.abs(run.speed) * 4 + 32;
    });
  }

  /** How far a train has to go this way to reach the crossing: nothing if it is on it, and endless if it is not on the way. */
  private toCrossing(run: Run, way: 1 | -1) {
    const { section, at } = this.plan.crossing!, inside = (s: Step) => (s.dir > 0 ? at : this.roads[section].length - at);
    let offset = 0;
    for (const s of run.path) {
      if (s.id === section) {
        const d = offset + inside(s), away = way > 0 ? d - run.front : run.tail - d;
        if (d >= run.tail && d <= run.front) return 0;
        if (away > 0) return away;
      }
      offset += this.roads[s.id].length;
    }
    const end = way > 0 ? run.path[run.path.length - 1] : run.path[0], none = new Set<string>();
    let step: Step | null = { id: end.id, dir: (end.dir * way) as 1 | -1 }, left = way > 0 ? offset - run.front : run.tail;
    while (left < 320 && (step = this.next(step, none))) {
      if (step.id === section) return left + inside(step);
      left += this.roads[step.id].length;
    }
    return Infinity;
  }

  locked(lever: string) {
    return this.runs.some((run) => run.path.some((step, i) => {
      const after = run.path[i + 1];
      return after && this.ends.get([step.id, step.dir > 0 ? 1 : 0].join())?.joint.lever === lever;
    }));
  }

  private zones(run: Run) { return new Set([...run.path.flatMap((s) => this.plan.sections[s.id].zones), ...run.claims]); }

  /** Where this train may not go: zones another train is in or has been promised, or has waited longer for. */
  private taken(run: Run, lead: Step) {
    const out = new Set<string>(), mine = new Set([...run.claims, ...this.plan.sections[lead.id].zones]);
    for (const other of this.runs) {
      if (other === run) continue;
      this.zones(other).forEach((z) => out.add(z));
      if (other.since < run.since) other.needs.forEach((z) => { if (!mine.has(z)) out.add(z); });
    }
    return out;
  }

  /** The section after this one. Points follow their lever, unless that way is taken and the other is not. */
  private next({ id, dir }: Step, taken: Set<string>): Step | null {
    const found = this.ends.get([id, dir > 0 ? 1 : 0].join());
    if (!found) return null;
    const { joint, stem } = found, step = ([to, end]: End): Step => ({ id: to, dir: end ? -1 : 1 });
    if (!stem) return step(joint.stem);
    if (!joint.lever) return step(joint.branches[0]);
    const set = this.points[joint.lever], blocked = (b: End) => this.plan.sections[b[0]].zones.some((z) => taken.has(z));
    const [first, second] = [joint.branches[set], joint.branches[1 - set]];
    return step(blocked(first) && !blocked(second) ? second : first);
  }

  /** Looks along the line for the nearest thing to stop for, claiming the way as it goes. */
  private look(run: Run, way: 1 | -1): [distance: number, reason: Waiting] {
    const { path } = run, end = way > 0 ? path[path.length - 1] : path[0], taken = this.taken(run, end);
    let step: Step = { id: end.id, dir: (end.dir * way) as 1 | -1 };
    let left = way > 0 ? path.reduce((n, s) => n + this.roads[s.id].length, 0) - run.front : run.tail;
    const reach = run.speed ** 2 / (2 * PLANNED) + 12;
    let best = Infinity, reason: Waiting = null;
    const signals = () => {
      const { crossing } = this.plan;
      if (crossing && !this.gatesShut && crossing.section === step.id) {
        const d = left - (step.dir > 0 ? this.roads[step.id].length - crossing.at : crossing.at) - GATE_STOP;
        if (d > -0.5 && d < best) { best = d; reason = "gates"; }
      }
      if (this.signalClear) return;
      const { length } = this.roads[step.id];
      for (const s of this.plan.signals) {
        const d = left - (step.dir > 0 ? length - s.at : s.at) - 3;
        if (s.section === step.id && s.facing === step.dir && d > -0.5 && d < best) { best = d; reason = "signal"; }
      }
    };
    run.ahead = [];
    const claims = new Set<string>();
    let needs: string[] = [];
    signals();
    while (left < reach && left < best) {
      const next = this.next(step, taken);
      if (!next) { best = left - 2.5; reason = "end"; break; }
      const here = this.plan.sections[step.id].zones, wants = this.plan.sections[next.id].zones.filter((z) => !here.includes(z));
      if (wants.some((z) => taken.has(z))) { best = left - 1; reason = "train"; if (run.throttle) needs = wants; break; }
      this.plan.sections[next.id].zones.forEach((z) => claims.add(z));
      run.ahead.push(next);
      step = next;
      left += this.roads[next.id].length;
      signals();
    }
    run.claims = claims;
    run.needs = needs;
    run.since = needs.length ? Math.min(run.since, this.clock) : Infinity;
    return [best, reason];
  }

  /** Brings the path back in line with where the train is, adding sections it has reached and dropping ones it has left. */
  private settle(run: Run, anywhere: boolean) {
    const { path } = run, size = (s: Step) => this.roads[s.id].length, none = new Set<string>();
    const onward = (from: Step) => run.ahead.shift() ?? (anywhere ? this.next(from, none) : null);
    let total = path.reduce((n, s) => n + size(s), 0);
    while (run.front > total) {
      const next = onward(path[path.length - 1]);
      if (!next) { run.front = total; break; }
      path.push(next);
      total += size(next);
    }
    while (run.tail < 0) {
      const next = onward({ id: path[0].id, dir: -path[0].dir as 1 | -1 });
      if (!next) { run.front = run.length; if (anywhere) this.settle(run, true); break; }
      path.unshift({ id: next.id, dir: -next.dir as 1 | -1 });
      run.front += size(next);
      total += size(next);
    }
    while (path.length > 1 && run.front <= total - size(path[path.length - 1])) total -= size(path.pop()!);
    while (path.length > 1 && run.tail >= size(path[0])) run.front -= size(path.shift()!);
  }
}
