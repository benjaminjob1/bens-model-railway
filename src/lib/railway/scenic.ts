import * as THREE from "three";
import type { Fine } from "./fine";
import { Kit, type Place } from "./kit";
import { noise, random } from "./landscape";
import { PLAN, at, blades, boards, buffers, lamps, loftStreets, plant, roof, yard } from "./loft";
import { BASE, LOFT, LOFT_PLANS, fromScene, toScene, type ScenicId } from "./loft-plan";
import { OUTLINES } from "./loft-sets";
import { PLACES, USUAL_MIX, type Mix, type PlaceId } from "./mix";
import { compose, outlineOf } from "./modular";
import type { Pt } from "./network";
import sea from "./scenic-d.json";
import mountain from "./scenic-e.json";
import canal from "./scenic-f.json";
import { buildSignal, layTrack } from "./scenery";
import { readGround, type Drawing } from "./scenic-data";
import { SCENERY, building } from "./scenic-items";
import { buildMoving, layRoads, strip } from "./streets";
import { FLAT, HALF, HOLE, WALL, WING, from, mouthAt, mouthsOf, openMouths } from "./tunnel-mouths";
import type { Materials } from "./trains";

// The scenic plans: hills, water, bridges and tunnels round the track. Everything is a suggestion, inspired by real places.
// Drawings are in millimetres: x across the loft, y away from the end wall and z above the boards.

type P3 = [x: number, y: number, z: number];
const PACKED = { d: sea, e: mountain, f: canal };
const drawing = (id: ScenicId, mix: Mix): Drawing => { const track = LOFT_PLANS[id].track.flat().map(([x, z]) => fromScene(x, z)); if (id === "g") return openMouths(compose(mix), BASE[id], track); const { ground, ...rest } = PACKED[id]; return openMouths({ ...rest, ground: readGround(ground) }, BASE[id], track); };

const [GX0, GY0, GX1, GY1] = LOFT.gap, QUARTER = Math.PI / 2, SPRING = 50;
const STONE = 0xa89c86, GOLD = 0xc7a873, PALE = 0xd3cab6, CONCRETE = 0xb5b1a5, IRON = 0x4a5257, SOOT = 0x4b4640, FOAM = 0xe6f1f2, EARTH = 0x7a5c3e;
const WATER: Record<string, number> = { sea: 0x2f7f96, loch: 0x2c5262, river: 0x4a7a72, canal: 0x3f6f66 };
const LAND: Record<string, [colour: number, skin: "grass" | "stone" | "ballast"]> = {
  grass: [0x86a34c, "grass"], moor: [0x8f8a4c, "grass"], sand: [0xdcc792, "ballast"], red_rock: [0xb4583c, "stone"], grey_rock: [0x8b8880, "stone"], water: [0x7d7a5e, "ballast"],
  ballast: [0x99927f, "ballast"], stone: [0xb3a68c, "stone"], mud: [0x7d6b4c, "ballast"], wood_floor: [0x7c8c4a, "grass"],
};

const inGap = (x: number, y: number) => x > GX0 && x < GX1 && y > GY0 && y < GY1;
/** The nearest place on the boards. Close to a corner of the gap, that is the corner. */
function onBoards(x: number, y: number): [number, number] {
  x = Math.max(0, Math.min(LOFT.width, x)); y = Math.max(0, Math.min(LOFT.depth, y));
  if (!inGap(x, y)) return [x, y];
  const ex = x - GX0 < GX1 - x ? GX0 : GX1, ey = y - GY0 < GY1 - y ? GY0 : GY1, dx = Math.abs(x - ex), dy = Math.abs(y - ey);
  return dx < 20 && dy < 20 ? [ex, ey] : dx < dy ? [ex, y] : [x, ey];
}
const between = (t: number, a: number, b: number) => a + (b - a) * t;
/** Distance from a point to a line of points. */
function away(path: number[][], x: number, y: number) {
  let best = Infinity;
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1], dx = path[i][0] - ax, dy = path[i][1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(ax + dx * t - x, ay + dy * t - y));
  }
  return best;
}
function within(poly: number[][], x: number, y: number) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if (poly[i][1] > y !== poly[j][1] > y && x < ((poly[j][0] - poly[i][0]) * (y - poly[i][1])) / (poly[j][1] - poly[i][1]) + poly[i][0]) hit = !hit;
  return hit;
}

/** Flat faces in plan millimetres, seen from both sides. */
class Faces {
  private readonly pos: number[] = [];
  quad(a: P3, b: P3, c: P3, d: P3) { for (const [p, q, r] of [[a, b, c], [a, c, d], [a, c, b], [a, d, c]]) for (const [x, y, z] of [p, q, r]) this.pos.push(x, z, -y); return this; }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3)); return g; }
}

/** What is left of a flat shape once a hole is taken out. The sides of the hole are given as distances outside each. */
function cutOut(shape: P3[], outside: (p: P3) => number[]): P3[][] {
  const left: P3[][] = [];
  for (let side = 0; side < 4 && shape.length; side++) {
    const out: P3[] = [], rest: P3[] = [];
    shape.forEach((p, i) => {
      const q = shape[(i + 1) % shape.length], a = outside(p)[side], b = outside(q)[side];
      (a > 0 ? out : rest).push(p);
      if (a > 0 !== b > 0) { const t = a / (a - b), cut = p.map((v, k) => between(t, v, q[k])) as P3; out.push(cut); rest.push(cut); }
    });
    if (out.length > 2) left.push(out);
    shape = rest.length > 2 ? rest : [];
  }
  return left;
}

class Land {
  readonly z: number[];
  readonly surface: number[];
  readonly xs: number[];
  readonly ys: number[];
  private readonly cols: number;
  private readonly rows: number;
  constructor(readonly d: Drawing, private readonly base: number) {
    const { cols, rows, kinds } = d.ground;
    this.cols = cols; this.rows = rows; this.surface = kinds;
    // Carry the land a little way over the edge of the gap, so that it can be cut off cleanly there.
    let { z } = d.ground;
    for (let pass = 0; pass < 2; pass++) z = z.map((v, i) => { if (v >= 0) return v; const near = [i - 1, i + 1, i - cols, i + cols].map((j) => z[j]).filter((n) => n >= 0); return near.length ? near.reduce((a, b) => a + b) / near.length : v; });
    this.z = z;
    const lines = (n: number, extra: number[]) => [...new Set([...Array.from({ length: n }, (_, i) => i * 10), ...extra])].sort((a, b) => a - b);
    this.xs = lines(cols, [GX0, GX1, LOFT.width]);
    this.ys = lines(rows, [GY0, GY1, LOFT.depth]);
  }
  private cell(x: number, y: number) { return Math.min(this.rows - 1, Math.max(0, y)) * this.cols + Math.min(this.cols - 1, Math.max(0, x)); }
  height(x: number, y: number) {
    const u = x / 10, v = y / 10, i = Math.floor(u), j = Math.floor(v), get = (a: number, b: number) => this.z[this.cell(a, b)];
    let sum = 0, share = 0;
    for (const [a, b, w] of [[i, j, (1 - u + i) * (1 - v + j)], [i + 1, j, (u - i) * (1 - v + j)], [i, j + 1, (1 - u + i) * (v - j)], [i + 1, j + 1, (u - i) * (v - j)]]) if (get(a, b) >= 0) { sum += get(a, b) * w; share += w; }
    return share > 0.001 ? sum / share : this.base;
  }
  kind(x: number, y: number) { return this.d.ground.surfaces[this.surface[this.cell(Math.round(x / 10), Math.round(y / 10))]]; }
  /** How high still water stands here, if there is any. */
  water(x: number, y: number) {
    let level = -1;
    for (const w of this.d.water) if (w.level !== undefined && w.level < 125 && (w.poly ? within(w.poly, x, y) : away(w.path!, x, y) < w.width! / 2 + 5)) level = Math.max(level, w.level);
    return level;
  }

  mesh(material: THREE.Material, fine?: Fine) {
    const group = new THREE.Group(), parts = { grass: [], stone: [], ballast: [] } as Record<string, number[]>, colours = { grass: [], stone: [], ballast: [] } as Record<string, number[]>, normals = { grass: [], stone: [], ballast: [] } as Record<string, number[]>, colour = new THREE.Color(), grey = new THREE.Color();
    const mouths = mouthsOf(this.d);
    const { xs, ys } = this;
    for (let i = 1; i < xs.length; i++) for (let j = 1; j < ys.length; j++) {
      const x0 = xs[i - 1], x1 = xs[i], y0 = ys[j - 1], y1 = ys[j], mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
      if (inGap(mx, my)) continue;
      const corners: P3[] = [[x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0]];
      for (const p of corners) p[2] = this.height(p[0], p[1]);
      const [, skin] = LAND[this.kind(mx, my)] ?? LAND.grass;
      let pieces: P3[][] = [[corners[0], corners[1], corners[2]], [corners[0], corners[2], corners[3]]];
      // The openings are cut out exactly, whichever way the track runs.
      for (const m of mouths) if (Math.hypot(mx - m.x, my - m.y) < 60) pieces = pieces.flatMap((p) => cutOut(p, ([x, y]) => { const [u, v] = from(m, x, y); return [HOLE[0] - u, u - HOLE[1], -HALF - v, v - HALF]; }));
      for (const [x, y, z] of pieces.flatMap((p) => p.slice(2).flatMap((c, n) => [p[0], p[n + 1], c]))) {
        const [sx, sz] = toScene(x, y);
        parts[skin].push(sx, z / 10, sz);
        const dx = (this.height(x + 8, y) - this.height(x - 8, y)) / 16, dy = (this.height(x, y + 8) - this.height(x, y - 8)) / 16, l = Math.hypot(dx, dy, 1), kind = this.kind(x, y), slope = Math.hypot(dx, dy);
        // The scene looks back from the end wall, so both ways across it are turned round.
        normals[skin].push(dx / l, 1 / l, -dy / l);
        colour.set((LAND[kind] ?? LAND.grass)[0]);
        if (skin === "grass") colour.lerp(grey.set(kind === "moor" ? 0x7c7f77 : 0x7d8252), Math.min(0.75, Math.max(0, slope - 0.9) * 0.8)).lerp(grey.set(kind === "moor" ? 0x7d5f6d : 0xa9ac50), 0.45 * Math.max(0, noise(sx * 0.13 + 40, sz * 0.13 + 9) - 0.45));
        // Bands in the cliffs.
        if (skin === "stone") colour.multiplyScalar(0.86 + 0.24 * noise(z * 0.09 + noise(sx * 0.1, sz * 0.1) * 3, 4));
        colour.multiplyScalar(0.88 + 0.24 * noise(sx * 0.6 + 200, sz * 0.6 + 200)).toArray(colours[skin], colours[skin].length);
      }
    }
    for (const skin of ["grass", "stone", "ballast"] as const) {
      if (!parts[skin].length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(parts[skin], 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(normals[skin], 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(colours[skin], 3));
      fine?.land(g, skin);
      const mesh = new THREE.Mesh(g, material);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }

  /** The cut edge of the scenery, all round the boards and round the gap. */
  edge() {
    const f = new Faces(), top = ([x, y]: number[]): number => Math.max(this.height(x, y), this.water(x, y));
    const side = (points: number[][]) => { for (let i = 1; i < points.length; i++) { const [a, b] = [points[i - 1], points[i]]; f.quad([a[0], a[1], -0.4], [b[0], b[1], -0.4], [b[0], b[1], top(b)], [a[0], a[1], top(a)]); } };
    for (const y of [0, LOFT.depth]) side(this.xs.map((x) => [x, y]));
    for (const x of [0, LOFT.width]) side(this.ys.map((y) => [x, y]));
    for (const y of [GY0, GY1]) side(this.xs.filter((x) => x >= GX0 && x <= GX1).map((x) => [x, y]));
    for (const x of [GX0, GX1]) side(this.ys.filter((y) => y >= GY0 && y <= GY1).map((y) => [x, y]));
    return f.geometry();
  }

  /** Still water, cut off at the edge of the boards. */
  waters(k: Kit) {
    for (const { level, kind, poly, path, width = 0 } of this.d.water) {
      if (level === undefined || level > 125) continue;
      const colour = WATER[kind] ?? WATER.river;
      if (poly) k.add(new THREE.ShapeGeometry(new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2(...onBoards(x, y))))).rotateX(-QUARTER), colour, { y: level });
      else {
        const f = new Faces(), { points } = walk(path!, 8), half = width / 2 + 1, put = (p: Step, o: number): P3 => [...onBoards(p.x + p.nx * o, p.y + p.ny * o), level];
        for (let i = 1; i < points.length; i++) for (const o of [-half, 0]) f.quad(put(points[i - 1], o), put(points[i], o), put(points[i], o + half), put(points[i - 1], o + half));
        k.add(f.geometry(), colour);
      }
    }
  }
}

/** Points along a line at even steps, with the way it is heading. */
function walk(path: number[][], step: number, extra: number[] = []) {
  const at = [0];
  for (let i = 1; i < path.length; i++) at.push(at[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  const length = at[at.length - 1], n = Math.ceil(length / step), stops = [...Array.from({ length: n + 1 }, (_, i) => (length * i) / n), ...extra.filter((s) => s > 0 && s < length)].sort((a, b) => a - b);
  const locate = (s: number) => { let i = 1; while (i < path.length - 1 && at[i] < s) i++; const t = (s - at[i - 1]) / (at[i] - at[i - 1] || 1); return path[i].map((v, k) => between(t, path[i - 1][k], v)); };
  return { length, points: stops.map((s) => { const [x, y, z = 0] = locate(s), a = locate(Math.max(0, s - 4)), b = locate(Math.min(length, s + 4)), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { s, x, y, z, nx: -(b[1] - a[1]) / l, ny: (b[0] - a[0]) / l }; }) };
}
type Step = ReturnType<typeof walk>["points"][number];
const beside = (p: Step, off: number, z: number): P3 => [p.x + p.nx * off, p.y + p.ny * off, z];
/** Carries a cross-section along a line. */
function along(points: Step[], section: [number, number][], rise: (p: Step) => number = () => 0) {
  const f = new Faces();
  for (let i = 1; i < points.length; i++) for (let k = 1; k < section.length; k++) {
    const [p, q] = [points[i - 1], points[i]], [[a, h], [b, j]] = [section[k - 1], section[k]];
    f.quad(beside(p, a, h + rise(p)), beside(q, a, h + rise(q)), beside(q, b, j + rise(q)), beside(p, b, j + rise(p)));
  }
  return f.geometry();
}

interface Arch { at: number; span: number }
/** A masonry bridge along any line, with round arches cut through it and a wall down each side. */
function arcade(k: Kit, path: number[][], half: number, top: number, crown: number, arches: Arch[], land: Land, colour: number, parapet: number, thick = 5) {
  const edges = arches.flatMap(({ at, span }) => [at - span / 2 - 0.01, at - span / 2 + 0.01, at + span / 2 - 0.01, at + span / 2 + 0.01]), { points } = walk(path, 6, edges);
  const floor = (p: Step) => Math.min(...[-half, 0, half].map((o) => land.height(p.x + p.nx * o, p.y + p.ny * o))) - 6;
  const under = (p: Step) => {
    const low = Math.min(top - 1, floor(p)), arch = arches.find((a) => Math.abs(p.s - a.at) < a.span / 2);
    if (!arch) return low;
    const r = arch.span / 2, rise = Math.min(r, (crown - low) * 0.8);
    return Math.max(low, crown - rise + rise * Math.sqrt(Math.max(0, 1 - ((p.s - arch.at) / r) ** 2)));
  };
  const f = new Faces(), u = points.map(under);
  for (let i = 1; i < points.length; i++) {
    const [p, q] = [points[i - 1], points[i]];
    for (const s of [-half, half]) f.quad(beside(p, s, u[i - 1]), beside(q, s, u[i]), beside(q, s, top), beside(p, s, top));
    f.quad(beside(p, -half, u[i - 1]), beside(q, -half, u[i]), beside(q, half, u[i]), beside(p, half, u[i - 1]));
    f.quad(beside(p, -half, top), beside(q, -half, top), beside(q, half, top), beside(p, half, top));
  }
  for (const i of [0, points.length - 1]) f.quad(beside(points[i], -half, u[i]), beside(points[i], half, u[i]), beside(points[i], half, top), beside(points[i], -half, top));
  k.add(f.geometry(), colour);
  for (const s of [-1, 1]) k.add(along(points, [[s * half, top - 1], [s * half, top + parapet], [s * (half - thick), top + parapet], [s * (half - thick), top - 1]]), colour)
    // A course of stone that stands proud below the wall.
    .add(along(points, [[s * half, top - 4], [s * (half + 2), top - 4], [s * (half + 2), top], [s * half, top]]), colour);
}

function bridges(k: Kit, land: Land, d: Drawing, fine?: Fine) {
  for (const { style, deck: [low, high], spans, width = 54, lines } of d.bridges) for (const path of lines) {
    const { length, points } = walk(path, 8), pitch = length / spans;
    if (!style.startsWith("iron")) {
      const plain = style.includes("concrete");
      if (fine) fine.as(k, plain ? "concrete" : "stone");
      arcade(k, path, width / 2, high, low, Array.from({ length: spans }, (_, i) => ({ at: pitch * (i + 0.5), span: pitch - 10 })), land, plain ? CONCRETE : STONE, 12);
      continue;
    }
    if (fine) fine.as(k, "metal");
    k.add(along(points, [[-24, low], [24, low], [24, high], [-24, high], [-24, low]]), IRON);
    for (const s of [-1, 1]) k.add(along(points, [[s * 24, low - 6], [s * 24, high + 18], [s * 21, high + 18], [s * 21, low - 6]]), 0x6d3b32).add(along(points, [[s * 26, high + 18], [s * 19, high + 18], [s * 19, high + 20], [s * 26, high + 20], [s * 26, high + 18]]), 0x6d3b32);
    if (fine) fine.as(k, "stone");
    for (let i = 0; i <= spans; i++) {
      const p = walk(path, pitch).points[i], bottom = Math.min(land.height(p.x, p.y), land.height(p.x + 20, p.y)) - 8, turn = Math.atan2(-p.nx, p.ny);
      k.at(PLAN, at(p.x, p.y, turn, bottom)).box(14, low - 4 - bottom, 50, STONE).box(18, 5, 56, PALE, { y: low - 9 - bottom }).at(PLAN);
    }
  }
}

function tunnels(k: Kit, land: Land, d: Drawing, base: number, fine?: Fine) {
  const mouths = mouthsOf(d);
  const arch: [number, number][] = [[-HALF, 0], ...Array.from({ length: 13 }, (_, i): [number, number] => { const a = Math.PI - (Math.PI * i) / 12; return [Math.cos(a) * HALF, SPRING + Math.sin(a) * HALF]; }), [HALF, 0]];
  for (const { lines, portals } of d.tunnels) {
    if (fine) fine.as(k, "brick");
    for (const line of lines) k.add(along(walk(line, 12).points, arch.map(([o, h]) => [o * 1.02, base + h * 1.01])), SOOT).add(along(walk(line, 12).points, [[-HALF, base - 0.5], [HALF, base - 0.5]]), 0x5d574c);
    if (fine) fine.as(k, "stone");
    for (const { x, y, heading } of portals) {
      const half = 33.4, face = new THREE.Shape([[-half, -4], [-HALF, -4], ...arch.slice(1, -1), [HALF, -4], [half, -4], [half, WALL], [-half, WALL]].map(([a, b]) => new THREE.Vector2(a, b)));
      // Local x runs into the hill.
      k.at(PLAN, at(x, y, (heading * Math.PI) / 180, base)).add(new THREE.ExtrudeGeometry(face, { depth: 24, bevelEnabled: false }).rotateY(QUARTER), STONE, { x: -6 }).box(30, 5, half * 2 + 4, PALE, { x: 6, y: WALL });
      for (const [a, b] of arch.slice(1, -1).filter((_, i) => i % 2 === 0)) { const turn = Math.atan2(b - SPRING, a); k.box(3, 11, 7, PALE, { x: -7, y: SPRING + Math.sin(turn) * (HALF + 1), z: -Math.cos(turn) * (HALF + 1), tilt: turn - QUARTER }); }
      k.box(HOLE[1] - HOLE[0], 1, HALF * 2, 0x5d574c, { x: (HOLE[0] + HOLE[1]) / 2, y: -1.5 }).at(PLAN);
      // A wing on each side holds the hill back, as far as the hill stands above the cutting.
      const c = Math.cos((heading * Math.PI) / 180), s = Math.sin((heading * Math.PI) / 180), spot = (u: number, v: number): [number, number] => [x + c * u - s * v, y + s * u + c * v];
      for (const side of [-1, 1]) {
        const top = (v: number) => Math.min(base + WALL + 5, land.height(...spot(HOLE[1], v * side)) + 5), before = (v: number) => land.height(...spot(-14, v * side)), foot = base - 4;
        // It ends where it would stand no higher than the ground, or where the land belongs to the opening next door.
        let end = half;
        while (end < FLAT + WING && top(end) > base + 7 && top(end) > before(end)) { const near = mouthAt(mouths, ...spot(6, (end + 6) * side)); if (near && Math.hypot(near.mouth.x - x, near.mouth.y - y) > 1) break; end += 6; }
        if (end === half) continue;
        const f = new Faces(), cap = new Faces(), p = (u: number, v: number, z: number): P3 => [...onBoards(...spot(u, v * side)), z], line = [half];
        // As few pieces as the slope of the top allows.
        for (let v = half + 6; v <= end; v += 6) if (v === end || Math.abs(top(v + 6) - 2 * top(v) + top(v - 6)) > 0.5) line.push(v);
        for (let n = 1; n < line.length; n++) {
          const [v, w] = [line[n - 1], line[n]], [a, b] = [top(v), top(w)];
          f.quad(p(-6, v, foot), p(-6, w, foot), p(-6, w, b), p(-6, v, a)).quad(p(18, v, foot), p(18, w, foot), p(18, w, b), p(18, v, a));
          cap.quad(p(-8, v, a), p(-8, w, b), p(20, w, b), p(20, v, a)).quad(p(-8, v, a - 4), p(-8, w, b - 4), p(-8, w, b), p(-8, v, a));
        }
        const last = top(end);
        f.quad(p(-6, end, foot), p(18, end, foot), p(18, end, last), p(-6, end, last)); cap.quad(p(-8, end, last - 4), p(20, end, last - 4), p(20, end, last), p(-8, end, last));
        k.add(f.geometry(), STONE).add(cap.geometry(), PALE);
      }
    }
  }
}

/** Locks, the aqueduct and the weir. */
function canals(k: Kit, wet: Kit, land: Land, d: Drawing, fine?: Fine) {
  const level = (g: number[][], half: number, z: number, colour: number) => wet.add(along(walk(g, 10).points, [[-half, z], [half, z]]), colour);
  for (const { x, y, length, width, turn, low, high, gates } of d.locks ?? []) {
    const a = (turn * Math.PI) / 180, c = Math.cos(a), n = Math.sin(a), end = (by: number) => [x + c * by, y + n * by], ends = [end(-length / 2), end(length / 2)], half = width / 2;
    // The water is higher beyond one end.
    const up = land.water(...(end(length / 2 + 16) as [number, number])) > land.water(...(end(-length / 2 - 16) as [number, number])) ? 1 : -1;
    level(ends, half, low, WATER.canal);
    if (fine) fine.as(k, "stone");
    for (const s of [-1, 1]) k.add(along(walk(ends, 20).points, [[s * half, low - 14], [s * half, high + 7], [s * (half + 12), high + 7], [s * (half + 12), low - 14]]), PALE);
    if (fine) fine.as(k, "wood");
    // Each pair of gates points up the hill, against the water.
    for (const [gx, gy] of gates) for (const s of [-1, 1]) {
      const reach = half / Math.cos(0.32);
      k.at(PLAN, at(gx - n * s * half, gy + c * s * half, a - s * QUARTER + s * up * 0.32, low - 12)).box(reach, high - low + 16, 4, 0x2b2a28, { x: reach / 2 }).box(52, 5, 5, 0x2b2a28, { x: -16, y: high - low + 20 }).box(10, 5.4, 5.4, 0xf0eee6, { x: -38, y: high - low + 19.8 });
    }
    k.at(PLAN);
  }
  if (d.aqueduct) {
    const { width, water, parapet, soffit, arches } = d.aqueduct, path = d.aqueduct.path.map(([x, y]) => [x, Math.max(0, y)]), { points } = walk(path, 6);
    const nearest = ([x, y]: number[]) => points.reduce((a, b) => (Math.hypot(b.x - x, b.y - y) < Math.hypot(a.x - x, a.y - y) ? b : a)).s;
    if (fine) fine.as(k, "stone");
    arcade(k, path, width / 2, water - 3, soffit, arches.map(({ centre, span }) => ({ at: nearest(centre), span })), land, GOLD, parapet - water + 3, 9);
    level(path, width / 2 - 8, water, WATER.canal);
  }
  if (d.weir) {
    const { x, y, width, high, low } = d.weir, f = new Faces(), w = width / 2 + 4;
    f.quad([x - 4, y - w, high + 0.6], [x - 4, y + w, high + 0.6], [x + 12, y + w, low + 0.6], [x + 12, y - w, low + 0.6]).quad([x + 12, y - w, low + 0.6], [x + 12, y + w, low + 0.6], [x + 26, y + w, low + 0.4], [x + 26, y - w, low + 0.4]);
    wet.add(f.geometry(), FOAM);
  }
  for (const { path, width = 20, kind } of d.water) if (kind === "fall") {
    const { points } = walk(path!, 8);
    wet.add(along(points, [[-width / 2, 1.5], [width / 2, 1.5]], (p) => Math.max(p.z, land.height(p.x, p.y))), 0x8fbcc4).add(along(points, [[-width / 5, 2.2], [width / 5, 2.2]], (p) => Math.max(p.z, land.height(p.x, p.y))), FOAM);
  }
}

/** Static grass on the open ground, for the realistic mode. */
function tufts(land: Land, d: Drawing, track: Pt[]) {
  const rand = random(31), spots: THREE.Matrix4[] = [], tints: THREE.Color[] = [], up = new THREE.Vector3(0, 1, 0), near = track.filter((_, i) => i % 2 === 0);
  const clear = (x: number, y: number) => !d.roads.some((r) => away(r.path, x, y) < r.width / 2 + 14) && !d.platforms.some(([a, b, c, e]) => x > a - 4 && x < c + 4 && y > b - 4 && y < e + 4)
    && !d.items.some((i) => i.type === "building" && Math.max(Math.abs(x - i.x), Math.abs(y - i.y)) < Math.max(i.length ?? 0, i.depth ?? 0) / 2 && Math.hypot(x - i.x, y - i.y) < Math.max(i.length ?? 0, i.depth ?? 0) / 2);
  for (let i = 0; i < 62000; i++) {
    const x = 6 + rand() * (LOFT.width - 12), y = 6 + rand() * (LOFT.depth - 12), kind = inGap(x, y) ? "" : land.kind(x, y);
    if ((kind !== "grass" && kind !== "moor") || !clear(x, y)) continue;
    const [sx, sz] = toScene(x, y), z = land.height(x, y);
    if (z < land.water(x, y) || (z < BASE.e + 6 && near.some(([p, q]) => Math.abs(p - sx) < 3 && Math.abs(q - sz) < 3))) continue;
    spots.push(new THREE.Matrix4().compose(new THREE.Vector3(sx, z / 10 - 0.02, sz), new THREE.Quaternion().setFromAxisAngle(up, rand() * 6.3), new THREE.Vector3().setScalar(0.7 + rand() * 0.6)));
    tints.push(new THREE.Color(LAND[kind][0]).multiplyScalar(0.34 + rand() * 0.16));
  }
  return blades(spots, tints);
}

/** Shows where the sections meet. One of them can stand out. */
function outlines(y: number) {
  const group = new THREE.Group(), all = PLACES.map(({ id }) => {
    const corners = outlineOf(id), mid = [0, 1].map((i) => corners.reduce((sum, p) => sum + p[i], 0) / corners.length), ring = [...corners, corners[0]].map(([a, b]) => toScene(a + Math.sign(mid[0] - a) * 5, b + Math.sign(mid[1] - b) * 5));
    const k = new Kit();
    for (let i = 1; i < ring.length; i++) { const [[ax, az], [bx, bz]] = [ring[i - 1], ring[i]], l = Math.hypot(bx - ax, bz - az); k.box(l + 0.7, 0.05, 0.7, 0xffffff, { x: (ax + bx) / 2, y, z: (az + bz) / 2, turn: Math.atan2(-(bz - az), bx - ax) }); }
    const mesh = k.mesh(new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.45, depthTest: false, depthWrite: false, toneMapped: false }), false);
    mesh.renderOrder = 5;
    group.add(mesh);
    return { id, mesh };
  });
  group.visible = false;
  return { group, show(on: boolean, chosen: PlaceId | null) { group.visible = on; for (const { id, mesh } of all) (mesh.material as THREE.MeshBasicMaterial).opacity = id === chosen ? 1 : 0.4; } };
}

export function buildScenic(id: ScenicId, m: Materials, mix: Mix = USUAL_MIX) {
  const plan = LOFT_PLANS[id], set = OUTLINES[id], d = drawing(id, mix), base = BASE[id], up = base / 10, { fine } = m, group = new THREE.Group(), kit = () => (fine?.kit() ?? new Kit()).at(PLAN);
  const paint = kit(), glass = kit(), wet = kit(), globes = new Kit().at(PLAN), land = new Land(d, base);
  boards(paint);
  const plain = fine ? m.paint : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  group.add(land.mesh(plain, fine));
  paint.add(land.edge(), EARTH);
  if (fine) fine.as(wet, "water");
  land.waters(wet);
  bridges(paint, land, d, fine);
  tunnels(paint, land, d, base, fine);
  canals(paint, wet, land, d, fine);
  if (fine) fine.as(paint, "stone");
  for (const { from, to, top, foot, thick } of d.walls) {
    const { points } = walk([from, to], 20), t = thick / 2;
    paint.add(along(points, [[-t, foot - 6], [-t, top], [t, top], [t + 3, foot - 6]]), PALE).add(along(points, [[-t - 1.5, top - 3], [-t - 1.5, top + 0.5], [t + 1.5, top + 0.5], [t + 1.5, top - 3]]), 0xe2dac8);
  }
  if (fine) fine.as(paint);
  for (const [x0, y0, x1, y1] of d.platforms) {
    paint.at(PLAN, { y: base });
    if (fine) fine.platform(paint, [x0, y0, x1, y1]); else paint.box(x1 - x0, 17, y1 - y0, 0xcfc8ba, { x: (x0 + x1) / 2, z: -(y0 + y1) / 2 }).box(x1 - x0, 0.6, 4, 0xf6f4ec, { x: (x0 + x1) / 2, y: 17, z: (y0 + y1) / 2 < LOFT.depth / 2 ? (y1 < 200 ? -y1 + 5 : -y0 - 5) : -y0 - 5 });
  }
  d.items.forEach((item, i) => {
    const place: Place = at(item.x, item.y, ((item.turn ?? 0) * Math.PI) / 180, item.z);
    paint.at(PLAN, place); glass.at(PLAN, place);
    if (item.type === "building") building(paint, glass, item, i, fine); else SCENERY[item.type]?.(paint, glass, item, i, fine);
    if (fine) fine.as(paint);
  });
  buffers(paint, plan, up, fine);
  lamps(paint, globes, set, fine, base);
  // Roads and everything on them are made at board height, then lifted onto the base.
  const streets = loftStreets(id), roads = fine?.kit() ?? new Kit(), moving = buildMoving(m, streets);
  layRoads(roads, m, { ...streets, walks: [] });
  if (fine) fine.as(roads, "concrete");
  for (const { path, width } of d.roads) roads.add(strip(walk(path, 12).points.map(({ x, y }) => toScene(x, y)), width / 20, () => 0.16), fine ? 0x5c5a56 : 0x77756f);
  const surface = roads.mesh(m.paint);
  surface.position.y = moving.group.position.y = up;
  paint.at();
  layTrack(plan.track, up + 0.95, group, fine);
  const signals = plan.posts.map(({ x, y, heading }) => { const [sx, sz] = toScene(x, y); return buildSignal(paint, m.paint, { x: sx, y: (id === "g" ? base : land.height(x, y)) / 10, z: sz, turn: (heading * Math.PI) / 180 }, fine); });
  const shell = roof(fine), wagons = yard(m, set, plan, up + 0.95);
  const water = wet.mesh(fine ? m.paint : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0.05 }));
  water.castShadow = false;
  group.add(shell.group, ...signals.map((s) => s.group), wagons.group, paint.mesh(m.paint), glass.mesh(m.glass, false), globes.mesh(m.globe, false), surface, water, moving.group);
  const rand = random(7), leafy: THREE.Matrix4[] = [], firs: THREE.Matrix4[] = [];
  for (const { x, y, z, height, kind } of d.trees) {
    const [sx, sz] = toScene(x, y), fir = kind === "fir";
    (fir ? firs : leafy).push(new THREE.Matrix4().makeRotationY(rand() * 6).scale(new THREE.Vector3().setScalar(height / (fir ? 100 : 76))).setPosition(sx, z / 10 - 0.1, sz));
  }
  plant(group, leafy, firs, fine);
  if (fine) group.add(tufts(land, d, plan.track.flat()));
  const marks = id === "g" ? outlines(up + 0.6) : undefined;
  if (marks) group.add(marks.group);
  return { group, signals, moving, arrange: wagons.arrange, inside: shell.inside, mark: marks?.show };
}
