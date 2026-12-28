import * as THREE from "three";
import type { Kit } from "./kit";
import type { FineKit } from "./skins";

// Cars, boats and the small things beside the line, for the realistic mode. All in millimetres, standing on y = 0, except the boat.

type P3 = [number, number, number];
export type CarKind = "saloon" | "estate" | "van";
export type Lineside = "crossing" | "gate" | "mail" | "tower" | "crane" | "gauge" | "hut" | "pole" | "buffers" | "lamp" | "ladder";

const SIDES = [-1, 1], CHROME = 0xd3d6d6, BLACK = 0x17191a, WHITE = 0xeeebe0, RED = 0xb3261e, IRON = 0x33383a, TIMBER = 0x5a4634;

interface Rib { at: number; half: number; low: number; high: number }
/** A smooth skin over ribs set out along x. Each rib is a rectangle with well-rounded corners: the higher `square`, the tighter they are. */
function shell(ribs: Rib[], square: number) {
  const round = 32, pos: number[] = [], index: number[] = [], bend = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / square);
  ribs.forEach(({ at, half, low, high }, i) => {
    for (let j = 0; j < round; j++) {
      const a = ((j + 0.5) / round) * Math.PI * 2;
      pos.push(at, (low + high) / 2 + ((high - low) / 2) * bend(Math.sin(a)), half * bend(Math.cos(a)));
      if (i) { const p = (i - 1) * round + j, q = (i - 1) * round + ((j + 1) % round); index.push(p, q, p + round, q, q + round, p + round); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  return g;
}

/** A round bar from one point to another. */
function bar(k: FineKit, a: P3, b: P3, r: number, colour: number, sides = 8) {
  const from = new THREE.Vector3(...a), way = new THREE.Vector3(...b).sub(from);
  return k.add(new THREE.CylinderGeometry(r, r, way.length(), sides).translate(0, way.length() / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize())), colour, { x: from.x, y: from.y, z: from.z });
}
/** A flat sheet through four corners. */
function pane(k: FineKit, corners: P3[], colour: number) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3].flatMap((i) => corners[i]), 3));
  return k.add(g, colour);
}
const ladder = (k: FineKit, x: number, z: number, from: number, to: number, colour: number) => {
  for (const s of SIDES) k.box(0.7, to - from, 0.7, colour, { x, y: from, z: z + s * 2.2 });
  for (let y = from + 2; y < to; y += 3.6) k.box(0.5, 0.5, 4.4, colour, { x, y, z });
};

/** A wheel on its own, turning about z, with its bright side towards +z. */
export function wheel(kit: Kit) {
  const k = kit as FineKit, at = { tilt: Math.PI / 2 };
  k.as("cloth").turned([[0, -1.6], [3.7, -1.6], [4, -1.1], [4, 0.6], [3.7, 1.1], [2.7, 1.1], [2.6, 0.7]], 0x1d1e1f, at, 30).as("paint").turned([[2.65, 0.6], [1.6, 0.9], [1.5, 0.6]], WHITE, at, 30).as("metal").turned([[1.6, 0.7], [1.2, 1.25], [0, 1.45]], CHROME, at, 24);
  // Studs show that it turns.
  for (let i = 0; i < 5; i++) k.add(new THREE.SphereGeometry(0.28, 8, 6), IRON, { x: Math.cos(i * 1.257) * 2.05, y: Math.sin(i * 1.257) * 2.05, z: 0.85 });
  k.as();
}

/** A car of the 1960s without its wheels, about 53 mm long, facing +x. */
export function car(kit: Kit, windows: Kit, colour: number, kind: CarKind) {
  const k = kit as FineKit, glass = windows as FineKit, half = 26.5, axles = [-15.5, 16.5], long = kind !== "saloon";
  const top = (x: number) => (x > 8 ? 12.4 - ((x - 8) / 18) ** 2 * 2.4 : x < -14 ? 12.4 - ((-14 - x) / 12) ** 2 * (long ? 0.4 : 1.6) : 12.4);
  const stops = [...Array.from({ length: 41 }, (_, i) => Math.sin(((i / 40) * 2 - 1) * (Math.PI / 2)) * half), ...axles.flatMap((a) => Array.from({ length: 15 }, (_, i) => a - Math.cos((i / 14) * Math.PI) * 5.1))].sort((a, b) => a - b);
  k.as("paint").add(shell(stops.map((x) => {
    const end = Math.max(0, 1 - Math.abs(x / half) ** 9) ** (1 / 9), arch = Math.max(0, ...axles.map((a) => Math.sqrt(Math.max(0, 25 - (x - a) ** 2)))), sill = 3.4 + (1 - end) * 3;
    return { at: x, half: 10.4 * (0.62 + 0.38 * end) * (Math.abs(x) >= half ? 0.9 : 1), low: Math.max(sill, arch ? 4 + arch : 0), high: 6.8 + (top(x) - 6.8) * end };
  }), 5), colour);
  for (const s of SIDES) k.lie(0.1, 0.1, colour, { x: s * half, y: 6.8 }).box(0.6, 4, 17, colour, { x: s * (half - 0.4), y: 4.8 });
  k.box(47, 5, 14, BLACK, { y: 3.2 });
  // The cabin: glass all round, pillars, and a curved roof.
  const back = kind === "saloon" ? -14 : -25, rear = kind === "saloon" ? -9.5 : -23.2, belt = 12, roof = kind === "van" ? 20.6 : 18.8, base: P3[] = [[back, belt, -9.3], [10.5, belt, -9.3], [10.5, belt, 9.3], [back, belt, 9.3]], head: P3[] = [[rear, roof, -7.7], [4.2, roof, -7.7], [4.2, roof, 7.7], [rear, roof, 7.7]];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    pane(kind === "van" && i === 3 ? k : glass, [base[i], base[j], head[j], head[i]], kind === "van" && i === 3 ? colour : 0xffffff);
    bar(k, base[i], head[i], 0.55, colour);
    bar(k, base[i], base[j], 0.4, CHROME, 6);
  }
  const between = (t: number, s: number): [P3, P3] => [[back + (10.5 - back) * t, belt, s * 9.35], [rear + (4.2 - rear) * t, roof, s * 7.75]];
  for (const s of SIDES) {
    for (const t of long ? [0.34, 0.66] : [0.47]) bar(k, ...between(t, s), 0.6, colour);
    // The back of a van has metal sides.
    if (kind === "van") { const [a, b] = between(0, s), [c, d] = between(0.66, s); pane(k, [a, c, d, b], colour); }
  }
  const middle = (rear + 4.2) / 2, reach = (4.2 - rear) / 2 + 0.9;
  k.add(shell(Array.from({ length: 21 }, (_, i) => { const t = Math.sin(((i / 20) * 2 - 1) * (Math.PI / 2)), end = Math.max(0, 1 - Math.abs(t) ** 5) ** (1 / 5); return { at: middle + t * reach, half: 8.3 * (0.8 + 0.2 * end), low: roof - 0.7, high: roof - 0.3 + 1.5 * end }; }), 3.2), kind === "saloon" ? WHITE : colour);
  // Inside.
  k.as("cloth").box(4, 5, 7, 0x5b2f26, { x: 0, y: 9.6, z: -4.2 }).box(4, 5, 7, 0x5b2f26, { x: 0, y: 9.6, z: 4.2 }).box(1.6, 6.5, 7, 0x5b2f26, { x: -2.6, y: 10, z: -4.2 }).box(1.6, 6.5, 7, 0x5b2f26, { x: -2.6, y: 10, z: 4.2 });
  if (kind === "saloon") k.box(1.8, 5.5, 15, 0x5b2f26, { x: -11, y: 10.4 });
  k.as("paint").add(new THREE.TorusGeometry(1.8, 0.22, 6, 18), BLACK, { x: 6.2, y: 13.2, z: 4, turn: Math.PI / 2, tilt: 0.4 });
  for (const s of SIDES) {
    // Doors, handles, a bright strip and a mirror.
    const side = s * 10.42;
    k.as("paint");
    for (const x of kind === "saloon" ? [7.6, -1.8, -10.4] : [7.6, -2.6]) k.box(0.2, 7.6, 0.12, 0x101010, { x, y: 4.3, z: side });
    k.as("metal").box(43, 0.45, 0.25, CHROME, { x: -0.5, y: 9.6, z: side });
    for (const x of kind === "saloon" ? [-0.2, -8.8] : [-1]) k.box(1.8, 0.4, 0.5, CHROME, { x, y: 10.4, z: side });
    k.add(new THREE.SphereGeometry(0.9, 12, 8), CHROME, { x: 9, y: 13.6, z: s * 10.4, scale: [0.5, 0.8, 1] });
    // Lamps.
    k.lie(1.75, 1.2, CHROME, { x: 25.3, y: 8.7, z: s * 7.1 }, 16).as("paint").add(new THREE.SphereGeometry(1.45, 16, 10), 0xf7f4e6, { x: 25.8, y: 8.7, z: s * 7.1, scale: [0.35, 1, 1] }).lie(0.6, 0.6, 0xd98324, { x: 26, y: 6.2, z: s * 7.6 }, 10).box(0.8, 2.8, 1.4, 0xa31c14, { x: -26, y: 7, z: s * 7.9 });
  }
  k.as("metal");
  for (const s of SIDES) { k.box(1.2, 1.3, 20.6, CHROME, { x: s * 27, y: 4.5 }); for (const z of [-5, 5]) k.box(1.6, 2.2, 0.9, CHROME, { x: s * 27.2, y: 4, z }); k.as("paint").box(0.3, 1.5, 7, 0x111213, { x: s * 27.75, y: 4.4 }).box(0.1, 0.7, 5.4, 0xd9d9d2, { x: s * 27.92, y: 4.8 }).as("metal"); }
  k.as("paint").box(0.5, 2.6, 9.4, 0x0f1011, { x: 26.1, y: 6.6 }).as("metal");
  for (let i = 0; i < 5; i++) k.box(0.4, 0.22, 9.6, CHROME, { x: 26.4, y: 6.7 + i * 0.6 });
  bar(k, [10.2, 12.5, -4], [7.4, 15.4, -1], 0.16, 0x222222, 5);
  bar(k, [10.2, 12.5, 3], [7.4, 15.4, 6], 0.16, 0x222222, 5);
  k.as();
}

/** A small working boat about 6.6 units long, floating at y = 0.4. */
export function boat(kit: Kit, colour: number, mast: boolean) {
  const k = kit as FineKit, half = (x: number) => 1.25 * (x < 0 ? 1 - (x / -3) ** 2 * 0.22 : Math.sqrt(Math.max(0, 1 - (x / 3.7) ** 2.2))), rim = (x: number) => 1.3 + (x / 3.7) ** 2 * 0.45, pos: number[] = [], inner: number[] = [], index: number[] = [], back: number[] = [], N = 26, M = 9;
  for (let i = 0; i <= N; i++) {
    const x = -3 + (6.68 * i) / N;
    for (let j = 0; j < M; j++) {
      const a = (j / (M - 1)) * Math.PI, out = Math.cos(a), deep = Math.sin(a) ** 0.7;
      pos.push(x + (1 - deep) * (x > 2 ? 0.25 : 0), rim(x) - deep * rim(x), out * half(x));
      inner.push(x, rim(x) - 0.02 - deep * (rim(x) - 0.35), out * Math.max(0, half(x) - 0.1));
      if (i && j) { const p = (i - 1) * M + j - 1, q = i * M + j - 1; index.push(p, q, p + 1, q, q + 1, p + 1); back.push(p, p + 1, q, q, p + 1, q + 1); }
    }
  }
  const sheet = (at: number[], order: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setIndex(order); return g; };
  const stern = new THREE.Shape(Array.from({ length: M }, (_, j) => { const a = (j / (M - 1)) * Math.PI; return new THREE.Vector2(Math.cos(a) * half(-3), rim(-3) * (1 - Math.sin(a) ** 0.7)); }));
  k.as("paint").add(sheet(pos, index), colour).add(new THREE.ExtrudeGeometry(stern, { depth: 0.1, bevelEnabled: false }).rotateY(Math.PI / 2), colour, { x: -3.05 }).as("wood").add(sheet(inner, back), 0xa98458);
  for (let i = 1; i <= N; i++) for (const s of SIDES) { const x = -3 + (6.68 * (i - 1)) / N, y = -3 + (6.68 * i) / N; bar(k, [x, rim(x), s * half(x)], [y, rim(y), s * half(y)], 0.06, 0x7a5a3a, 6); }
  for (const x of [-2, -0.4, 1.2]) k.box(0.4, 0.08, half(x) * 1.75, 0xb98f5e, { x, y: 0.95 });
  if (mast) {
    k.as("paint").box(1.5, 1.25, 1.4, WHITE, { x: -1, y: 0.8 }).box(1.75, 0.1, 1.65, colour, { x: -1, y: 2.05 });
    for (const s of SIDES) k.box(0.5, 0.45, 0.04, 0x1d2a30, { x: -1.3, y: 1.4, z: s * 0.71 }).box(0.5, 0.45, 0.04, 0x1d2a30, { x: -0.65, y: 1.4, z: s * 0.71 });
    k.box(0.04, 0.5, 1, 0x1d2a30, { x: -0.23, y: 1.38 }).as("wood").tube(0.05, 0.09, 5.6, 0x9a7347, { x: 0.8, y: 0.5 }, 9);
    bar(k, [0.8, 2.5, 0], [-2.7, 2.75, 0], 0.05, 0x9a7347, 7);
    k.as("cloth").add(new THREE.CapsuleGeometry(0.15, 3, 4, 10).rotateZ(Math.PI / 2), 0x8c3f2c, { x: -1, y: 2.78, roll: -0.07 }).as("paint");
    for (const p of [[3.55, 1.7, 0], [-2.9, 1.5, 0], [0.4, 1.35, 1.15], [0.4, 1.35, -1.15]] as P3[]) bar(k, [0.8, 6, 0], p, 0.014, 0x3a3a38, 4);
  } else for (const s of SIDES) { bar(k, [-1.6, 1.15, s * 0.3], [1.8, 1.25, s * 0.55], 0.045, 0xc79a63, 6); k.box(0.7, 0.03, 0.22, 0xc79a63, { x: 2, y: 1.24, z: s * 0.57 }); }
  k.as();
}

/** Draws one item where the kits stand. */
export function lineside(kit: Kit, windows: Kit, what: Lineside, colour = 0) {
  const k = kit as FineKit, glass = windows as FineKit;
  if (what === "crossing") {
    // Boards between and beside the rails, level with them, and the gate posts.
    k.as("planks").box(68, 9.2, 30, 0x5d5850, { z: -26 }).box(68, 9.2, 30, 0x5d5850, { z: 26 }).box(68, 9.2, 13, 0x5d5850);
    for (const z of [-44, 44]) {
      k.as("wood");
      for (const x of [-38, 38]) k.box(4, 35, 4, WHITE, { x, z }).as("paint").turned([[2.6, 0], [2.6, 0.8], [0, 2.6]], WHITE, { x, y: 35, z }, 4).as("wood");
    }
  } else if (what === "gate") {
    // One braced leaf with its red target and lamp, hinged at the origin.
    k.as("wood");
    for (const y of [6, 11, 16, 21, 26]) k.box(34, 1.4, 1.1, WHITE, { x: 20, y });
    for (const x of [3.6, 14, 25, 36]) k.box(1.6, 21.6, 1.4, WHITE, { x, y: 6 });
    bar(k, [4, 7, 0], [35.5, 26, 0], 0.6, WHITE, 6);
    k.as("paint");
    for (const s of SIDES) k.turned([[0, 0], [5, 0], [5, 0.6], [0, 0.6]], RED, { x: 20, y: 18, z: s * 0.8, tilt: (s * Math.PI) / 2 }, 28).add(new THREE.SphereGeometry(1.1, 12, 8), 0xe2402c, { x: 20, y: 29.4, z: s * 1.5 });
    k.box(3, 4, 3, BLACK, { x: 20, y: 27.4 });
  } else if (what === "mail") {
    k.as("planks").box(245, 5, 55, 0x4a2f22).as("planks").box(60, 32, 38, 0xe0ad22, { x: -70, y: 5, z: 2 }).as("slate").roof(68, 9, 48, 0x4a2f22, { x: -70, y: 37, z: 2 }).as("paint");
    for (const x of [-86, -56]) { k.box(14, 14, 1, WHITE, { x, y: 17, z: 21.3 }).box(12, 5.5, 1, 0x1d2a30, { x, y: 18, z: 21.6 }).box(12, 5.5, 1, 0x1d2a30, { x, y: 24.3, z: 21.6 }); }
    k.box(10, 24, 1, 0x4a2f22, { x: -71, y: 5, z: 21.4 }).as("metal");
    // The arm that holds the bag out, and the net that catches the next one.
    for (const x of [36, 44]) bar(k, [x, 5, -14], [40, 48, -14], 0.9, BLACK);
    k.box(3, 3, 24, BLACK, { x: 40, y: 44, z: -22 }).as("cloth").add(new THREE.CapsuleGeometry(3.4, 6, 5, 14), 0x7a4a2c, { x: 40, y: 36.5, z: -31 }).as("metal");
    for (const z of [-18, 6]) for (const x of [72, 108]) k.box(1.4, 26, 1.4, BLACK, { x, y: 5, z });
    for (let i = 0; i <= 9; i++) { bar(k, [72 + i * 4, 31, -18], [72 + i * 4, 22, -6], 0.22, 0x4d4636, 4); bar(k, [72 + i * 4, 22, -6], [72 + i * 4, 31, 6], 0.22, 0x4d4636, 4); }
    for (const [y, z] of [[31, -18], [26.5, -12], [22, -6], [26.5, 0], [31, 6]]) bar(k, [72, y, z], [108, y, z], 0.25, 0x4d4636, 4);
  } else if (what === "tower") {
    for (const x of SIDES) for (const z of SIDES) { k.as("wood").box(4, 62, 4, TIMBER, { x: x * 14, z: z * 14 }).as("concrete").box(7, 2, 7, 0x8c8a84, { x: x * 14, z: z * 14 }); }
    k.as("wood");
    for (const s of SIDES) for (const y of [4, 33]) {
      bar(k, [-14, y, s * 14], [14, y + 26, s * 14], 0.8, TIMBER, 6); bar(k, [14, y, s * 14], [-14, y + 26, s * 14], 0.8, TIMBER, 6);
      bar(k, [s * 14, y, -14], [s * 14, y + 26, 14], 0.8, TIMBER, 6); bar(k, [s * 14, y, 14], [s * 14, y + 26, -14], 0.8, TIMBER, 6);
      k.box(28, 2, 2, TIMBER, { y: y + 26, z: s * 14 }).box(2, 2, 28, TIMBER, { x: s * 14, y: y + 26 });
    }
    for (let x = -22; x <= 22; x += 5.5) k.box(3.4, 2, 46, TIMBER, { x, y: 61 });
    k.as("planks").tube(23.4, 24, 32, 0x7a4b38, { y: 63 }, 24).as("metal");
    for (const y of [66, 76, 86, 93]) k.tube(24.4, 24.4, 1.1, IRON, { y }, 24);
    k.as("slate").turned([[25.6, 0], [25.6, 0.8], [2, 9.5], [0, 9.5]], 0x4c4a48, { y: 95 }, 40).as("metal").tube(0.8, 2, 4, IRON, { y: 104 }, 10);
    ladder(k, 25.6, 0, 0, 96, IRON);
    k.as("cloth").tube(2.4, 2.4, 22, 0x2a2623, { x: -18, y: 34, z: 20 }, 10);
    bar(k.as("metal"), [-18, 56, 20], [-10, 63, 12], 2, IRON, 10);
  } else if (what === "crane") {
    k.as("metal").turned([[6, 0], [6, 2], [4, 3.4], [3.2, 8], [2.7, 10], [2.6, 44], [3.6, 45], [3.6, 47], [2.6, 48], [2.4, 52], [0, 54]], 0x2f5b43, {}, 26).lie(2, 27, 0x2f5b43, { x: 13, y: 50 }, 12).add(new THREE.TorusGeometry(2.4, 2, 10, 14, Math.PI / 2), 0x2f5b43, { x: 25.5, y: 47.6 });
    bar(k, [0, 53, 0], [24, 52.2, 0], 0.4, BLACK);
    k.add(new THREE.TorusGeometry(3.4, 0.4, 6, 24), RED, { y: 30, z: 4.6 }).as("cloth").turned([[2, 26], [2.2, 20], [2.8, 14], [2.1, 8], [2.6, 0], [2.2, 0]], 0x5a3a28, { x: 27.8, y: 21 }, 18).as("metal").tube(2.3, 2.3, 1.2, 0xc99a3b, { x: 27.8, y: 45.5 });
  } else if (what === "gauge") {
    k.as("wood").box(3.4, 76, 3.4, colour, { z: 26 }).box(2.4, 2.4, 44, colour, { y: 72, z: 6 });
    bar(k, [0, 56, 26], [0, 72, 10], 0.9, colour, 6);
    k.as("metal").add(new THREE.TorusGeometry(26, 0.7, 6, 26, 1.35).rotateZ((Math.PI - 1.35) / 2).rotateY(Math.PI / 2), IRON, { y: 36 });
    for (const z of [-9, 9]) bar(k, [0, 72, z], [0, 60.4, z], 0.25, IRON, 5);
    k.as("paint").turned([[2.6, 0], [2.6, 0.8], [0, 3]], colour, { y: 76, z: 26 }, 4);
  } else if (what === "hut") {
    k.as("planks").box(38, 25, 28, colour, { y: 1 }).as("brick").box(39.4, 1.6, 29.4, 0x8a5a44).as("paint");
    for (const x of SIDES) for (const z of SIDES) k.box(1.6, 25, 1.6, WHITE, { x: x * 18.8, y: 1, z: z * 13.8 });
    k.as("slate").roof(43, 9.4, 34, 0x3b3a38, { y: 25.6 }).as("paint").box(12.6, 21.6, 0.8, WHITE, { x: -4, y: 1, z: 14.1 }).as("planks").box(11, 20.4, 1, 0x2f6b45, { x: -4, y: 1.2, z: 14.4 }).as("brass").add(new THREE.SphereGeometry(0.6, 8, 6), 0xc99a3b, { x: 0.2, y: 11, z: 15.2 }).as("paint");
    for (const s of SIDES) { const z = s * 14.2; k.box(10, 1, 1.4, WHITE, { x: 11, y: 11, z }).box(10, 1, 1.2, WHITE, { x: 11, y: 20, z }).box(1, 9, 1.2, WHITE, { x: 6.5, y: 11.5, z }).box(1, 9, 1.2, WHITE, { x: 15.5, y: 11.5, z }).box(0.6, 8.4, 0.9, WHITE, { x: 11, y: 11.8, z }).box(8.4, 0.6, 0.9, WHITE, { x: 11, y: 15.6, z }); }
    glass.box(8.4, 8.2, 28.5, 0xffffff, { x: 11, y: 11.8 });
    k.as("metal").tube(1, 1, 13, IRON, { x: -12, y: 29, z: -6 }, 9).tube(1.8, 1.8, 0.8, IRON, { x: -12, y: 42, z: -6 }, 9);
  } else if (what === "pole") {
    k.as("wood").tube(0.9, 1.5, 106, 0x4a3a2c, {}, 9);
    for (let n = 0; n < colour; n++) { const y = 98 - n * 7; k.as("wood").box(1.5, 1.8, 28, 0x4a3a2c, { x: 1, y }); for (const z of [-12.6, -8.4, 8.4, 12.6]) k.as("paint").turned([[0.35, 0], [0.8, 0.5], [0.85, 1.3], [0.5, 1.7], [0.6, 2.2], [0, 2.6]], 0xe9ece6, { x: 1, y: y + 1.8, z }, 9); }
    k.as("metal").tube(0.2, 1.2, 2, IRON, { y: 106 }, 9);
  } else if (what === "buffers") {
    for (const s of SIDES) { const z = s * 8.6; bar(k.as("metal"), [-1, 0, z], [0, 19, z], 0.9, IRON); bar(k, [15, 0, z], [1, 18, z], 0.9, IRON); k.lie(1.1, 4, IRON, { x: -3, y: 17.5, z }, 10).turned([[0, 0], [3.4, 0], [3, 1], [0, 1.4]], 0x6f7678, { x: -5, y: 17.5, z, roll: Math.PI / 2 }, 18); }
    k.as("wood").box(3.6, 7, 34, RED, { y: 14 }).as("paint").box(0.3, 7.1, 5, WHITE, { x: -1.9, y: 14 }).box(3, 4, 3, BLACK, { y: 21 }).add(new THREE.SphereGeometry(1.1, 12, 8), 0xe2402c, { x: -1.5, y: 23 });
  } else if (what === "ladder") ladder(k, 0, 0, 0, 100, IRON);
  else {
    // A gas lamp post, without its globe.
    k.as("metal").turned([[2.9, 0], [2.9, 1.4], [2, 2.4], [1.9, 6], [2.3, 6.6], [1.4, 8], [1.1, 24], [1.6, 24.8], [1.1, 25.6], [0.9, 40], [1.9, 41.6], [1.9, 42.4], [0, 42.4]], colour, {}, 20).box(0.7, 0.7, 11, colour, { y: 36 }).turned([[4.4, 0], [4.6, 0.6], [1.4, 2.6], [0.8, 4], [0, 4.6]], colour, { y: 49.2 }, 20);
  }
  k.as();
}
