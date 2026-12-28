// What people sharing a railway say to each other. Used by the browser and the server, and free of both so it can be tested in Node.
// Nothing here identifies anyone: people are only Driver 1, Driver 2 and so on.

import { isMix } from "../railway/mix.ts";

export const MOST_PEOPLE = 8;
/** Longest message allowed, in characters. A full snapshot of positions is under 3,000. */
export const LONGEST = 8000;

export type Value = string | number | boolean | null;
export type Controls = Record<string, Value>;
type Rule = (v: unknown) => boolean;

const whole = (low: number, high: number): Rule => (v) => Number.isInteger(v) && (v as number) >= low && (v as number) <= high;
const flag: Rule = (v) => typeof v === "boolean";
const one = (...of: Value[]): Rule => (v) => of.includes(v as Value);
const name: Rule = (v) => typeof v === "string" && /^[a-z0-9-]{1,20}$/.test(v);

/**
 * Everything that people in a room share, and what each may be set to. To share another control, add it here and
 * include it in the values given to `room.offer` and the changes taken from `room.listen`.
 */
export const SHARED: Record<string, Rule> = {
  layout: one("a", "b", "c", "d", "e", "f", "g", "harbour"), mix: isMix,
  train0: name, train1: (v) => v === null || name(v),
  power0: whole(-60, 100), power1: whole(-60, 100),
  signal: flag, "lever.station": one(0, 1), "lever.storage": one(0, 1), "lever.in": one(0, 1), "lever.out": one(0, 1),
  light: whole(0, 100), lamps: flag,
  cycle: flag, dayLength: (v) => typeof v === "number" && v >= 1 && v <= 10,
  projector: flag, scene: one("coast", "moor", "sunset", "night"), aim: one("end", "left", "right"), mapped: flag, beam: flag,
  road: whole(0, 100), movement: one("magnet", "life"), people: flag, magnets: flag,
};

/** Letters and digits that cannot be mistaken for each other. */
export const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 6;
export function makeCode() {
  let out = "";
  while (out.length < CODE_LENGTH) for (const b of crypto.getRandomValues(new Uint8Array(12))) if (b < 248 && out.length < CODE_LENGTH) out += LETTERS[b % LETTERS.length];
  return out;
}
/** Reads a code however it was typed: any case, with spaces or dashes, or a whole invite link. Empty if it cannot be one. */
export function readCode(typed: string) {
  const link = /[?&]room=([^&#\s]+)/i.exec(typed), code = (link ? link[1] : typed).toUpperCase().replace(/[^A-Z0-9]/g, "");
  return code.length === CODE_LENGTH && [...code].every((c) => LETTERS.includes(c)) ? code : "";
}

/** One end of the section list a train stands on: its id, and which way the train faces along it. */
export interface TrainAt { path: [id: string, dir: number][]; front: number; speed: number }
export interface CarAt { s: number; speed: number; rest: number; until: number }
export interface WalkerAt { s: number; way: number; rest: number; until: number }
/** Where everything is, from whoever is hosting. */
export interface Snapshot { layout: string; trains: string[]; /** Time of day, while the day and night cycle runs. */ hour: number | null; points: Record<string, number>; runs: TrainAt[]; gate: number; cars: CarAt[]; walkers: WalkerAt[] }

export type ToServer =
  | { t: "start"; controls: Controls; train: number }
  /** With `back`, someone returning after losing the connection, who can bring the room back if it has gone. */
  | { t: "join"; code: string; train: number; back?: Controls }
  | { t: "set"; patch: Controls; n: number }
  | { t: "me"; train: number; live: boolean }
  | { t: "at"; at: Snapshot; lag: number }
  | { t: "whistle" } | { t: "ping"; at: number } | { t: "leave" };
export interface Person { n: number; train: number }
export type Refusal = "code" | "full" | "busy" | "down";
export type FromServer =
  | { t: "in"; code: string; you: number; people: Person[]; host: number; controls: Controls }
  | { t: "people"; people: Person[]; host: number }
  | { t: "set"; patch: Controls; from: number; n: number }
  | { t: "at"; at: Snapshot; lag: number } | { t: "whistle"; from: number } | { t: "pong"; at: number } | { t: "no"; why: Refusal };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const number = (v: unknown, low = -1e5, high = 1e5): v is number => typeof v === "number" && v >= low && v <= high;
const list = (v: unknown, most: number, ok: (item: unknown) => boolean) => Array.isArray(v) && v.length <= most && v.every(ok);

/** Only known controls with allowed values. Null if there is anything else in it. */
export function readControls(v: unknown): Controls | null {
  if (!isObject(v)) return null;
  for (const key in v) if (!Object.hasOwn(SHARED, key) || !SHARED[key](v[key])) return null;
  return Object.fromEntries(Object.entries(v)) as Controls;
}
const isSnapshot = (v: unknown): v is Snapshot => isObject(v) && SHARED.layout(v.layout) && list(v.trains, 2, name) && (v.hour === null || number(v.hour, 0, 24)) && number(v.gate, 0, 1)
  && isObject(v.points) && Object.keys(v.points).length <= 6 && Object.entries(v.points).every(([k, p]) => name(k) && (p === 0 || p === 1))
  && list(v.runs, 2, (r) => isObject(r) && number(r.front) && number(r.speed, -60, 60) && list(r.path, 16, (p) => Array.isArray(p) && p.length === 2 && typeof p[0] === "string" && p[0].length <= 20 && (p[1] === 1 || p[1] === -1)))
  && list(v.cars, 12, (c) => isObject(c) && number(c.s) && number(c.speed, 0, 60) && number(c.rest) && number(c.until))
  && list(v.walkers, 60, (w) => isObject(w) && number(w.s) && (w.way === 1 || w.way === -1) && number(w.rest) && number(w.until));

/** Reads a message from a browser. Null if it is not exactly one of those above. */
export function readMessage(raw: string): ToServer | null {
  if (raw.length > LONGEST) return null;
  let m: unknown;
  try { m = JSON.parse(raw); } catch { return null; }
  if (!isObject(m)) return null;
  const train = number(m.train, 0, 1) ? Math.round(m.train) : 0;
  switch (m.t) {
    case "start": { const controls = readControls(m.controls); return controls?.layout ? { t: "start", controls, train } : null; }
    case "join": {
      const code = typeof m.code === "string" ? readCode(m.code) : "", back = m.back === undefined ? undefined : readControls(m.back);
      return back === null ? null : { t: "join", code, train, ...(back?.layout ? { back } : {}) };
    }
    case "set": { const patch = readControls(m.patch); return patch && Object.keys(patch).length && number(m.n, 0, 1e9) ? { t: "set", patch, n: m.n } : null; }
    case "me": return typeof m.live === "boolean" ? { t: "me", train, live: m.live } : null;
    case "at": return isSnapshot(m.at) && number(m.lag, 0, 5) ? { t: "at", at: m.at, lag: m.lag } : null;
    case "ping": return number(m.at, 0, 1e15) ? { t: "ping", at: m.at } : null;
    case "whistle": case "leave": return { t: m.t };
    default: return null;
  }
}
