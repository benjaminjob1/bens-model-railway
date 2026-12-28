import * as THREE from "three";
import { Kit, type Place } from "./kit";
import { groundColour, noise, random } from "./landscape";
import { LOFT, LOFT_PLAN, LOFT_SIGNAL, toScene } from "./loft-plan";
import { buildWagon, wagonsIn, type WagonName } from "./loft-trains";
import { buildSignal, layTrack, treeModel } from "./scenery";
import { Road } from "./track";
import type { Materials } from "./trains";

// The board surface is y = 0. Everything in white card is a platform or building Ben does not have yet.

export const RAIL_Y = 0.95;
const FLOOR = -LOFT.boardHeight / 10, CARD = 0xf3f0e7, CARD_EDGE = 0xd9d4c6, PINE = 0xc79a63, FRAME = 0xb0824f, DARK = 0x1b1c1e;
/** Places millimetre plan positions in the scene. */
const PLAN: Place = { x: LOFT.width / 20, z: -LOFT.depth / 20, turn: Math.PI, scale: 0.1 };
const QUARTER = Math.PI / 2;
const at = (x: number, y: number, turn = 0, z = 0): Place => ({ x, y: z, z: -y, turn });

type Box = readonly [x0: number, y0: number, x1: number, y1: number];
const PLATFORMS: Box[] = [[700, 30, 1520, 106], [720, 219, 1200, 285]];
const ROADS: Box[] = [[1895, 696, 2225, 742], [1660, 500, 1700, 940], [1700, 696, 1900, 742]];
/** x, y, length, depth, height, turned a quarter */
const BUILDINGS: [number, number, number, number, number, boolean][] = [
  [1790, 600, 130, 62, 88, true], [1790, 850, 150, 64, 95, true], [960, 340, 300, 70, 105, false], [430, 1005, 260, 130, 110, true], [1050, 1575, 260, 100, 100, false],
];

/** Height of the roof above the boards, in millimetres, with the sides at their lowest. */
function headroom(x: number) {
  const run = (LOFT.width - LOFT.ridge) / 2, in_ = Math.min(x, LOFT.width - x);
  return LOFT.wall - LOFT.boardHeight + (LOFT.roof - LOFT.wall) * Math.min(1, in_ / run);
}

function slab(k: Kit, [x0, y0, x1, y1]: Box, bottom: number, top: number, colour: number) {
  k.box(x1 - x0, top - bottom, y1 - y0, colour, { x: (x0 + x1) / 2, y: bottom, z: -(y0 + y1) / 2 });
}
function ring(k: Kit, hole: Box, depth: number, bottom: number, top: number, colour: number, inset = 0) {
  const [a, b, c, d] = hole, w = LOFT.width - inset;
  slab(k, [inset, inset, w, b], bottom, top, colour);
  slab(k, [inset, d, w, depth - inset], bottom, top, colour);
  slab(k, [inset, b, a, d], bottom, top, colour);
  slab(k, [c, b, w, d], bottom, top, colour);
}

function boards(k: Kit) {
  const [gx0, gy0, gx1, gy1] = LOFT.gap, [hx0, hy0, hx1, hy1] = LOFT.hatch, W = LOFT.width, D = LOFT.depth, under = -LOFT.boardThickness, floor = -LOFT.boardHeight;
  ring(k, LOFT.gap, D, -14, -0.6, PINE);
  for (const b of [[0, 0, W, 20], [0, D - 20, W, D], [0, 20, 20, D - 20], [W - 20, 20, W, D - 20], [gx0 - 20, gy0 - 20, gx1 + 20, gy0], [gx0 - 20, gy1, gx1 + 20, gy1 + 20], [gx0 - 20, gy0, gx0, gy1], [gx1, gy0, gx1 + 20, gy1]] as Box[]) slab(k, b, under, -14, FRAME);
  for (const x of [22, gx0 - 63, gx1 + 20, W - 65]) for (const y of [22, D - 65]) slab(k, [x, y, x + 43, y + 43], floor, under, FRAME);
  for (const x of [gx0 - 63, gx1 + 20]) slab(k, [x, gy1 + 20, x + 43, gy1 + 63], floor, under, FRAME);
  // Loft floor, with the hatch lining and ladder.
  ring(k, LOFT.hatch, LOFT.drawn, floor - 22, floor, 0xa98e6c);
  const lining = 0xefe9dc;
  for (const b of [[hx0 - 35, hy0 - 35, hx1 + 35, hy0], [hx0 - 35, hy1, hx1 + 35, hy1 + 35], [hx0 - 35, hy0, hx0, hy1], [hx1, hy0, hx1 + 35, hy1]] as Box[]) slab(k, b, floor - 230, floor + 6, lining);
  for (const x of [980, 1220]) slab(k, [x, hy0 + 60, x + 28, hy0 + 130], floor - 420, -40, 0xb9bec2);
  for (let z = floor - 360; z < -80; z += 110) slab(k, [980, hy0 + 75, 1248, hy0 + 115], z, z + 20, 0xb9bec2);
}

/** Grass over the boards, with the gap left open. */
function grass(material: THREE.Material) {
  const group = new THREE.Group(), [a, b, c, d] = LOFT.gap, W = LOFT.width, D = LOFT.depth, colour = new THREE.Color();
  for (const [x0, y0, x1, y1] of [[4, 4, W - 4, b - 4], [4, d + 4, W - 4, D - 4], [4, b - 4, a - 4, d + 4], [c + 4, b - 4, W - 4, d + 4]]) {
    const [cx, cz] = toScene((x0 + x1) / 2, (y0 + y1) / 2), w = (x1 - x0) / 10, h = (y1 - y0) / 10;
    const g = new THREE.PlaneGeometry(w, h, Math.round(w / 1.2), Math.round(h / 1.2)).rotateX(-QUARTER).translate(cx, 0.05, cz), p = g.attributes.position, data = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const [r, gr, bl] = groundColour(p.getX(i) + 300, p.getZ(i) + 40, 18, 0);
      colour.setRGB(r / 255, gr / 255, bl / 255, THREE.SRGBColorSpace).toArray(data, i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(data, 3));
    const mesh = new THREE.Mesh(g, material);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

function planks(base: string, line: string, vertical: boolean) {
  const c = document.createElement("canvas"), g = c.getContext("2d")!;
  c.width = c.height = 128;
  g.fillStyle = base;
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = line;
  if (vertical) { g.fillRect(0, 0, 14, 128); } else for (let i = 0; i < 4; i++) g.fillRect(0, i * 32, 128, 1.5);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Walls and roof are only drawn from inside, so whichever side is nearest the viewer opens up. */
function roof() {
  const group = new THREE.Group(), X = LOFT.width / 20, back = -LOFT.depth / 20, front = back + LOFT.drawn / 10, eave = FLOOR + LOFT.wall / 10, top = FLOOR + LOFT.roof / 10, r = LOFT.ridge / 20;
  const wood = new THREE.MeshStandardMaterial({ map: planks("#d9c39c", "#b08a55", true), roughness: 1, emissive: 0x6b4f30, emissiveIntensity: 0.6 });
  const plain = new THREE.MeshStandardMaterial({ map: planks("#ddd0b6", "#bfae8c", false), roughness: 1 });
  const middle = new THREE.Vector3(0, FLOOR + 60, (back + front) / 2);
  const face = (points: number[][], uv: (p: number[]) => [number, number], material: THREE.Material) => {
    const [a, b, c] = points.map((p) => new THREE.Vector3(...p));
    const inwards = new THREE.Triangle(a, b, c).getNormal(new THREE.Vector3()).dot(middle.clone().sub(a)) > 0;
    const pos: number[] = [], uvs: number[] = [];
    for (let i = 1; i < points.length - 1; i++) for (const p of inwards ? [points[0], points[i], points[i + 1]] : [points[0], points[i + 1], points[i]]) { pos.push(...p); uvs.push(...uv(p)); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, material);
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  const rafters = (p: number[]): [number, number] => [p[2] / 40, p[1] / 40], boarding = (p: number[]): [number, number] => [p[0] / 60, p[1] / 48];
  for (const s of [-1, 1]) {
    face([[s * X, FLOOR, back], [s * X, FLOOR, front], [s * X, eave, front], [s * X, eave, back]], rafters, plain);
    face([[s * X, eave, back], [s * X, eave, front], [s * r, top, front], [s * r, top, back]], rafters, wood);
  }
  face([[-r, top, back], [r, top, back], [r, top, front], [-r, top, front]], rafters, wood);
  face([[-X, FLOOR, back], [X, FLOOR, back], [X, eave, back], [r, top, back], [-r, top, back], [-X, eave, back]], boarding, plain);
  return group;
}

function buildings(k: Kit, glass: Kit) {
  for (const p of PLATFORMS) slab(k, p, 0, 17, CARD);
  for (const p of ROADS) slab(k, p, -1, 2, 0x77756f);
  for (const [x, y, l, d, h, turned] of BUILDINGS) {
    const place = at(x, y, turned ? QUARTER : 0), wall = h * 0.62, bays = Math.max(2, Math.round(l / 55));
    k.at(PLAN, place).box(l, wall, d, CARD).roof(l + 8, h - wall, d + 10, CARD_EDGE, { y: wall }).box(9, 22, 9, CARD_EDGE, { x: l * 0.3, y: h * 0.85 });
    glass.at(PLAN, place);
    for (let i = 0; i < bays; i++) for (const s of [-1, 1]) glass.box(14, 18, 1, 0xffffff, { x: -l / 2 + (l / bays) * (i + 0.5), y: h * 0.22, z: (s * d) / 2 });
  }
  k.at(PLAN);
}

/** Things Ben has for beside the line. Where they stand is a suggestion. */
function lineside(k: Kit, glass: Kit) {
  const put = (x: number, y: number, turn = 0) => k.at(PLAN, at(x, y, turn));
  const white = 0xf4f4f0;
  put(2036, 719, QUARTER).box(70, 5, 92, 0x6d6a66).box(58, 9, 13, 0x54514d);
  for (const z of [-44, 44]) {
    k.box(74, 2.5, 2.5, white, { y: 24, z }).box(74, 2.5, 2.5, white, { y: 13, z });
    for (const x of [-37, 0, 37]) k.box(2.5, 26, 2.5, white, { x, z });
  }
  put(1130, 1880, Math.PI).box(245, 5, 55, 0x4a2f22).box(60, 34, 38, 0xe8b41c, { x: -70, y: 5, z: 2 }).box(66, 3, 44, 0x4a2f22, { x: -70, y: 39, z: 2 }).box(4, 44, 4, DARK, { x: 40, y: 5, z: -14 });
  put(330, 1230);
  for (const x of [-13, 13]) for (const z of [-13, 13]) k.box(4, 62, 4, 0x53504b, { x, z });
  k.tube(24, 24, 34, 0x5d3f33, { y: 62 }, 20).tube(25, 25, 3, DARK, { y: 96 }, 20);
  put(745, 1590).tube(3, 3, 56, 0x2f5b43).box(28, 4, 4, 0x2f5b43, { x: 12, y: 54 }).tube(2, 2, 26, 0xb03029, { x: 25, y: 28 });
  ([[800, 1744, 0x6b4a33], [620, 1678, 0xeee9dc]] as const).forEach(([x, y, c]) => put(x, y).tube(2, 2, 72, c, { z: 26 }).box(2.5, 2.5, 42, c, { y: 70, z: 8 }).box(1.5, 1.5, 34, 0x444444, { y: 62 }));
  ([[1330, 1590, 0, 0xd9b93a], [1690, 1560, 0.4, 0xd9b93a], [570, 330, 0, 0x2b2b2c], [1880, 1290, QUARTER, 0x8a6846], [335, 1330, QUARTER, 0x8a6846]] as const).forEach(([x, y, turn, c]) => {
    put(x, y, turn).box(38, 26, 28, c).roof(42, 9, 33, 0x4c4a48, { y: 26 }).box(11, 20, 1, 0x2f6b45, { z: 14 });
    glass.at(PLAN, at(x, y, turn)).box(8, 8, 28.8, 0xffffff, { x: 12, y: 12 });
  });
  ([[1935, 960], [1935, 1150], [1935, 1340], [1800, 1660], [350, 700], [1560, 1690]] as const).forEach(([x, y], i) => {
    put(x, y, x > 1800 || x < 420 ? 0 : QUARTER).tube(1.1, 1.5, 105, 0x4a3a2c, {}, 8);
    for (let n = 0; n < (i === 5 ? 4 : 2); n++) k.box(2, 2, 26, 0x4a3a2c, { y: 98 - n * 7 });
  });
  ([[1682, 640, QUARTER, 0xb3261e], [1682, 860, -QUARTER, 0xd8b21c], [1800, 727, 0, 0x2f6fb0], [2130, 711, 0, 0x5b8f5a]] as const).forEach(([x, y, turn, c]) =>
    put(x, y, turn).box(53, 8, 21, c, { y: 4 }).box(28, 8, 18, 0x28333a, { x: -2, y: 12 }).box(25, 1.5, 17, c, { x: -2, y: 20 }));
  for (const siding of LOFT_PLAN.sidings) {
    const [x, z] = siding[siding.length - 1];
    k.at({ x, z, scale: 0.1 }).box(5, 8, 30, 0xb3261e, { y: 14 }).box(4, 16, 4, DARK, { z: -9 }).box(4, 16, 4, DARK, { z: 9 }).box(16, 3, 22, DARK, { x: 5, y: 2 });
  }
}

function lamps(k: Kit, glass: Kit) {
  const spots: [number, number][] = [[780, 44], [1010, 44], [1240, 44], [1470, 44], [800, 262], [1120, 262]];
  for (const [x, y] of spots) {
    k.at(PLAN, at(x, y, 0, 17)).tube(1.1, 1.6, 44, 0x24483a, {}, 8);
    glass.at(PLAN, at(x, y, 0, 17)).add(new THREE.SphereGeometry(4, 10, 8), 0xffffff, { y: 46 });
  }
}

const LEAVES = [0x4d7034, 0x5f8540, 0x7c913f, 0x3b6a42, 0x94874a], FIRS = [0x2f5a3c, 0x3a6844];

/** Ben's 29 trees, kept off the track, buildings and roads, and under the slope of the roof. */
function trees(group: THREE.Group) {
  const rand = random(7), done: [number, number, number][] = [], [a, b, c, d] = LOFT.gap, leafy: THREE.Matrix4[] = [], firs: THREE.Matrix4[] = [];
  const track = [LOFT_PLAN.shared, LOFT_PLAN.roads[1], LOFT_PLAN.roads[2], ...LOFT_PLAN.sidings].flat();
  const solid: Box[] = [...PLATFORMS, ...ROADS, [a, b, c, d], [1000, 1840, 1260, 1920], [1950, 640, 2120, 830],
    ...BUILDINGS.map(([x, y, l, dep, , t]): Box => { const w = (t ? dep : l) / 2, h = (t ? l : dep) / 2; return [x - w, y - h, x + w, y + h]; }),
    ...[[330, 1230], [745, 1590], [800, 1744], [620, 1678], [1330, 1590], [1690, 1560], [570, 330], [1880, 1290], [335, 1330]].map(([x, y]): Box => [x - 32, y - 32, x + 32, y + 32])];
  for (let i = 0; i < 9000 && done.length < 29; i++) {
    const n = done.length, h = (n < 5 ? 165 : n < 14 ? 135 : n < 22 ? 100 : 70) * (0.9 + rand() * 0.2), fir = n % 4 === 1, r = h * (fir ? 0.24 : 0.37), x = rand() * LOFT.width, y = rand() * LOFT.depth;
    if (x < r || y < r || x > LOFT.width - r || y > LOFT.depth - r || headroom(x < LOFT.width / 2 ? x - r * 0.7 : x + r * 0.7) < h + 25) continue;
    if (solid.some(([x0, y0, x1, y1]) => x > x0 - r - 6 && x < x1 + r + 6 && y > y0 - r - 6 && y < y1 + r + 6) || done.some(([p, q, s]) => Math.hypot(p - x, q - y) < (r + s) * 0.8)) continue;
    const [sx, sz] = toScene(x, y);
    if (track.some(([p, q]) => Math.hypot(p - sx, q - sz) < r / 10 + 3)) continue;
    done.push([x, y, r]);
    (fir ? firs : leafy).push(new THREE.Matrix4().makeRotationY(rand() * 6).scale(new THREE.Vector3().setScalar(h / (fir ? 100 : 76))).setPosition(sx, 0, sz));
  }
  const conifer = new Kit().tube(0.2, 0.25, 3, 0x5b4030, {}, 7);
  for (let i = 0; i < 4; i++) conifer.add(new THREE.ConeGeometry(2.3 - i * 0.45, 3.4, 9), 0xffffff, { y: 3 + i * 1.8 });
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  ([[treeModel(), leafy, LEAVES], [conifer, firs, FIRS]] as const).forEach(([model, spots, tints]) => {
    const mesh = new THREE.InstancedMesh(model.mesh(material).geometry, material, spots.length);
    spots.forEach((m, i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, new THREE.Color(tints[Math.floor(noise(i * 3.7, 2) * tints.length)])); });
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  });
}

/** Wagons that are not in the running train wait in the yard. */
function yard(m: Materials) {
  const parked = (["blidworth", "warrener", "bp", "ne", "clay", "stevenson", "pratts"] as WagonName[]).map((name) => ({ name, ...buildWagon(name, m) }));
  const roads = LOFT_PLAN.sidings.map((s) => new Road(s)), group = new THREE.Group();
  group.add(...parked.map((w) => w.group));
  return { group, arrange(train: string) {
    const away = wagonsIn(train), front = roads.map((r) => r.length - 2);
    parked.forEach((w, i) => {
      w.group.visible = !away.includes(w.name);
      if (!w.group.visible) return;
      const road = roads[i < 4 ? 0 : 1], end = front[i < 4 ? 0 : 1], [ax, az] = road.locate(end - w.length / 2 + w.reach), [bx, bz] = road.locate(end - w.length / 2 - w.reach);
      w.group.position.set((ax + bx) / 2, RAIL_Y, (az + bz) / 2);
      w.group.rotation.y = Math.atan2(-(az - bz), ax - bx);
      front[i < 4 ? 0 : 1] -= w.length;
    });
  } };
}

export function buildLoft(m: Materials) {
  const group = new THREE.Group(), paint = new Kit().at(PLAN), glass = new Kit().at(PLAN);
  boards(paint);
  buildings(paint, glass);
  lineside(paint, glass);
  lamps(paint, glass);
  paint.at();
  layTrack([LOFT_PLAN.shared, LOFT_PLAN.roads[1], LOFT_PLAN.roads[2], ...LOFT_PLAN.sidings], RAIL_Y, paint, group, new THREE.MeshStandardMaterial({ roughness: 1 }));
  const [x, z] = toScene(LOFT_SIGNAL.x, LOFT_SIGNAL.y), signal = buildSignal(paint, m.paint, { x, z, turn: -QUARTER }), wagons = yard(m);
  group.add(grass(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })), roof(), signal.group, wagons.group, paint.mesh(m.paint), glass.mesh(m.glass, false));
  trees(group);
  return { group, signal, arrange: wagons.arrange };
}
