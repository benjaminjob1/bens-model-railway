import * as THREE from "three";
import type { Fine } from "./fine";
import { Kit, graniteTexture, sweep, type Place } from "./kit";
import { WATER_Y, creek, field, ground, groundColour, noise, onBoard, random, tunnelHill } from "./landscape";
import { BOARD, PLATFORM_ROADS, SHARED, SIGNAL_X, TRACK_Y, TUNNEL_X, VIADUCT, YARD, distanceToMainLine } from "./track";
import type { Pt } from "./network";
import { buildMoving, type Moving } from "./streets";
import { rounded, type Streets } from "./traffic";
import { wagon, type Materials } from "./trains";

const BASE_Y = -6;
const CREAM = 0xeadfb8, CHOCOLATE = 0x54291c, SLATE = 0x59636b, STONE = 0xa39c8d, STONE_WALL = 0xb4a78f;

function landMesh(x0: number, x1: number, height: (x: number, z: number) => number, material: THREE.Material, fine?: Fine) {
  const nx = Math.round((x1 - x0) / 1.6), nz = Math.round((BOARD.z * 2) / 1.6);
  const g = new THREE.PlaneGeometry(x1 - x0, BOARD.z * 2, nx, nz).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  const n = g.attributes.normal, colours = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const steep = Math.hypot(n.getX(i), n.getZ(i)) / Math.max(0.05, n.getY(i));
    const [r, gr, b] = groundColour(p.getX(i), p.getZ(i), p.getY(i), steep);
    c.setRGB(r / 255, gr / 255, b / 255, THREE.SRGBColorSpace).toArray(colours, i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colours, 3));
  fine?.land(g, "grass");
  const mesh = new THREE.Mesh(g, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** The painted edge of the baseboard, cut to the shape of the land. */
function fascia(material: THREE.Material) {
  const top = (x: number, z: number) => Math.max(x < TUNNEL_X ? tunnelHill(x, z) : ground(x, z), WATER_Y);
  const pos: number[] = [], index: number[] = [];
  const side = (at: (t: number) => Pt, n: number) => {
    const first = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const [x, z] = at(i / n);
      pos.push(x, top(x, z) + 0.25, z, x, BASE_Y, z);
      if (i) { const a = first + i * 2 - 2; index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    }
  };
  const { x: X, z: Z } = BOARD;
  side((t) => [-X + 2 * X * t, Z], 370);
  side((t) => [X, Z - 2 * Z * t], 90);
  side((t) => [X - 2 * X * t, -Z], 370);
  side((t) => [-X, -Z + 2 * Z * t], 90);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return new THREE.Mesh(g, material);
}

export function layTrack(lines: Pt[][], railY: number, scene: THREE.Group, fine?: Fine) {
  if (fine) return fine.track(lines, railY, scene);
  const bed = new Kit(), rails = new Kit(), plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, side: THREE.DoubleSide });
  const sleepers: [number, number, number][] = [];
  lines.forEach((points, n) => {
    bed.add(sweep(points, [[-2.7, -0.75], [-1.8, -0.05], [1.8, -0.05], [2.7, -0.75]], railY - 0.36 + n * 0.012), 0x8d877b);
    for (const o of [-0.86, 0.86]) {
      rails.add(sweep(points, [[o - 0.07, -0.12], [o - 0.07, 0.14], [o + 0.07, 0.14], [o + 0.07, -0.12]], railY - 0.14), 0xa8a39a);
    }
    let travelled = 0;
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1], [bx, bz] = points[i];
      travelled += Math.hypot(bx - ax, bz - az);
      if (travelled >= 0.98) { travelled = 0; sleepers.push([bx, bz, Math.atan2(-(bz - az), bx - ax)]); }
    }
  });
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.2, 3), new THREE.MeshStandardMaterial({ roughness: 1 }), sleepers.length);
  const m = new THREE.Matrix4(), dark = new THREE.Color(0x4b4037);
  sleepers.forEach(([x, z, a], i) => {
    mesh.setMatrixAt(i, m.makeRotationY(a).setPosition(x, railY - 0.36, z));
    mesh.setColorAt(i, dark);
  });
  mesh.receiveShadow = true;
  scene.add(mesh, bed.mesh(plain), rails.mesh(plain));
}

function viaduct(granite: THREE.Material) {
  const { from, to } = VIADUCT, group = new THREE.Group(), bays = 8, pitch = (to - from) / bays, r = pitch * 0.38;
  const s = new THREE.Shape([[from, -3], [to, -3], [to, TRACK_Y - 0.6], [from, TRACK_Y - 0.6]].map(([x, y]) => new THREE.Vector2(x, y)));
  for (let i = 0; i < bays; i++) {
    const c = from + pitch * (i + 0.5), spring = 9.2;
    const arch = new THREE.Path().moveTo(c - r, -2.9);
    arch.lineTo(c - r, spring).absarc(c, spring, r, Math.PI, 0, true).lineTo(c + r, -2.9).lineTo(c - r, -2.9);
    s.holes.push(arch);
  }
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 6.2, bevelEnabled: false, curveSegments: 18 }), granite);
  body.position.z = 50 - 3.1;
  group.add(body);
  for (const z of [46.7, 53.3]) {
    const wall = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape([[from, 0], [to, 0], [to, 2.1], [from, 2.1]].map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.8, bevelEnabled: false }), granite);
    wall.position.set(0, TRACK_Y - 1.1, z - 0.4);
    group.add(wall);
  }
  group.traverse((o) => { o.castShadow = o.receiveShadow = true; });
  return group;
}

/** The face of the hill, with a stone portal for each running line. */
function portals(granite: THREE.Material, rock: THREE.Material) {
  const group = new THREE.Group(), base = TRACK_Y - 3, hole = (z: number) => {
    const p = new THREE.Path().moveTo(z - 3.6, base + 0.1);
    p.lineTo(z - 3.6, TRACK_Y + 4.2).absarc(z, TRACK_Y + 4.2, 3.6, Math.PI, 0, true).lineTo(z + 3.6, base + 0.1).lineTo(z - 3.6, base + 0.1);
    return p;
  };
  // Shapes are drawn across the board (x = -z once turned) and stood up at the portal line.
  const outline = [new THREE.Vector2(-BOARD.z, base)];
  for (let z = -BOARD.z; z <= BOARD.z; z += 1.5) outline.push(new THREE.Vector2(z, tunnelHill(TUNNEL_X, -z) + 0.05));
  outline.push(new THREE.Vector2(BOARD.z, base));
  const face = new THREE.Shape(outline);
  face.holes.push(hole(-50), hole(50));
  const wall = new THREE.Mesh(new THREE.ShapeGeometry(face, 18), rock);
  wall.rotation.y = Math.PI / 2;
  wall.position.x = TUNNEL_X;
  group.add(wall);
  for (const z of [-50, 50]) {
    const s = new THREE.Shape([[z - 8, base], [z + 8, base], [z + 6.6, TRACK_Y + 10.6], [z - 6.6, TRACK_Y + 10.6]].map(([x, y]) => new THREE.Vector2(x, y)));
    s.holes.push(hole(z));
    const portal = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 1.4, bevelEnabled: false, curveSegments: 18 }), granite);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.9, 2.2).translate(z, TRACK_Y + 10.9, 0.8), granite);
    for (const o of [portal, cap]) { o.rotation.y = Math.PI / 2; o.position.x = TUNNEL_X; group.add(o); }
  }
  const inside = SHARED.filter(([x]) => x <= TUNNEL_X + 0.5);
  const lining = new THREE.Mesh(
    sweep(inside, [[-3.8, -1], [-3.8, 4.5], [-2.6, 7.2], [0, 8], [2.6, 7.2], [3.8, 4.5], [3.8, -1]], TRACK_Y),
    new THREE.MeshStandardMaterial({ color: 0x15130f, roughness: 1, side: THREE.DoubleSide }),
  );
  group.add(lining);
  group.traverse((o) => { o.castShadow = o.receiveShadow = true; });
  return group;
}

function cottage(k: Kit, glass: Kit, x: number, z: number, turn: number, wall: number, rand: () => number, tall = false, fine?: Fine) {
  const w = 8 + rand() * 3, d = 6, h = tall ? 7.4 : 5.4, place = { x, y: ground(x, z) - 1.2, z, turn };
  if (fine) {
    const at = { ...place, y: place.y + 1.1, scale: 0.1 }, stone = wall === STONE_WALL;
    k.at(at); glass.at(at);
    fine.house(k, glass, { length: w * 10, depth: d * 10, height: (h + 3.4) * 10, wall, skin: stone ? "stone" : "render", paint: [0x2f5f73, 0xb23a2a, 0x3d5a3d][Math.floor(rand() * 3)], seed: Math.round(x * 7 + z + 900) });
    fine.as(k, "stone").box(w * 10 + 3, 14, d * 10 + 3, STONE, { y: -14 });
    k.at(); glass.at();
    return;
  }
  k.at(place).box(w, h + 1.2, d, wall).roof(w + 0.7, 3.2, d + 1, SLATE, { y: h + 1.2 });
  for (const s of [-1, 1]) k.box(1.1, 3.4, 1.3, STONE, { x: s * (w / 2 - 0.7), y: h + 2.2 });
  k.box(1.3, 2.7, 0.2, [0x2f5f73, 0xb23a2a, 0x3d5a3d][Math.floor(rand() * 3)], { y: 1.2, z: d / 2 });
  glass.at(place);
  for (let y = 2.4; y < h; y += 2.9) for (const s of [-1, 1]) for (const f of [-1, 1]) glass.box(1.3, 1.5, 0.16, 0xffffff, { x: s * w * 0.3, y, z: (f * d) / 2 });
  k.at(); glass.at();
}

function station(k: Kit, glass: Kit, globes: Kit, still: Kit, fine?: Fine) {
  const y = TRACK_Y - 0.6, deck = 1.5;
  k.box(92, deck, 7, STONE, { y, z: -56.8 }).box(92, 0.1, 0.5, 0xf3efe2, { y: y + deck, z: -53.7 });
  k.box(74, deck, 8, STONE, { y, z: -42 }).box(74, 0.1, 0.5, 0xf3efe2, { y: y + deck, z: -45.6 }).box(74, 0.1, 0.5, 0xf3efe2, { y: y + deck, z: -38.4 });
  const top = y + deck;
  // Main building behind platform 1.
  k.at({ x: -8, y: top, z: -59.6 });
  if (fine) {
    const place = { x: -8, y: top, z: -59.6, scale: 0.1 };
    k.at(place); glass.at(place);
    fine.house(k, glass, { length: 300, depth: 54, height: 102, wall: STONE_WALL, skin: "stone", paint: CHOCOLATE, seed: 4 });
  } else {
    k.box(30, 6.4, 5.4, 0xb4a78f).roof(31.4, 3.4, 6.8, SLATE, { y: 6.4 });
  for (const x of [-11, 0, 11]) k.box(1.6, 4, 1.4, 0x9a5a3c, { x, y: 7.6 });
  for (const x of [-9, 1.5, 9]) k.box(1.7, 3.6, 0.2, CHOCOLATE, { x, z: 2.7 });
  glass.at({ x: -8, y: top, z: -59.6 });
  for (const x of [-12.5, -6, -3, 4.5, 6.4, 12]) glass.box(1.5, 2, 0.16, 0xffffff, { x, y: 1.8, z: 2.72 });
  }
  // Canopies in chocolate and cream.
  k.at({ x: -8, y: top, z: -55.4 }).box(26, 0.35, 4.4, CREAM, { y: 5 }).box(26, 0.8, 0.2, CHOCOLATE, { y: 4.4, z: 2.2 });
  for (let x = -12; x <= 12; x += 6) k.tube(0.16, 0.16, 5, CHOCOLATE, { x, z: 1.5 }, 8);
  k.at({ x: 2, y: top, z: -42 }).box(16, 3.8, 3, CREAM).box(16.1, 1.3, 3.1, CHOCOLATE).box(22, 0.4, 7, CREAM, { y: 4.4 });
  for (const z of [-3.5, 3.5]) k.box(22, 0.8, 0.2, CHOCOLATE, { y: 3.9, z });
  glass.at({ x: 2, y: top, z: -42 });
  for (const x of [-5.5, -2, 2, 5.5]) for (const z of [-1.52, 1.52]) glass.box(1.7, 1.3, 0.12, 0xffffff, { x, y: 1.9, z });
  // Footbridge.
  k.at({ x: 30, y: top });
  k.box(2.6, 0.4, 22, CREAM, { y: 8, z: -49 });
  for (const x of [-1.3, 1.3]) k.box(0.2, 1.8, 22, CHOCOLATE, { x, y: 8.2, z: -49 });
  for (const z of [-58, -41]) for (const x of [-1.1, 1.1]) k.box(0.4, 8, 0.4, CREAM, { x, z });
  for (const z of [-58, -41]) {
    for (let i = 0; i < 9; i++) k.box(1.1, 0.2, 2.4, STONE, { x: 1.8 + i, y: 7.6 - i * 0.92, z });
    for (const s of [-1.2, 1.2]) k.box(12.6, 1.1, 0.2, CHOCOLATE, { x: 6, y: 3.5, z: z + s, roll: -0.74 }).box(12.2, 0.16, 0.16, CREAM, { x: 6, y: 5.6, z: z + s, roll: -0.74 });
  }
  // Lamps, seats, passengers.
  k.at(); glass.at();
  const rand = random(11), coats = [0xb23a2a, 0x2f5f73, 0xe0b23a, 0x4b5a3d, 0x6c4a6e, 0x30343a];
  for (let x = -40; x <= 42; x += 13.5) for (const z of [-58.6, -42]) {
    if (z === -42 && (Math.abs(x) > 34 || Math.abs(x - 2) < 12)) continue;
    if (fine) { k.at({ x, y: top, z, scale: 0.1 }); fine.lineside(k, glass, "lamp", 0x24483a); k.at(); } else k.tube(0.12, 0.18, 4.6, 0x24483a, { x, y: top, z }, 8);
    globes.add(new THREE.SphereGeometry(0.42, 18, 12), 0xffffff, { x, y: top + 4.8, z });
  }
  for (let i = 0; i < 26; i++) {
    const x = -42 + rand() * 80, z = i % 2 ? -55.2 : -40.2, c = coats[Math.floor(rand() * coats.length)];
    if (fine) { fine.person(still, x, top, z, c, rand); continue; }
    still.tube(0.26, 0.4, 1.7, c, { x, y: top, z }, 8).add(new THREE.SphereGeometry(0.26, 8, 6), 0xd9a989, { x, y: top + 1.95, z });
  }
  // Goods yard inside the loop.
  if (fine) {
    const place = { x: 24, y: TRACK_Y - 0.6, z: -16, scale: 0.1 };
    k.at(place); glass.at(place);
    fine.house(k, glass, { length: 190, depth: 60, height: 100, wall: 0x9a8f7c, skin: "stone", paint: CHOCOLATE, seed: 6 });
    k.at({ x: 45, y: TRACK_Y, z: -23, turn: 0, scale: 0.1 });
    fine.lineside(k, glass, "buffers");
    k.at(); glass.at();
  } else {
  k.at({ x: 24, y: TRACK_Y - 0.6, z: -16 }).box(19, 6.6, 6, 0x9a8f7c).roof(20, 3.4, 7.4, SLATE, { y: 6.6 }).box(4, 4.6, 0.3, CHOCOLATE, { z: -3 }).at();
  k.box(1, 1.6, 3.2, 0xb5281c, { x: 45, y: TRACK_Y, z: -23 });
  }
  wagon(k, 38, TRACK_Y, -23, 0, 0x7b3a2a, 0x2a2a2a);
  wagon(k, 29.6, TRACK_Y, -23, 0, 0x6d7274, 0xe9e6dc);
  wagon(k, 21.2, TRACK_Y, -23, 0, 0x7b3a2a, 0xe9e6dc);
}

function engineHouse(k: Kit, glass: Kit, fine?: Fine) {
  const x = 97, z = -6, y = ground(x, z) - 1.5;
  if (fine) {
    const place = { x, y, z, turn: -0.5, scale: 0.1 };
    k.at(place); glass.at(place);
    fine.house(k, glass, { length: 85, depth: 66, height: 206, wall: 0x978d7c, skin: "stone", paint: 0x3b3a36, seed: 8 });
  }
  k.at({ x, y, z, turn: -0.5 });
  if (!fine) k.box(8.5, 17, 6.6, 0x978d7c).roof(9, 3.6, 7.4, SLATE, { y: 17 });
  k.tube(1.35, 2.1, 17, 0x978d7c, { x: -6, z: 2 }, 18).tube(1.2, 1.35, 5.5, 0x9a5a3c, { x: -6, y: 17, z: 2 }, 18);
  k.box(12, 0.9, 0.9, 0x3b3a36, { x: 6.5, y: 13, roll: -0.12 }).box(3, 3.4, 6, 0x978d7c, { x: 5.6 });
  glass.at({ x, y, z, turn: -0.5 });
  if (!fine) for (const h of [3.4, 8.4, 13]) glass.box(1.6, 2.4, 0.16, 0xffffff, { y: h, z: 3.32 });
  k.at(); glass.at();
}

function harbour(k: Kit, fine?: Fine) {
  // Slipway, quays and boats in the creek.
  k.box(26, 7.4, 7, STONE, { x: 0, y: -1.6, z: 14, turn: -0.28 }).box(6, 6.6, 20, STONE, { x: 47, y: -1.6, z: 22, turn: 0.14 });
  const boat = (x: number, z: number, turn: number, hull: number, s: number, mast: boolean) => {
    const plan = new THREE.Shape();
    plan.moveTo(-3, -1.1).quadraticCurveTo(1, -1.4, 3.6, 0).quadraticCurveTo(1, 1.4, -3, 1.1).closePath();
    k.at({ x, y: WATER_Y - 0.4, z, turn, scale: s });
    if (fine) { fine.boat(k, hull, mast); return void k.at(); }
    k.add(new THREE.ExtrudeGeometry(plan, { depth: 1.3, bevelEnabled: false }).rotateX(-Math.PI / 2), hull);
    k.box(4, 0.12, 1.7, 0xe9e1cc, { x: -0.4, y: 1.3 });
    if (mast) k.box(1.5, 1.4, 1.3, 0xf3efe2, { x: -0.8, y: 1.3 }).tube(0.07, 0.1, 5.4, 0x7a5a3a, { x: 0.8, y: 1.3 }, 8);
    k.at();
  };
  boat(24, 22, 0.7, 0x2f5f73, 1, true);
  boat(30, 32, -0.5, 0xb23a2a, 1.1, true);
  boat(17, 34, 2.2, 0xe0b23a, 0.75, false);
  boat(36, 19, 1.3, 0xf0ece0, 0.75, false);
  boat(14, 60, 0.4, 0x2f5f73, 0.9, false);
}

function plants(scene: THREE.Group, taken: (x: number, z: number, r: number) => boolean, fine?: Fine) {
  const rand = random(42);
  const spots: { x: number; y: number; z: number; s: number; tint: number }[][] = [[], []];
  const height = (x: number, z: number) => (x < TUNNEL_X ? tunnelHill(x, z) : ground(x, z));
  for (let i = 0; i < 9000 && spots[0].length < 210; i++) {
    const x = (rand() * 2 - 1) * BOARD.x, z = (rand() * 2 - 1) * BOARD.z, wood = noise(x * 0.045 + 4, z * 0.045 + 1);
    const s = 0.62 + rand() * 0.55, hill = x < TUNNEL_X - 3;
    if (!onBoard(x, z, 3) || wood < 0.55 || taken(x, z, 4.5) || (!hill && x < TUNNEL_X + 5)) continue;
    if (!hill && (distanceToMainLine(x, z) < 8.5 || creek(x, z) > 0.04)) continue;
    spots[0].push({ x, y: height(x, z), z, s, tint: rand() });
  }
  // Hedges follow the field edges; gorse grows on the rough ground.
  for (let x = -BOARD.x + 2; x < BOARD.x - 2; x += 1.25) for (let z = -BOARD.z + 1.5; z < BOARD.z - 1.5; z += 1.25) {
    const hill = x < TUNNEL_X - 2;
    if (taken(x, z, 1.5) || (!hill && (distanceToMainLine(x, z) < 6.5 || creek(x, z) > 0.05 || x < TUNNEL_X + 2))) continue;
    const { edge } = field(x, z), gorse = noise(x * 0.16, z * 0.16) > 0.74 && rand() > 0.82;
    if (edge < 0.62 || gorse) spots[1].push({ x: x + rand() - 0.5, y: height(x, z), z: z + rand() - 0.5, s: 0.75 + rand() * 0.6, tint: gorse ? 2 : rand() });
  }
  const tree = treeModel();
  const bush = new Kit().add(new THREE.IcosahedronGeometry(0.95, 0), 0xffffff, { y: 0.4, scale: [1.15, 0.85, 1] });
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const greens = [new THREE.Color(0x4d7034), new THREE.Color(0x85994a)], yellow = new THREE.Color(0xf0bf22);
  [tree, bush].forEach((kit, n) => {
    const places: THREE.Matrix4[] = [], tints: THREE.Color[] = [], q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    spots[n].forEach((p) => {
      places.push(new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y - 0.3, p.z), q.setFromAxisAngle(up, p.tint * 9), new THREE.Vector3(p.s, p.s * (0.9 + p.tint * 0.1), p.s)));
      tints.push(p.tint === 2 ? yellow : c.lerpColors(greens[0], greens[1], p.tint).multiplyScalar(n ? 0.8 : 1).clone());
    });
    if (fine) return void scene.add(fine.plant(n ? "bush" : "wood", places, tints));
    const source = kit.mesh(material), mesh = new THREE.InstancedMesh(source.geometry, material, places.length);
    places.forEach((p, i) => { mesh.setMatrixAt(i, p); mesh.setColorAt(i, tints[i]); });
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  });
}

export interface Signal { group: THREE.Group; arm: THREE.Object3D; lamp: THREE.MeshStandardMaterial }

/** A lower-quadrant signal, for trains running towards -x before it is turned. */
export function buildSignal(kit: Kit, paint: THREE.Material, place: Place, fine?: Fine): Signal {
  kit.at(place).box(0.42, 13.5, 0.42, 0xf3efe2).tube(0.05, 0.3, 0.9, 0xb5281c, { y: 13.5 }, 8).at();
  if (fine) { kit.at(place, { x: -0.35, scale: 0.13 }); fine.lineside(kit, kit, "ladder"); kit.at(); }
  const group = new THREE.Group(), arm = new THREE.Group();
  arm.add((fine?.kit() ?? new Kit()).box(0.16, 1, 4, 0xc8321f, { y: -0.5, z: 2 }).box(0.18, 1, 0.5, 0xffffff, { y: -0.5, z: 3 }).mesh(paint));
  arm.position.set(0.35, 11.8, 0);
  const lamp = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xff2a12, emissiveIntensity: 2 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), lamp);
  bulb.position.set(0.4, 11.8, -0.6);
  group.add(arm, bulb);
  group.position.set(place.x ?? 0, place.y ?? 0, place.z ?? 0);
  group.rotation.y = place.turn ?? 0;
  return { group, arm, lamp };
}

/** One tree about 6.5 cm tall in white, to be tinted by whoever plants it. */
export function treeModel() {
  return new Kit().tube(0.3, 0.45, 3.4, 0x8a7a62, {}, 6)
    .add(new THREE.IcosahedronGeometry(2.7, 1), 0xffffff, { y: 5.2, scale: [1, 0.9, 1] })
    .add(new THREE.IcosahedronGeometry(1.9, 1), 0xf0f0f0, { x: 1.7, y: 4.4, z: 0.7 })
    .add(new THREE.IcosahedronGeometry(1.8, 1), 0xf0f0f0, { x: -1.5, y: 4.7, z: -0.8 });
}

const flat = (x0: number, z0: number, x1: number, z1: number, r: number): Pt[] => rounded([[x0, z0, r], [x0, z1, r], [x1, z1, r], [x1, z0, r]], (x, z) => [x, z]).filter((_, i, all) => i % 3 === 0 || i === all.length - 1);
/** Only the platforms have room for people to go round. There are no roads. */
export const HARBOUR_STREETS: Streets = { cars: 0, walks: [{ path: flat(-42, -56.1, 42, -54.7, 0.7), y: TRACK_Y + 0.9, people: 9 }, { path: flat(-34, -45, 28, -39.2, 2.4), y: TRACK_Y + 0.9, people: 9 }] };

export function buildScenery(m: Materials) {
  const { fine } = m, group = new THREE.Group(), paint = fine?.kit() ?? new Kit(), glass = fine?.kit() ?? new Kit();
  const land = fine ? m.paint : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const granite = new THREE.MeshStandardMaterial({ map: fine ? null : graniteTexture(), roughness: 0.95, side: THREE.DoubleSide });
  group.add(landMesh(TUNNEL_X, BOARD.x, ground, land, fine), landMesh(-BOARD.x, TUNNEL_X, tunnelHill, land, fine));
  group.add(fascia(new THREE.MeshStandardMaterial({ color: 0x40595a, roughness: 0.8, side: THREE.DoubleSide })));
  const arches = viaduct(granite), tunnel = portals(granite, new THREE.MeshStandardMaterial({ color: 0x77725f, roughness: 1, side: THREE.DoubleSide }));
  if (fine) { fine.reskin(arches, "stone", 0xa09885); fine.reskin(tunnel, "stone", 0x8d8674); }
  group.add(arches, tunnel);

  const water = new THREE.Mesh(new THREE.PlaneGeometry(100, 90).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2f7f86, roughness: 0.18, metalness: 0.05, transparent: true, opacity: 0.9 }));
  if (fine) fine.reskin(water, "water", 0x2a6468);
  water.position.set(24, WATER_Y, BOARD.z - 45);
  water.receiveShadow = true;
  group.add(water);

  layTrack([SHARED, PLATFORM_ROADS[1], PLATFORM_ROADS[2], YARD], TRACK_Y, group, fine);
  const globes = new Kit();
  const still = fine?.kit() ?? new Kit();
  station(paint, glass, globes, still, fine);
  engineHouse(paint, glass, fine);
  harbour(paint, fine);

  const rand = random(5), walls = [0xf4f0e4, 0xf1e3c4, 0xf4f0e4, 0xdfe7e6, 0xefd6c4, STONE_WALL];
  const homes: [number, number, number][] = [
    [-14, 6, 0.3], [-3, 4, 0.1], [-24, 11, 0.5], [-12, 19, 0.5], [-21, 25, 0.8], [-34, 17, 0.2], [-33, 30, 0.6], [-46, 24, 0.2], [-45, 8, -0.1], [-27, -3, 0.2],
    [58, 14, -0.5], [62, 25, -0.7], [56, 2, -0.2], [68, 7, -0.4], [73, 18, -0.6], [70, 32, -0.3],
  ];
  homes.forEach(([x, z, turn], i) => cottage(paint, glass, x, z, turn, walls[i % walls.length], rand, i % 4 === 1, fine));
  // Chapel, because every Cornish village has one.
  paint.at({ x: -56, y: ground(-56, 14) - 1.2, z: 14, turn: 0.2 }).box(8, 9, 13, 0xb4a78f).at({ x: -56, y: ground(-56, 14) + 7.8, z: 14, turn: 0.2 + Math.PI / 2 }).roof(13.8, 5, 9, SLATE).at();

  const boxes: [number, number, number][] = [...homes.map(([x, z]) => [x, z, 7] as [number, number, number]), [-56, 14, 9], [97, -6, 10], [0, 14, 13], [47, 22, 11]];
  const taken = (x: number, z: number, r: number) => (z < -12 && Math.abs(x) < 80) || boxes.some(([a, b, c]) => Math.hypot(x - a, z - b) < c + r * 0.5);

  // Telegraph poles beside the front line.
  for (const x of [-84, -64, -44, 96]) paint.tube(0.13, 0.18, 9, 0x5a4634, { x, y: ground(x, 57) - 0.5, z: 57 }, 6).box(0.2, 0.25, 2.4, 0x5a4634, { x, y: ground(x, 57) + 7.4, z: 57 });

  const signal = buildSignal(paint, m.paint, { x: SIGNAL_X, y: TRACK_Y - 1, z: 55.2 }, fine);
  group.add(signal.group, paint.mesh(m.paint), glass.mesh(m.glass, false), globes.mesh(m.globe, false));

  plants(group, taken, fine);
  // People stand about on the platforms until they are asked to move.
  const standing = still.mesh(m.paint), streets = buildMoving(m, HARBOUR_STREETS);
  group.add(standing, streets.group);
  const moving: Moving = { group: streets.group, pose(t, show) { standing.visible = !show.people; streets.pose(t, show); } };
  return { group, signals: [signal], moving };
}
