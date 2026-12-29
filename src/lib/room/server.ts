// Looks after rooms for whoever is connected to this server. It knows nothing of how messages travel, so it can be tested in Node.
import { LONGEST, MOST_PEOPLE, makeCode, readMessage, type Controls, type FromServer, type Person, type Snapshot } from "./protocol.ts";

/** A connection, however it is made. */
export interface Socket { send(text: string): void; close(): void }

/** Someone in a room. `since` is when they last began running their railway without a break, or 0 while it is asleep. */
export interface Member { n: number; id: string; train: number; since: number; seen: number }
export type Note =
  | { t: "people"; people: Person[]; host: number }
  | { t: "set"; patch: Controls; from: number; n: number }
  | { t: "at"; at: Snapshot; lag: number; from: number }
  | { t: "whistle"; from: number };

/** Where rooms are kept: in memory for one server, or somewhere that several servers can reach. */
export interface Store {
  /** False if the code is taken, or there are too many rooms. */
  create(code: string, controls: Controls): Promise<boolean>;
  controls(code: string): Promise<Controls | null>;
  merge(code: string, patch: Controls): Promise<void>;
  /** Takes one of the places in a room, unless someone has it. */
  take(code: string, member: Member): Promise<boolean>;
  update(code: string, member: Member): Promise<void>;
  drop(code: string, member: Member): Promise<void>;
  members(code: string): Promise<Member[]>;
  publish(code: string, note: Note): Promise<void>;
  /** Everyone hears notes in the same order. Gives back the way to stop listening. */
  subscribe(code: string, hear: (note: Note) => void): Promise<() => void>;
  /** Forgets rooms that have been empty for a while. */
  tidy(now: number): void;
}

export const EMPTY_FOR = 120_000;
const MOST_ROOMS = 500;

export class MemoryStore implements Store {
  private readonly rooms = new Map<string, { controls: Controls; members: Map<number, Member>; ears: Set<(note: Note) => void>; emptied: number }>();
  private readonly clock: () => number;
  constructor(clock: () => number = Date.now) { this.clock = clock; }
  async create(code: string, controls: Controls) {
    if (this.rooms.has(code) || this.rooms.size >= MOST_ROOMS) return false;
    this.rooms.set(code, { controls: { ...controls }, members: new Map(), ears: new Set(), emptied: this.clock() });
    return true;
  }
  async controls(code: string) { const r = this.rooms.get(code); return r ? { ...r.controls } : null; }
  async merge(code: string, patch: Controls) { const r = this.rooms.get(code); if (r) Object.assign(r.controls, patch); }
  async take(code: string, m: Member) { const r = this.rooms.get(code); if (!r || r.members.has(m.n)) return false; r.members.set(m.n, { ...m }); return true; }
  async update(code: string, m: Member) { const r = this.rooms.get(code); if (r?.members.get(m.n)?.id === m.id) r.members.set(m.n, { ...m }); }
  async drop(code: string, m: Member) { const r = this.rooms.get(code); if (r?.members.get(m.n)?.id === m.id) { r.members.delete(m.n); r.emptied = this.clock(); } }
  async members(code: string) { return [...(this.rooms.get(code)?.members.values() ?? [])]; }
  async publish(code: string, note: Note) { for (const hear of [...(this.rooms.get(code)?.ears ?? [])]) hear(note); }
  async subscribe(code: string, hear: (note: Note) => void) { const ears = this.rooms.get(code)?.ears; ears?.add(hear); return () => { ears?.delete(hear); }; }
  tidy(now: number) { for (const [code, r] of this.rooms) if (!r.members.size && now - r.emptied > EMPTY_FOR) this.rooms.delete(code); }
}

/** Someone is gone after this long without a word. Browsers speak every 10 seconds. */
export const SILENT = 35_000;
/** Messages allowed at once, and each second after that. */
const BURST = 60, STEADY = 25;
/** Wrong codes before a connection is closed. */
const GUESSES = 5;

interface Line { socket: Socket; code: string; me: Member | null; host: number; heard: number; allowance: number; misses: number; work: Promise<void>; queued: number; silence: (() => void) | null; over: boolean }

/** Whoever has been running their railway longest without a break keeps everyone else's in step. */
function hostOf(members: Member[]) {
  const awake = members.filter((m) => m.since > 0);
  return (awake.length ? awake : members).toSorted((a, b) => a.since - b.since || a.n - b.n)[0]?.n ?? 0;
}

export class Rooms {
  private readonly lines = new Set<Line>();
  private readonly store: Store;
  private readonly clock: () => number;
  constructor(store: Store, clock: () => number = Date.now) { this.store = store; this.clock = clock; }
  get connected() { return this.lines.size; }

  /** Starts looking after a connection. Pass on what it says, and when it closes. */
  connect(socket: Socket) {
    const line: Line = { socket, code: "", me: null, host: 0, heard: this.clock(), allowance: BURST, misses: 0, work: Promise.resolve(), queued: 0, silence: null, over: false };
    this.lines.add(line);
    return {
      hear: (raw: string) => {
        const now = this.clock();
        line.allowance = Math.min(BURST, line.allowance + ((now - line.heard) / 1000) * STEADY) - 1;
        line.heard = now;
        // Anyone sending far too much, or things a real page never would, is cut off.
        if (line.over || line.allowance < 0 || line.queued > BURST || raw.length > LONGEST) return this.end(line);
        const message = readMessage(raw);
        if (!message) return this.end(line);
        line.queued++;
        // One thing at a time, in the order they were said.
        line.work = line.work.then(() => (line.over ? undefined : this.act(line, message))).catch(() => this.say(line, { t: "no", why: "down" })).finally(() => { line.queued--; });
        return line.work;
      },
      close: () => this.end(line),
    };
  }

  /** Call every few seconds: hangs up on the silent and forgets empty rooms. */
  sweep() {
    const now = this.clock();
    for (const line of this.lines) if (now - line.heard > SILENT) this.end(line);
    this.store.tidy(now);
  }

  private say(line: Line, message: FromServer) { if (!line.over) try { line.socket.send(JSON.stringify(message)); } catch { this.end(line); } }

  private end(line: Line) {
    if (line.over) return line.work;
    line.over = true;
    this.lines.delete(line);
    try { line.socket.close(); } catch { /* Already closed. */ }
    line.work = line.work.then(() => this.leave(line)).catch(() => {});
    return line.work;
  }

  private async leave(line: Line) {
    const { code, me } = line;
    line.silence?.();
    line.silence = null;
    line.me = null;
    line.code = "";
    if (!me) return;
    await this.store.drop(code, me);
    await this.announce(code);
  }

  /** Who is here, without anyone whose server stopped before they could leave. */
  private async present(code: string) {
    const all = await this.store.members(code), now = this.clock(), gone = all.filter((m) => now - m.seen > SILENT + 10_000);
    for (const m of gone) await this.store.drop(code, m);
    return all.filter((m) => !gone.includes(m)).sort((a, b) => a.n - b.n);
  }
  private async announce(code: string) {
    const members = await this.present(code);
    if (members.length) await this.store.publish(code, { t: "people", people: members.map(({ n, train }) => ({ n, train })), host: hostOf(members) });
  }

  private async enter(line: Line, code: string, train: number) {
    await this.present(code);
    const now = this.clock(), id = crypto.randomUUID();
    for (let n = 1; n <= MOST_PEOPLE; n++) {
      const me: Member = { n, id, train, since: now, seen: now };
      if (!(await this.store.take(code, me))) continue;
      line.me = me;
      line.code = code;
      line.silence = await this.store.subscribe(code, (note) => {
        if (note.t === "people") line.host = note.host;
        else if (note.t !== "set" && note.from === n) return;
        this.say(line, note.t === "at" ? { t: "at", at: note.at, lag: note.lag } : note);
      });
      // Read after listening begins, so that no change can fall in between.
      const members = await this.present(code), controls = (await this.store.controls(code)) ?? {};
      line.host = hostOf(members);
      this.say(line, { t: "in", code, you: n, people: members.map((m) => ({ n: m.n, train: m.train })), host: line.host, controls });
      return this.announce(code);
    }
    this.say(line, { t: "no", why: "full" });
  }

  private async act(line: Line, m: NonNullable<ReturnType<typeof readMessage>>) {
    const { store } = this, { code, me } = line;
    if (m.t === "ping") return this.say(line, { t: "pong", at: m.at });
    if (m.t === "start") {
      if (me) await this.leave(line);
      for (let i = 0; i < 5; i++) { const fresh = makeCode(); if (await store.create(fresh, m.controls)) return this.enter(line, fresh, m.train); }
      return this.say(line, { t: "no", why: "busy" });
    }
    if (m.t === "join") {
      if (me) await this.leave(line);
      if (m.code && m.back && !(await store.controls(m.code))) await store.create(m.code, m.back);
      if (m.code && (await store.controls(m.code))) return this.enter(line, m.code, m.train);
      this.say(line, { t: "no", why: "code" });
      if (++line.misses >= GUESSES) this.end(line);
      return;
    }
    if (!me) return;
    if (m.t === "leave") return this.leave(line);
    if (m.t === "set") { await store.merge(code, m.patch); return store.publish(code, { t: "set", patch: m.patch, from: me.n, n: m.n }); }
    if (m.t === "whistle") return store.publish(code, { t: "whistle", from: me.n });
    if (m.t === "at") { if (line.host === me.n) await store.publish(code, { t: "at", at: m.at, lag: m.lag, from: me.n }); return; }
    // Still here. Others only need telling if something about this person changed.
    const now = this.clock(), changed = me.train !== m.train || me.since > 0 !== m.live;
    line.me = { ...me, train: m.train, since: m.live ? me.since || now : 0, seen: now };
    await store.update(code, line.me);
    if (changed) await this.announce(code);
  }
}
