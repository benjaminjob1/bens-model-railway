import type { Item } from "./scenic-items";

export interface Water { kind: string; level?: number; width?: number; poly?: number[][]; path?: number[][] }
/** Heights in millimetres and kinds of surface on a grid. A height of -1 is the gap for the hatch. */
export interface Ground { step: number; cols: number; rows: number; surfaces: string[]; z: number[]; kinds: number[] }
/** A scenic plan. Millimetres: x across the loft, y away from the end wall and z above the boards. */
export interface Drawing {
  ground: Ground;
  tunnels: { lines: number[][][]; portals: { x: number; y: number; heading: number }[] }[];
  bridges: { style: string; deck: number[]; spans: number; width?: number; lines: number[][][] }[];
  water: Water[]; walls: { from: number[]; to: number[]; top: number; foot: number; thick: number }[];
  platforms: number[][]; roads: { width: number; path: number[][] }[]; items: Item[]; trees: { x: number; y: number; z: number; height: number; kind: string }[];
  locks?: { x: number; y: number; length: number; width: number; turn: number; low: number; high: number; gates: number[][] }[];
  aqueduct?: { path: number[][]; width: number; water: number; parapet: number; soffit: number; arches: { centre: number[]; span: number }[] };
  weir?: { x: number; y: number; width: number; high: number; low: number };
}

/** Repeated numbers are written once, as value x count. */
const unpack = (text: string) => text.split(" ").flatMap((t) => { const [v, n = "1"] = t.split("x"); return Array<number>(+n).fill(+v); });
/** Heights are written as the change from the one before, row by row. */
export function readGround({ heights, surface, ...rest }: Omit<Ground, "z" | "kinds"> & { heights: string; surface: string }): Ground {
  const z = unpack(heights);
  for (let i = 0; i < z.length; i++) if (i % rest.cols) z[i] += z[i - 1];
  return { ...rest, z, kinds: unpack(surface) };
}
