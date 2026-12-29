import * as THREE from "three";
import type { Fine } from "./fine";
import type { Kit } from "./kit";

// Buildings and small scenery for the scenic plans. Each is drawn in millimetres where the kits stand, with its length along x.

export interface Item { type: string; x: number; y: number; z: number; kind?: string; length?: number; depth?: number; height?: number; turn?: number; colour?: string; soffit?: number }
type Draw = (k: Kit, glass: Kit, item: Item, n: number, fine?: Fine) => void;

const SIDES = [-1, 1], WHITE = 0xf4f2ea, SLATE = 0x59636b, DARK = 0x2b2a28, TIMBER = 0x7a5a3a, RED = 0xb23a2f, STONE = 0xa89c86, GOLD = 0xc7a873, ROCK = 0xa9523a;
const LOOKS: Record<string, { wall: number; skin: "render" | "brick" | "stone" | "planks"; paint: number }> = {
  station: { wall: 0xd9c8a0, skin: "stone", paint: 0x54291c }, church: { wall: 0xa79c87, skin: "stone", paint: 0x54291c }, warehouse: { wall: 0x9a5a42, skin: "brick", paint: 0x3d5a3d }, boathouse: { wall: 0x4f7488, skin: "planks", paint: 0xeeebe0 },
  farm: { wall: 0xb5a184, skin: "stone", paint: 0x3d5a3d }, cottage: { wall: 0xefe6d2, skin: "render", paint: 0x2f5f73 }, inn: { wall: 0xf1ead8, skin: "render", paint: 0x2b2a28 }, distillery: { wall: 0xe9e6dc, skin: "render", paint: 0x2f4a3a }, signal_box: { wall: 0xd8c9a0, skin: "planks", paint: 0x54291c },
  mill: { wall: 0xc2a878, skin: "stone", paint: 0x3d5a3d }, lock_cottage: { wall: 0xefe6d2, skin: "render", paint: 0x2b2a28 }, goods_shed: { wall: 0xb59c70, skin: "stone", paint: 0x54291c },
};
const TERRACE = [0xe7c9b4, 0xbfd3d6, 0xefe0b0, 0xd9d3e0, 0xf1ece0, 0xc9d9b8];

/** A house with windows along both sides and a pitched roof. */
function home(k: Kit, glass: Kit, length: number, depth: number, height: number, look: (typeof LOOKS)[string], n: number, fine?: Fine) {
  if (fine) return fine.house(k, glass, { length, depth, height, seed: n + 3, ...look });
  const wall = height * 0.62, floors = Math.max(1, Math.round(wall / 34)), bays = Math.max(2, Math.round(length / 42));
  k.box(length, wall, depth, look.wall).roof(length + 8, height - wall, depth + 10, SLATE, { y: wall }).box(9, 20, 9, 0x8f5440, { x: length * 0.3, y: height * 0.86 }).box(11, 20, depth + 1, look.paint, { x: (length / bays) * 0.5 - length / 2 + (length / bays) * Math.floor(bays / 2) });
  for (let f = 0; f < floors; f++) for (let i = 0; i < bays; i++) if (f || i !== Math.floor(bays / 2)) glass.box(11, 14, depth + 1, 0xffffff, { x: -length / 2 + (length / bays) * (i + 0.5), y: (wall / floors) * (f + 0.3) });
}

export const building: Draw = (k, glass, { kind = "cottage", length = 100, depth = 58, height = 80 }, n, fine) => {
  const look = LOOKS[kind] ?? LOOKS.cottage;
  if (kind === "terrace") {
    const each = Math.round(length / 60), w = length / each;
    if (fine) return home(k, glass, length, depth, height, { ...LOOKS.cottage, wall: TERRACE[n % TERRACE.length] }, n, fine);
    for (let i = 0; i < each; i++) { const x = -length / 2 + w * (i + 0.5); k.box(w - 0.6, height * 0.62, depth, TERRACE[(i + n) % TERRACE.length], { x }).box(9, 20, depth + 1, [0x2f5f73, RED, 0x3d5a3d][i % 3], { x: x - w * 0.24 }).box(9, 18, 9, 0x8f5440, { x: x + w / 2 - 6, y: height * 0.86 }); for (const [dx, y] of [[0.2, 8], [-0.22, 34], [0.2, 34]]) glass.box(10, 13, depth + 1, 0xffffff, { x: x + w * dx, y }); }
    k.roof(length + 6, height * 0.38, depth + 10, SLATE, { y: height * 0.62 });
    return;
  }
  if (kind === "church") {
    home(k, glass, length * 0.72, depth * 0.8, height * 0.55, look, n, fine);
    if (fine) fine.as(k, "stone");
    const tower = 40, x = -length * 0.36 - tower * 0.2;
    k.box(tower, height * 0.68, tower, look.wall, { x }).box(tower + 4, 4, tower + 4, 0xbdb29b, { x, y: height * 0.68 });
    if (fine) fine.as(k, "slate");
    k.add(new THREE.ConeGeometry(tower * 0.66, height * 0.3, 4).rotateY(Math.PI / 4), SLATE, { x, y: height * 0.7 + height * 0.15 });
    for (const [w, d] of [[8, tower + 1], [tower + 1, 8]]) glass.box(w, 16, d, 0xffffff, { x, y: height * 0.48 });
    return;
  }
  home(k, glass, length, depth, height, look, n, fine);
  if (kind === "distillery") {
    // The curved roof over the kiln.
    const x = length * 0.32;
    k.box(44, height * 0.72, depth + 6, look.wall, { x }).add(new THREE.ConeGeometry(44, height * 0.3, 4).rotateY(Math.PI / 4), SLATE, { x, y: height * 0.87, scale: [1, 1, 1.25] }).box(12, 12, 12, WHITE, { x, y: height * 0.96 }).add(new THREE.ConeGeometry(14, 12, 4).rotateY(Math.PI / 4), SLATE, { x, y: height * 1.13 });
    for (const [i, s] of [-1, 0, 1].entries()) k.lie(8, 16, 0x8a5b34, { x: -length * 0.42 + i * 20, y: 8, z: depth / 2 + 14 + s, turn: Math.PI / 2 }, 14);
  }
  if (kind === "boathouse") k.box(3, height * 0.42, depth * 0.6, DARK, { x: length / 2 + 0.5 });
};

/** The outline of a hull from above: a sharp bow at +x, and a flat or sharp stern. */
function hull(length: number, width: number, deep: number, sharp: boolean) {
  const l = length / 2, w = width / 2, s = new THREE.Shape().moveTo(-l + (sharp ? 0 : 2), sharp ? 0 : -w * 0.8);
  if (sharp) s.quadraticCurveTo(-l * 0.5, -w, 0, -w); else s.lineTo(0, -w);
  s.quadraticCurveTo(l * 0.65, -w, l, 0).quadraticCurveTo(l * 0.65, w, 0, w);
  if (sharp) s.quadraticCurveTo(-l * 0.5, w, -l, 0); else s.lineTo(-l + 2, w * 0.8);
  return new THREE.ExtrudeGeometry(s, { depth: deep, bevelEnabled: false, curveSegments: 10 }).rotateX(-Math.PI / 2);
}
const HULLS = [0x2f5f8a, RED, 0x2f6b4f, 0xe8e2d2];
const boat = (mast: boolean): Draw => (k, _, { length = 60 }, n, fine) => {
  const colour = HULLS[n % HULLS.length], w = length * 0.36;
  // The detailed boats are 67 mm long, drawn in centimetres round their own middle.
  if (fine) return fine.boatAt(k, colour, mast, length / 6.7);
  k.add(hull(length, w, length * 0.13, false), colour).add(hull(length * 0.9, w * 0.8, 1, false), 0xc9a877, { y: length * 0.13 });
  if (mast) k.box(length * 0.22, length * 0.17, w * 0.55, WHITE, { x: -length * 0.14, y: length * 0.13 }).box(length * 0.26, 1.6, w * 0.65, colour, { x: -length * 0.14, y: length * 0.3 }).tube(0.7, 1, length * 0.6, TIMBER, { x: length * 0.12, y: length * 0.1 }, 6);
  else for (const x of [-0.2, 0.08]) k.box(length * 0.06, 1.4, w * 0.8, TIMBER, { x: length * x, y: length * 0.14 });
};
const beast = (coat: number, face: number, antlers = false): Draw => (k, _, { length: l = 20 }, n, fine) => {
  const h = l * 0.62, turn = n * 1.9, c = Math.cos(turn), s = Math.sin(turn), put = (x: number, y: number, z = 0) => ({ x: x * c + z * s, y, z: -x * s + z * c, turn });
  if (fine) fine.as(k, "cloth");
  k.add(new THREE.SphereGeometry(l * 0.24, 12, 9), coat, { ...put(0, h * 0.78), scale: [1.75, 1, 0.95] }).add(new THREE.SphereGeometry(l * 0.12, 10, 7), face, { ...put(l * 0.5, h * (antlers ? 1.25 : 0.85)), scale: [1.4, 1, 0.9] });
  for (const x of [-0.28, 0.28]) for (const z of SIDES) k.tube(l * 0.035, l * 0.03, h * 0.62, face, put(l * x, 0, z * l * 0.13), 6);
  if (antlers) { k.tube(l * 0.07, l * 0.11, h * 0.5, coat, put(l * 0.42, h * 0.8), 7); for (const z of SIDES) k.tube(0.3, 0.6, h * 0.6, 0xd8c7a4, { ...put(l * 0.46, h * 1.3, z * l * 0.08), tilt: z * 0.4 }, 5).tube(0.3, 0.4, h * 0.3, 0xd8c7a4, { ...put(l * 0.5, h * 1.5, z * l * 0.15), roll: -0.7 }, 5); }
};

export const SCENERY: Record<string, Draw> = {
  fishing_boat: boat(true), dinghy: boat(false), sheep: beast(0xf0ece0, 0x2b2a28), cow: beast(0x6b3e26, 0x5a3220), stag: beast(0x8a5a36, 0x74492b, true),
  boat_on_trestles(k, glass, item, n, fine) {
    for (const x of [-22, 22]) k.box(4, 14, 30, TIMBER, { x });
    if (fine) fine.boatAt(k, HULLS[n % 4], true, (item.length ?? 90) / 6.7, 14); else { const { length = 90 } = item; k.add(hull(length, length * 0.36, length * 0.13, false), HULLS[n % 4], { y: 14 }).box(length * 0.22, 12, length * 0.2, WHITE, { x: -12, y: 14 + length * 0.13 }); }
  },
  canoe(k, _, { length = 60 }) { k.add(hull(length, 11, 6, true), RED).add(hull(length * 0.88, 8, 0.8, true), 0xe0c08c, { y: 5.6 }); for (const x of [-12, 12]) k.tube(3, 3.4, 13, x < 0 ? 0xd2a63a : 0x2f5f73, { x, y: 5 }, 8).add(new THREE.SphereGeometry(2.6, 9, 7), 0xe3b596, { x, y: 20 }); },
  narrowboat(k, glass, { length = 200, depth = 27, colour = "#2f5b43" }, n, fine) {
    const c = parseInt(colour.slice(1), 16);
    k.add(hull(length, depth, 12, false), DARK).add(hull(length * 0.97, depth * 0.9, 1, false), 0x7a3b2a, { y: 12 }).box(length * 0.68, 17, depth * 0.76, c, { x: -length * 0.06, y: 12 }).box(length * 0.7, 1.6, depth * 0.84, 0xd9cba6, { x: -length * 0.06, y: 29 })
      .box(length * 0.6, 1.2, depth * 0.77, 0xe8c04a, { x: -length * 0.06, y: 24 }).tube(1.8, 1.8, 10, DARK, { x: -length * 0.2, y: 30 }, 9);
    for (let i = 0; i < 5; i++) glass.box(9, 7, depth * 0.78, 0xffffff, { x: -length * 0.32 + i * length * 0.13, y: 16.5 });
    if (fine) fine.as(k, "planks");
    for (const [i, x] of [0.02, 0.1].entries()) k.box(9, 5, 7, [RED, 0x5b8f5a][i], { x: length * x, y: 30.6 });
    void n;
  },
  beach_hut(k, _, { length = 16, depth = 18, height = 30, colour = "#ffffff" }) {
    const c = parseInt(colour.slice(1), 16);
    // Doors face the sea.
    k.box(length, height * 0.68, depth, c).box(length + 0.4, 1.2, depth + 5, 0xb98f5e, { z: -2.5 }).box(length * 0.5, height * 0.5, 0.8, WHITE, { z: -depth / 2 }).roof(depth + 4, height * 0.32, length + 3, 0x6b6f72, { y: height * 0.68, turn: Math.PI / 2 });
  },
  parasol(k, _, { height = 26 }, n) { k.tube(0.6, 0.6, height, WHITE, {}, 6).add(new THREE.ConeGeometry(13, 7, 10), [RED, 0xe8c04a, 0x2f6fb0][n % 3], { y: height - 1 }).box(22, 0.7, 10, [0x2f6fb0, WHITE, RED][n % 3], { x: 8, z: 14, turn: 0.4 }); },
  lighthouse(k, glass, { height = 120, depth = 34 }) {
    const r = depth / 2;
    k.tube(r * 0.62, r, height * 0.76, WHITE, {}, 24).tube(r * 0.78, r * 0.86, height * 0.2, RED, { y: height * 0.3 }, 24).tube(r * 0.95, r * 0.95, 3, DARK, { y: height * 0.76 }, 24).add(new THREE.ConeGeometry(r * 0.66, height * 0.09, 20), RED, { y: height * 0.97 });
    glass.tube(r * 0.5, r * 0.5, height * 0.15, 0xffffff, { y: height * 0.78 }, 16);
    for (let i = 0; i < 8; i++) k.tube(0.4, 0.4, 8, DARK, { x: Math.cos(i * 0.785) * r * 0.9, z: Math.sin(i * 0.785) * r * 0.9, y: height * 0.78 }, 5);
  },
  monument(k, _, { height = 110, depth = 30 }, n, fine) {
    if (fine) fine.as(k, "stone");
    const r = depth / 2;
    k.box(depth + 12, 6, depth + 12, STONE).tube(r * 0.62, r * 0.74, height * 0.72, 0xb9b1a0, { y: 6 }, 18).tube(r * 0.86, r * 0.7, 6, 0xc9c2b2, { y: height * 0.72 + 6 }, 18).tube(2.6, 3.4, height * 0.17, 0x8b8880, { y: height * 0.78 }, 9).add(new THREE.SphereGeometry(2.4, 9, 7), 0x8b8880, { y: height * 0.97 });
  },
  footbridge(k, _, { length = 240, z, soffit = 119.5 }, n, fine) {
    const deck = soffit - z, l = length / 2;
    if (fine) fine.as(k, "metal");
    k.box(length, 5, 22, 0x5d6a63, { y: deck });
    for (const s of SIDES) { k.box(length, 2, 1.6, WHITE, { y: deck + 19, z: s * 10.5 }).box(length, 1.2, 1.2, WHITE, { y: deck + 12, z: s * 10.5 }); for (let x = -l; x <= l; x += 15) k.box(1.4, 15, 1.4, WHITE, { x, y: deck + 5, z: s * 10.5 }); }
    // Stairs down to each platform, which is 17 mm high.
    for (const x of [-l + 46, l - 14]) {
      for (const s of SIDES) k.tube(2, 2.4, deck - 17, 0x4f6b5c, { x: x + s * 8, y: 17, z: -8 }, 9).tube(2, 2.4, deck - 17, 0x4f6b5c, { x: x + s * 8, y: 17, z: 8 }, 9);
      for (let i = 0; i < 12; i++) k.box(20, 2, 8, 0x8a7a62, { x, y: 17 + ((deck - 17) * i) / 12, z: 11 + (12 - i) * 6.4 });
      for (const s of SIDES) k.box(1.4, 1.8, Math.hypot(77, deck - 17), WHITE, { x: x + s * 10, y: 17 + (deck - 17) / 2 + 13, z: 50, tilt: Math.atan2(deck - 17, 77) });
    }
  },
  pier(k, glass, { length = 185, depth = 52, height = 42 }, n, fine) {
    if (fine) fine.as(k, "planks");
    k.box(length, 3, depth, 0xb08a5c, { y: height - 3 });
    if (fine) fine.as(k, "metal");
    const count = Math.round(length / 26);
    for (let i = 0; i <= count; i++) for (const s of SIDES) k.tube(1.6, 1.8, height + 3, 0x3f4a4f, { x: -length / 2 + 4 + ((length - 8) * i) / count, y: -6, z: s * (depth / 2 - 5) }, 8);
    for (const s of SIDES) { k.box(length, 1.2, 1.2, WHITE, { y: height + 11, z: s * (depth / 2 - 1) }); for (let x = -length / 2; x <= length / 2; x += 12) k.box(1.1, 11, 1.1, WHITE, { x, y: height, z: s * (depth / 2 - 1) }); }
    // The end of the pier faces the hatch.
    const x = length / 2 - 34;
    if (fine) fine.as(k, "paint");
    k.box(46, 20, 34, WHITE, { x, y: height }).add(new THREE.ConeGeometry(33, 16, 4).rotateY(Math.PI / 4), 0x3f8f8a, { x, y: height + 28 }).add(new THREE.SphereGeometry(3, 10, 8), 0xe8c04a, { x, y: height + 37 });
    for (let i = -1; i < 2; i++) glass.box(9, 10, 35, 0xffffff, { x: x + i * 14, y: height + 5 });
  },
  rock_arch(k, _, { length = 110, depth = 60, height = 78 }, n, fine) {
    if (fine) fine.as(k, "stone");
    const l = length / 2, h = height, s = new THREE.Shape([[-l, -8], [-l * 0.94, h * 0.45], [-l * 0.7, h * 0.86], [-l * 0.2, h], [l * 0.35, h * 0.93], [l * 0.8, h * 0.62], [l, h * 0.2], [l, -8]].map(([x, y]) => new THREE.Vector2(x, y)));
    s.holes.push(new THREE.Path().moveTo(l * 0.1, -7).lineTo(l * 0.12, h * 0.3).quadraticCurveTo(l * 0.38, h * 0.72, l * 0.6, h * 0.28).lineTo(l * 0.62, -7));
    k.add(new THREE.ExtrudeGeometry(s, { depth: depth * 0.5, bevelEnabled: true, bevelSize: depth * 0.12, bevelThickness: depth * 0.2, bevelSegments: 2 }).translate(0, 0, -depth / 4), ROCK);
    for (const [x, z, r] of [[-l * 1.05, 14, 11], [l * 1.05, -12, 9], [l * 0.8, 24, 7]]) k.add(new THREE.IcosahedronGeometry(r, 0), ROCK, { x, y: 1, z });
  },
  humpback_bridge(k, _, { length = 118, depth = 56, soffit = 72, z }, n, fine) {
    if (fine) fine.as(k, "stone");
    const l = length / 2, top = soffit - z, road = 11, s = new THREE.Shape().moveTo(-l, -14).lineTo(-l, road).quadraticCurveTo(-l * 0.3, top + 9, 0, top + 9).quadraticCurveTo(l * 0.3, top + 9, l, road).lineTo(l, -14).lineTo(31, -14);
    s.lineTo(31, top - 31).absarc(0, top - 31, 31, 0, Math.PI, false).lineTo(-31, -14).lineTo(-l, -14);
    k.add(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -depth / 2), GOLD);
    const wall = new THREE.Shape().moveTo(-l, road - 2).lineTo(-l, road + 11).quadraticCurveTo(-l * 0.3, top + 20, 0, top + 20).quadraticCurveTo(l * 0.3, top + 20, l, road + 11).lineTo(l, road - 2).quadraticCurveTo(l * 0.3, top + 7, 0, top + 7).quadraticCurveTo(-l * 0.3, top + 7, -l, road - 2);
    for (const side of SIDES) k.add(new THREE.ExtrudeGeometry(wall, { depth: 5, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, side > 0 ? depth / 2 - 5 : -depth / 2), GOLD);
  },
  swing_bridge(k, _, { length = 90, depth = 30, height = 12 }, n, fine) {
    if (fine) fine.as(k, "planks");
    k.box(length, 3, depth, 0x9b7b52, { y: height - 3 });
    if (fine) fine.as(k, "wood");
    for (const s of SIDES) { k.box(length, 1.6, 1.6, WHITE, { y: height + 12, z: s * (depth / 2 - 1) }); for (let x = -length / 2 + 2; x <= length / 2; x += (length - 4) / 5) k.box(1.6, 13, 1.6, WHITE, { x, y: height, z: s * (depth / 2 - 1) }); }
  },
  water_wheel(k, _, { height = 70 }, n, fine) {
    if (fine) fine.as(k, "wood");
    const r = height / 2;
    for (const z of [-8, 8]) { k.add(new THREE.TorusGeometry(r - 3, 2, 8, 36), 0x5a4634, { y: r, z }); for (let i = 0; i < 4; i++) k.add(new THREE.BoxGeometry(height - 6, 2.4, 1.6), 0x5a4634, { y: r, z, roll: (i * Math.PI) / 4 }); }
    for (let i = 0; i < 20; i++) { const a = (i * Math.PI) / 10; k.add(new THREE.BoxGeometry(9, 1.2, 17), TIMBER, { x: Math.cos(a) * (r - 4), y: r + Math.sin(a) * (r - 4), roll: a }); }
    k.lie(3, 40, DARK, { y: r, turn: Math.PI / 2 });
  },
  crane(k, glass, _, n, fine) { if (fine) fine.lineside(k, glass, "crane"); else k.tube(3, 3, 56, 0x2f5b43).box(28, 4, 4, 0x2f5b43, { x: 12, y: 54 }).tube(2, 2, 26, RED, { x: 25, y: 28 }); },
};
