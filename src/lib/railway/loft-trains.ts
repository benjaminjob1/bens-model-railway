import * as THREE from "three";
import { Kit } from "./kit";
import type { Materials, Vehicle } from "./trains";

// Ben's own trains. Lengths are over the couplings in millimetres, measured from photos to within about 5%.
// Shapes and colours are simplified. Vehicles face +x and stand on the rail at y = 0.

const DARK = 0x1b1c1e, RED = 0xa3231f, ROD = 0xb9bcbd;

export interface Steam { kind: "steam"; length: number; colour: number; driving: number[]; leading?: number[]; wheel: number; boiler: number; cab?: number; band?: number; tank?: "pannier" | "saddle"; deflectors?: boolean; dome?: number }
export interface Coach { kind: "coach"; length: number; lower: number; upper: number; roof: number; line?: number; windows?: number; brake?: boolean }
export interface Wagon { kind: "van" | "tank" | "open"; length: number; colour: number; band?: number; roof?: number; load?: number }
export type Item = Steam | Coach | Wagon | { kind: "tender"; length: number; colour: number } | { kind: "diesel"; length: number };

const profile = (w: number, h: number, r: number) => {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0).lineTo(w / 2, 0).lineTo(w / 2, h - r).quadraticCurveTo(w * 0.45, h, 0, h).quadraticCurveTo(-w * 0.45, h, -w / 2, h - r);
  return s;
};
const along = (shape: THREE.Shape, length: number) => new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -length / 2).rotateY(Math.PI / 2);

function wheels(k: Kit, xs: number[], r: number, colour = 0x26282a) {
  for (const x of xs) for (const z of [-9.5, 9.5]) k.add(new THREE.CylinderGeometry(r, r, 2.6, 18).rotateX(Math.PI / 2), colour, { x, y: r, z });
}
function buffers(k: Kit, ends: number[]) {
  for (const x of ends) for (const z of [-11, 11]) k.lie(2.4, 6, 0x55585a, { x, y: 14, z }, 10);
}

function steam(k: Kit, g: Kit, c: Steam) {
  const L = c.length - 8, f = L / 2, r = c.boiler, cab = c.cab ?? 28, run = L - cab - 8, axis = 32;
  k.box(L, 3, 32, DARK, { y: 17 }).box(L - 6, 9, 14, DARK, { y: 8 });
  k.lie(r, run * 0.8, c.colour, { x: f - 8 - run * 0.6, y: axis }).lie(r + 0.3, run * 0.2, DARK, { x: f - 8 - run * 0.1, y: axis }).lie(r * 0.8, 1, 0x2c2e30, { x: f - 7.6, y: axis });
  if (!c.tank) for (const n of [0.3, 0.5, 0.7, 0.9]) k.lie(r + 0.4, 1, c.band ?? 0xc9a24a, { x: f - 8 - run * n, y: axis });
  const top = axis + r - 3;
  k.tube(4.4, 3.8, 11, DARK, { x: f - 8 - run * 0.12, y: top }).tube(3, 4, 7, c.dome ?? c.colour, { x: f - 8 - run * 0.52, y: top + (c.tank === "saddle" ? 4 : 0) });
  k.box(cab, 20, 31, c.colour, { x: -f + cab / 2, y: 20 }).box(cab * 0.8, 8, 31, c.colour, { x: -f + cab * 0.4, y: 38 }).box(cab + 4, 3, 33, DARK, { x: -f + cab / 2, y: 46 });
  g.box(cab * 0.4, 8, 31.8, 0xffffff, { x: -f + cab * 0.6, y: 36 });
  if (c.tank === "pannier") for (const z of [-11, 11]) k.box(run * 0.82, 17, 8.5, c.colour, { x: f - 12 - run * 0.54, y: 26, z });
  if (c.tank === "saddle") k.lie(r + 4.5, run * 0.72, c.colour, { x: f - 10 - run * 0.52, y: axis + 1 });
  if (c.deflectors) for (const z of [-15, 15]) k.box(20, 16, 1, c.colour, { x: f - 18, y: 28, z });
  wheels(k, c.driving.map((x) => f - x), c.wheel);
  wheels(k, (c.leading ?? []).map((x) => f - x), 5.5);
  const first = c.driving[0], last = c.driving[c.driving.length - 1];
  for (const z of [-12, 12]) k.box(last - first, 1.8, 1.5, ROD, { x: f - (first + last) / 2, y: 7, z });
  k.box(3, 6, 33, RED, { x: f - 1, y: 12 });
  if (c.tank) k.box(3, 6, 33, RED, { x: -f + 1, y: 12 });
  buffers(k, c.tank ? [-f - 1, f + 2] : [f + 2]);
}

function coach(k: Kit, g: Kit, c: Coach) {
  const L = c.length - 12, w = 36, n = c.windows ?? 11, gap = (L - 24) / n;
  k.box(L, 15, w, c.lower, { y: 10 }).box(L, 14, w, c.upper, { y: 25 }).add(along(profile(w, 12, 9), L), c.roof, { y: 39 }).box(L * 0.5, 7, 24, DARK, { y: 4 });
  if (c.line) k.box(L + 0.3, 1.6, w + 0.5, c.line, { y: 24.4 });
  for (let i = c.brake ? 3 : 0; i < n; i++) g.box(gap * 0.7, 9, w + 0.7, 0xffffff, { x: -L / 2 + 12 + gap * (i + 0.5), y: 27.5 });
  for (const s of [-1, 1]) {
    const x = s * (L / 2 - 38);
    k.box(38, 5, 24, DARK, { x, y: 5 }).box(5, 26, 15, DARK, { x: s * (L / 2 + 2.5), y: 12 });
    wheels(k, [x - 16, x + 16], 6.5);
  }
}

function diesel(k: Kit, g: Kit, length: number) {
  const L = length - 10, blue = 0x1f4f78, yellow = 0xf0b81e;
  k.add(along(profile(36, 40, 10), L - 44), blue, { y: 11 }).box(L * 0.32, 8, 28, DARK, { y: 5 }).box(L - 44, 1.4, 20, 0x3a3f42, { y: 50 });
  for (const s of [-1, 1]) {
    k.box(9, 24, 33, yellow, { x: s * (L / 2 - 5), y: 11 }).box(14, 24, 35, blue, { x: s * (L / 2 - 16), y: 11 }).add(along(profile(36, 40, 10), 14), blue, { x: s * (L / 2 - 28), y: 11 });
    g.box(2, 8, 28, 0xffffff, { x: s * (L / 2 - 20.5), y: 37 }).box(8, 7, 36.4, 0xffffff, { x: s * (L / 2 - 28), y: 34 });
    const x = s * (L / 2 - 52);
    k.box(52, 6, 26, DARK, { x, y: 6 });
    wheels(k, [x - 20, x, x + 20], 7);
  }
  for (const x of [-50, -16, 18, 52]) k.box(22, 9, 36.6, 0x2a3338, { x, y: 28 });
  buffers(k, [-L / 2 - 2, L / 2 + 2]);
}

function wagon(k: Kit, c: Wagon) {
  const L = c.length - 14;
  k.box(L, 5, 28, DARK, { y: 11 });
  wheels(k, [-L * 0.3, L * 0.3], 6.5);
  if (c.kind === "tank") {
    k.lie(14, L - 3, c.colour, { y: 31 }).tube(4, 4, 5, c.colour, { y: 43 });
    if (c.band) k.lie(14.3, L * 0.5, c.band, { y: 31 });
  } else if (c.kind === "van") {
    k.box(L, 25, 32, c.colour, { y: 16 }).add(along(profile(34, 7, 6), L + 1), c.roof ?? 0x8d8f90, { y: 41 }).box(L * 0.28, 21, 32.8, c.band ?? c.colour, { y: 18 });
  } else {
    for (const z of [-15, 15]) k.box(L, 18, 1.6, c.colour, { y: 16, z });
    for (const s of [-1, 1]) k.box(1.6, 18, 31, c.colour, { x: s * (L / 2 - 1), y: 16 });
    k.box(L - 3, 13, 28, c.load ?? 0x17181a, { y: 16 });
  }
}

function build(item: Item, m: Materials, name?: string): Vehicle {
  if (m.fine) return m.fine.train(item, m, name);
  const k = new Kit().at({ scale: 0.1 }), g = new Kit().at({ scale: 0.1 }), group = new THREE.Group();
  let glazed = true;
  if (item.kind === "steam") steam(k, g, item);
  else if (item.kind === "coach") coach(k, g, item);
  else if (item.kind === "diesel") diesel(k, g, item.length);
  else {
    glazed = false;
    if (item.kind === "tender") {
      const L = item.length - 6;
      k.box(L, 22, 32, item.colour, { y: 15 }).box(L, 4, 28, DARK, { y: 11 }).box(L * 0.7, 4, 26, 0x111214, { x: L * 0.1, y: 36 });
      wheels(k, [-L / 3, 0, L / 3], 7);
    } else wagon(k, item);
  }
  group.add(k.mesh(m.body));
  if (glazed) group.add(g.mesh(m.glass));
  return { group, seats: item.kind === "coach", length: item.length / 10, reach: (item.length / 10) * (item.kind === "coach" || item.kind === "diesel" ? 0.34 : 0.28) };
}

const BLUE_GREY = { kind: "coach", lower: 0x1f4f78, upper: 0xdfe0da, roof: 0x6f7476, line: 0xe9e9e4 } as const;
const PULLMAN = { kind: "coach", lower: 0x4a2c20, upper: 0xe6d6a8, roof: 0xd6d3ca, windows: 9, line: 0xc9a24a } as const;

const WAGONS = {
  arrows: { kind: "van", length: 117, colour: 0x2f6fb0, band: 0xd8d8d8, roof: 0xd8d8d8 },
  texaco: { kind: "tank", length: 123, colour: 0xc62a25 },
  ne: { kind: "van", length: 107, colour: 0x6b3a2a },
  bp: { kind: "tank", length: 93, colour: 0x2f7bb5 },
  warrener: { kind: "open", length: 97, colour: 0x26282b },
  blidworth: { kind: "open", length: 93, colour: 0x2b4a6b },
  stevenson: { kind: "open", length: 86, colour: 0x2f5fa0 },
  ronuk: { kind: "tank", length: 93, colour: 0x2f7bb5, band: 0xe6e6e0 },
  pratts: { kind: "tank", length: 90, colour: 0xa9793f },
  clay: { kind: "open", length: 86, colour: 0x9a9c98, load: 0xeceae2 },
} satisfies Record<string, Wagon>;
export type WagonName = keyof typeof WAGONS;

const TRAINS: Record<string, { items: Item[]; wagons?: WagonName[] }> = {
  pullman: { items: [
    { kind: "steam", length: 165, colour: 0x22512f, driving: [62, 88, 114], leading: [20, 40], wheel: 12.5, boiler: 13, dome: 0xc98a3a }, { kind: "tender", length: 100, colour: 0x22512f },
    { ...PULLMAN, length: 270 }, { ...PULLMAN, length: 275 }, { ...PULLMAN, length: 275, brake: true },
  ] },
  riviera: { items: [
    { kind: "steam", length: 134, colour: 0x22512f, tank: "pannier", driving: [38, 66, 94], wheel: 9, boiler: 10 },
    { kind: "coach", length: 265, lower: 0x4a2c20, upper: 0xe6d6a8, roof: 0xd6d3ca, brake: true },
  ] },
  intercity: { items: [{ kind: "diesel", length: 268 }, { ...BLUE_GREY, length: 272, brake: true }, { ...BLUE_GREY, length: 272 }, { ...BLUE_GREY, length: 279, windows: 8 }, { ...BLUE_GREY, length: 272 }] },
  goods: {
    items: [{ kind: "steam", length: 169, colour: 0x1c4431, driving: [44, 66, 88, 110, 132], leading: [22], wheel: 9.5, boiler: 13, deflectors: true }, { kind: "tender", length: 105, colour: 0x1c4431 }],
    wagons: ["arrows", "texaco", "ne", "bp", "warrener", "blidworth", "stevenson", "ronuk", "pratts", "clay"],
  },
  b12: { items: [
    { kind: "steam", length: 150, colour: 0x3f7a3a, driving: [58, 82, 106], leading: [18, 36], wheel: 12, boiler: 12, band: 0xe8e8e8 }, { kind: "tender", length: 95, colour: 0x3f7a3a },
    { kind: "coach", length: 276, lower: 0xa5282c, upper: 0xecdcae, roof: 0x6f7476, brake: true },
  ] },
  j52: { items: [{ kind: "steam", length: 134, colour: 0x1c1d1f, tank: "saddle", driving: [38, 66, 94], wheel: 9, boiler: 10 }], wagons: ["ne", "bp", "warrener", "blidworth"] },
  pug: { items: [{ kind: "steam", length: 115, colour: 0x1c1d1f, tank: "saddle", driving: [44, 74], wheel: 8, boiler: 9, cab: 24 }], wagons: ["pratts", "stevenson"] },
};

export const buildWagon = (name: WagonName, m: Materials) => build(WAGONS[name], m, name);
export const wagonsIn = (train: string): WagonName[] => TRAINS[train].wagons ?? [];
export function locoStyle(train: string): { style: "steam" | "diesel"; colour: number } {
  const [loco] = TRAINS[train].items;
  return loco.kind === "steam" ? { style: "steam", colour: loco.colour } : { style: "diesel", colour: 0x1f4f78 };
}
export const buildLoftTrain = (train: string, m: Materials) => [...TRAINS[train].items.map((item) => build(item, m)), ...wagonsIn(train).map((w) => buildWagon(w, m))];
