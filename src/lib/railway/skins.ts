import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Kit, matrixOf, type Place } from "./kit";
import { random } from "./landscape";

// Surfaces for the realistic mode. Each is a tile drawn once, with its own relief, and shrinks smoothly with
// distance, so that nothing sparkles. One material holds them all, and every shape says which one it wears.

const SIZE = 512;

/** Tile size in centimetres, roughness, metalness, and how deep the relief looks. */
const SKINS = {
  paint: [6, 0.42, 0, 0.12], metal: [5, 0.38, 0.75, 0.25], brick: [2.3, 0.9, 0, 0.9], slate: [2.8, 0.62, 0, 0.9], stone: [4.4, 0.9, 0, 0.9], render: [5, 0.92, 0, 0.6], wood: [7, 0.72, 0, 0.35],
  planks: [2.2, 0.8, 0, 0.8], grass: [5, 0.95, 0, 1.1], ballast: [4.2, 0.92, 0, 1.3], concrete: [4, 0.93, 0, 0.35], cloth: [0.5, 0.95, 0, 0.5], water: [26, 0.07, 0, 0.35], brass: [5, 0.24, 1, 0.1],
  velvet: [0.6, 0.96, 0, 0.3], linen: [0.16, 0.95, 0, 0.35], china: [3, 0.12, 0, 0], leather: [0.9, 0.55, 0, 0.5],
} satisfies Record<string, [number, number, number, number]>;
export type Skin = keyof typeof SKINS;
const NAMES = Object.keys(SKINS) as Skin[];

/** Smooth noise from 0 to 1 that joins up with itself at the edges. */
function noise(cellsX: number, cellsY: number, seed: number) {
  const rand = random(seed), grid = Float32Array.from({ length: cellsX * cellsY }, rand), out = new Float32Array(SIZE * SIZE), ease = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < SIZE; y++) {
    const v = (y / SIZE) * cellsY, j = Math.floor(v), fy = ease(v - j), row = j * cellsX, next = ((j + 1) % cellsY) * cellsX;
    for (let x = 0; x < SIZE; x++) {
      const u = (x / SIZE) * cellsX, i = Math.floor(u), fx = ease(u - i), k = (i + 1) % cellsX;
      const a = grid[row + i] + (grid[row + k] - grid[row + i]) * fx, b = grid[next + i] + (grid[next + k] - grid[next + i]) * fx;
      out[y * SIZE + x] = a + (b - a) * fy;
    }
  }
  return out;
}
function layered(x: number, y: number, seed: number, octaves = 4) {
  const out = new Float32Array(SIZE * SIZE);
  let share = 0.5, total = 0;
  for (let o = 0; o < octaves; o++, share /= 2) {
    const n = noise(Math.min(SIZE / 2, x << o), Math.min(SIZE / 2, y << o), seed + o);
    for (let i = 0; i < out.length; i++) out[i] += n[i] * share;
    total += share;
  }
  return out.map((v) => v / total);
}

interface Tile { height: Float32Array; /** Brightness, 1 for no change. */ tone: Float32Array; /** Warmth, 0 for no change. */ warm?: Float32Array; rough?: Float32Array }
const each = (f: (x: number, y: number, i: number) => number) => { const out = new Float32Array(SIZE * SIZE); for (let y = 0, i = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++, i++) out[i] = f(x, y, i); return out; };
const hash = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Blocks laid in courses with a joint between them. */
function courses(across: number, down: number, joint: number, vary: number, uneven: number, pointing: number): Tile {
  const fine = layered(48, 48, 5), broad = layered(6, 6, 9, 3), height = new Float32Array(SIZE * SIZE), tone = height.slice(), warm = height.slice(), h = SIZE / down;
  for (let y = 0; y < SIZE; y++) {
    const row = Math.floor(y / h), inY = y - row * h, edges = Array.from({ length: across + 1 }, (_, i) => ((i + (row % 2) / 2 + (hash(i % across, row) - 0.5) * uneven) / across) * SIZE);
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x, p = x < edges[0] ? x + SIZE : x;
      let b = 0;
      while (b < across - 1 && p >= edges[b + 1]) b++;
      const inX = p - edges[b], end = (b === across - 1 ? edges[0] + SIZE : edges[b + 1]) - p, gap = Math.min(inX, end, inY, h - inY), solid = step(joint * 0.4, joint * 1.4, gap + (fine[i] - 0.5) * joint), own = hash(b * 3.1, row * 7.7);
      height[i] = solid * (0.75 + own * 0.12) + fine[i] * 0.14;
      tone[i] = (solid * (1 + (own - 0.5) * vary) + (1 - solid) * pointing) * (0.86 + fine[i] * 0.18 + broad[i] * 0.1);
      warm[i] = solid * (hash(row, b * 5.3) - 0.5) * vary * 0.35;
    }
  }
  return { height, tone, warm };
}

/** Loose stones, each its own colour. */
function stones(cells: number): Tile {
  const height = new Float32Array(SIZE * SIZE), tone = height.slice(), warm = height.slice(), w = SIZE / cells, fine = layered(64, 64, 3, 3);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const cx = Math.floor(x / w), cy = Math.floor(y / w), i = y * SIZE + x;
    let first = 9, second = 9, id = 0;
    for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) {
      const gx = (cx + dx + cells) % cells, gy = (cy + dy + cells) % cells, d = Math.hypot(cx + dx + 0.15 + hash(gx, gy) * 0.7 - x / w, cy + dy + 0.15 + hash(gy + 50, gx) * 0.7 - y / w);
      if (d < first) { second = first; first = d; id = gx * 91 + gy; } else if (d < second) second = d;
    }
    const top = step(0, 0.5, second - first), own = hash(id, 4);
    height[i] = top * (0.6 + own * 0.4) + fine[i] * 0.1;
    tone[i] = (0.55 + top * 0.45) * (0.82 + own * 0.36) * (0.88 + fine[i] * 0.24);
    warm[i] = (hash(id, 9) - 0.45) * 0.28;
  }
  return { height, tone, warm };
}

/** Thousands of blades, each drawn over the last. */
function turf(): Tile {
  const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true })!, rand = random(17);
  c.width = c.height = SIZE;
  g.fillStyle = "rgb(70,60,0)";
  g.fillRect(0, 0, SIZE, SIZE);
  g.lineCap = "round";
  for (let i = 0; i < 15000; i++) {
    const x = rand() * SIZE, y = rand() * SIZE, a = rand() * 6.3, l = 6 + rand() * 12, lit = 70 + (i / 15000) * 80 + rand() * 60, warm = rand() * 255;
    g.strokeStyle = `rgb(${lit},${warm},0)`;
    g.lineWidth = 1.2 + rand() * 1.4;
    for (const ox of x < 20 ? [0, SIZE] : x > SIZE - 20 ? [0, -SIZE] : [0]) for (const oy of y < 20 ? [0, SIZE] : y > SIZE - 20 ? [0, -SIZE] : [0]) {
      g.beginPath();
      g.moveTo(x + ox, y + oy);
      g.quadraticCurveTo(x + ox + Math.cos(a) * l * 0.6, y + oy + Math.sin(a) * l * 0.6, x + ox + Math.cos(a + 0.5) * l, y + oy + Math.sin(a + 0.5) * l);
      g.stroke();
    }
  }
  const data = g.getImageData(0, 0, SIZE, SIZE).data, broad = layered(5, 5, 21, 3);
  return { height: each((_x, _y, i) => data[i * 4] / 255), tone: each((_x, _y, i) => 0.12 + (data[i * 4] / 255) * 1.65 + (broad[i] - 0.5) * 0.4), warm: each((_x, _y, i) => (data[i * 4 + 1] / 255 - 0.5) * 0.16 + (broad[i] - 0.5) * 0.25) };
}

function timber(boards: number): Tile {
  const grain = layered(3, 96, 31, 3), wave = layered(3, 5, 37, 3), pores = noise(20, 256, 41);
  const line = (y: number) => (boards ? Math.floor((y / SIZE) * boards) : 0);
  const ring = each((x, y, i) => 0.5 + 0.5 * Math.sin((y / SIZE) * Math.PI * 2 * 9 + wave[i] * 22 + line(y) * 2.1));
  const gap = each((_x, y) => { const h = SIZE / (boards || 1), p = y % h; return boards ? step(1, 5, Math.min(p, h - p)) : 1; });
  return {
    height: each((_x, _y, i) => gap[i] * (0.8 + ring[i] * 0.06 + grain[i] * 0.14 - (pores[i] > 0.82 ? 0.08 : 0))),
    tone: each((_x, y, i) => (0.25 + gap[i] * 0.75) * (0.84 + ring[i] * 0.09 + grain[i] * 0.18 - (pores[i] > 0.82 ? 0.08 : 0)) * (boards ? 0.88 + hash(line(y), 3) * 0.24 : 1)),
    warm: each((_x, _y, i) => (ring[i] - 0.5) * -0.08),
  };
}

function tile(name: Skin): Tile {
  const flat = (n: Float32Array, depth: number, amount: number): Tile => ({ height: n.map((v) => v * depth), tone: n.map((v) => 1 + (v - 0.5) * amount), rough: n.map((v) => 1 + (v - 0.5) * 0.7) });
  if (name === "brick") return courses(8, 26, 2.2, 0.5, 0, 1.25);
  if (name === "stone") return courses(6, 10, 2.4, 0.42, 0.55, 0.8);
  if (name === "ballast") return stones(46);
  if (name === "grass") return turf();
  if (name === "wood") return timber(0);
  if (name === "planks") return timber(8);
  if (name === "slate") {
    const fine = layered(24, 48, 13), rows = 12, across = 9, h = SIZE / rows, w = SIZE / across, at = (x: number, y: number) => { const row = Math.floor(y / h), p = (x + (row % 2) * w * 0.5) % SIZE; return { own: hash(Math.floor(p / w), row), down: (y % h) / h, side: Math.min(p % w, w - (p % w)) }; };
    return {
      height: each((x, y, i) => { const { own, down, side } = at(x, y); return step(0.3, 1.6, side) * (0.35 + down * 0.5 + own * 0.12) + fine[i] * 0.08; }),
      tone: each((x, y, i) => { const { own, down, side } = at(x, y); return (0.55 + 0.45 * step(0.3, 1.8, side)) * (0.62 + 0.38 * step(0, 0.14, down)) * (0.84 + own * 0.32) * (0.85 + fine[i] * 0.3); }),
      warm: each((x, y) => (hash(at(x, y).own * 91, 2) - 0.5) * 0.12),
    };
  }
  if (name === "cloth") return { height: each((x, y) => 0.5 + 0.25 * Math.sin((x / SIZE) * Math.PI * 64) * Math.sin((y / SIZE) * Math.PI * 64)), tone: each((x, y) => 0.95 + 0.12 * Math.sin((x / SIZE) * Math.PI * 64) * Math.sin((y / SIZE) * Math.PI * 64)) };
  if (name === "velvet") {
    // Moquette: a soft pile with a small diamond pattern woven through it.
    const pile = layered(110, 110, 81, 2), worn = layered(4, 4, 83, 3), motif = (x: number, y: number) => { const u = ((x / SIZE) * 4) % 1, v = ((y / SIZE) * 4) % 1, d = Math.abs(u - 0.5) + Math.abs(v - 0.5), e = Math.min(u, 1 - u) + Math.min(v, 1 - v); return Math.max(step(0.05, 0.03, Math.abs(d - 0.3)), step(0.11, 0.08, d), step(0.09, 0.06, e)); };
    return { height: each((x, y, i) => pile[i] * 0.3 + motif(x, y) * 0.12), tone: each((x, y, i) => (0.8 + pile[i] * 0.2 + worn[i] * 0.14) * (1 + motif(x, y) * 0.28)), warm: each((x, y) => motif(x, y) * 0.14) };
  }
  if (name === "linen") { const thread = layered(60, 60, 87, 2), weave = (x: number, y: number) => Math.sin((x / SIZE) * Math.PI * 48) * Math.sin((y / SIZE) * Math.PI * 48); return { height: each((x, y, i) => 0.5 + weave(x, y) * 0.2 + thread[i] * 0.2), tone: each((x, y, i) => 0.93 + weave(x, y) * 0.05 + thread[i] * 0.08) }; }
  if (name === "leather") return flat(layered(44, 44, 89, 3), 0.8, 0.45);
  if (name === "china") return flat(layered(4, 4, 91, 2), 0, 0.03);
  if (name === "render") return flat(layered(24, 24, 51, 4), 0.7, 0.3);
  if (name === "concrete") return flat(layered(40, 40, 57, 3), 0.6, 0.45);
  if (name === "metal") return flat(layered(6, 20, 61, 4), 0.25, 0.4);
  if (name === "water") return flat(layered(14, 22, 67, 3), 1.6, 0.1);
  return flat(layered(9, 9, 71, 4), 0.12, name === "brass" ? 0.1 : 0.14);
}

/** Every tile, as colour changes in one stack and relief in another. */
function stacks() {
  const colour = new Uint8Array(SIZE * SIZE * 4 * NAMES.length), relief = colour.slice(), byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  NAMES.forEach((name, n) => {
    const { height, tone, warm, rough } = tile(name);
    for (let y = 0, i = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++, i++) {
      const at = (n * SIZE * SIZE + i) * 4, w = warm?.[i] ?? 0, right = height[y * SIZE + ((x + 1) % SIZE)], left = height[y * SIZE + ((x + SIZE - 1) % SIZE)], down = height[((y + 1) % SIZE) * SIZE + x], up = height[((y + SIZE - 1) % SIZE) * SIZE + x];
      colour.set([byte(tone[i] * (1 + w) * 0.5), byte(tone[i] * 0.5), byte(tone[i] * (1 - w) * 0.5), 255], at);
      relief.set([byte(0.5 + (left - right) * 1.2), byte(0.5 + (up - down) * 1.2), byte((rough?.[i] ?? 1) * 0.5), 255], at);
    }
  });
  return [colour, relief].map((data) => {
    const t = new THREE.DataArrayTexture(data, SIZE, SIZE, NAMES.length);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  });
}

export function createSkins() {
  const [colour, relief] = stacks(), uniforms = { uColour: { value: colour }, uRelief: { value: relief }, uSkins: { value: NAMES.map((n) => new THREE.Vector4(...SKINS[n])) } };
  const make = (options: THREE.MeshStandardMaterialParameters = {}) => {
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...options });
    material.customProgramCacheKey = () => "skins";
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 skin; varying vec3 vSkin;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSkin = skin;\n#ifdef USE_INSTANCING\nvSkin.xy += instanceMatrix[3].xz;\n#endif");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\nuniform mediump sampler2DArray uColour; uniform mediump sampler2DArray uRelief; uniform vec4 uSkins[${NAMES.length}]; varying vec3 vSkin;`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          int skinId = int(vSkin.z + .5); vec4 skin = uSkins[skinId]; vec2 skinAt = vSkin.xy / skin.x;
          vec4 rise = texture(uRelief, vec3(skinAt, float(skinId)));
          // Where a tile is too small to see properly it fades towards its plain colour, so that it does not sparkle.
          float tiny = smoothstep(1.6, 7., max(length(dFdx(skinAt)), length(dFdy(skinAt))) * 512.);
          vec3 mark = mix(texture(uColour, vec3(skinAt, float(skinId))).rgb, textureLod(uColour, vec3(skinAt, float(skinId)), 7.).rgb, tiny * .55);
          // A second, much larger pass of soft marks stops the tiles from showing.
          diffuseColor.rgb *= mark * 2. * mix(1., .45 + 1.1 * texture(uColour, vec3(vSkin.xy * .031 + .37, 5.)).g, skin.y < .6 ? .22 : 1.);`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(skin.y * rise.b * 2. + tiny * .12, .04, 1.);")
        // A glow, where there is one, comes from light falling on the surface, so it takes the surface's own colour.
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance *= diffuseColor.rgb * (1. - skin.z * .75);")
        .replace("#include <metalnessmap_fragment>", "float metalnessFactor = skin.z;")
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
          vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); vec2 ux = dFdx(vSkin.xy), uy = dFdy(vSkin.xy);
          vec3 sideX = cross(py, normal), sideY = cross(normal, px), along = sideX * ux.x + sideY * uy.x, across = sideX * ux.y + sideY * uy.y;
          float span = max(dot(along, along), dot(across, across));
          if (span > 0.) { vec2 lean = (rise.rg * 2. - 1.) * skin.w * (1. - tiny * .85); normal = normalize(normal + (along * lean.x + across * lean.y) * inversesqrt(span)); }`);
    };
    return material;
  };
  return { make, dispose() { colour.dispose(); relief.dispose(); } };
}

/** Colours that the simple look uses for these things. */
const USUAL: Record<number, Skin> = {
  0x59636b: "slate", 0xa39c8d: "stone", 0xb4a78f: "stone", 0x978d7c: "stone", 0x9a8f7c: "stone", 0x9a5a3c: "brick", 0x77756f: "concrete", 0x6d6a66: "concrete", 0x54514d: "planks", 0xc79a63: "wood", 0xb0824f: "wood", 0xa98e6c: "planks",
  0x4a3a2c: "wood", 0x5a4634: "wood", 0x7a5a3a: "wood", 0xb9bec2: "metal", 0x53504b: "metal", 0xc99a3b: "brass", 0xb0683c: "brass", 0x9a9ea0: "metal", 0x55585a: "metal", 0xb9bcbd: "metal", 0x4a2f22: "planks", 0x4c4a48: "slate",
};

/** A Kit whose shapes have softened edges, smooth curves and a surface. */
export class FineKit extends Kit {
  private skin: Skin | null = null;
  /**
   * @param size how many centimetres one unit stands for, before any frame is applied
   * @param soft boxes thinner than this many centimetres keep sharp edges, which take far less drawing
   */
  constructor(private readonly size = 1, private readonly soft = 0.15) { super(); }
  /** Later shapes wear this surface. With nothing named, it follows from the colour. */
  as(skin: Skin | null = null) { this.skin = skin; return this; }

  add(source: THREE.BufferGeometry, colour: number, place: Place = {}) {
    const skin = this.skin ?? USUAL[colour] ?? "paint", curved = source.type === "ExtrudeGeometry" || source.type === "BufferGeometry" || !source.attributes.normal;
    let g = source.index ? source.toNonIndexed() : source.clone();
    if (curved) { g.computeVertexNormals(); g = toCreasedNormals(g, 0.6); }
    for (const name of Object.keys(g.attributes)) if (name !== "position" && name !== "normal") g.deleteAttribute(name);
    g.morphAttributes = {};
    g.applyMatrix4(matrixOf(place));
    const p = g.attributes.position, n = p.count, skins = new Float32Array(n * 3), colours = new Float32Array(n * 3), c = new THREE.Color(colour), scale = this.frame.getMaxScaleOnAxis() * this.size, id = NAMES.indexOf(skin);
    const [a, b, d, normal, u, v] = Array.from({ length: 6 }, () => new THREE.Vector3());
    g.computeBoundingBox();
    const size = g.boundingBox!.getSize(new THREE.Vector3()), long = size.x >= size.y && size.x >= size.z ? new THREE.Vector3(1, 0, 0) : size.y >= size.z ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
    for (let i = 0; i < n; i += 3) {
      a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); d.fromBufferAttribute(p, i + 2);
      normal.crossVectors(u.subVectors(b, a), v.subVectors(d, a)).normalize();
      // Flat on the face, with v running down it.
      if (Math.abs(normal.y) > 0.9) { u.set(1, 0, 0); v.set(0, 0, 1); } else { u.set(normal.z, 0, -normal.x).normalize(); v.crossVectors(u, normal).normalize(); if (v.y > 0) v.negate(); }
      if (skin === "wood" && Math.abs(long.dot(v)) > Math.abs(long.dot(u))) { const t = u.clone(); u.copy(v); v.copy(t); }
      [a, b, d].forEach((q, k) => { skins.set([q.dot(u) * scale, q.dot(v) * scale, id], (i + k) * 3); colours.set([c.r, c.g, c.b], (i + k) * 3); });
    }
    g.setAttribute("skin", new THREE.BufferAttribute(skins, 3));
    g.setAttribute("color", new THREE.BufferAttribute(colours, 3));
    g.applyMatrix4(this.frame);
    this.parts.push(g);
    source.dispose();
    return this;
  }
  box(w: number, h: number, d: number, colour: number, p: Place = {}) {
    const least = Math.min(w, h, d), r = Math.min(least * 0.18, Math.max(w, h, d) * 0.02);
    return this.add((least * this.frame.getMaxScaleOnAxis() * this.size < this.soft ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 1, r)).translate(0, h / 2, 0), colour, p);
  }
  tube(top: number, bottom: number, h: number, colour: number, p: Place = {}, sides = 14) { return super.tube(top, bottom, h, colour, p, Math.round(sides * 1.7)); }
  lie(r: number, l: number, colour: number, p: Place = {}, sides = 18) { return super.lie(r, l, colour, p, Math.round(sides * 1.8)); }
  /** A turned shape, given as radius and height pairs. */
  turned(outline: [number, number][], colour: number, p: Place = {}, sides = 28) { return this.add(new THREE.LatheGeometry(outline.map(([r, y]) => new THREE.Vector2(r, y)), sides), colour, p); }
}

/** Gives a land surface its skin, seen from above. */
export function skinned(g: THREE.BufferGeometry, skin: Skin) {
  const p = g.attributes.position, c = g.attributes.color, data = new Float32Array(p.count * 3), id = NAMES.indexOf(skin);
  // The simple look keeps its fields bright. Real grass is duller.
  if (c) for (let i = 0; i < c.count; i++) { const [r, gr, b] = [c.getX(i), c.getY(i), c.getZ(i)], grey = (r + gr + b) / 3; c.setXYZ(i, (r * 0.8 + grey * 0.2) * 0.62, (gr * 0.8 + grey * 0.2) * 0.58, (b * 0.8 + grey * 0.2) * 0.5); }
  for (let i = 0; i < p.count; i++) data.set([p.getX(i) + p.getY(i) * 0.5, p.getZ(i) + p.getY(i) * 0.5, id], i * 3);
  return g.setAttribute("skin", new THREE.BufferAttribute(data, 3));
}

export { mergeGeometries };
