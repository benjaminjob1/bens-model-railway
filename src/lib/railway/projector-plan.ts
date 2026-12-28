// Where one projector hangs in the loft and what it can reach. Scene centimetres. Kept free of three.js so it can be tested in Node.
import { LOFT } from "./loft-plan.ts";

export type P3 = readonly [x: number, y: number, z: number];
export type Aim = "end" | "left" | "right";
export type SceneName = "coast" | "moor" | "sunset" | "night";
export const SCENES: [SceneName, string][] = [["coast", "Coast"], ["moor", "Moor"], ["sunset", "Sunset"], ["night", "Night sky"]];
export const AIMS: [Aim, string][] = [["end", "End wall"], ["left", "Left roof"], ["right", "Right roof"]];
/** What the projector is asked to do. Plain values, so that it can be saved or shared. */
export interface Projecting { on: boolean; scene: SceneName; aim: Aim; /** Bent beforehand to look right on the slopes, and kept off the boards. */ mapped: boolean; beam: boolean }

/** Picture width is the distance divided by this. A short-throw projector is about 0.5. */
export const THROW = 0.5;
const SHAPE = 9 / 16;

const X = LOFT.width / 20, BACK = -LOFT.depth / 20, FLOOR = -LOFT.boardHeight / 10, EAVE = FLOOR + LOFT.wall / 10, TOP = FLOOR + LOFT.roof / 10, RIDGE = LOFT.ridge / 20;
/** The open side of the loft carries on. This is how much of it is drawn. */
export const ROOM = { x: X, back: BACK, front: BACK + LOFT.drawn / 10, eave: EAVE, top: TOP, ridge: RIDGE } as const;
/** Someone standing in the hatch, for whom the picture is made to look right. */
export const EYE: P3 = [0, 34, 6];

/** For the end wall it hangs under the ridge over the hatch. For a slope it hangs across from it, as the ridge is too near. */
const HANGS: Record<Aim, { from: P3; to: P3 }> = {
  end: { from: [0, 108, 14], to: [0, 58, BACK] },
  left: { from: [58, 44, 0], to: [-73, 50, -8] },
  right: { from: [-58, 44, 0], to: [73, 50, -8] },
};

const minus = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: P3): P3 => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };

export interface Lens { from: P3; ahead: P3; right: P3; up: P3; /** Half the picture's width and height, one unit away. */ half: readonly [number, number] }
export function lens(aim: Aim): Lens {
  const { from, to } = HANGS[aim], ahead = unit(minus(to, from)), right = unit(cross(ahead, [0, 1, 0]));
  return { from, ahead, right, up: cross(right, ahead), half: [0.5 / THROW, (0.5 / THROW) * SHAPE] };
}

export type Surface = "end" | "left" | "right" | "top" | "board";
const slope = (side: 1 | -1) => { const n = unit([side * (TOP - EAVE), X - RIDGE, 0]); return { n, d: dot(n, [side * X, EAVE, 0]) }; };
/** Each as the outward side of the room: a point is inside while n·p < d. */
export const PLANES: { name: Surface; n: P3; d: number }[] = [
  { name: "end", n: [0, 0, -1], d: -BACK }, { name: "left", ...slope(-1) }, { name: "right", ...slope(1) }, { name: "top", n: [0, 1, 0], d: TOP }, { name: "board", n: [0, -1, 0], d: 0 },
];

/** The first surface a ray of light meets, or null if it leaves through the open side. */
export function meets(from: P3, way: P3): { name: Surface; at: P3 } | null {
  let best = Infinity, name: Surface | null = null;
  for (const p of PLANES) {
    const along = dot(p.n, way), t = along > 1e-9 ? (p.d - dot(p.n, from)) / along : Infinity;
    if (t >= 0 && t < best) { best = t; name = p.name; }
  }
  const at: P3 = [from[0] + way[0] * best, from[1] + way[1] * best, from[2] + way[2] * best];
  return name && at[2] <= ROOM.front ? { name, at } : null;
}

/** The ray through a point of the picture, which runs from -1 to 1 each way. */
export const ray = ({ ahead, right, up, half }: Lens, u: number, v: number): P3 => unit([0, 1, 2].map((i) => ahead[i] + right[i] * u * half[0] + up[i] * v * half[1]) as unknown as P3);

/** Where a point falls in the picture, or null if it is behind the lens. */
export function seen({ from, ahead, right, up, half }: Lens, p: P3) {
  const d = minus(p, from), far = dot(d, ahead);
  return far <= 0 ? null : [dot(d, right) / far / half[0], dot(d, up) / far / half[1]] as const;
}

/** How much of each wall one projector lights, from 0 to 1. The slopes count beside the boards only, not off down the loft. */
export function coverage(aim: Aim) {
  const l = lens(aim), lit = (p: P3) => { const at = seen(l, p); return at && Math.abs(at[0]) <= 1 && Math.abs(at[1]) <= 1 ? 1 : 0; }, n = 80;
  const share = (points: P3[]) => points.reduce((sum, p) => sum + lit(p), 0) / points.length, edge = (y: number) => RIDGE + ((TOP - y) / (TOP - EAVE)) * (X - RIDGE);
  const end: P3[] = [], sides: Record<"left" | "right", P3[]> = { left: [], right: [] };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const y = ((i + 0.5) / n) * TOP, x = ((j + 0.5) / n) * 2 * X - X;
    if (Math.abs(x) < edge(y)) end.push([x, y, BACK]);
    const z = BACK + ((j + 0.5) / n) * -2 * BACK;
    sides.left.push([-edge(y), y, z]);
    sides.right.push([edge(y), y, z]);
  }
  const all = { end: share(end), left: share(sides.left), right: share(sides.right) }, area = { end: end.length * (2 * X), side: n * n * (-2 * BACK) * Math.hypot(TOP - EAVE, X - RIDGE) / (TOP - EAVE) };
  return { ...all, whole: (all.end * area.end + (all.left + all.right) * area.side) / (area.end + 2 * area.side) };
}
