import type { Controls, FromServer, Person, Refusal, Snapshot, ToServer, Value } from "./protocol";
import { readCode } from "./protocol";

export type Phase = "out" | "joining" | "in" | "back";
export interface RoomView { phase: Phase; code: string; you: number; host: number; people: Person[]; trouble: string }
export interface Engine { awake: boolean; snapshot(): Snapshot; restore(s: Snapshot, age: number): void }

const OUT: RoomView = { phase: "out", code: "", you: 0, host: 0, people: [], trouble: "" };
const TROUBLE: Record<Refusal | "link" | "lost", string> = {
  code: "No room has that code. Check it with whoever sent it, as rooms close soon after everyone leaves.",
  full: "That room is full. Eight people can drive together.",
  busy: "There are too many rooms open just now. Try again in a few minutes.",
  down: "The room could not be reached just now. Try again in a moment.",
  link: "Could not connect. Driving together needs a live connection, which is not working here at the moment.",
  lost: "The connection to the room was lost.",
};
/** Tries before giving up on a code: people may be on different servers for a moment, and the next try can land on the right one. */
const TRIES = 5, RETURNS = 8, SEND_EVERY = 120, SLEEP_AFTER = 5 * 60_000;

/** Tests on this machine can bring their own server. */
function address() {
  const other = (window as { roomAddress?: string }).roomAddress;
  return other && location.hostname === "localhost" ? other : `${location.protocol === "http:" ? "ws" : "wss"}://${location.host}/api/room`;
}

/** One browser's end of a shared railway. The page hands it the controls as they are, and takes other people's changes from it. */
export class RoomLink {
  private view: RoomView = OUT;
  private readonly watchers = new Set<() => void>();
  private readonly ears = new Set<(patch: Controls) => void>();
  private readonly whistles = new Set<() => void>();
  private socket: WebSocket | null = null;
  private timers: ReturnType<typeof setInterval>[] = [];
  private retry: ReturnType<typeof setTimeout> | undefined;
  private sending: ReturnType<typeof setTimeout> | undefined;
  private tries = 0;
  /** What the room last agreed on. */
  private known: Controls = {};
  /** What the page last showed, so that its own changes can be told from changes it has just been given. */
  private readonly shown: Controls = {};
  private waiting: Controls = {};
  /** Changes sent but not yet heard back. Until then this browser's own value stands, whatever others say, so everyone ends up the same. */
  private readonly sent = new Map<string, number>();
  private count = 0;
  private train = 0;
  private lag = 0.05;
  private engine: Engine | null = null;
  private slept: ReturnType<typeof setTimeout> | undefined;

  // For React.
  readonly watch = (f: () => void) => { this.watchers.add(f); return () => { this.watchers.delete(f); }; };
  readonly look = () => this.view;
  readonly before = () => OUT;

  get inside() { return this.view.phase === "in" || this.view.phase === "back"; }
  /** Whoever hosts settles things that only one person should do, such as turning a train round. */
  get leads() { return !this.inside || this.view.host === this.view.you || this.view.phase === "back"; }
  /** A control as the room has it, for parts of the page that are built after joining. */
  value<T extends Value>(key: string, otherwise: T): T { return this.inside && key in this.known ? (this.known[key] as T) : otherwise; }

  /** Tells the room about the controls as this page has them. Safe to call as often as you like: only real changes go anywhere. */
  offer(values: Controls) {
    for (const key in values) {
      const v = values[key], was = this.shown[key];
      if (v === was) continue;
      this.shown[key] = v;
      if (this.echo(key, v)) continue;
      if (!this.inside || v === this.known[key]) continue;
      this.known[key] = this.waiting[key] = v;
    }
    if (Object.keys(this.waiting).length) this.sending ??= setTimeout(this.flush, SEND_EVERY);
  }
  /** Hears about changes that others made. */
  listen(f: (patch: Controls) => void) { this.ears.add(f); return () => { this.ears.delete(f); }; }
  onWhistle(f: () => void) { this.whistles.add(f); return () => { this.whistles.delete(f); }; }
  whistle() { if (this.inside) this.say({ t: "whistle" }); }
  attach(engine: Engine | null) { this.engine = engine; }
  hold(train: number) { if (train !== this.train) { this.train = train; this.hello(); } }

  start() { this.begin(""); }
  join(typed: string) {
    const code = readCode(typed);
    if (code) this.begin(code); else this.show({ ...OUT, trouble: "A code has six letters and numbers, such as K7M2QX." });
  }
  leave(trouble = "") {
    if (this.inside) this.say({ t: "leave" });
    this.hangUp();
    this.known = {};
    this.show({ ...OUT, trouble });
  }

  private show(v: Partial<RoomView>) { this.view = { ...this.view, ...v }; this.watchers.forEach((f) => f()); }
  private say(m: ToServer) { if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(m)); }
  private hello() { if (this.inside) this.say({ t: "me", train: this.train, live: this.engine?.awake ?? false }); }

  private begin(code: string) {
    this.hangUp();
    this.tries = 0;
    this.known = {};
    this.show({ ...OUT, phase: "joining", code });
    this.connect();
  }
  private hangUp() {
    this.timers.forEach(clearInterval);
    this.timers = [];
    clearTimeout(this.retry);
    clearTimeout(this.sending);
    clearTimeout(this.slept);
    this.sending = undefined;
    this.waiting = {};
    this.sent.clear();
    document.removeEventListener("visibilitychange", this.nap);
    const { socket } = this;
    this.socket = null;
    socket?.close();
  }

  private connect() {
    const { code, phase } = this.view, back = phase === "back";
    this.tries++;
    let socket: WebSocket;
    try { socket = new WebSocket(address()); } catch { return this.leave(TROUBLE.link); }
    this.socket = socket;
    socket.onopen = () => {
      if (!code) return this.say({ t: "start", controls: { ...this.shown }, train: this.train });
      // Someone coming back first looks for the others. If the room really has gone, they bring it back as it was.
      this.say({ t: "join", code, train: this.train, ...(back && this.tries > 3 ? { back: this.known } : {}) });
    };
    socket.onmessage = (e) => { if (socket === this.socket) this.hear(JSON.parse(e.data) as FromServer); };
    socket.onclose = () => { if (socket === this.socket) this.again("link"); };
  }

  /** Tries again after a while, or gives up. */
  private again(why: "link" | "code" | "down") {
    const { phase } = this.view, back = phase === "in" || phase === "back";
    this.timers.forEach(clearInterval);
    this.timers = [];
    const { socket } = this;
    this.socket = null;
    socket?.close();
    if (phase === "in") { this.tries = 0; this.sent.clear(); }
    if (this.tries >= (back ? RETURNS : why === "link" ? 3 : TRIES)) return this.leave(back ? TROUBLE.lost : TROUBLE[why]);
    this.show({ phase: back ? "back" : "joining" });
    clearTimeout(this.retry);
    this.retry = setTimeout(() => this.connect(), Math.min(15_000, 400 * 2 ** Math.min(5, this.tries) * (0.7 + Math.random() * 0.6)));
  }

  private hear(m: FromServer) {
    if (m.t === "no") return m.why === "code" || m.why === "down" ? this.again(m.why) : this.leave(TROUBLE[m.why]);
    if (m.t === "in") {
      const mine = this.waiting;
      this.tries = 0;
      this.show({ phase: "in", code: m.code, you: m.you, host: m.host, people: m.people, trouble: "" });
      // Anything changed here while the connection was down still counts.
      this.known = { ...m.controls, ...mine };
      this.tell({ ...m.controls, ...mine });
      this.timers = [setInterval(() => this.hello(), 10_000), setInterval(this.lead, 1000), setInterval(() => this.say({ t: "ping", at: performance.now() }), 20_000)];
      this.say({ t: "ping", at: performance.now() });
      if (Object.keys(mine).length) this.flush();
      document.addEventListener("visibilitychange", this.nap);
      return;
    }
    if (m.t === "people") return this.show({ people: m.people, host: m.host });
    if (m.t === "pong") { this.lag = Math.min(2, Math.max(0, (performance.now() - m.at) / 2000)); return; }
    if (m.t === "whistle") return this.whistles.forEach((f) => f());
    if (m.t === "at") return this.engine?.restore(m.at, m.lag + this.lag);
    if (m.from === this.view.you) { for (const key in m.patch) if (this.sent.get(key) === m.n) this.sent.delete(key); return; }
    const news = Object.fromEntries(Object.entries(m.patch).filter(([key]) => !this.sent.has(key) && !(key in this.waiting)));
    Object.assign(this.known, news);
    this.tell(news);
  }
  /** Whether a value just shown is one that others set a moment ago, which must not go back to them as if it were new. */
  private echo(key: string, v: Value) {
    const given = this.given.get(key), i = given?.findIndex((g) => g.v === v && performance.now() - g.at < 1500) ?? -1;
    if (given && i >= 0) given.splice(0, i + 1);
    return i >= 0;
  }
  private readonly given = new Map<string, { v: Value; at: number }[]>();
  private tell(patch: Controls) {
    for (const key in patch) if (patch[key] !== this.shown[key]) this.given.set(key, [...(this.given.get(key) ?? []).slice(-20), { v: patch[key], at: performance.now() }]);
    if (Object.keys(patch).length) this.ears.forEach((f) => f(patch));
  }

  private readonly flush = () => {
    this.sending = undefined;
    // Kept for later if the connection is down.
    if (this.view.phase !== "in" || !Object.keys(this.waiting).length) return;
    const n = ++this.count;
    for (const key in this.waiting) this.sent.set(key, n);
    this.say({ t: "set", patch: this.waiting, n });
    this.waiting = {};
  };

  /** The host shows the others where everything is. */
  private readonly lead = () => {
    const { view, engine } = this;
    if (view.host === view.you && view.people.length > 1 && engine?.awake) this.say({ t: "at", at: engine.snapshot(), lag: this.lag });
    // Falling asleep or waking changes who should host, so say so at once.
    const awake = engine?.awake ?? false;
    if (awake !== this.wasAwake) { this.wasAwake = awake; this.hello(); }
  };
  private wasAwake = true;

  /** A page left in the background for minutes lets go of its connection, and picks it up again when looked at. */
  private readonly nap = () => {
    clearTimeout(this.slept);
    if (document.hidden) this.slept = setTimeout(() => { if (this.view.phase !== "in") return; this.timers.forEach(clearInterval); this.timers = []; this.show({ phase: "back" }); const { socket } = this; this.socket = null; socket?.close(); }, SLEEP_AFTER);
    else if (this.view.phase === "back" && !this.socket) { clearTimeout(this.retry); this.tries = 0; this.connect(); }
  };
}
