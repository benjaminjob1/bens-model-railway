import { PLACES, sectionAt, type Mix, type PlaceId } from "./mix.ts";
import data from "./modular.json" with { type: "json" };
import { readGround, type Drawing } from "./scenic-data.ts";

// Puts scenery sections together with the part of the loft that stays put. All sections meet the next with the track in the same place and at the same height.

type Part = Omit<Drawing, "ground"> & { ground: { step: number; cols: number; rows: number; surfaces: string[]; heights: string; surface: string } };
interface Section extends Part { id: string; kind: string; size: number[] }
const { fixed, slots, sections } = data as unknown as { fixed: Part; slots: Record<PlaceId, { origin: number[]; turn: number; outline: number[][] }>; sections: Section[] };

export const outlineOf = (place: PlaceId) => slots[place].outline;

export function compose(mix: Mix): Drawing {
  const ground = readGround(fixed.ground), { z, kinds } = ground;
  const plan: Drawing = { ...fixed, ground, tunnels: [...fixed.tunnels], bridges: [...fixed.bridges], water: [...fixed.water], walls: [...fixed.walls], platforms: [...fixed.platforms], roads: [...fixed.roads], items: [...fixed.items], trees: [...fixed.trees], locks: [] };
  for (const { id } of PLACES) {
    const { origin: [ox, oy], turn } = slots[id], s = sections.find((q) => q.id === sectionAt(mix, id))!, a = (turn * Math.PI) / 180, c = Math.round(Math.cos(a)), n = Math.round(Math.sin(a));
    const at = ([u, v, ...rest]: number[]) => [ox + c * u - n * v, oy + n * u + c * v, ...rest], line = (l: number[][]) => l.map(at);
    const spot = <T extends { x: number; y: number }>(o: T): T => { const [x, y] = at([o.x, o.y]); return { ...o, x, y }; };
    // Every point of the ground that lies on this section takes the section's own height.
    const own = readGround(s.ground), { cols, rows, step } = own;
    for (let j = 0; j < ground.rows; j++) for (let i = 0; i < ground.cols; i++) {
      const dx = i * ground.step - ox, dy = j * ground.step - oy, u = c * dx + n * dy, v = c * dy - n * dx, here = j * ground.cols + i;
      if (u < -0.6 || v < -0.6 || u > s.size[0] + 0.6 || v > s.size[1] + 0.6) continue;
      const k = Math.min(rows - 1, Math.max(0, Math.round(v / step))) * cols + Math.min(cols - 1, Math.max(0, Math.round(u / step)));
      if (own.z[k] < 0 || z[here] === -1) continue;
      z[here] = own.z[k];
      kinds[here] = own.kinds[k];
    }
    plan.tunnels.push(...s.tunnels.map((t) => ({ lines: t.lines.map(line), portals: t.portals.map((p) => ({ ...spot(p), heading: p.heading + turn })) })));
    plan.bridges.push(...s.bridges.map((b) => ({ ...b, lines: b.lines.map(line) })));
    plan.water.push(...s.water.map((w) => ({ ...w, poly: w.poly && line(w.poly), path: w.path && line(w.path) })));
    plan.walls.push(...s.walls.map((w) => ({ ...w, from: at(w.from), to: at(w.to) })));
    plan.platforms.push(...s.platforms.map((b) => { const p = at([b[0], b[1]]), q = at([b[2], b[3]]); return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])]; }));
    plan.roads.push(...s.roads.map((r) => ({ ...r, path: line(r.path) })));
    plan.items.push(...s.items.map((o) => ({ ...spot(o), turn: (o.turn ?? 0) + turn })));
    plan.trees.push(...s.trees.map(spot));
    plan.locks!.push(...(s.locks ?? []).map((l) => ({ ...spot(l), turn: l.turn + turn, gates: line(l.gates) })));
  }
  return plan;
}
