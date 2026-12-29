import type { Drawing } from "./scenic-data.ts";

// Shapes the land round the mouth of each tunnel: a cutting in front, and a slope up from the top of the stone face behind.
// The drawings start their hills a little too early, which buries the openings.

/** Half the width of the opening, and of the flat ground in front of it. The face stands WALL above the track, with a wing WING long on each side. */
export const HALF = 28, WALL = 98, FLAT = 34, WING = 60;
/** The part taken out of the land for the opening, from in front of the face to behind it. */
export const HOLE = [-12, 20];

interface Mouth { x: number; y: number; c: number; s: number }
export const mouthsOf = (d: Pick<Drawing, "tunnels">): Mouth[] => d.tunnels.flatMap((t) => t.portals.map(({ x, y, heading }) => ({ x, y, c: Math.cos((heading * Math.PI) / 180), s: Math.sin((heading * Math.PI) / 180) })));
/** Where a point is from a mouth: how far into the hill, and how far to the side. */
export const from = (m: Mouth, x: number, y: number): [along: number, across: number] => [(x - m.x) * m.c + (y - m.y) * m.s, (y - m.y) * m.c - (x - m.x) * m.s];
/** The mouth that shapes the land at a point. Two side by side each have their own half. */
export function mouthAt(mouths: Mouth[], x: number, y: number) {
  let best: { mouth: Mouth; along: number; across: number } | undefined;
  for (const mouth of mouths) {
    const [along, across] = from(mouth, x, y);
    if (along > -170 && along < 110 && Math.abs(across) < 160 && (!best || Math.abs(across) < Math.abs(best.across))) best = { mouth, along, across };
  }
  return best;
}

/** The height that the land may have at a point near a mouth, lowest and highest, above the track's base. */
function limits(along: number, across: number): [low: number, high: number] {
  const side = Math.max(0, Math.abs(across) - FLAT), front = side * 1.7 + Math.max(0, -along - 75) * 1.7, back = WALL + 2 + Math.max(0, along - 22) * 1.5;
  if (along < 5) return [-Infinity, front];
  return [WALL + 1 - side * 1.3, Math.max(front, back)];
}

/** Track is the points along every line, in the drawing's millimetres. The land stays clear of it in front of the openings. */
export function openMouths(d: Drawing, base: number, track: (readonly number[])[]): Drawing {
  const mouths = mouthsOf(d), { step, cols, rows } = d.ground, z = [...d.ground.z], kinds = [...d.ground.kinds], ballast = d.ground.surfaces.indexOf("ballast");
  if (!mouths.length) return d;
  const cell = (x: number, y: number) => Math.min(rows - 1, Math.max(0, Math.round(y / step))) * cols + Math.min(cols - 1, Math.max(0, Math.round(x / step)));
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const n = j * cols + i, near = z[n] < 0 ? undefined : mouthAt(mouths, i * step, j * step);
    if (!near) continue;
    const { mouth, along, across } = near, [low, most] = limits(along, across);
    const high = along < 5 && along > -160 ? Math.min(most, 1.7 * Math.max(0, Math.min(...track.map(([x, y]) => Math.hypot(x - i * step, y - j * step))) - FLAT)) : most;
    z[n] = Math.max(Math.min(z[n], base + high), base + low);
    // No track bed on the hill above the opening.
    if (along >= 5 && kinds[n] === ballast) for (const off of [45, 60, 80]) {
      const o = Math.sign(across || 1) * off, kind = d.ground.kinds[cell(mouth.x + mouth.c * 60 - mouth.s * o, mouth.y + mouth.s * 60 + mouth.c * o)];
      if (kind !== ballast) { kinds[n] = kind; break; }
    }
  }
  const trees = d.trees.flatMap((t) => {
    const near = mouthAt(mouths, t.x, t.y), n = cell(t.x, t.y);
    if (!near || z[n] === d.ground.z[n]) return [t];
    return Math.abs(near.across) < FLAT + (near.along > -20 ? WING + 10 : 30) && near.along < 40 ? [] : [{ ...t, z: t.z + z[n] - d.ground.z[n] }];
  });
  return { ...d, trees, ground: { ...d.ground, z, kinds } };
}
