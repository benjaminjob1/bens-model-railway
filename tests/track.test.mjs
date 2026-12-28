import test from "node:test";
import assert from "node:assert/strict";
import { Circuit, PLATFORM_ROADS, SHARED, SIGNAL_AT, SIGNAL_X, nextSpeed, scaleMph } from "../src/lib/railway/track.ts";

const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

test("the circuit closes for both platforms", () => {
  for (const platform of [1, 2]) {
    const road = PLATFORM_ROADS[platform];
    assert.ok(gap(SHARED.at(-1), road[0]) < 0.01);
    assert.ok(gap(road.at(-1), SHARED[0]) < 0.01);
    const c = new Circuit();
    c.platform = platform;
    for (let d = 0; d < c.length; d += 0.5) assert.ok(gap(c.locate(d), c.locate(d + 0.5)) <= 0.51, `jump at ${d}`);
  }
});

test("points stay locked while any part of a train is in the station", () => {
  const c = new Circuit(), train = 80;
  c.wanted = 2;
  assert.equal(c.trySetPoints(20, train), false, "tail still in the station");
  assert.equal(c.trySetPoints(c.length - 10, train), false, "front in the station");
  const before = c.locate(200);
  assert.equal(c.trySetPoints(200, train), true);
  assert.deepEqual(c.locate(200), before, "a clear train does not move when the points change");
});

test("the signal stands where its distance says", () => {
  const [x, z] = new Circuit().locate(SIGNAL_AT);
  assert.ok(Math.abs(x - SIGNAL_X) < 0.2 && Math.abs(z - 50) < 0.01);
});

test("a train at full speed stops before a signal at danger, and starts again when it clears", () => {
  let speed = 44, left = 150;
  for (let i = 0; i < 2400; i++) { speed = nextSpeed(speed, 1, 1 / 60, left); left -= speed / 60; }
  assert.ok(left > -0.05 && left < 2, `stopped with ${left} cm left`);
  assert.ok(Math.abs(speed) < 0.6);
  assert.ok(nextSpeed(0, 1, 0.1) > 0);
});

test("scale speed", () => assert.ok(Math.abs(scaleMph(35.2) - 60) < 0.1));
