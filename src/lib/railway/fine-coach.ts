import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { wall } from "./cab";
import { random } from "./landscape";
import { FineKit, type Skin } from "./skins";

// The inside of a first class open coach, for the realistic mode. One unit is a metre at full size. The eyes are at the
// origin, looking along -z, in a window seat on the right.

const SIDES = [-1, 1], RIGHT = 0.56, LEFT = -2.3, MIDDLE = (RIGHT + LEFT) / 2, FLOOR = -1.25, FRONT = -4.55, BACK = 3.65, BAYS = [-3.69, -2.07, -0.45, 1.17, 2.79];
const WALNUT = 0x74431f, DARK = 0x4a2814, SATIN = 0xb9834a, BRASS = 0xc99a3b, CREAM = 0xece4cd, LINEN = 0xf1ede2, CHINA = 0xf6f4ee;
type P3 = [number, number, number];

export interface CoachInside { group: THREE.Group; glow: THREE.MeshStandardMaterial; dispose(): void }

/** A surface over a grid, from a function of two numbers between 0 and 1. */
function sheet(across: number, down: number, at: (u: number, v: number) => P3) {
  const pos: number[] = [], index: number[] = [];
  for (let j = 0; j <= down; j++) for (let i = 0; i <= across; i++) {
    pos.push(...at(i / across, j / down));
    if (i && j) { const q = j * (across + 1) + i, p = q - across - 1; index.push(p - 1, q - 1, p, p, q - 1, q); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  return g;
}
const soft = (w: number, h: number, d: number, r: number, steps = 2) => new RoundedBoxGeometry(w, h, d, steps, Math.min(r, w * 0.49, h * 0.49, d * 0.49));
const bar = (k: FineKit, a: P3, b: P3, r: number, colour: number, sides = 8) => {
  const from = new THREE.Vector3(...a), way = new THREE.Vector3(...b).sub(from);
  k.add(new THREE.CylinderGeometry(r, r, way.length(), sides).translate(0, way.length() / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize())), colour, { x: a[0], y: a[1], z: a[2] });
};

/** A padded double seat. `face` is the way it looks along z. */
function seat(k: FineKit, x: number, z: number, face: number, colour: number, aisle: number) {
  for (const s of SIDES) {
    const cx = x + s * 0.222;
    k.as("velvet").add(soft(0.44, 0.18, 0.54, 0.07), colour, { x: cx, y: -0.73, z: z + face * 0.3 });
    k.add(soft(0.43, 0.66, 0.15, 0.065), colour, { x: cx, y: -0.36, z: z + face * 0.02, tilt: -face * 0.1 });
    k.add(soft(0.41, 0.22, 0.17, 0.08), colour, { x: cx, y: 0.03, z: z - face * 0.02, tilt: -face * 0.1 });
    // Wings beside the head, and a linen cover.
    k.add(soft(0.055, 0.34, 0.22, 0.026, 2), colour, { x: cx + s * 0.205, y: 0, z: z + face * 0.05 });
    k.as("linen").add(sheet(2, 10, (u, v) => { const a = -0.5 + v * 3.6; return [cx - 0.15 + u * 0.3, 0.035 + Math.max(-0.12, Math.sin(a) * 0.115), z - face * 0.02 + face * Math.cos(a) * 0.0935]; }), LINEN);
    k.as("velvet");
    for (const bx of [-0.1, 0.1]) for (const y of [-0.24, -0.46]) k.add(new THREE.SphereGeometry(0.011, 8, 6), colour, { x: cx + bx, y, z: z + face * (0.098 - (y + 0.36) * 0.1) });
  }
  k.as("velvet").add(soft(0.07, 0.07, 0.46, 0.03, 2), colour, { x, y: -0.5, z: z + face * 0.27 });
  // Frame: a plinth, and a shaped end beside the aisle with an armrest on it.
  k.as("wood").box(0.88, 0.32, 0.44, DARK, { x, y: FLOOR, z: z + face * 0.24 });
  for (const e of SIDES) {
    const ex = x + e * 0.462, end = e === aisle;
    k.as("wood").add(soft(0.05, 0.045, 0.5, 0.02, 2), WALNUT, { x: ex, y: -0.48, z: z + face * 0.27 }).add(soft(0.036, 0.3, 0.05, 0.012, 2), WALNUT, { x: ex, y: -0.63, z: z + face * 0.46 });
    if (end) k.add(soft(0.036, 1.42, 0.2, 0.015, 2), WALNUT, { x: ex, y: -0.52, z: z - face * 0.02 }).as("brass").add(new THREE.TorusGeometry(0.045, 0.008, 8, 20, Math.PI), BRASS, { x: ex, y: 0.19, z: z - face * 0.02, turn: Math.PI / 2 });
  }
}

/** A folding table laid for tea, with a lamp at the window end. */
function table(k: FineKit, glow: FineKit, x: number, z: number, out: number, rand: () => number, laid: boolean) {
  const top = -0.415, window = x + out * 0.3;
  k.as("wood").add(soft(0.8, 0.03, 0.44, 0.013, 2), WALNUT, { x, y: top - 0.015, z }).as("brass").add(soft(0.812, 0.014, 0.452, 0.006, 1), BRASS, { x, y: top - 0.016, z });
  k.turned([[0.05, 0], [0.05, 0.012], [0.02, 0.03], [0.017, 0.4], [0.026, 0.42], [0.017, 0.44], [0.017, 0.78], [0.04, 0.805]], BRASS, { x: x - out * 0.22, y: FLOOR, z }, 20);
  // Lamp: a turned brass stem under a pleated shade.
  k.turned([[0.052, 0], [0.052, 0.008], [0.022, 0.02], [0.012, 0.05], [0.02, 0.075], [0.01, 0.1], [0.01, 0.2]], BRASS, { x: window, y: top, z }, 24);
  glow.as("paint").add(sheet(64, 3, (u, v) => { const a = u * Math.PI * 2, r = (0.05 + 0.055 * v ** 1.3) * (1 + 0.022 * Math.cos(a * 32)); return [window + Math.cos(a) * r, top + 0.29 - v * 0.125, z + Math.sin(a) * r]; }), 0xe9b98a);
  k.as("cloth").add(new THREE.TorusGeometry(0.105, 0.004, 6, 40).rotateX(Math.PI / 2), 0xa2583a, { x: window, y: top + 0.165, z }).add(new THREE.TorusGeometry(0.05, 0.003, 6, 30).rotateX(Math.PI / 2), 0xa2583a, { x: window, y: top + 0.29, z });
  // Cups, a pot and a menu, on the tables that can be seen well.
  if (!laid) return;
  for (const s of SIDES) {
    const cx = x - out * (0.05 + rand() * 0.1), cz = z + s * 0.12, turn = rand() * 6;
    k.as("china").turned([[0, 0], [0.03, 0], [0.032, 0.004], [0.06, 0.011], [0.0615, 0.0125], [0.058, 0.0125], [0.03, 0.006], [0, 0.005]], CHINA, { x: cx, y: top, z: cz }, 26);
    k.turned([[0.016, 0.005], [0.018, 0.008], [0.03, 0.022], [0.037, 0.048], [0.0385, 0.055], [0.036, 0.055], [0.034, 0.046], [0.026, 0.02], [0, 0.012]], CHINA, { x: cx, y: top, z: cz }, 26).add(new THREE.TorusGeometry(0.014, 0.0028, 8, 18), CHINA, { x: cx + Math.cos(turn) * 0.044, y: top + 0.033, z: cz - Math.sin(turn) * 0.044, turn });
    k.turned([[0, 0.043], [0.0335, 0.043]], 0x5a2c12, { x: cx, y: top, z: cz }, 28).as("brass").turned([[0.0608, 0.0122], [0.0618, 0.0132], [0.0608, 0.0136]], BRASS, { x: cx, y: top, z: cz }, 26);
    k.as("metal").add(soft(0.006, 0.002, 0.075, 0.001, 1), 0xd6d8d8, { x: cx + 0.045, y: top + 0.0135, z: cz, turn: turn + 1 }).add(new THREE.SphereGeometry(0.009, 10, 6), 0xd6d8d8, { x: cx + 0.045 + Math.sin(turn + 1) * 0.04, y: top + 0.0145, z: cz + Math.cos(turn + 1) * 0.04, scale: [0.8, 0.25, 1.2] });
  }
  const px = x + out * 0.13, pz = z + 0.07;
  k.as("china").turned([[0, 0], [0.034, 0], [0.036, 0.005], [0.057, 0.03], [0.062, 0.055], [0.052, 0.08], [0.034, 0.094], [0.033, 0.098], [0.02, 0.106], [0.006, 0.109], [0.006, 0.114], [0.01, 0.12], [0, 0.126]], CHINA, { x: px, y: top, z: pz }, 36);
  const spout = new THREE.CatmullRomCurve3([[-0.05, 0.035, 0], [-0.08, 0.045, 0], [-0.092, 0.075, 0], [-0.108, 0.092, 0]].map((p) => new THREE.Vector3(...p as P3)));
  k.add(new THREE.TubeGeometry(spout, 14, 0.0095, 10), CHINA, { x: px, y: top, z: pz, turn: 0.6 }).add(new THREE.TorusGeometry(0.029, 0.0045, 8, 20, 4.2).rotateZ(-2.1), CHINA, { x: px + 0.062 * Math.cos(0.6), y: top + 0.052, z: pz - 0.062 * Math.sin(0.6), turn: 0.6 });
  for (const s of SIDES) k.as("linen").add(soft(0.1, 0.15, 0.0016, 0.0006, 1), CREAM, { x: x + out * 0.16, y: top + 0.07, z: z - 0.1 + s * 0.022, tilt: s * -0.3 });
  for (const s of SIDES) for (let i = 0; i < 7; i++) k.as(i ? "paint" : "brass").box(i ? 0.05 - (i % 3) * 0.01 : 0.06, i ? 0.0025 : 0.007, 0.0006, i ? 0x3a2a20 : BRASS, { x: x + out * 0.16, y: top + 0.115 - i * 0.012, z: z - 0.1 + s * (0.0095 + i * 0.0037), tilt: s * -0.3 });
}

/** Everything along one side: panels, windows, curtains, racks. `out` points from the aisle to the window. */
function side(k: FineKit, pane: FineKit, x: number, out: number, rand: () => number) {
  const HALF = 0.56, LOW = -0.36, HIGH = 0.4, h = HIGH - LOW, y = (LOW + HIGH) / 2, length = BACK - FRONT, along = (FRONT + BACK) / 2;
  const at = (depth: number) => ({ x: x - out * depth, turn: Math.PI / 2 }), z = (n: number) => -n;
  k.as("wood").add(wall([z(along), (FLOOR + 0.66) / 2, length, 0.66 - FLOOR], BAYS.map((b) => [z(b), y, HALF * 2, h]), 0.05), WALNUT, { x: out > 0 ? x : x - 0.05, turn: Math.PI / 2 });
  const trim = (skin: Skin, colour: number, b: number, cy: number, w: number, hh: number, edge: number, depth: number) => k.as(skin).add(wall([z(b), cy, w + edge * 2, hh + edge * 2], [[z(b), cy, w, hh]], 0.018), colour, at(out > 0 ? depth + 0.018 : depth));
  for (const b of BAYS) {
    trim("wood", DARK, b, y, HALF * 2 + 0.03, h + 0.03, 0.045, 0.006);
    trim("brass", BRASS, b, y, HALF * 2 - 0.03, h - 0.03, 0.016, 0);
    k.as("wood").add(soft(0.085, 0.028, HALF * 2 + 0.16, 0.012, 2), DARK, { x: x - out * 0.03, y: LOW - 0.03, z: b });
    // A sliding light along the top of the window.
    k.as("brass").box(0.014, 0.018, HALF * 2, BRASS, { x: x - out * 0.004, y: HIGH - 0.2, z: b }).box(0.012, 0.2, 0.016, BRASS, { x: x - out * 0.004, y: HIGH - 0.2, z: b });
    for (const s of SIDES) k.add(soft(0.02, 0.02, 0.07, 0.008, 2), BRASS, { x: x - out * 0.018, y: HIGH - 0.17, z: b + s * 0.09 });
    pane.box(0.004, h, HALF * 2, 0xffffff, { x: x + out * 0.02, y: LOW, z: b });
    // Panels below, with a line of pale wood let into them, and a heater at the floor.
    trim("wood", SATIN, b, -0.66, 1.2, 0.34, 0.008, 0);
    trim("wood", DARK, b, -0.66, 1.32, 0.46, 0.022, 0);
    k.as("brass").box(0.05, 0.13, 1.3, 0x8f6d2c, { x: x - out * 0.02, y: FLOOR + 0.03, z: b });
    for (let i = 0; i < 26; i++) k.as("paint").box(0.004, 0.08, 0.022, 0x15100a, { x: x - out * 0.046, y: FLOOR + 0.055, z: b - 0.6 + i * 0.048 });
    // Curtains hang in folds, drawn in by a cord, under a pelmet.
    for (const s of SIDES) {
      const edge = b + s * (HALF + 0.075), phase = rand() * 6;
      k.as("velvet").add(sheet(52, 12, (u, v) => {
        const tie = Math.exp(-(((v - 0.62) / 0.2) ** 2)), wide = 0.23 * (1 - 0.6 * tie) + 0.02 * v, deep = (0.02 + 0.008 * v) * (1 - 0.35 * tie);
        return [x - out * (0.055 + deep * (1 + Math.sin(u * Math.PI * 2 * 6.5 + phase + 0.5 * Math.sin(u * 9))) * 0.8), HIGH + 0.07 - v * (h + 0.09), edge - s * u * wide];
      }), 0x9b6a34);
      k.as("brass").add(new THREE.TorusGeometry(0.05, 0.006, 8, 26).rotateX(Math.PI / 2), BRASS, { x: x - out * 0.06, y: HIGH + 0.07 - 0.62 * (h + 0.09), z: edge - s * 0.045, scale: [0.7, 1.6, 1], tilt: s * 0.25 });
    }
    k.as("velvet").add(sheet(60, 3, (u, v) => [x - out * (0.1 + 0.008 * Math.sin(u * 95)), HIGH + 0.1 - v * 0.1 - 0.018 * v * Math.abs(Math.sin(u * Math.PI * 7)), b - 0.68 + u * 1.36]), 0x8a5a2a).as("wood").add(soft(0.12, 0.03, 1.4, 0.012, 2), DARK, { x: x - out * 0.055, y: HIGH + 0.11, z: b });
  }
  // Between the windows, an inlaid oval. Above, a cornice and the luggage rack.
  for (const b of [...BAYS.map((v) => v - 0.81), BACK - 0.05]) {
    k.as("wood").add(new THREE.CylinderGeometry(0.05, 0.05, 0.006, 32).rotateZ(Math.PI / 2), SATIN, { x: x - out * 0.004, y: -0.02, z: b, scale: [1, 1.7, 1] }).as("brass");
    const hook = new THREE.CatmullRomCurve3([[0, 0.24, 0], [0.05, 0.225, 0], [0.065, 0.25, 0], [0.06, 0.275, 0]].map(([a, c, d]) => new THREE.Vector3(x - out * a, c, b + d)));
    k.add(new THREE.TubeGeometry(hook, 12, 0.006, 8), BRASS).add(new THREE.SphereGeometry(0.011, 10, 8), BRASS, { x: x - out * 0.06, y: 0.28, z: b });
    const arm = new THREE.CatmullRomCurve3([[0, 0.52], [0.09, 0.535], [0.22, 0.565], [0.31, 0.6], [0.325, 0.66]].map(([a, c]) => new THREE.Vector3(x - out * a, c, b)));
    k.add(new THREE.TubeGeometry(arm, 18, 0.009, 9), BRASS).add(new THREE.SphereGeometry(0.014, 12, 8), BRASS, { x: x - out * 0.325, y: 0.665, z: b });
  }
  k.as("wood").add(soft(0.06, 0.07, length, 0.02, 2), DARK, { x: x - out * 0.02, y: 0.66, z: along });
  k.as("brass");
  for (const [a, c] of [[0.05, 0.545], [0.31, 0.61], [0.325, 0.65]]) k.add(new THREE.CylinderGeometry(0.0075, 0.0075, length, 9).rotateX(Math.PI / 2), BRASS, { x: x - out * a, y: c, z: along });
  // Netting, as crossing cords.
  k.as("cloth");
  for (let n = FRONT + 0.05; n < BACK - 0.35; n += 0.075) for (const d of [0, 0.28]) bar(k, [x - out * 0.05, 0.543, n + d], [x - out * 0.31, 0.607, n + 0.28 - d], 0.0022, 0xcbb588, 4);
  // Luggage.
  for (const b of BAYS) if (rand() > 0.3) {
    const colour = [0x6b3a1c, 0x3c2a20, 0x7d5a2e, 0x2f3b34][Math.floor(rand() * 4)], w = 0.5 + rand() * 0.16, lz = b + (rand() - 0.5) * 0.5, tilt = { tilt: 0, roll: -out * 0.2 };
    k.as("leather").add(soft(0.25, 0.15, w, 0.02), colour, { x: x - out * 0.19, y: 0.665, z: lz, ...tilt });
    for (const s of SIDES) k.as("leather").add(soft(0.256, 0.156, 0.026, 0.008, 1), 0x2b1a10, { x: x - out * 0.19, y: 0.665, z: lz + s * w * 0.28, ...tilt }).as("brass").add(soft(0.012, 0.03, 0.034, 0.004, 1), BRASS, { x: x - out * 0.318, y: 0.675, z: lz + s * w * 0.28, ...tilt });
    k.as("leather").add(new THREE.TorusGeometry(0.045, 0.008, 8, 18, Math.PI).rotateY(Math.PI / 2).rotateZ(out * Math.PI / 2), 0x2b1a10, { x: x - out * 0.312, y: 0.69, z: lz });
  }
}

/** The walls at each end, with a glazed door and pictures. */
function ends(k: FineKit, pane: FineKit) {
  for (const [z, s] of [[FRONT, 1], [BACK, -1]]) {
    const door = [MIDDLE, -0.32, 0.72, 1.86] as [number, number, number, number], w = RIGHT - LEFT;
    k.as("wood").add(wall([MIDDLE, -0.05, w, 2.4], [door], 0.05), WALNUT, { z: z - 0.025 }).add(wall([door[0], door[1], 0.82, 1.96], [door], 0.03), DARK, { z: z + s * 0.03 - 0.015 });
    k.add(wall(door, [[MIDDLE, 0.1, 0.46, 0.84]], 0.04), SATIN, { z: z - 0.03 }).as("brass").add(wall([MIDDLE, 0.1, 0.49, 0.87], [[MIDDLE, 0.1, 0.45, 0.83]], 0.012), BRASS, { z: z + s * 0.014 - 0.006 }).add(soft(0.03, 0.16, 0.012, 0.005, 2), BRASS, { x: MIDDLE + 0.3, y: -0.42, z: z + s * 0.016 });
    bar(k, [MIDDLE + 0.3, -0.38, z + s * 0.03], [MIDDLE + 0.22, -0.38, z + s * 0.045], 0.009, BRASS);
    pane.box(0.46, 0.84, 0.004, 0xffffff, { x: MIDDLE, y: -0.32, z });
    for (const e of SIDES) {
      const x = MIDDLE + e * 0.93;
      k.as("wood").add(wall([x, -0.72, 0.8, 0.7], [[x, -0.72, 0.76, 0.66]], 0.014), SATIN, { z: z + s * 0.03 - 0.007 }).add(wall([x, 0.15, 0.78, 0.5], [[x, 0.15, 0.7, 0.42]], 0.03), DARK, { z: z + s * 0.04 - 0.015 });
      // A painting of the coast: sky, sea, cliff, sand.
      k.as("paint").box(0.7, 0.42, 0.006, 0xa9c4cf, { x, y: -0.06, z: z + s * 0.028 });
      const land = (points: [number, number][], colour: number, up: number) => k.add(new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([a, b]) => new THREE.Vector2(x + e * (a - 0.35), b - 0.06))), { depth: 0.002, bevelEnabled: false }), colour, { z: z + s * (0.032 + up) });
      land([[0, 0], [0.7, 0], [0.7, 0.2], [0, 0.2]], 0x3f7f8e, 0);
      land([[0, 0], [0.7, 0], [0.7, 0.05], [0.4, 0.09], [0.18, 0.04], [0, 0.07]], 0xd2b885, 0.003);
      land([[0.42, 0.06], [0.7, 0.05], [0.7, 0.33], [0.62, 0.34], [0.55, 0.27], [0.5, 0.17]], 0x6f7f4b, 0.002);
      land([[0.44, 0.07], [0.6, 0.06], [0.58, 0.24], [0.52, 0.17]], 0x9b7d5d, 0.004);
    }
  }
}

export function coachInside(material: THREE.Material, colour: number): CoachInside {
  const make = () => new FineKit(1.3, 0.004), k = make(), lit = make(), pane = make(), rand = random(23);
  side(k, pane, RIGHT, 1, rand);
  side(k, pane, LEFT, -1, rand);
  ends(k, pane);
  for (const [x, out] of [[RIGHT - 0.52, 1], [LEFT + 0.52, -1]]) for (const b of BAYS) {
    for (const s of SIDES) seat(k, x, b + s * 0.72, -s, colour, -out);
    table(k, lit, x + out * 0.05, b, out, rand, Math.abs(b + 0.45) < 1.7);
  }
  // Ceiling: a shallow vault with ribs, picked out in gold, and lamps down the middle.
  const vault = (drop: number) => (u: number): [number, number] => { const a = Math.PI * u; return [MIDDLE + Math.cos(a) * (RIGHT - LEFT) / 2, 0.66 + Math.sin(a) ** 0.72 * 0.4 - drop]; };
  const run = (drop: number, from: number, to: number) => { const at = vault(drop); return sheet(48, 1, (u, v) => { const [x, y] = at(u); return [x, y, from + (to - from) * v]; }); };
  k.as("paint").add(run(0, FRONT, BACK), CREAM);
  for (const b of [...BAYS.map((v) => v - 0.81), BACK]) { k.as("paint").add(run(0.014, b - 0.045, b + 0.045), 0xf5efdc).as("brass").add(run(0.018, b - 0.05, b - 0.042), BRASS).add(run(0.018, b + 0.042, b + 0.05), BRASS); }
  for (const b of BAYS) {
    k.as("brass").turned([[0.15, 0], [0.155, -0.012], [0.135, -0.03], [0.12, -0.032], [0.12, 0]], BRASS, { x: MIDDLE, y: 1.06, z: b }, 40).add(new THREE.SphereGeometry(0.012, 10, 8), BRASS, { x: MIDDLE, y: 0.945, z: b });
    lit.as("paint").turned([[0.12, 0], [0.114, -0.035], [0.085, -0.068], [0.04, -0.086], [0, -0.09]], 0xfff3da, { x: MIDDLE, y: 1.035, z: b }, 40);
  }
  // Floor: boards at the edges, a patterned carpet, and a runner along the aisle.
  const long = BACK - FRONT, mid = (FRONT + BACK) / 2;
  k.as("planks").box(RIGHT - LEFT, 0.04, long, 0x5b3a22, { x: MIDDLE, y: FLOOR - 0.04, z: mid }).as("velvet").box(0.78, 0.012, long, 0x6d2a26, { x: MIDDLE, y: FLOOR, z: mid });
  for (const s of SIDES) k.as("velvet").box(0.05, 0.014, long, 0xb08a4a, { x: MIDDLE + s * 0.33, y: FLOOR, z: mid });
  const group = new THREE.Group(), body = k.mesh(material), glow = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, emissive: 0xffb45e, emissiveIntensity: 0 });
  const glass = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.03, transparent: true, opacity: 0.07, envMapIntensity: 1.5, depthWrite: false }), panes = pane.mesh(glass, false), shades = lit.mesh(glow, false);
  // Less light finds its way down to the floor.
  const p = body.geometry.attributes.position, c = body.geometry.attributes.color;
  for (let i = 0; i < p.count; i++) { const t = THREE.MathUtils.smoothstep(p.getY(i), FLOOR, 0.1), l = 0.55 + 0.45 * t; c.setXYZ(i, c.getX(i) * l, c.getY(i) * l, c.getZ(i) * l); }
  group.add(body, shades, panes);
  return { group, glow, dispose() { glow.dispose(); glass.dispose(); } };
}
