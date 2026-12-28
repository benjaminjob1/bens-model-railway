import * as THREE from "three";
import { wall } from "./cab";
import { sweep, type Kit } from "./kit";
import { random } from "./landscape";
import type { Pt } from "./network";
import { FineKit, type Skin } from "./skins";

// Buildings, trees and track for the realistic mode. Buildings are in millimetres, the rest in centimetres.

const SIDES = [-1, 1], WHITE = 0xe9e6dc, IRON = 0x24282a, SLATE = 0x59636b, SAND = 0xbcb09a;
type Rect = [x: number, y: number, w: number, h: number];

export interface House { length: number; depth: number; height: number; wall: number; skin: Skin; paint: number; seed: number }

/** A building with real openings in its walls, a slated roof, gutters and chimneys. Stands on y = 0, front towards +z. */
export function house(kit: Kit, glass: Kit, { length: l, depth: d, height, wall: colour, skin, paint, seed }: House) {
  const k = kit as FineKit, eaves = height * 0.62, rise = height - eaves, floors = Math.max(1, Math.round(eaves / 34)), storey = eaves / floors, bays = Math.max(2, Math.round(l / 42)), rand = random(seed), pitch = l / bays, door = Math.floor(bays / 2);
  const thick = 2.4, w = Math.min(13, pitch * 0.42), h = Math.min(17, storey * 0.52), trim = skin === "brick" ? SAND : 0x9c968a;
  for (const s of SIDES) {
    const holes: Rect[] = [], doors: Rect[] = [];
    for (let f = 0; f < floors; f++) for (let b = 0; b < bays; b++) {
      const x = -l / 2 + pitch * (b + 0.5);
      if (!f && s > 0 && b === door) doors.push([x, 13.6, 12, 27]); else holes.push([x, storey * f + storey * 0.56, w, h]);
    }
    k.as(skin).add(wall([0, eaves / 2, l, eaves], [...holes, ...doors], thick), colour, { z: s * (d / 2 - thick / 2) - thick / 2 });
    for (const [x, y, ww, hh] of holes) {
      const z = s * (d / 2 - 1.5), face = s * (d / 2 + 0.5);
      k.as("paint").add(wall([x, y, ww, hh], [[x, y, ww - 1.8, hh - 1.8]], 0.9), WHITE, { z: z - 0.45 }).box(ww, 0.8, 1.1, WHITE, { x, y: y - 0.4, z }).box(0.6, hh, 0.9, WHITE, { x, y: y - hh / 2, z });
      k.as("stone").box(ww + 4, 1.6, 3, trim, { x, y: y - hh / 2 - 1.6, z: face }).box(ww + 4, 3, 1.4, trim, { x, y: y + hh / 2, z: s * (d / 2) });
      glass.box(ww - 1, hh - 1, 0.3, 0xffffff, { x, y: y - hh / 2 + 0.5, z: z - s * 0.5 });
      if (rand() > 0.35) for (const e of SIDES) k.as("cloth").box(ww * 0.24, hh, 0.4, [0xd9cfb8, 0xb9756a, 0x8fa3a8][Math.floor(rand() * 3)], { x: x + e * ww * 0.34, y: y - hh / 2, z: z - s * 1.6 });
    }
    for (const [x, , ww, hh] of doors) {
      const z = s * (d / 2 - 1);
      k.as("paint").box(ww, hh, 1, paint, { x, z }).box(ww + 2.4, 1.4, 1.8, WHITE, { x, y: hh, z: z + 0.7 });
      for (const [px, py, pw, ph] of [[-2.7, 3, 4, 9], [2.7, 3, 4, 9], [-2.7, 14, 4, 9], [2.7, 14, 4, 9]]) k.add(wall([0, 0, pw, ph], [[0, 0, pw - 1, ph - 1]], 0.4), paint, { x: x + px, y: py + ph / 2, z: z + s * 0.5 });
      k.as("brass").add(new THREE.SphereGeometry(0.6, 10, 8), 0xc99a3b, { x: x + 4.6, y: 12.6, z: z + s * 0.9 }).as("stone").box(ww + 6, 1.6, 6, trim, { x, z: s * (d / 2 + 2) });
    }
    // Eaves: a gutter on brackets, with a pipe down to the ground.
    k.as("paint").lie(1, l + 6, IRON, { y: eaves - 0.8, z: s * (d / 2 + 4) }, 8).tube(0.8, 0.8, eaves - 2, IRON, { x: l / 2 - 3, z: s * (d / 2 + 1) }, 8);
    const slope = Math.atan2(rise, d / 2 + 3), run = Math.hypot(rise, d / 2 + 3) + 1.6;
    k.as("slate").box(l + 7, 1.5, run, SLATE, { y: eaves + rise / 2 - 0.4, z: (s * (d / 2 + 3)) / 2, tilt: s * slope });
    // Gable ends, with a painted board under the slates.
    const gable = new THREE.Shape([[-d / 2, 0], [d / 2, 0], [d / 2, eaves], [0, height - 0.4], [-d / 2, eaves]].map(([x, y]) => new THREE.Vector2(x, y)));
    if (floors > 1 || eaves > 40) { const p = new THREE.Path(), y = eaves * 0.98; p.moveTo(-4.5, y - 8).lineTo(4.5, y - 8).lineTo(4.5, y + 5).lineTo(-4.5, y + 5).closePath(); gable.holes.push(p); glass.box(0.3, 13, 9, 0xffffff, { x: s * (l / 2 - 1.6), y: y - 8 }); k.as("paint").box(0.9, 13, 0.6, WHITE, { x: s * (l / 2 - 1.2), y: y - 8 }).box(0.9, 0.7, 9, WHITE, { x: s * (l / 2 - 1.2), y: y - 1.6 }).as("stone").box(3, 1.6, 12, trim, { x: s * (l / 2 + 0.4), y: y - 9.6 }); }
    k.as(skin).add(new THREE.ExtrudeGeometry(gable, { depth: thick, bevelEnabled: false }), colour, { x: s * (l / 2 - thick / 2) - thick / 2, turn: Math.PI / 2 });
    for (const e of SIDES) k.as("paint").box(1, 3, run, WHITE, { x: s * (l / 2 + 3.2), y: eaves + rise / 2 - 2.8, z: (e * (d / 2 + 3)) / 2, tilt: e * slope });
    // Chimney at each end.
    const x = s * (l / 2 - 9);
    k.as("brick").box(9, 19, 8, 0x8f5038, { x, y: height - 9 }).box(10.6, 2, 9.6, 0x8f5038, { x, y: height + 9 }).as("metal").box(11, 1.2, 11, 0x6f7678, { x, y: height - 4.4 });
    for (const z of [-2.2, 2.2]) k.as("paint").turned([[1.4, 0], [1.6, 1], [1.2, 4.6], [1.6, 5.4], [1.1, 5.4]], 0xa8603f, { x, y: height + 11, z }, 14);
  }
  // Dark rooms behind the glass, and ridge tiles.
  k.as("paint").box(l - 12, eaves - 1, d - 12, 0x1c1915, {});
  for (let x = -l / 2 - 1; x < l / 2 + 1; x += 6) k.as("brick").lie(1.7, 5.7, 0x7a4a3a, { x: x + 3, y: height + 0.5 }, 8);
  k.as();
}

/** A platform with a brick face, stone edging and a white line. The box is in plan millimetres. */
export function platform(kit: Kit, [x0, y0, x1, y1]: readonly [number, number, number, number]) {
  const k = kit as FineKit, w = x1 - x0, d = y1 - y0, x = (x0 + x1) / 2, z = -(y0 + y1) / 2, flat = w > d, long = flat ? w : d, place = (along: number, across: number, y: number) => (flat ? { x: x + along, y, z: z + across } : { x: x + across, y, z: z + along, turn: Math.PI / 2 }), broad = flat ? d : w;
  k.as("brick").box(w - 3, 15, d - 3, 0x94553c, { x, z }).as("concrete").box(w - 14, 1.6, d - 14, 0x8c8a84, { x, y: 15.3, z });
  for (const s of SIDES) {
    k.as("concrete").box(long, 2.2, 8, 0xbdb8ab, { ...place(0, s * (broad / 2 - 4), 14.9) }).as("paint").box(long - 4, 0.25, 1.6, WHITE, { ...place(0, s * (broad / 2 - 10), 17) });
    k.as("concrete").box(8, 2.2, broad - 14, 0xbdb8ab, { ...place(s * (long / 2 - 4), 0, 14.9) });
  }
  for (let a = -long / 2 + 55; a < long / 2 - 40; a += 105) {
    const at = (dx: number, dz: number, y: number) => place(a + dx, dz, y);
    for (const [y, dz] of [[5.6, -1.6], [5.6, 0], [5.6, 1.6], [8.4, 2.9], [10.6, 3.3]]) k.as("wood").box(24, 0.7, 1.3, 0x7b4a2a, at(0, dz, 17 + y - 0.7));
    for (const e of [-9, 9]) k.as("metal").box(1, 5.4, 4.6, 0x24483a, at(e, 0.4, 16.8)).box(1, 11, 0.8, 0x24483a, at(e, 3.4, 16.8));
  }
  k.as();
}

/** Someone about 2.3 cm tall, in a coat and perhaps a hat. */
export function person(kit: Kit, x: number, y: number, z: number, coat: number, rand: () => number) {
  const k = kit as FineKit, turn = rand() * 6.28, place = (dx: number, dy: number, dz: number) => ({ x: x + Math.cos(turn) * dx + Math.sin(turn) * dz, y: y + dy, z: z - Math.sin(turn) * dx + Math.cos(turn) * dz, turn }), skin = [0xe3b596, 0xc99474, 0x8a5a40][Math.floor(rand() * 3)], legs = [0x2b2d33, 0x4a4038, 0x31405a][Math.floor(rand() * 3)], hair = [0x2a1d14, 0x6b4a2c, 0x9a9690][Math.floor(rand() * 3)];
  for (const s of SIDES) k.as("cloth").tube(0.1, 0.085, 1, legs, place(s * 0.11, 0.05, 0), 6).as("paint").box(0.13, 0.09, 0.28, 0x1b1a19, place(s * 0.11, 0, 0.05)).as("cloth").tube(0.075, 0.06, 0.72, coat, { ...place(s * 0.27, 0.98, 0.03), roll: s * 0.08 }, 6).as("paint").add(new THREE.SphereGeometry(0.065, 7, 5), skin, place(s * 0.29, 0.95, 0.04));
  k.as("cloth").turned([[0, 0.82], [0.24, 0.82], [0.21, 1.2], [0.25, 1.55], [0.19, 1.7], [0.08, 1.76], [0, 1.76]], coat, { ...place(0, 0, 0), scale: [1, 1, 0.68] }, 12);
  k.as("paint").tube(0.06, 0.07, 0.12, skin, place(0, 1.72, 0), 6).add(new THREE.SphereGeometry(0.145, 12, 9), skin, { ...place(0, 1.97, 0), scale: [0.88, 1.1, 1] });
  if (rand() > 0.5) k.as("cloth").tube(0.24, 0.24, 0.025, 0x3a332c, place(0, 2.03, 0), 10).tube(0.13, 0.15, 0.13, 0x3a332c, place(0, 2.04, 0), 10); else k.as("cloth").add(new THREE.SphereGeometry(0.155, 12, 6, 0, 6.3, 0, 1.6), hair, { ...place(0, 1.99, -0.02) });
  if (rand() > 0.6) k.as("planks").box(0.42, 0.3, 0.14, 0x6b4128, place(0.42, 0, 0));
  k.as();
}

/** Rails with a proper section, each sleeper with its chairs, and loose ballast. */
export function track(lines: Pt[][], railY: number, group: THREE.Group, paint: THREE.Material) {
  const bed = new FineKit().as("ballast"), rails = new FineKit(), rand = random(3), spots: THREE.Matrix4[] = [], tints: THREE.Color[] = [], stones: THREE.Matrix4[] = [], greys: THREE.Color[] = [], up = new THREE.Vector3(0, 1, 0);
  lines.forEach((points, n) => {
    const y = railY - 0.36 + n * 0.008;
    bed.add(sweep(points, [[-2.75, -0.62], [-2.3, -0.32], [-1.8, -0.07], [-0.9, -0.03], [0, -0.05], [0.9, -0.03], [1.8, -0.07], [2.3, -0.32], [2.75, -0.62]], y), 0x8b8375);
    for (const o of [-0.86, 0.86]) {
      rails.as("paint").add(sweep(points, [[o - 0.11, -0.22], [o - 0.11, -0.19], [o - 0.02, -0.15], [o - 0.02, -0.07], [o - 0.05, -0.05], [o - 0.05, 0]], railY), 0x6a4836).add(sweep(points, [[o + 0.05, 0], [o + 0.05, -0.05], [o + 0.02, -0.07], [o + 0.02, -0.15], [o + 0.11, -0.19], [o + 0.11, -0.22]], railY), 0x6a4836);
      rails.as("metal").add(sweep(points, [[o - 0.052, -0.008], [o - 0.035, 0.004], [o + 0.035, 0.004], [o + 0.052, -0.008]], railY), 0xd4d7d8);
    }
    let gone = 0;
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1], [bx, bz] = points[i], turn = Math.atan2(-(bz - az), bx - ax);
      gone += Math.hypot(bx - ax, bz - az);
      for (let s = 0; s < 2; s++) {
        const o = (rand() < 0.5 ? -1 : 1) * (1.2 + rand() * 1.5), size = 0.05 + rand() * 0.05;
        stones.push(new THREE.Matrix4().compose(new THREE.Vector3(bx + Math.sin(turn) * o, railY - 0.42 - Math.max(0, Math.abs(o) - 1.8) * 0.55, bz + Math.cos(turn) * o), new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * 6, rand() * 6, 0)), new THREE.Vector3(size, size * 0.8, size * 1.2)));
        greys.push(new THREE.Color(0x8b8375).multiplyScalar(0.6 + rand() * 0.7));
      }
      if (gone < 0.98) continue;
      gone = 0;
      spots.push(new THREE.Matrix4().compose(new THREE.Vector3(bx, railY - 0.42, bz), new THREE.Quaternion().setFromAxisAngle(up, turn + (rand() - 0.5) * 0.03), new THREE.Vector3(1, 1, 1)));
      tints.push(new THREE.Color(0xffffff).multiplyScalar(0.75 + rand() * 0.5));
    }
  });
  const one = new FineKit(1, 1).as("wood").box(0.36, 0.2, 3.2, 0x54473b);
  for (const o of [-0.86, 0.86]) { one.as("metal").box(0.26, 0.05, 0.46, 0x4b3a30, { y: 0.19, z: o }); for (const s of SIDES) one.box(0.16, 0.12, 0.08, 0x4b3a30, { y: 0.2, z: o + s * 0.12 }); }
  const many = (shape: THREE.Mesh, at: THREE.Matrix4[], colours: THREE.Color[]) => {
    const mesh = new THREE.InstancedMesh(shape.geometry, paint, at.length);
    at.forEach((m, i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, colours[i]); });
    mesh.receiveShadow = true;
    return mesh;
  };
  const steel = rails.mesh(paint), stone = many(new FineKit().as("render").add(new THREE.OctahedronGeometry(1, 0), 0xffffff).mesh(paint), stones, greys);
  group.add(bed.mesh(paint), steel, many(one.mesh(paint), spots, tints), stone);
}

/** A spray of leaves on a clear background. */
function sprayTexture(needles: boolean) {
  const c = document.createElement("canvas"), g = c.getContext("2d")!, rand = random(needles ? 5 : 11), size = 256;
  c.width = c.height = size;
  const leaf = (x: number, y: number, a: number, l: number) => {
    const shade = 165 + rand() * 90;
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.fillStyle = `rgb(${shade * (0.9 + rand() * 0.12)},${shade},${shade * 0.82})`;
    g.beginPath();
    if (needles) g.rect(0, -1.6, l, 3.2); else { g.moveTo(0, 0); g.quadraticCurveTo(l * 0.45, -l * 0.42, l, 0); g.quadraticCurveTo(l * 0.45, l * 0.42, 0, 0); }
    g.fill();
    g.restore();
  };
  for (let i = 0; i < (needles ? 9 : 13); i++) {
    // Twigs fan out from the bottom, with leaves down both sides.
    const a = -Math.PI / 2 + (i / (needles ? 8 : 12) - 0.5) * 2.5, long = size * (0.45 + rand() * 0.4);
    g.strokeStyle = "rgb(150,130,100)";
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(size / 2, size * 0.94);
    g.lineTo(size / 2 + Math.cos(a) * long, size * 0.94 + Math.sin(a) * long);
    g.stroke();
    for (let t = 0.15; t < 1; t += needles ? 0.035 : 0.085) for (const s of SIDES) leaf(size / 2 + Math.cos(a) * long * t, size * 0.94 + Math.sin(a) * long * t, a + s * (0.7 + rand() * 0.4), needles ? 20 : 24 + rand() * 14);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Grows a tree. `full` from 0 to 1 sets how many leaves it carries. */
function grow(fir: boolean, full: number) {
  const wood = new FineKit().as("wood"), rand = random(fir ? 8 : 19), pos: number[] = [], normal: number[] = [], uv: number[] = [], tone: number[] = [], bark = fir ? 0x5b4030 : 0x6b5c4a;
  const up = new THREE.Vector3(0, 1, 0), heart = new THREE.Vector3(0, fir ? 4 : 4.6, 0), top = fir ? 10 : 7.6;
  const limb = (from: THREE.Vector3, to: THREE.Vector3, a: number, b: number) => {
    const way = to.clone().sub(from), g = new THREE.CylinderGeometry(b, a, way.length(), a > 0.12 ? 9 : 5).translate(0, way.length() / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, way.clone().normalize()));
    wood.add(g, bark, { x: from.x, y: from.y, z: from.z });
  };
  const spray = (at: THREE.Vector3, way: THREE.Vector3, size: number) => {
    const side = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).cross(way).normalize().multiplyScalar(size / 2), on = way.clone().normalize().multiplyScalar(size), out = at.clone().addScaledVector(on, 0.5).sub(heart);
    out.y *= fir ? 0.2 : 0.9;
    const depth = Math.min(1, out.length() / (fir ? 2 : 2.7)), n = out.normalize().add(new THREE.Vector3(0, 0.35, 0)).normalize(), lit = (0.42 + depth * 0.5 + (at.y / top) * 0.16) * (0.85 + rand() * 0.3);
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      const p = at.clone().addScaledVector(side, u * 2 - 1).addScaledVector(on, v - 0.08);
      pos.push(p.x, p.y, p.z); normal.push(n.x, n.y, n.z); uv.push(u, v); tone.push(lit, lit, lit);
    }
  };
  const way = (tilt: number, turn: number) => new THREE.Vector3(Math.sin(tilt) * Math.cos(turn), Math.cos(tilt), Math.sin(tilt) * Math.sin(turn));
  if (fir) {
    limb(new THREE.Vector3(), new THREE.Vector3(0, 9.6, 0), 0.24, 0.03);
    for (let y = 1.3; y < 9.7; y += 0.52) {
      const reach = 2.35 * Math.pow(1 - y / 10.4, 0.85), n = Math.round((6 + reach * 3) * (0.6 + full * 0.4));
      for (let i = 0; i < n; i++) {
        const turn = (i / n) * 6.28 + y * 2 + rand() * 0.4, out = way(1.62 + rand() * 0.2 - (y / 10) * 0.6, turn), at = new THREE.Vector3(0, y, 0);
        if (i % 2 === 0) limb(at, at.clone().addScaledVector(out, reach * 0.8), 0.035, 0.01);
        spray(at.clone().addScaledVector(out, reach * 0.1), out, reach * 0.75);
        spray(at.clone().addScaledVector(out, reach * 0.5), out, reach * 0.6);
      }
    }
    spray(new THREE.Vector3(0, 9.1, 0), up, 1);
  } else {
    const branch = (from: THREE.Vector3, tilt: number, turn: number, length: number, width: number, level: number) => {
      const out = way(tilt, turn), to = from.clone().addScaledVector(out, length);
      if (level || full > 0.7) limb(from, to, width, width * 0.62);
      if (level) for (let i = 0; i < (level === 1 ? 4 : 5); i++) branch(from.clone().lerp(to, 0.5 + rand() * 0.5), Math.min(1.75, tilt * 0.6 + 0.35 + rand() * 0.75), turn + (i / 5) * 6.28 + rand(), length * (0.62 + rand() * 0.25), width * 0.5, level - 1);
      if (level < 2) for (let i = 0; i < Math.round((level ? 2 : 7) * full); i++) spray(from.clone().lerp(to, 0.35 + rand() * 0.65), way(rand() * 1.9, rand() * 6.28).add(out).normalize(), 1.15 + rand() * 0.55);
    };
    limb(new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0.1, 2.4, 0), 0.42, 0.3);
    for (let i = 0; i < 6; i++) branch(new THREE.Vector3(0.08, 1.9 + i * 0.13, 0), i ? 0.5 + rand() * 0.6 : 0.08, i * 1.25 + rand() * 0.5, 1.75 + rand() * 0.4, 0.2, 2);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, data, width] of [["position", pos, 3], ["normal", normal, 3], ["uv", uv, 2], ["color", tone, 3]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(data, width));
  g.computeBoundingBox();
  // Branches are grown freely, then the whole is brought to the size of the simple tree it replaces.
  const fit = top / g.boundingBox!.max.y;
  const trunk = wood.mesh(new THREE.MeshBasicMaterial()).geometry;
  return { wood: trunk.scale(fit, fit, fit), leaves: g.scale(fit, fit, fit) };
}

export type Plant = "tree" | "fir" | "wood" | "bush";

/** Plants many of one kind: a trunk mesh and a leaf mesh that share their places. */
export class Nursery {
  private readonly sprays = [false, true].map(sprayTexture);
  private readonly foliage = this.sprays.map((map) => {
    // Edges are smoothed by the screen's own anti-aliasing, so that leaves do not crawl or sparkle.
    const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.32, alphaToCoverage: true, vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
    m.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;"); };
    return m;
  });
  constructor(private readonly bark: THREE.Material) {}

  plant(kind: Plant, places: THREE.Matrix4[], tints: THREE.Color[]) {
    const group = new THREE.Group();
    if (!places.length) return group;
    const shape = kind === "bush" ? this.bush() : grow(kind === "fir", kind === "wood" ? 0.45 : 1);
    for (const [geometry, material] of [[shape.wood, this.bark], [shape.leaves, this.foliage[kind === "fir" ? 1 : 0]]] as const) {
      if (!geometry) continue;
      const mesh = new THREE.InstancedMesh(geometry, material, places.length);
      places.forEach((m, i) => { mesh.setMatrixAt(i, m); if (geometry === shape.leaves) mesh.setColorAt(i, tints[i]); });
      mesh.receiveShadow = true;
      // The leaves throw nearly all of the shade.
      mesh.castShadow = geometry === shape.leaves;
      group.add(mesh);
    }
    return group;
  }
  private bush() {
    const rand = random(29), pos: number[] = [], normal: number[] = [], uv: number[] = [], tone: number[] = [];
    for (let i = 0; i < 26; i++) {
      const a = rand() * 6.28, r = Math.sqrt(rand()) * 0.75, h = 0.25 + rand() * 0.6 * (1 - r), c = [Math.cos(a) * r, h, Math.sin(a) * r], t = rand() * 3.14, s = 0.55, lit = 0.55 + h * 0.6;
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
        pos.push(c[0] + Math.cos(t) * (u - 0.5) * s * 1.6, c[1] + (v - 0.45) * s * 1.5, c[2] + Math.sin(t) * (u - 0.5) * s * 1.6); normal.push(c[0], 0.8, c[2]); uv.push(u, v); tone.push(lit, lit, lit);
      }
    }
    const g = new THREE.BufferGeometry();
    for (const [name, data, width] of [["position", pos, 3], ["normal", normal, 3], ["uv", uv, 2], ["color", tone, 3]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(data, width));
    return { wood: null, leaves: g };
  }
  dispose() { for (const t of [...this.sprays, ...this.foliage]) t.dispose(); }
}
