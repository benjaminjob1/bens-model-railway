import test from "node:test";
import assert from "node:assert/strict";
import { Circuit, HARBOUR, SIGNAL_X, nextSpeed, scaleMph } from "../src/lib/railway/track.ts";
import { LOFT, LOFT_PLAN, LOFT_SIGNAL, toScene } from "../src/lib/railway/loft-plan.ts";

const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// Set track never meets perfectly. Two millimetres is what the real rail joiners would take up.
for (const [name, plan] of Object.entries({ harbour: HARBOUR, loft: LOFT_PLAN })) {
  test(`the ${name} circuit closes for both platforms`, () => {
    for (const platform of [1, 2]) {
      const road = plan.roads[platform];
      assert.ok(gap(plan.shared.at(-1), road[0]) < 0.2);
      assert.ok(gap(road.at(-1), plan.shared[0]) < 0.2);
      const c = new Circuit(plan);
      c.platform = platform;
      for (let d = 0; d < c.length; d += 0.5) assert.ok(gap(c.locate(d), c.locate(d + 0.5)) <= 0.7, `jump at ${d}`);
    }
  });
}

test("the loft track stays on the boards and clear of the hatch", () => {
  const [[x1, y0], [x0, y1]] = [toScene(LOFT.gap[0], LOFT.gap[1]), toScene(LOFT.gap[2], LOFT.gap[3])];
  for (const [x, z] of [LOFT_PLAN.shared, LOFT_PLAN.roads[1], LOFT_PLAN.roads[2], ...LOFT_PLAN.sidings].flat()) {
    assert.ok(Math.abs(x) < LOFT.width / 20 - 5 && Math.abs(z) < LOFT.depth / 20 - 5, `too near the edge at ${x}, ${z}`);
    assert.ok(x < x0 - 5 || x > x1 + 5 || z < y0 - 5 || z > y1 + 5, `too near the hatch at ${x}, ${z}`);
  }
});

test("a train held at the loft signal is clear of the points, even the longest", () => {
  const c = new Circuit(LOFT_PLAN);
  assert.ok(c.clearOfStation(LOFT_PLAN.signalAt - 3, 139));
});

test("points stay locked while any part of a train is in the station", () => {
  const c = new Circuit(HARBOUR), train = 80;
  c.wanted = 2;
  assert.equal(c.trySetPoints(20, train), false, "tail still in the station");
  assert.equal(c.trySetPoints(c.length - 10, train), false, "front in the station");
  const before = c.locate(200);
  assert.equal(c.trySetPoints(200, train), true);
  assert.deepEqual(c.locate(200), before, "a clear train does not move when the points change");
});

test("the signal stands where its distance says", () => {
  const [x, z] = new Circuit(HARBOUR).locate(HARBOUR.signalAt);
  assert.ok(Math.abs(x - SIGNAL_X) < 0.2 && Math.abs(z - 50) < 0.01);
  const loft = new Circuit(LOFT_PLAN).locate(LOFT_PLAN.signalAt), post = toScene(LOFT_SIGNAL.x, LOFT_SIGNAL.y);
  assert.ok(Math.abs(loft[1] - post[1]) < 0.2 && gap(loft, post) < 6);
});

test("a train at full speed stops before a signal at danger, and starts again when it clears", () => {
  let speed = 44, left = 150;
  for (let i = 0; i < 2400; i++) { speed = nextSpeed(speed, 1, 1 / 60, left); left -= speed / 60; }
  assert.ok(left > -0.05 && left < 2, `stopped with ${left} cm left`);
  assert.ok(Math.abs(speed) < 0.6);
  assert.ok(nextSpeed(0, 1, 0.1) > 0);
});

test("scale speed", () => assert.ok(Math.abs(scaleMph(35.2) - 60) < 0.1));
