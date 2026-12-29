import * as THREE from "three";
import type { Fine } from "./fine";
import { Kit, type Place } from "./kit";
import { groundColour, noise, random } from "./landscape";
import { LOFT, LOFT_PLANS, isScenic, toScene, type LoftPlan, type LoftPlanId, type ScenicId } from "./loft-plan";
import { OUTLINES, SETTINGS, walksOf, type Box, type Setting } from "./loft-sets";
import { buildWagon, wagonsIn, type WagonName } from "./loft-trains";
import { buildSignal, layTrack, treeModel } from "./scenery";
import { Road, type Pt } from "./network";
import { buildMoving, layRoads } from "./streets";
import { rounded, type Streets } from "./traffic";
import type { Materials } from "./trains";

// The board surface is y = 0. Everything in white card is a platform or building that is still to come.

export const RAIL_Y = 0.95;
const FLOOR = -LOFT.boardHeight / 10, CARD = 0xf3f0e7, CARD_EDGE = 0xd9d4c6, PINE = 0xc79a63, FRAME = 0xb0824f, DARK = 0x1b1c1e;
/** Places millimetre plan positions in the scene. */
export const PLAN: Place = { x: LOFT.width / 20, z: -LOFT.depth / 20, turn: Math.PI, scale: 0.1 };
const QUARTER = Math.PI / 2;
export const at = (x: number, y: number, turn = 0, z = 0): Place => ({ x, y: z, z: -y, turn });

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

export function boards(k: Kit) {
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
function grass(material: THREE.Material, fine?: Fine) {
  const group = new THREE.Group(), [a, b, c, d] = LOFT.gap, W = LOFT.width, D = LOFT.depth, colour = new THREE.Color();
  for (const [x0, y0, x1, y1] of [[4, 4, W - 4, b - 4], [4, d + 4, W - 4, D - 4], [4, b - 4, a - 4, d + 4], [c + 4, b - 4, W - 4, d + 4]]) {
    const [cx, cz] = toScene((x0 + x1) / 2, (y0 + y1) / 2), w = (x1 - x0) / 10, h = (y1 - y0) / 10;
    const g = new THREE.PlaneGeometry(w, h, Math.round(w / 1.2), Math.round(h / 1.2)).rotateX(-QUARTER).translate(cx, 0.05, cz), p = g.attributes.position, data = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const [r, gr, bl] = groundColour(p.getX(i) + 300, p.getZ(i) + 40, 18, 0);
      colour.setRGB(r / 255, gr / 255, bl / 255, THREE.SRGBColorSpace).toArray(data, i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(data, 3));
    fine?.land(g, "grass");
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
export function roof(fine?: Fine) {
  const group = new THREE.Group(), X = LOFT.width / 20, back = -LOFT.depth / 20, front = back + LOFT.drawn / 10, eave = FLOOR + LOFT.wall / 10, top = FLOOR + LOFT.roof / 10, r = LOFT.ridge / 20;
  const wood = fine?.material({ side: THREE.FrontSide, emissive: 0x3a2917, emissiveIntensity: 0.5 }) ?? new THREE.MeshStandardMaterial({ map: planks("#d9c39c", "#b08a55", true), roughness: 1, emissive: 0x6b4f30, emissiveIntensity: 0.6 });
  const plain = fine?.material({ side: THREE.FrontSide }) ?? new THREE.MeshStandardMaterial({ map: planks("#ddd0b6", "#bfae8c", false), roughness: 1 });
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
    const mesh = fine ? fine.as(fine.kit(2.4), "planks").add(g, 0xc4a274).mesh(material) : new THREE.Mesh(g, material);
    mesh.castShadow = false;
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
  if (!fine) return { group };
  // Rafters, purlins and a ridge board. From outside they would hide the railway, so they only show from within.
  const beams = fine.kit(), lean = Math.atan2(top - eave, X - r), run = Math.hypot(top - eave, X - r);
  for (const s of [-1, 1]) {
    for (let z = back + 5; z < front; z += 40) beams.box(run, 1.6, 4.4, PINE, { x: (s * (X + r)) / 2 - s * 1.4 * Math.sin(lean), y: (eave + top) / 2 - 2, z, roll: -s * lean });
    beams.box(4, 7, front - back, PINE, { x: s * (X + r) * 0.52, y: (eave + top) / 2 - 8, z: (front + back) / 2 });
  }
  for (let z = back + 45; z < front; z += 80) beams.box(r * 2 + 30, 9, 4, PINE, { y: top - 14, z });
  const inside = beams.mesh(fine.material());
  inside.castShadow = false;
  group.add(inside);
  return { group, inside };
}

/** How the buildings might look once they are finished, for the realistic mode. */
const FINISHES = [
  { wall: 0xd9cfb9, skin: "render", paint: 0x2f5f73 }, { wall: 0x9a5a42, skin: "brick", paint: 0x3d5a3d }, { wall: 0xa79c87, skin: "stone", paint: 0x54291c }, { wall: 0x8f5440, skin: "brick", paint: 0x2f4a3a }, { wall: 0xa39a88, skin: "stone", paint: 0x54291c },
] as const;

function buildings(k: Kit, glass: Kit, set: Setting, fine?: Fine) {
  for (const p of set.platforms) if (fine) fine.platform(k, p); else slab(k, p, 0, 17, CARD);
  set.buildings.forEach(({ x, y, length: l, depth: d, height: h, turned }, i) => {
    const place = at(x, y, turned ? QUARTER : 0);
    if (fine) {
      k.at(PLAN, place); glass.at(PLAN, place);
      return fine.house(k, glass, { length: l, depth: d, height: h, seed: i + 3, ...FINISHES[i % FINISHES.length] });
    }
    const wall = h * 0.62, bays = Math.max(2, Math.round(l / 55));
    k.at(PLAN, place).box(l, wall, d, CARD).roof(l + 8, h - wall, d + 10, CARD_EDGE, { y: wall }).box(9, 22, 9, CARD_EDGE, { x: l * 0.3, y: h * 0.85 });
    glass.at(PLAN, place);
    for (let i = 0; i < bays; i++) for (const s of [-1, 1]) glass.box(14, 18, 1, 0xffffff, { x: -l / 2 + (l / bays) * (i + 0.5), y: h * 0.22, z: (s * d) / 2 });
  });
  k.at(PLAN); glass.at(PLAN);
}

/** Things Ben has for beside the line. Where they stand is a suggestion. */
function lineside(k: Kit, glass: Kit, set: Setting, plan: LoftPlan, fine?: Fine) {
  if (fine) {
    const put = (what: Parameters<Fine["lineside"]>[2], x: number, y: number, turn = 0, colour?: number) => { const place = at(x, y, turn); k.at(PLAN, place); glass.at(PLAN, place); fine.lineside(k, glass, what, colour); };
    if (set.crossing) put("crossing", ...set.crossing);
    if (set.mail) put("mail", ...set.mail);
    put("tower", ...set.tower);
    put("crane", ...set.crane);
    set.gauges.forEach(([x, y, turn], i) => put("gauge", x, y, turn, [0x6b4a33, 0xeee9dc][i]));
    for (const [x, y, turn, colour] of set.huts) put("hut", x, y, turn, colour);
    set.poles.forEach(([x, y], i) => put("pole", x, y, x > 1800 || x < 420 ? 0 : QUARTER, i === 5 ? 4 : 2));
    return buffers(k, plan, 0, fine);
  }
  const put = ([x, y, turn = 0]: readonly [number, number, number?]) => k.at(PLAN, at(x, y, turn));
  const white = 0xf4f4f0;
  if (set.crossing) {
    put(set.crossing).box(68, 9.2, 30, 0x6d6a66, { z: -26 }).box(68, 9.2, 30, 0x6d6a66, { z: 26 }).box(68, 9.2, 13, 0x54514d);
    for (const z of [-44, 44]) for (const x of [-38, 38]) k.box(3.4, 35, 3.4, white, { x, z });
  }
  if (set.mail) put(set.mail).box(245, 5, 55, 0x4a2f22).box(60, 34, 38, 0xe8b41c, { x: -70, y: 5, z: 2 }).box(66, 3, 44, 0x4a2f22, { x: -70, y: 39, z: 2 }).box(4, 44, 4, DARK, { x: 40, y: 5, z: -14 });
  put(set.tower);
  for (const x of [-13, 13]) for (const z of [-13, 13]) k.box(4, 62, 4, 0x53504b, { x, z });
  k.tube(24, 24, 34, 0x5d3f33, { y: 62 }, 20).tube(25, 25, 3, DARK, { y: 96 }, 20);
  put(set.crane).tube(3, 3, 56, 0x2f5b43).box(28, 4, 4, 0x2f5b43, { x: 12, y: 54 }).tube(2, 2, 26, 0xb03029, { x: 25, y: 28 });
  set.gauges.forEach((spot, i) => {
    const c = [0x6b4a33, 0xeee9dc][i];
    put(spot).tube(2, 2, 72, c, { z: 26 }).box(2.5, 2.5, 42, c, { y: 70, z: 8 }).box(1.5, 1.5, 34, 0x444444, { y: 62 });
  });
  for (const [x, y, turn, c] of set.huts) {
    put([x, y, turn]).box(38, 26, 28, c).roof(42, 9, 33, 0x4c4a48, { y: 26 }).box(11, 20, 1, 0x2f6b45, { z: 14 });
    glass.at(PLAN, at(x, y, turn)).box(8, 8, 28.8, 0xffffff, { x: 12, y: 12 });
  }
  set.poles.forEach(([x, y], i) => {
    put([x, y, x > 1800 || x < 420 ? 0 : QUARTER]).tube(1.1, 1.5, 105, 0x4a3a2c, {}, 8);
    for (let n = 0; n < (i === 5 ? 4 : 2); n++) k.box(2, 2, 26, 0x4a3a2c, { y: 98 - n * 7 });
  });
  buffers(k, plan);
}

/** Buffer stops where the track ends. */
export function buffers(k: Kit, plan: LoftPlan, y = 0, fine?: Fine) {
  for (const [[x, z], [px, pz]] of deadEnds(plan)) {
    k.at({ x, y, z, turn: Math.atan2(-(z - pz), x - px), scale: 0.1 });
    if (fine) fine.lineside(k, k, "buffers"); else k.box(5, 8, 30, 0xb3261e, { y: 14 }).box(4, 16, 4, DARK, { z: -9 }).box(4, 16, 4, DARK, { z: 9 }).box(16, 3, 22, DARK, { x: 5, y: 2 });
  }
}

/** Ends of track that meet no other track, each with the point just before it. */
function deadEnds({ track }: LoftPlan): Pt[][] {
  return track.flatMap((line) => [[line[0], line[1]], [line[line.length - 1], line[line.length - 2]]])
    .filter(([e, p]) => track.every((line) => line.every((q) => Math.hypot(q[0] - e[0], q[1] - e[1]) > 2.5 || line.includes(p))));
}

export function lamps(k: Kit, glass: Kit, set: Pick<Setting, "lamps">, fine?: Fine, base = 0) {
  for (const [x, y] of set.lamps) {
    k.at(PLAN, at(x, y, 0, base + 17));
    if (fine) fine.lineside(k, glass, "lamp", 0x24483a); else k.tube(1.1, 1.6, 44, 0x24483a, {}, 8);
    glass.at(PLAN, at(x, y, 0, base + 17)).add(new THREE.SphereGeometry(3.8, 18, 12), 0xffffff, { y: 46 });
  }
}

const LEAVES = [0x4d7034, 0x5f8540, 0x7c913f, 0x3b6a42, 0x94874a], FIRS = [0x2f5a3c, 0x3a6844];

/** Areas where nothing should grow. */
function occupied(set: Setting): Box[] {
  const [a, b, c, d] = LOFT.gap, around = (r: number) => ([x, y]: readonly [number, number, ...unknown[]]): Box => [x - r, y - r, x + r, y + r];
  return [...set.platforms, ...set.roads, ...[set.loop, ...set.walks.map((w) => w.corners)].flatMap((corners, i) => rounded(corners, (x, y) => [x, y]).filter((_, n) => n % 5 === 0).map(([x, y]): Box => { const r = i ? 10 : 21; return [x - r, y - r, x + r, y + r]; })), [a, b, c, d],
    ...set.buildings.map(({ x, y, length, depth, turned }): Box => { const w = (turned ? depth : length) / 2, h = (turned ? length : depth) / 2; return [x - w, y - h, x + w, y + h]; }),
    ...(set.mail ? [set.mail].map(([x, y]): Box => [x - 130, y - 40, x + 130, y + 40]) : []), ...(set.crossing ? [set.crossing].map(around(90)) : []),
    ...[set.tower, set.crane, ...set.gauges, ...set.huts].map(around(32))];
}

/** Static grass: 3 to 5 mm fibres in tufts, for the realistic mode. */
function tufts(set: Setting, plan: LoftPlan) {
  const rand = random(31), solid = occupied(set), track = plan.track.flat().filter((_, i) => i % 2 === 0), spots: THREE.Matrix4[] = [], tints: THREE.Color[] = [], up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 62000; i++) {
    const x = 6 + rand() * (LOFT.width - 12), y = 6 + rand() * (LOFT.depth - 12), [sx, sz] = toScene(x, y);
    if (solid.some(([x0, y0, x1, y1]) => x > x0 - 6 && x < x1 + 6 && y > y0 - 6 && y < y1 + 6) || track.some(([p, q]) => Math.abs(p - sx) < 3 && Math.abs(q - sz) < 3 && Math.hypot(p - sx, q - sz) < 3)) continue;
    const [r, g, b] = groundColour(sx + 300, sz + 40, 18, 0), light = 0.72 + rand() * 0.24;
    spots.push(new THREE.Matrix4().compose(new THREE.Vector3(sx, 0.02, sz), new THREE.Quaternion().setFromAxisAngle(up, rand() * 6.3), new THREE.Vector3().setScalar(0.7 + rand() * 0.6)));
    tints.push(new THREE.Color().setRGB((r / 255) * light, (g / 255) * light, (b / 255) * light * 0.75, THREE.SRGBColorSpace));
  }
  return blades(spots, tints);
}

/** One tuft in each place. */
export function blades(spots: THREE.Matrix4[], tints: THREE.Color[]) {
  const pos: number[] = [], normal: number[] = [];
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05, reach = 0.1 + (i % 3) * 0.12, x = Math.cos(a), z = Math.sin(a), h = 0.22 + (i % 3) * 0.08;
    pos.push(x * reach - z * 0.022, 0, z * reach + x * 0.022, x * reach + z * 0.022, 0, z * reach - x * 0.022, x * (reach + 0.12), h, z * (reach + 0.12));
    normal.push(0, 1, 0, 0, 1, 0, x * 0.3, 1, z * 0.3);
  }
  const tuft = new THREE.BufferGeometry();
  tuft.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  tuft.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  const material = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide });
  // From far off the blades sink into the ground, where they would be too small to draw cleanly.
  material.onBeforeCompile = (shader) => {
    // Both sides of a blade are lit alike, as they are too thin to have a dark side.
    shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;");
    shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.y *= 1. - smoothstep(45., 85., distance(cameraPosition, (modelMatrix * instanceMatrix[3]).xyz));");
  };
  const mesh = new THREE.InstancedMesh(tuft, material, spots.length);
  spots.forEach((m, i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, tints[i]); });
  mesh.receiveShadow = true;
  return mesh;
}

/** Ben's 29 trees, kept off the track, buildings and roads, and under the slope of the roof. */
function trees(group: THREE.Group, set: Setting, plan: LoftPlan, fine?: Fine) {
  const rand = random(7), done: [number, number, number][] = [], leafy: THREE.Matrix4[] = [], firs: THREE.Matrix4[] = [];
  const track = plan.track.flat(), solid = occupied(set);
  for (let i = 0; i < 9000 && done.length < 29; i++) {
    const n = done.length, h = (n < 5 ? 165 : n < 14 ? 135 : n < 22 ? 100 : 70) * (0.9 + rand() * 0.2), fir = n % 4 === 1, r = h * (fir ? 0.24 : 0.37), x = rand() * LOFT.width, y = rand() * LOFT.depth;
    if (x < r || y < r || x > LOFT.width - r || y > LOFT.depth - r || headroom(x < LOFT.width / 2 ? x - r * 0.7 : x + r * 0.7) < h + 25) continue;
    if (solid.some(([x0, y0, x1, y1]) => x > x0 - r - 6 && x < x1 + r + 6 && y > y0 - r - 6 && y < y1 + r + 6) || done.some(([p, q, s]) => Math.hypot(p - x, q - y) < (r + s) * 0.8)) continue;
    const [sx, sz] = toScene(x, y);
    if (track.some(([p, q]) => Math.hypot(p - sx, q - sz) < r / 10 + 3)) continue;
    done.push([x, y, r]);
    (fir ? firs : leafy).push(new THREE.Matrix4().makeRotationY(rand() * 6).scale(new THREE.Vector3().setScalar(h / (fir ? 100 : 76))).setPosition(sx, 0, sz));
  }
  plant(group, leafy, firs, fine);
}

/** Puts broadleaved trees and firs where they are wanted. */
export function plant(group: THREE.Group, leafy: THREE.Matrix4[], firs: THREE.Matrix4[], fine?: Fine) {
  const conifer = new Kit().tube(0.2, 0.25, 3, 0x5b4030, {}, 7);
  for (let i = 0; i < 4; i++) conifer.add(new THREE.ConeGeometry(2.3 - i * 0.45, 3.4, 9), 0xffffff, { y: 3 + i * 1.8 });
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  ([[treeModel(), leafy, LEAVES], [conifer, firs, FIRS]] as const).forEach(([model, spots, tints], n) => {
    const tint = (i: number) => new THREE.Color(tints[Math.floor(noise(i * 3.7, 2) * tints.length)]);
    if (fine) return void group.add(fine.plant(n ? "fir" : "tree", spots, spots.map((_, i) => tint(i))));
    const mesh = new THREE.InstancedMesh(model.mesh(material).geometry, material, spots.length);
    spots.forEach((m, i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, tint(i)); });
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  });
}

/** Wagons that are not in a running train wait in the sidings. */
export function yard(m: Materials, set: Pick<Setting, "parked">, plan: LoftPlan, railY = RAIL_Y) {
  const roads = plan.sidings.map((s) => new Road(s)), group = new THREE.Group();
  const parked = set.parked.flatMap((names, siding) => names.map((name) => ({ name: name as WagonName, siding, ...buildWagon(name as WagonName, m) })));
  group.add(...parked.map((w) => w.group));
  return { group, arrange(trains: string[]) {
    const away = trains.flatMap(wagonsIn), ends = plan.sidings.map((s, i) => roads[i].length - (plan === LOFT_PLANS.a && i ? 28 : 2));
    parked.forEach(({ name, siding, group: g, length, reach }) => {
      g.visible = !away.includes(name);
      if (!g.visible) return;
      const middle = ends[siding] - length / 2, [ax, az] = roads[siding].locate(middle + reach), [bx, bz] = roads[siding].locate(middle - reach);
      g.position.set((ax + bx) / 2, railY, (az + bz) / 2);
      g.rotation.y = Math.atan2(-(az - bz), ax - bx);
      ends[siding] -= length;
    });
  } };
}

/** The way round for cars and people. */
export function loftStreets(id: LoftPlanId): Streets {
  if (isScenic(id)) {
    const set = OUTLINES[id];
    return { road: rounded(set.loop, toScene), cars: set.cars, walks: walksOf(set).map(({ corners, people, platform }) => ({ path: rounded(corners, toScene), people, y: platform ? 1.7 : id === "d" ? 0.6 : 0.05 })) };
  }
  const set = SETTINGS[id], plan = LOFT_PLANS[id];
  return {
    road: rounded(set.loop, toScene), cars: set.cars, walks: walksOf(set).map(({ corners, people, platform }) => ({ path: rounded(corners, toScene), people, y: platform ? 1.7 : 0.25 })),
    crossing: plan.crossing && set.crossing && { at: toScene(set.crossing[0], set.crossing[1]), along: [0, 1] },
  };
}

export function buildLoft(id: Exclude<LoftPlanId, ScenicId>, m: Materials) {
  const plan = LOFT_PLANS[id], set = SETTINGS[id], group = new THREE.Group(), { fine } = m, paint = (fine?.kit() ?? new Kit()).at(PLAN), glass = (fine?.kit() ?? new Kit()).at(PLAN);
  boards(paint);
  buildings(paint, glass, set, fine);
  lineside(paint, glass, set, plan, fine);
  const globes = new Kit().at(PLAN);
  lamps(paint, globes, set, fine);
  const streets = loftStreets(id), gates = set.crossing && { at: toScene(set.crossing[0], set.crossing[1]), along: (set.crossing[2] ? [0, 1] : [1, 0]) as Pt };
  // A lane that only leads to the crossing.
  layRoads(paint, m, { ...streets, crossing: gates }, set.roads.map(([x0, y0, x1, y1]) => Array.from({ length: 30 }, (_, i) => toScene((x0 + x1) / 2, y0 + ((y1 - y0) * i) / 29))));
  const moving = buildMoving(m, streets, gates);
  paint.at();
  layTrack(plan.track, RAIL_Y, group, fine);
  const signals = plan.posts.map(({ x, y, heading }) => { const [sx, sz] = toScene(x, y); return buildSignal(paint, m.paint, { x: sx, z: sz, turn: (heading * Math.PI) / 180 }, fine); });
  const shell = roof(fine), wagons = yard(m, set, plan);
  group.add(grass(fine ? m.paint : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), fine), shell.group, ...signals.map((s) => s.group), wagons.group, paint.mesh(m.paint), glass.mesh(m.glass, false), globes.mesh(m.globe, false));
  group.add(moving.group);
  trees(group, set, plan, fine);
  if (fine) group.add(tufts(set, plan));
  return { group, signals, moving, arrange: wagons.arrange, inside: shell.inside };
}
