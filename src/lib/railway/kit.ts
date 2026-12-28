import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Pt } from "./network";

export interface Place { x?: number; y?: number; z?: number; turn?: number; tilt?: number; roll?: number; scale?: number | [number, number, number] }

export const matrixOf = (p: Place) => new THREE.Matrix4().compose(
  new THREE.Vector3(p.x ?? 0, p.y ?? 0, p.z ?? 0),
  new THREE.Quaternion().setFromEuler(new THREE.Euler(p.tilt ?? 0, p.turn ?? 0, p.roll ?? 0, "YXZ")),
  typeof p.scale === "object" ? new THREE.Vector3(...p.scale) : new THREE.Vector3(1, 1, 1).multiplyScalar(p.scale ?? 1),
);

/** Collects small coloured shapes and turns them into one mesh, so a whole village costs one draw call. */
export class Kit {
  protected readonly parts: THREE.BufferGeometry[] = [];
  protected frame = new THREE.Matrix4();

  /** Later shapes are placed relative to this position. Several places nest, outermost first. */
  at(...places: Place[]) { this.frame = places.reduce((m, p) => m.multiply(matrixOf(p)), new THREE.Matrix4()); return this; }

  /** Draws something in a place inside the present one, then goes back. */
  within(place: Place, draw: () => void) { const { frame } = this; this.frame = frame.clone().multiply(matrixOf(place)); draw(); this.frame = frame; }

  add(source: THREE.BufferGeometry, colour: number, place: Place = {}) {
    const g = source.index ? source.toNonIndexed() : source.clone();
    for (const name of Object.keys(g.attributes)) if (name !== "position") g.deleteAttribute(name);
    g.applyMatrix4(matrixOf(place)).applyMatrix4(this.frame);
    g.computeVertexNormals();
    const c = new THREE.Color(colour), n = g.attributes.position.count, data = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) data.set([c.r, c.g, c.b], i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(data, 3));
    this.parts.push(g);
    source.dispose();
    return this;
  }
  /** A box standing on y. */
  box(w: number, h: number, d: number, colour: number, p: Place = {}) {
    return this.add(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), colour, p);
  }
  tube(top: number, bottom: number, h: number, colour: number, p: Place = {}, sides = 14) {
    return this.add(new THREE.CylinderGeometry(top, bottom, h, sides).translate(0, h / 2, 0), colour, p);
  }
  /** A cylinder lying along x, centred on its place. */
  lie(r: number, l: number, colour: number, p: Place = {}, sides = 18) {
    return this.add(new THREE.CylinderGeometry(r, r, l, sides).rotateZ(Math.PI / 2), colour, p);
  }
  /** A pitched roof with its ridge along x. */
  roof(w: number, h: number, d: number, colour: number, p: Place = {}) {
    const s = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, h)]);
    return this.add(new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(Math.PI / 2), colour, p);
  }
  mesh(material: THREE.Material, shadow = true) {
    const mesh = new THREE.Mesh(mergeGeometries(this.parts), material);
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    this.parts.forEach((g) => g.dispose());
    return mesh;
  }
}

/** Sweeps a cross-section (offset, height) along a plan line. */
export function sweep(points: Pt[], section: [number, number][], y: number) {
  const pos: number[] = [], index: number[] = [], m = section.length;
  points.forEach((p, i) => {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
    for (const [o, h] of section) pos.push(p[0] + nx * o, y + h, p[1] + nz * o);
    if (i) for (let k = 0; k < m - 1; k++) {
      const q = (i - 1) * m + k, r = i * m + k;
      index.push(q, q + 1, r, r, q + 1, r + 1);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Coursed granite, drawn once on a canvas. */
export function graniteTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#8b867b";
  g.fillRect(0, 0, 256, 256);
  let seed = 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let row = 0; row < 8; row++) {
    for (let x = -(r() * 30); x < 256;) {
      const w = 34 + r() * 34, v = 150 + r() * 42;
      g.fillStyle = `rgb(${v + 6},${v + 1},${v - 9})`;
      g.fillRect(x + 1.5, row * 32 + 1.5, w - 3, 29);
      x += w;
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / 9, 1 / 9);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
