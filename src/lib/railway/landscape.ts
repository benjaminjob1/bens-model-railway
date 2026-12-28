import { BOARD, TRACK_Y, TUNNEL_X, distanceToMainLine } from "./track";

export const WATER_Y = 2.6;

export function random(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const step = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const hash = (x: number, z: number) => {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
};
export function noise(x: number, z: number) {
  const xi = Math.floor(x), zi = Math.floor(z), u = step(0, 1, x - xi), v = step(0, 1, z - zi);
  return mix(mix(hash(xi, zi), hash(xi + 1, zi), u), mix(hash(xi, zi + 1), hash(xi + 1, zi + 1), u), v);
}

/** 1 in the bed of the creek, 0 on dry land. */
export function creek(x: number, z: number) {
  const centre = 24 + 7 * Math.sin(z * 0.06);
  const half = 13 + Math.max(0, z + 10) * 0.3;
  return (1 - step(half * 0.6, half * 1.3, Math.abs(x - centre))) * step(-16, 4, z);
}

/** The hill the tunnel runs through. Only drawn left of the portals. */
export function tunnelHill(x: number, z: number) {
  const dome = Math.exp(-(((x + 135) ** 2) / 2600 + (z - 4) ** 2 / 1900));
  return 27.5 + 17 * dome + 2.2 * (noise(x * 0.09, z * 0.09) - 0.5);
}

export function ground(x: number, z: number) {
  const roll = 3.2 * (noise(x * 0.035 + 9, z * 0.035) - 0.35) + 0.9 * (noise(x * 0.14, z * 0.14) - 0.5);
  let h = TRACK_Y + roll;
  // Mine hill inside the right-hand curve.
  h += 15 * Math.exp(-(((x - 99) ** 2) / 620 + (z + 4) ** 2 / 480));
  // Land climbs towards the tunnel, away from the running lines.
  h = mix(h, tunnelHill(TUNNEL_X, z), step(-56, TUNNEL_X, x));
  // Station plateau.
  if (z < -14 && Math.abs(x) < 86) h = mix(h, TRACK_Y - 0.5, step(-14, -21, z) * (1 - step(76, 86, Math.abs(x))));
  const d = distanceToMainLine(x, z);
  h = mix(TRACK_Y - 0.5, h, step(5.5, 15, d));
  // The creek cuts through everything except the viaduct.
  return mix(h, -1.5 + 1.2 * noise(x * 0.1, z * 0.1), creek(x, z));
}

export type Rgb = [number, number, number];
const rgb = (hex: number): Rgb => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const blend = (a: Rgb, b: Rgb, t: number): Rgb => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

const FIELDS = [0x86a34c, 0x9bb357, 0x6f9344, 0xb9b765, 0x7c9c50, 0xa2ac52].map(rgb);
const ROUGH = rgb(0x6b8745), SAND = rgb(0xd9c79a), MUD = rgb(0x8d8464), GRANITE = rgb(0x8f8b82), GORSE = rgb(0xd0aa2c);

/** Small fields with crooked edges, as in west Cornwall. Returns the cell and how close its hedge is. */
export function field(x: number, z: number) {
  const u = (x + 6 * noise(z * 0.05, 3)) / 25, v = (z + 7 * noise(x * 0.04, 8) + 4) / 19;
  const cx = Math.floor(u), cz = Math.floor(v);
  const edge = Math.min((u - cx) * 25, (cx + 1 - u) * 25, (v - cz) * 19, (cz + 1 - v) * 19);
  return { id: Math.floor(hash(cx, cz) * FIELDS.length), edge };
}

export function groundColour(x: number, z: number, y: number, steepness: number): Rgb {
  const { id, edge } = field(x, z);
  const speckle = noise(x * 0.55, z * 0.55);
  let c = blend(ROUGH, FIELDS[id], step(0.4, 1.6, edge) * (1 - step(23, 30, y)));
  c = blend(c, GORSE, step(23, 32, y) * step(0.58, 0.72, noise(x * 0.16, z * 0.16)) * 0.7);
  c = blend(c, GRANITE, step(0.95, 1.7, steepness));
  c = blend(c, SAND, 1 - step(WATER_Y + 1, WATER_Y + 3.4, y));
  c = blend(c, MUD, 1 - step(WATER_Y - 2.5, WATER_Y + 0.4, y));
  const shade = 0.93 + speckle * 0.14;
  return [c[0] * shade, c[1] * shade, c[2] * shade];
}

export const onBoard = (x: number, z: number, margin = 0) => Math.abs(x) < BOARD.x - margin && Math.abs(z) < BOARD.z - margin;
