import * as THREE from "three";
import type { Fine } from "./fine";
import { Kit } from "./kit";
import type { Item } from "./loft-trains";

export interface Vehicle { group: THREE.Group; length: number; /** Half the distance between bogies. */ reach: number; /** Whether it carries passengers. */ seats?: boolean; /** Turns the wheels and rods to suit the distance run, in centimetres. */ roll?(distance: number): void }
export interface Materials { paint: THREE.Material; /** For locos, coaches and wagons. */ body: THREE.Material; glass: THREE.MeshStandardMaterial; /** Lamps. */ globe: THREE.MeshStandardMaterial; /** Detailed versions of everything, for the realistic mode. */ fine?: Fine }

const BLACK = 0x1c1d1e, STEEL = 0x55585a, BRASS = 0xc99a3b, BUFFER = 0xb5281c;

/** Vehicles face +x and stand on the rail at y = 0. Sizes are centimetres at 4 mm to the foot. */
function assemble(paint: Kit, glass: Kit, m: Materials, length: number, reach: number): Vehicle {
  const group = new THREE.Group();
  group.add(paint.mesh(m.body), glass.mesh(m.glass));
  return { group, length, reach };
}

function wheels(k: Kit, xs: number[], r: number, colour = BLACK) {
  for (const x of xs) for (const z of [-0.86, 0.86]) {
    k.add(new THREE.CylinderGeometry(r, r, 0.3, 16).rotateX(Math.PI / 2), colour, { x, y: r, z });
  }
}
function buffers(k: Kit, end: number) {
  for (const s of [-1, 1]) {
    k.box(0.25, 0.75, 3.3, BUFFER, { x: s * end, y: 1.05 });
    for (const z of [-1.1, 1.1]) k.add(new THREE.CylinderGeometry(0.24, 0.24, 0.6, 10).rotateZ(Math.PI / 2), STEEL, { x: s * (end + 0.3), y: 1.4, z });
  }
}

function pannierTank(m: Materials) {
  const k = new Kit(), g = new Kit(), green = 0x1f4a2c, dark = 0x173821;
  k.box(12, 0.35, 3.3, BLACK, { y: 1.75 }).box(11, 0.7, 1.4, BLACK, { y: 1.05 });
  wheels(k, [-3.2, 0, 3.2], 0.95);
  for (const z of [-1.1, 1.1]) k.box(6.6, 0.22, 0.14, STEEL, { y: 0.72, z });
  k.add(new THREE.CylinderGeometry(1.02, 1.02, 7.6, 18).rotateZ(Math.PI / 2), dark, { x: 1.7, y: 3.35 });
  k.add(new THREE.CylinderGeometry(1.08, 1.08, 1.3, 18).rotateZ(Math.PI / 2), BLACK, { x: 5, y: 3.35 });
  for (const z of [-1.18, 1.18]) k.box(6.6, 1.75, 0.85, green, { x: 1, y: 2.75, z }).box(6.6, 0.08, 0.87, 0xd8a23a, { x: 1, y: 2.95, z });
  k.tube(0.42, 0.34, 1.25, BLACK, { x: 5, y: 4.3 }).tube(0.46, 0.46, 0.2, 0xb0713a, { x: 5, y: 5.45 });
  k.tube(0.36, 0.42, 0.8, BRASS, { x: 0.6, y: 4.3 }).tube(0.3, 0.36, 0.7, green, { x: 2.9, y: 4.3 });
  k.box(3, 2.1, 3.1, green, { x: -3.6, y: 2.1 }).box(0.25, 1.4, 3.1, green, { x: -2.2, y: 4.1 }).box(0.25, 1.4, 3.1, green, { x: -5, y: 4.1 });
  for (const x of [-2.2, -5]) for (const z of [-1.45, 1.45]) k.box(0.25, 1.4, 0.2, green, { x, y: 4.1, z });
  k.box(3.5, 0.22, 3.3, BLACK, { x: -3.6, y: 5.4 }).box(0.9, 1.5, 2.8, BLACK, { x: -5.5, y: 2.1 });
  for (const z of [-0.8, 0.8]) g.box(0.28, 0.6, 0.6, 0xffffff, { x: -2.2, y: 4.45, z });
  buffers(k, 6);
  return assemble(k, g, m, 12.6, 3.2);
}

function coach(m: Materials, upper: number, lower: number, roof: number, length: number, brake: boolean) {
  const k = new Kit(), g = new Kit(), half = length / 2;
  k.box(length, 0.5, 3.2, BLACK, { y: 1.05 }).box(length * 0.42, 0.55, 2.2, BLACK, { y: 0.6 });
  k.box(length, 1.5, 3.5, lower, { y: 1.5 }).box(length, 1.35, 3.46, upper, { y: 3 });
  k.add(new THREE.CylinderGeometry(1.9, 1.9, length, 20, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).rotateY(Math.PI / 2).scale(1, 0.42, 0.93), roof, { y: 4.33 });
  for (const s of [-1, 1]) {
    wheels(k, [s * (half - 3.8), s * (half - 6.8)], 0.6);
    k.box(4.6, 0.5, 2.1, BLACK, { x: s * (half - 5.3), y: 0.55 });
    k.box(0.5, 3, 1.5, BLACK, { x: s * (half + 0.2), y: 1.4 });
  }
  const from = brake ? -half + 7 : -half + 1.5;
  for (let x = from; x < half - 1.6; x += 2.35) for (const z of [-1.72, 1.72]) g.box(1.55, 0.92, 0.12, 0xffffff, { x: x + 0.8, y: 3.12, z });
  return { ...assemble(k, g, m, length + 0.9, half - 5.3), seats: true };
}

function blueDiesel(m: Materials) {
  const k = new Kit(), g = new Kit(), blue = 0x1d4f79, yellow = 0xf0b81c, half = 12;
  k.box(24, 0.8, 3.3, BLACK, { y: 1 }).box(7, 0.9, 2.8, BLACK, { y: 0.45 });
  k.box(21.6, 2.9, 3.5, blue, { y: 1.8 }).box(20.6, 0.5, 2.7, 0x3a3f42, { y: 4.65 });
  for (const s of [-1, 1]) {
    k.box(1.3, 1.9, 3.5, yellow, { x: s * (half - 0.65), y: 1.6 });
    k.box(1.2, 1.5, 3.3, yellow, { x: s * (half - 1), y: 3.4, roll: s * 0.18 });
    for (const z of [-0.8, 0.8]) g.box(0.2, 0.8, 1.35, 0xffffff, { x: s * (half - 0.52), y: 3.75, z, roll: s * 0.18 });
    wheels(k, [5, 7, 9].map((x) => s * x), 0.62);
    k.box(6, 0.6, 2.2, BLACK, { x: s * 7, y: 0.6 });
    for (const z of [-1.72, 1.72]) g.box(1, 0.8, 0.12, 0xffffff, { x: s * (half - 2.4), y: 3.5, z });
  }
  for (const x of [-4, -1.4, 1.2, 3.8]) for (const z of [-1.75, 1.75]) k.box(1.9, 1, 0.08, 0x2a3338, { x, y: 3.3, z });
  buffers(k, half);
  return assemble(k, g, m, 24.8, 7);
}

/** Locomotive first. The gaps between vehicles are part of each length. */
export function buildHarbourTrain(kind: string, m: Materials): Vehicle[] {
  if (m.fine) {
    const items: Item[] = kind === "diesel"
      ? [{ kind: "diesel", length: 248 }, ...[0, 1, 2].map((i): Item => ({ kind: "coach", length: 229, lower: 0x1d4f79, upper: 0xdfe0da, roof: 0x6d7376, line: 0xe9e9e4, windows: 8, brake: i === 2 }))]
      : [{ kind: "steam", length: 126, colour: 0x1f4a2c, tank: "pannier", driving: [28, 60, 92], wheel: 9.5, boiler: 10, dome: 0xc99a3b }, ...[0, 1, 2].map((i): Item => ({ kind: "coach", length: 209, lower: 0x54291c, upper: 0xeadfb8, roof: 0xb9b8b0, line: 0xc9a24a, windows: 8, brake: i === 2 }))];
    return items.map((item) => m.fine!.train(item, m));
  }
  if (kind === "diesel") {
    return [blueDiesel(m), ...[0, 1, 2].map((i) => coach(m, 0xc4cdd0, 0x1d4f79, 0x6d7376, 22, i === 2))];
  }
  return [pannierTank(m), ...[0, 1, 2].map((i) => coach(m, 0xeadfb8, 0x54291c, 0xb9b8b0, 20, i === 2))];
}

export function wagon(k: Kit, x: number, y: number, z: number, turn: number, body: number, load: number) {
  k.at({ x, y, z, turn });
  k.box(7.4, 0.4, 2.9, BLACK, { y: 1.1 }).box(7, 1.7, 3, body, { y: 1.5 }).box(6.5, 0.4, 2.5, load, { y: 3.05 });
  wheels(k, [-2, 2], 0.6);
  k.at();
}
