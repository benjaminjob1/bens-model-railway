import test from "node:test";
import assert from "node:assert/strict";
import { LETTERS, LONGEST, MOST_PEOPLE, makeCode, readCode, readMessage } from "../src/lib/room/protocol.ts";
import { EMPTY_FOR, MemoryStore, Rooms, SILENT } from "../src/lib/room/server.ts";
import { Network } from "../src/lib/railway/network.ts";
import { LOFT_PLANS, toScene } from "../src/lib/railway/loft-plan.ts";
import { SETTINGS, walksOf } from "../src/lib/railway/loft-sets.ts";
import { Traffic, rounded } from "../src/lib/railway/traffic.ts";

const SNAP = { layout: "c", trains: ["pullman"], hour: null, points: { station: 0 }, runs: [{ path: [["road0", 1]], front: 80, speed: 5 }], gate: 0, cars: [], walkers: [] };
function place() {
  let now = 1e6;
  const store = new MemoryStore(() => now), rooms = new Rooms(store, () => now);
  const person = () => {
    const got = [], p = { got, closed: false, last: (t) => got.findLast((m) => m.t === t), all: (t) => got.filter((m) => m.t === t) };
    const line = rooms.connect({ send: (s) => got.push(JSON.parse(s)), close: () => { p.closed = true; } });
    p.say = (m) => line.hear(typeof m === "string" ? m : JSON.stringify(m));
    p.close = () => line.close();
    return p;
  };
  return { store, rooms, person, pass: (ms) => { now += ms; } };
}
const start = async (p, controls = { layout: "c", power0: 45 }) => { await p.say({ t: "start", controls, train: 0 }); return p.last("in").code; };

test("Codes are easy to read out, hard to guess, and read back however they are typed", () => {
  const codes = new Set(Array.from({ length: 2000 }, makeCode));
  assert.ok(codes.size > 1995);
  for (const c of codes) assert.match(c, new RegExp(`^[${LETTERS}]{6}$`));
  for (const typed of ["k7m2qx", " K7M-2QX ", "k7m 2qx", "https://example.com/?room=K7M2QX&x=1"]) assert.equal(readCode(typed), "K7M2QX");
  for (const typed of ["", "K7M2Q", "K7M2Q0", "hello there", "K7M2QXX"]) assert.equal(readCode(typed), "");
});

test("Only messages a real page would send are read", () => {
  const ok = (m) => readMessage(JSON.stringify(m));
  assert.ok(ok({ t: "set", patch: { power0: -60, "lever.station": 1, train1: null }, n: 3 }));
  assert.ok(ok({ t: "at", at: SNAP, lag: 0.1 }));
  for (const bad of [
    { t: "set", patch: { power0: 101 }, n: 1 }, { t: "set", patch: { power0: "45" }, n: 1 }, { t: "set", patch: { nonsense: 1 }, n: 1 }, { t: "set", patch: { constructor: 1 }, n: 1 }, { t: "set", patch: {}, n: 1 },
    { t: "set", patch: { layout: "z" }, n: 1 }, { t: "set", patch: { train0: "<img src=x>" }, n: 1 }, { t: "start", controls: {}, train: 0 }, { t: "start", controls: [], train: 0 },
    { t: "at", at: { ...SNAP, runs: [{ path: [["road0", 1]], front: null, speed: 5 }] }, lag: 0 }, { t: "at", at: { ...SNAP, cars: Array(13).fill({ s: 0, speed: 0, rest: 0, until: 0 }) }, lag: 0 },
    { t: "me", train: 0 }, { t: "other" }, null, 7, "x",
  ]) assert.equal(ok(bad), null, JSON.stringify(bad));
  assert.equal(readMessage("{"), null);
  assert.equal(readMessage(`"${"x".repeat(LONGEST)}"`), null);
  assert.equal(readMessage('{"t":"set","patch":{"__proto__":1},"n":1}'), null);
});

test("Someone starts a room, another joins with the code, and changes reach everyone in one order", async () => {
  const { person } = place(), a = person(), b = person();
  const code = await start(a);
  await a.say({ t: "set", patch: { power0: 70 }, n: 1 });
  await b.say({ t: "join", code: code.toLowerCase(), train: 1 });
  assert.deepEqual([b.last("in").you, b.last("in").host, b.last("in").controls], [2, 1, { layout: "c", power0: 70 }]);
  assert.deepEqual(a.last("people").people, [{ n: 1, train: 0 }, { n: 2, train: 1 }]);
  await Promise.all([a.say({ t: "set", patch: { power0: 10 }, n: 2 }), b.say({ t: "set", patch: { power0: 20 }, n: 1 })]);
  const order = (p) => p.all("set").filter((m) => m.patch.power0 < 50).map((m) => m.patch.power0);
  assert.deepEqual(order(a), order(b));
  await a.say({ t: "at", at: SNAP, lag: 0 });
  await b.say({ t: "at", at: SNAP, lag: 0 });
  assert.equal(b.all("at").length, 1);
  assert.equal(a.all("at").length, 0, "only the host says where things are, and not to itself");
  await b.say({ t: "whistle" });
  assert.equal(a.all("whistle").length, 1);
  assert.equal(b.all("whistle").length, 0);
});

test("When the host leaves or its page sleeps, someone else hosts, and does not lose it when it wakes", async () => {
  const { person, pass } = place(), [a, b, c] = [person(), person(), person()], code = await start(a);
  pass(1000); await b.say({ t: "join", code, train: 0 });
  pass(1000); await c.say({ t: "join", code, train: 0 });
  await a.say({ t: "me", train: 0, live: false });
  assert.equal(c.last("people").host, 2);
  pass(1000); await a.say({ t: "me", train: 0, live: true });
  assert.equal(c.last("people").host, 2);
  await b.close();
  assert.equal(c.last("people").host, 3);
  await c.say({ t: "leave" });
  assert.deepEqual([a.last("people").host, a.last("people").people.length], [1, 1]);
  assert.equal(c.closed, false);
});

test("Rooms are full at eight, and a place comes free when someone goes", async () => {
  const { person } = place(), first = person(), code = await start(first), rest = Array.from({ length: MOST_PEOPLE }, person);
  for (const p of rest) await p.say({ t: "join", code, train: 0 });
  assert.equal(rest.at(-1).last("no").why, "full");
  await rest[2].close();
  await rest.at(-1).say({ t: "join", code, train: 0 });
  assert.equal(rest.at(-1).last("in").you, 4);
});

test("Wrong codes are refused, guessing is cut off, and floods and nonsense end the connection", async () => {
  const { person } = place(), a = person(), b = person(), c = person();
  for (let i = 0; i < 5; i++) await a.say({ t: "join", code: "AAAAAA", train: 0 });
  assert.equal(a.last("no").why, "code");
  assert.equal(a.closed, true);
  await start(b);
  for (let i = 0; i < 100; i++) b.say({ t: "ping", at: 1 });
  assert.equal(b.closed, true);
  await c.say("rubbish");
  assert.equal(c.closed, true);
});

test("The silent are let go, empty rooms are forgotten, and someone coming back can bring a room back", async () => {
  const { person, rooms, pass } = place(), a = person(), code = await start(a);
  pass(SILENT + 1); rooms.sweep();
  assert.equal(a.closed, true);
  await new Promise((r) => setTimeout(r));
  const b = person(); await b.say({ t: "join", code, train: 0 });
  assert.equal(b.last("in").controls.power0, 45, "still there for a while");
  await b.close();
  pass(EMPTY_FOR + 1); rooms.sweep();
  const c = person(); await c.say({ t: "join", code, train: 0 });
  assert.equal(c.last("no").why, "code");
  await c.say({ t: "join", code, train: 0, back: { layout: "a", power0: 5 } });
  assert.deepEqual([c.last("in").code, c.last("in").controls], [code, { layout: "a", power0: 5 }]);
});

for (const id of ["a", "b", "c"]) test(`${id}: a second railway falls in with the first from snapshots and stays there, without jumping`, () => {
  const set = SETTINGS[id], streets = { road: rounded(set.loop, toScene), cars: set.cars, walks: walksOf(set).map(({ corners, people }) => ({ path: rounded(corners, toScene), people, y: 0 })), crossing: id === "c" ? { at: toScene(2036, 719), along: [0, 1] } : undefined };
  const make = () => { const n = new Network(LOFT_PLANS[id]), t = new Traffic(streets); n.place([80, 80]); return { n, t }; }, host = make(), guest = make();
  const step = ({ n, t }, dt) => { n.gatesShut = !LOFT_PLANS[id].crossing || t.shut; n.advance(dt); t.tick(dt, n.nearCrossing); };
  const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), age = 0.1;
  for (const { n, t } of [host, guest]) { t.movement = "life"; t.throttle = 0.6; n.runs.forEach((r) => { r.throttle = 0.5; }); }
  // The guest turns up twelve seconds late, and its frames take a different time.
  for (let i = 0; i < 360; i++) step(host, 1 / 30);
  let sent = null, jumps = 0, worst = 0, off = 0, seen = 0;
  for (let i = 0; i < 30 * 240; i++) {
    if (i === 1500) for (const { n } of [host, guest]) n.wanted[LOFT_PLANS[id].levers[0].id] = 1;
    if (i === 3000) host.n.runs[0].throttle = 0.9;
    if (i === 3004) guest.n.runs[0].throttle = 0.9;
    step(host, 1 / 30);
    if (i % 30 === 0) sent = JSON.parse(JSON.stringify({ ...host.n.snapshot(), ...host.t.snapshot() }));
    const before = guest.n.runs.map((r) => guest.n.locate(r, 0)), cars = guest.t.cars.map((c) => guest.t.road.locate(c.s));
    if (i % 30 === 3) { assert.ok(guest.n.restore(sent, age)); assert.ok(guest.t.restore(sent, age)); }
    const dt = i % 2 ? 0.03 : 0.0366667;
    step(guest, dt);
    if (i < 300) continue;
    guest.n.runs.forEach((r, k) => { const moved = gap(before[k], guest.n.locate(r, 0)); if (moved > 3.2) jumps++; const d = gap(guest.n.locate(r, 0), host.n.locate(host.n.runs[k], 0)); worst = Math.max(worst, d); off += d; seen++; });
    guest.t.cars.forEach((c, k) => { if (gap(cars[k], guest.t.road.locate(c.s)) > 2) jumps++; });
  }
  // Less than the gap between two sleepers and the next.
  assert.ok(off / seen < 1.3, `${off / seen} cm apart on average`);
  assert.ok(worst < 15, `${worst} cm at worst`);
  assert.ok(jumps <= 4, `${jumps} jumps`);
  guest.t.cars.forEach((c, k) => assert.ok(gap(guest.t.road.locate(c.s), host.t.road.locate(host.t.cars[k].s)) < 2));
  assert.equal(guest.n.restore({ points: {}, runs: [] }), false);
  assert.equal(guest.n.restore({ points: {}, runs: guest.n.runs.map(() => ({ path: [["nowhere", 1]], front: 1, speed: 0 })) }), false);
});
