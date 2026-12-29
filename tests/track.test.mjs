import test from "node:test";
import assert from "node:assert/strict";
import { Network, Road, nextSpeed, scaleMph } from "../src/lib/railway/network.ts";
import { HARBOUR } from "../src/lib/railway/track.ts";
import { BASE, LOFT, LOFT_PLANS, fromScene, toScene } from "../src/lib/railway/loft-plan.ts";
import { OUTLINES, SETTINGS, walksOf } from "../src/lib/railway/loft-sets.ts";
import { MIXES, PLACES, SECTIONS, USUAL_MIX, isMix, putIn, sectionAt } from "../src/lib/railway/mix.ts";
import { compose } from "../src/lib/railway/modular.ts";
import { readGround } from "../src/lib/railway/scenic-data.ts";
import { HALF, WALL, mouthsOf, openMouths } from "../src/lib/railway/tunnel-mouths.ts";
import beach from "../src/lib/railway/scenic-d.json" with { type: "json" };
import mountain from "../src/lib/railway/scenic-e.json" with { type: "json" };
import canal from "../src/lib/railway/scenic-f.json" with { type: "json" };
import { Traffic, rounded } from "../src/lib/railway/traffic.ts";
import { clockText, hourFor, hoursPassed, skyAt } from "../src/lib/railway/clock.ts";
import { PLANES, THROW, coverage, lens, meets, ray, seen } from "../src/lib/railway/projector-plan.ts";

const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const PLANS = { harbour: HARBOUR, ...LOFT_PLANS };
const SHORT = { a: 85, b: 139, c: 139, d: 139, e: 139, f: 139, g: 139, harbour: 88 };

for (const [name, plan] of Object.entries(PLANS)) {
  test(`${name}: every piece of track meets the next, in line`, () => {
    const at = ([id, end]) => { const p = plan.sections[id].points, q = end ? p.slice(-2).reverse() : p; return [q[0], Math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0])]; };
    for (const { stem, branches } of plan.joints) for (const b of branches) {
      const [p, a] = at(stem), [q, c] = at(b);
      // Set track never meets perfectly. Two millimetres is what the real rail joiners would take up.
      assert.ok(gap(p, q) < 0.2, `${stem} to ${b} is ${gap(p, q)} cm apart`);
      assert.ok(Math.cos(a - c) < -0.98, `${stem} to ${b} has a kink`);
    }
  });

  test(`${name}: two trains run for ten minutes without touching, stopping for good or jumping`, () => {
    let seed = 3;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const n = new Network(plan), length = SHORT[name], far = [0, 0];
    n.place([length, length]);
    n.runs.forEach((r) => { r.throttle = 0.45; });
    const spots = (r) => Array.from({ length: Math.floor(length / 4) + 1 }, (_, i) => n.locate(r, i * 4));
    let before = n.runs.map(spots), still = [0, 0];
    for (let i = 0; i < 18000; i++) {
      // Someone keeps changing the levers and the controllers.
      if (i % 400 === 0) for (const l of plan.levers) n.wanted[l.id] = rand() < 0.5 ? 0 : 1;
      if (i % 700 === 0) for (const r of n.runs) r.throttle = Math.sign(r.throttle) * (0.3 + rand() * 0.7);
      if (name !== "a" && i % 2500 === 2499) for (const r of n.runs) if (rand() < 0.5) r.throttle *= -1;
      n.advance(1 / 30);
      const now = n.runs.map(spots);
      n.runs.forEach((r, k) => {
        if (r.waiting === "end") r.throttle *= -1;
        far[k] += gap(now[k][0], before[k][0]);
        still[k] = Math.abs(r.speed) < 0.2 ? still[k] + 1 : 0;
        assert.ok(still[k] < 30 * 120, `train ${k + 1} stuck after ${i / 30} s, waiting for ${r.waiting}: ${JSON.stringify(n.runs.map((q) => [q.path, q.front, q.throttle, q.needs, [...q.claims], q.since]))}`);
        now[k].forEach((p, j) => assert.ok(gap(p, before[k][j]) < 2, `train ${k + 1} jumped at ${i / 30} s`));
      });
      if (i % 5 === 0) for (const p of now[0]) for (const q of now[1]) assert.ok(gap(p, q) > 4.2, `trains ${gap(p, q).toFixed(1)} cm apart at ${i / 30} s`);
      before = now;
    }
    assert.ok(far[0] > 3000 && far[1] > 3000, `only ran ${far}`);
  });
}

test("the loft track stays on the boards and clear of the hatch", () => {
  const [[x1, y0], [x0, y1]] = [toScene(LOFT.gap[0], LOFT.gap[1]), toScene(LOFT.gap[2], LOFT.gap[3])];
  for (const plan of Object.values(LOFT_PLANS)) for (const [x, z] of plan.track.flat()) {
    assert.ok(Math.abs(x) < LOFT.width / 20 - 5 && Math.abs(z) < LOFT.depth / 20 - 2, `too near the edge at ${x}, ${z}`);
    assert.ok(x < x0 - 5 || x > x1 + 5 || z < y0 - 5 || z > y1 + 5, `too near the hatch at ${x}, ${z}`);
  }
});

test("plan C's loop holds the longest train clear of the points", () => {
  for (const id of ["road0", "road1"]) assert.ok(new Road(LOFT_PLANS.c.sections[id].points).length > 139);
});

test("points stay locked while a train is across them", () => {
  const n = new Network(HARBOUR);
  n.place([80]);
  const [run] = n.runs;
  run.throttle = 0.5;
  while (run.path.at(-1).id !== "shared") n.advance(1 / 30);
  n.wanted.station = 1;
  n.advance(1 / 30);
  assert.equal(n.points.station, 0);
  while (n.locked("station")) n.advance(1 / 30);
  n.advance(1 / 30);
  assert.equal(n.points.station, 1);
  while (run.path.at(-1).id === "shared") n.advance(1 / 30);
  assert.equal(run.path.at(-1).id, "in1", "takes the road the points are set for");
});

test("on plan B a train crosses between the circuits when the points are set", () => {
  const n = new Network(LOFT_PLANS.b);
  n.place([60]);
  n.runs[0].throttle = 0.6;
  n.wanted.in = 1;
  const seen = new Set();
  for (let i = 0; i < 3000; i++) { n.advance(1 / 30); n.runs[0].path.forEach((s) => seen.add(s.id)); if (seen.has("innerRound")) n.wanted.out = 1; }
  assert.deepEqual([...seen].sort(), ["across", "back", "innerRound", "innerTop", "outerRound"]);
});

test("every signal stands beside its track, and stops a train", () => {
  for (const [name, plan] of Object.entries(PLANS)) plan.signals.forEach((s, i) => {
    const road = new Road(plan.sections[s.section].points), at = road.locate(s.at), on = road.locate(s.at + s.facing);
    if (plan.posts) {
      const { x, y, heading } = plan.posts[i], post = toScene(x, y), a = (heading * Math.PI) / 180;
      assert.ok(gap(at, post) < 5.5 && gap(at, post) > 4, `${name} signal ${i} is ${gap(at, post)} from the line`);
      assert.ok(gap([on[0] - at[0], on[1] - at[1]], [-Math.cos(a), Math.sin(a)]) < 0.05, `${name} signal ${i} faces the wrong way`);
    } else assert.ok(gap(at, [80, 50]) < 0.2);
  });
  for (const plan of Object.values(PLANS)) {
    const n = new Network(plan);
    n.signalClear = false;
    n.place([60]);
    n.runs[0].throttle = 1;
    for (let i = 0; i < 3000 && n.runs[0].waiting !== "signal"; i++) n.advance(1 / 60);
    const s = plan.signals[0], [run] = n.runs, stop = new Road(plan.sections[s.section].points).locate(s.at);
    assert.equal(run.waiting, "signal");
    assert.ok(gap(n.locate(run, 0), stop) < 5 && gap(n.locate(run, 0), stop) > 2);
    n.signalClear = true;
    n.advance(0.1);
    assert.ok(run.speed > 0);
  }
});

test("at the end of the line a train stops at the buffers and can come back", () => {
  const n = new Network(LOFT_PLANS.a);
  n.place([60]);
  const [run] = n.runs;
  run.throttle = 1;
  for (let i = 0; i < 3000 && run.waiting !== "end"; i++) n.advance(1 / 60);
  assert.equal(run.waiting, "end");
  assert.ok(gap(n.locate(run, 0), LOFT_PLANS.a.sections.store0.points.at(-1)) < 4);
  run.throttle = -1;
  n.advance(0.5);
  assert.equal(run.waiting, null);
  for (let i = 0; i < 3000 && run.waiting !== "end"; i++) n.advance(1 / 60);
  assert.ok(gap(n.locate(run, 60), LOFT_PLANS.a.sections.station0.points[0]) < 4);
});

test("a train that gets longer keeps its place", () => {
  const n = new Network(LOFT_PLANS.c);
  n.place([60]);
  n.runs[0].throttle = 0.5;
  for (let i = 0; i < 900; i++) n.advance(1 / 30);
  const front = n.locate(n.runs[0], 0);
  n.resize(n.runs[0], 139);
  assert.ok(gap(front, n.locate(n.runs[0], 0)) < 0.01);
});

test("braking and scale speed", () => {
  let speed = 44, left = 150;
  for (let i = 0; i < 2400; i++) { speed = nextSpeed(speed, 1, 1 / 60, left); left -= speed / 60; }
  assert.ok(left > -0.05 && left < 2, `stopped with ${left} cm left`);
  assert.ok(nextSpeed(0, 1, 0.1) > 0);
  assert.ok(Math.abs(scaleMph(35.2) - 60) < 0.1);
});

const STREETS = Object.fromEntries(Object.entries({ ...SETTINGS, ...OUTLINES }).map(([id, set]) => [id, {
  road: rounded(set.loop, toScene), cars: set.cars, walks: walksOf(set).map(({ corners, people, platform }) => ({ path: rounded(corners, toScene), people, y: platform ? 1.7 : 0.25 })),
  crossing: id === "c" ? { at: toScene(set.crossing[0], set.crossing[1]), along: [0, 1] } : undefined,
}]));

test("The crossing on the plan is where the road goes over the track", () => {
  const { section, at } = LOFT_PLANS.c.crossing;
  assert.ok(gap(new Road(LOFT_PLANS.c.sections[section].points).locate(at), STREETS.c.crossing.at) < 0.1);
});

for (const [id, streets] of Object.entries(STREETS)) for (const movement of ["magnet", "life"]) {
  test(`${id}: on the ${movement} system cars keep apart, clear of the trains and off the crossing when one comes, for ten minutes`, () => {
    const t = new Traffic(streets), n = new Network(LOFT_PLANS[id]), track = LOFT_PLANS[id].track.flat(), far = t.cars.map(() => 0);
    let crossed = 0, held = 0, stopped = 0;
    n.place([SHORT[id], SHORT[id]]);
    t.movement = movement;
    for (let i = 0; i < 18000; i++) {
      const phase = Math.floor(i / 1500);
      n.runs.forEach((r, k) => { r.throttle = [0.45, 0.9, -0.5, 0.2, 0, 1][(phase + k) % 6]; });
      n.signalClear = phase % 5 !== 3;
      t.throttle = [0.4, 1, 0.15, 0.7, 0][phase % 5];
      const before = t.cars.map((c) => c.s);
      n.gatesShut = t.shut;
      n.advance(1 / 30);
      t.tick(1 / 30, n.nearCrossing);
      const front = t.cars.map((c) => t.road.locate(c.s)), trains = n.runs.flatMap((r) => Array.from({ length: Math.ceil(r.length / 2) + 1 }, (_, k) => n.locate(r, Math.min(r.length, k * 2))));
      t.cars.forEach((c, k) => {
        const moved = t.road.wrap(c.s - before[k]);
        assert.ok(moved < 1.2, `car ${k} jumped ${moved} at ${i}`);
        far[k] += moved;
        for (let j = 0; j < k; j++) assert.ok(gap(front[k], front[j]) > 2.5, `cars ${j} and ${k} touch at ${i}`);
        for (const p of trains) if (Math.abs(p[0] - front[k][0]) < 6 && Math.abs(p[1] - front[k][1]) < 6) assert.ok(gap(p, front[k]) > 4.4, `a train is ${gap(p, front[k])} from car ${k} at ${i}`);
        if (id !== "c") for (const p of track) if (Math.abs(p[0] - front[k][0]) < 5) assert.ok(gap(p, front[k]) > 5);
      });
      if (id === "c") { crossed += n.runs.some((r) => r.waiting === "gates"); held += t.shut; stopped += t.cars.some((c) => c.speed < 0.1); }
    }
    assert.ok(far.every((d) => d > 600), `cars went ${far}`);
    if (id === "c") { assert.ok(held > 500 && held < 16000 && stopped > 100, `gates shut for ${held}`); assert.ok(crossed < 900, `trains waited ${crossed} frames for the gates`); }
  });
}

test("People walk apart, or glide evenly spaced on the magnets, and everything stops at no speed", () => {
  for (const movement of ["life", "magnet"]) {
    const t = new Traffic(STREETS.c);
    t.movement = movement; t.throttle = 0.4;
    for (let i = 0; i < 6000; i++) {
      t.tick(1 / 30, false);
      if (i % 10 === 0) t.walkers.forEach((a, k) => t.walkers.slice(0, k).forEach((b) => {
        if (a.walk === b.walk && (movement === "magnet" || a.way === b.way)) assert.ok(gap(t.walks[a.walk].loop.locate(a.s), t.walks[a.walk].loop.locate(b.s)) > 0.7, `${movement} at ${i}`);
      }));
    }
    assert.equal(t.walkers.some((w) => w.stride > 0.1), movement === "life", "only walkers move their legs");
    t.throttle = 0;
    for (let i = 0; i < 300; i++) t.tick(1 / 30, false);
    const at = JSON.stringify([t.cars.map((c) => c.s), t.walkers.map((w) => Math.round(w.s * 100))]);
    t.tick(1 / 30, false);
    assert.equal(JSON.stringify([t.cars.map((c) => c.s), t.walkers.map((w) => Math.round(w.s * 100))]), at);
  }
});

test("Day follows night smoothly, with the lamps on from dusk to dawn", () => {
  let before = skyAt(24);
  for (let h = 0; h < 24; h += 0.01) {
    const now = skyAt(h);
    assert.ok(now.light >= 0 && now.light <= 1 && Math.abs(now.light - before.light) < 0.02, `light jumps at ${h}`);
    assert.ok(Math.hypot(...now.from.map((v, i) => v - before.from[i])) < 2 && now.from[1] > 60, `the sun jumps at ${h}`);
    before = now;
  }
  assert.deepEqual([0, 5, 12, 23].map((h) => [skyAt(h).light, skyAt(h).lamps]), [[0, true], [0, true], [1, false], [0, true]]);
  assert.ok(skyAt(7).from[0] > 100 && skyAt(19.5).from[0] < -100);
  for (const light of [0, 0.3, 0.5, 0.9, 1]) assert.ok(Math.abs(skyAt(hourFor(light)).light - light) < 0.01);
  assert.equal(hoursPassed(120, 2), 24);
  assert.deepEqual([0, 6.51, 23.99, 24].map(clockText), ["00:00", "06:30", "23:55", "00:00"]);
});

test("One projector fills most of the wall it is aimed at, and never all of them", () => {
  for (const aim of ["end", "left", "right"]) {
    const share = coverage(aim), { from, half } = lens(aim);
    assert.ok(Math.abs(1 / (2 * half[0]) - THROW) < 1e-9 && Math.abs(half[0] / half[1] - 16 / 9) < 1e-9, "a real picture shape");
    for (const p of PLANES) assert.ok(p.n[0] * from[0] + p.n[1] * from[1] + p.n[2] * from[2] < p.d - 8, `room for the projector by the ${p.name}`);
    assert.ok(share[aim] > 0.65, `${aim} is ${share[aim]}`);
    assert.ok(share.whole > 0.25 && share.whole < 0.5, `${share.whole} of everything`);
  }
  assert.equal(coverage("left").right, 0, "nothing reaches the wall behind it");
  assert.ok(Math.abs(coverage("left").left - coverage("right").right) < 0.02);
});

test("Light from the projector lands on a wall, and that spot is back where it was in the picture", () => {
  for (const aim of ["end", "left", "right"]) for (const u of [-0.9, 0, 0.7]) for (const v of [-0.8, 0.1, 0.9]) {
    const l = lens(aim), hit = meets(l.from, ray(l, u, v));
    if (!hit) continue;
    const back = seen(l, hit.at);
    assert.ok(Math.abs(back[0] - u) < 1e-6 && Math.abs(back[1] - v) < 1e-6);
    for (const p of PLANES) assert.ok(p.n[0] * hit.at[0] + p.n[1] * hit.at[1] + p.n[2] * hit.at[2] <= p.d + 1e-6, "inside the loft");
  }
  assert.equal(meets([0, 50, 0], [0, 0, 1]), null, "the open side has no wall");
});

test("Swapping a section keeps every place filled with something that fits", () => {
  assert.ok(MIXES.every(([, mix]) => isMix(mix)));
  let mix = USUAL_MIX;
  for (const place of PLACES) for (const s of SECTIONS.filter((q) => q.kind === place.kind)) { mix = putIn(mix, place.id, s.id); assert.ok(isMix(mix), mix); assert.equal(sectionAt(mix, place.id), s.id); }
  for (const bad of ["", "beach", "beach.beach.headland.mountain.village", "river_viaduct.beach.headland.headland.village", 3, null]) assert.equal(isMix(bad), false);
});

test("no hill covers the track or a tunnel mouth, on any scenic plan or mix, and every tunnel is covered", () => {
  let mixes = [[]];
  for (const { kind } of PLACES) mixes = mixes.flatMap((m) => SECTIONS.filter((s) => s.kind === kind && !m.includes(s.id)).map((s) => [...m, s.id]));
  assert.equal(mixes.length, 72);
  const plans = [["d", beach], ["e", mountain], ["f", canal]].map(([id, { ground, ...rest }]) => [id, id, { ...rest, ground: readGround(ground) }]);
  for (const m of mixes) plans.push(["g", m.join("."), compose(m.join("."))]);
  const track = Object.fromEntries("defg".split("").map((id) => [id, LOFT_PLANS[id].track.flat().map(([x, z]) => fromScene(x, z))]));
  for (const [id, name, drawn] of plans) {
    const d = openMouths(drawn, BASE[id], track[id]), { z, cols, rows, step } = d.ground, inside = d.tunnels.flatMap((t) => t.lines.flat());
    const height = (x, y) => z[Math.min(rows - 1, Math.max(0, Math.round(y / step))) * cols + Math.min(cols - 1, Math.max(0, Math.round(x / step)))] - BASE[id];
    for (const [x, y] of track[id]) {
      if (inside.some(([a, b]) => Math.hypot(a - x, b - y) < 14)) continue;
      for (const [u, v] of [[0, 0], [16, 0], [-16, 0], [0, 16], [0, -16]]) assert.ok(height(x + u, y + v) < 3, `${name}: land ${height(x + u, y + v)} above the track at ${Math.round(x)}, ${Math.round(y)}`);
    }
    for (const { x, y, c, s } of mouthsOf(d)) {
      for (const v of [-HALF + 4, 0, HALF - 4]) {
        assert.ok(height(x - 12 * c - v * s, y - 12 * s + v * c) < 3, `${name}: the mouth at ${x}, ${y} is blocked`);
        for (let u = 24; u < 100; u += 10) assert.ok(height(x + u * c - v * s, y + u * s + v * c) > WALL - 4, `${name}: the tunnel shows at ${x}, ${y}`);
      }
    }
  }
});
