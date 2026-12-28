import * as THREE from "three";
import { random } from "./landscape";
import { EYE, PLANES, ROOM, SCENES, lens, meets, ray, type P3, type Projecting } from "./projector-plan";

// One projector throwing a landscape on to the walls. Its picture is worked out dot by dot, as mapping software does:
// for each dot, where on the walls it lands, and what someone standing in the hatch ought to see there.

const PANORAMA = 4096, TALL = 512, /** Angles above and below eye level that the drawn land covers. */ LOW = -0.34, HIGH = 0.26;
const BRIGHT = 5.4;
type Draw = CanvasRenderingContext2D;

/** Hills whose line joins up with itself all the way round. */
function ridge(g: Draw, base: number, rise: number, waves: number[], colour: string | CanvasGradient, seed: number) {
  const rand = random(seed), set = waves.map((n) => ({ n, a: rand() * 6.3, h: rise / Math.sqrt(n / waves[0]) }));
  const at = (x: number) => base - set.reduce((y, { n, a, h }) => y + h * (0.5 + 0.5 * Math.sin((x / PANORAMA) * Math.PI * 2 * n + a)), 0) / set.length;
  g.beginPath();
  g.moveTo(0, TALL);
  for (let x = 0; x <= PANORAMA; x += 4) g.lineTo(x, at(x));
  g.lineTo(PANORAMA, TALL);
  g.closePath();
  g.fillStyle = colour;
  g.fill();
  return at;
}
const fade = (g: Draw, top: number, bottom: number, a: string, b: string) => { const f = g.createLinearGradient(0, top, 0, bottom); f.addColorStop(0, a); f.addColorStop(1, b); return f; };
const level = (HIGH / (HIGH - LOW)) * TALL;

/** Fields and hedges that follow a hillside, clipped to it. */
function fields(g: Draw, at: (x: number) => number, deep: number, tints: string[], seed: number) {
  const rand = random(seed);
  for (let x = 0; x < PANORAMA;) {
    const w = 50 + rand() * 90;
    for (let row = 0; row < 4; row++) {
      const y0 = (row / 4) * deep, y1 = ((row + 1) / 4) * deep, lean = (rand() - 0.5) * 26;
      if (rand() < 0.16) continue;
      g.fillStyle = tints[Math.floor(rand() * tints.length)];
      g.beginPath();
      g.moveTo(x, at(x) + y0 + 3); g.lineTo(x + w, at(x + w) + y0 + 3); g.lineTo(x + w + lean, at(x + w) + y1 + 3); g.lineTo(x + lean, at(x) + y1 + 3);
      g.fill();
      g.strokeStyle = "rgba(42,62,30,.7)"; g.lineWidth = 2.4;
      g.stroke();
      // Trees along the hedges.
      g.fillStyle = "#3a5530";
      for (let i = 0; i < 5; i++) if (rand() > 0.4) { const t = rand(), r = 3 + rand() * 5; g.beginPath(); g.arc(x + w * t + lean, at(x + w * t) + y1 + 1, r, 0, 7); g.arc(x + w * t + lean + r, at(x + w * t) + y1 + 2, r * 0.7, 0, 7); g.fill(); }
    }
    x += w;
  }
}
function cottages(g: Draw, at: (x: number) => number, from: number, to: number, count: number, seed: number) {
  const rand = random(seed);
  for (let i = 0; i < count; i++) {
    const x = from + rand() * (to - from), w = 12 + rand() * 10, h = 8 + rand() * 4, y = at(x) + 14 + rand() * 40;
    g.fillStyle = ["#f1ece0", "#e9dcc3", "#dfe4e2"][i % 3]; g.fillRect(x, y - h, w, h);
    g.fillStyle = "#59636b"; g.beginPath(); g.moveTo(x - 2, y - h); g.lineTo(x + 3, y - h - 6); g.lineTo(x + w - 3, y - h - 6); g.lineTo(x + w + 2, y - h); g.fill();
    g.fillStyle = "#33414a"; for (let k = 3; k < w - 3; k += 6) g.fillRect(x + k, y - h + 3, 2.4, 3);
  }
}
/** An engine house, as on the cliffs at Botallack. */
function mine(g: Draw, x: number, y: number, s: number) {
  g.fillStyle = "#6f665a"; g.fillRect(x, y - 34 * s, 17 * s, 36 * s);
  g.beginPath(); g.moveTo(x, y - 34 * s); g.lineTo(x + 8.5 * s, y - 42 * s); g.lineTo(x + 17 * s, y - 34 * s); g.fill();
  g.beginPath(); g.moveTo(x - 9 * s, y + 2 * s); g.lineTo(x - 7.4 * s, y - 54 * s); g.lineTo(x - 3.4 * s, y - 54 * s); g.lineTo(x - 1.6 * s, y + 2 * s); g.fill();
  g.fillStyle = "#38332d"; for (const [a, b] of [[5, 28], [5, 17]]) g.fillRect(x + a * s, y - b * s, 6 * s, 7 * s);
}
function lighthouse(g: Draw, x: number, y: number) {
  g.fillStyle = "#4e4a44"; g.beginPath(); g.moveTo(x - 60, y + 6); g.quadraticCurveTo(x - 20, y - 14, x, y - 12); g.quadraticCurveTo(x + 24, y - 10, x + 52, y + 6); g.fill();
  g.fillStyle = "#f4f1e8"; g.beginPath(); g.moveTo(x - 6, y - 10); g.lineTo(x - 4, y - 50); g.lineTo(x + 4, y - 50); g.lineTo(x + 6, y - 10); g.fill();
  g.fillStyle = "#2b2f33"; g.fillRect(x - 5, y - 52, 10, 2.4); g.fillRect(x - 3.4, y - 60, 6.8, 8); g.beginPath(); g.arc(x, y - 60, 3.6, Math.PI, 0); g.fill();
  g.fillStyle = "#ffe9a8"; g.fillRect(x - 2.4, y - 58.4, 4.8, 5);
}

/** The land, all the way round, with clear sky above. The middle of the picture is behind the end wall. */
function land(moor: boolean) {
  const c = document.createElement("canvas"), g = c.getContext("2d")!;
  c.width = PANORAMA; c.height = TALL;
  const middle = PANORAMA / 2;
  if (moor) {
    ridge(g, level + 6, 74, [3, 7, 13], fade(g, level - 90, level + 20, "#8b98a8", "#a8b0b0"), 4);
    ridge(g, level + 26, 66, [4, 9, 17, 29], fade(g, level - 60, level + 40, "#7d8569", "#8f8f63"), 9);
    const near = ridge(g, level + 74, 78, [5, 11, 23], fade(g, level - 20, TALL, "#7b7a44", "#59602f"), 21), rand = random(5);
    // Heather, gorse and grass in strokes, thicker towards the front.
    for (let i = 0; i < 15000; i++) { const x = rand() * PANORAMA, y = near(x) + 4 + rand() ** 1.5 * (TALL - near(x)), s = 1 + (y - level) / 45; g.fillStyle = ["#8a5a72", "#b9973a", "#6c7338", "#9a9150", "#4d5a2c"][Math.floor(rand() ** 1.6 * 5)]; g.globalAlpha = 0.55; g.fillRect(x, y, 3 * s, 1.2 * s); }
    g.globalAlpha = 1;
    // Tors: piles of weathered granite.
    for (const [x, s] of [[middle - 420, 1.4], [middle + 260, 2], [middle + 980, 1.2], [380, 1.6], [middle - 1250, 1.8]]) for (let i = 0; i < 9; i++) {
      const row = i < 5 ? 0 : i < 8 ? 1 : 2, px = x + (i - [2, 6, 8][row]) * 19 * s, py = near(x) + 8 - row * 12 * s, w = 13 * s * (0.8 + rand() * 0.5);
      g.fillStyle = fade(g, py - 8 * s, py + 7 * s, "#b3ada0", "#6e6a62"); g.beginPath(); g.ellipse(px, py, w, 7.5 * s, (rand() - 0.5) * 0.3, 0, 7); g.fill(); g.strokeStyle = "#5a564f"; g.lineWidth = 1; g.stroke();
    }
    return c;
  }
  // Far headlands either side of open sea, then green hills with a village, then cliffs.
  g.fillStyle = "#8fa3ae"; g.beginPath(); g.moveTo(middle - 900, level + 1);
  for (let x = -900; x <= 900; x += 6) { const d = Math.abs(x) - 110; g.lineTo(middle + x, d < 0 ? level + 1 : level - Math.min(1, d / 260) * (22 + 9 * Math.sin(x * 0.013) + 5 * Math.sin(x * 0.041))); }
  g.lineTo(middle + 900, level + 1); g.fill();
  const shore = (from: number, to: number, seed: number) => {
    // One stretch of land, from the water's edge at one end to beyond the picture at the other.
    const rand = random(seed), a = rand() * 6, way = Math.sign(to - from), at = (x: number) => { const t = Math.min(1, Math.abs(x - from) / 420); return level + 26 - t * (62 + 16 * Math.sin(x * 0.006 + a) + 7 * Math.sin(x * 0.019 + a)); };
    const path = () => { g.beginPath(); g.moveTo(from, level + 30); for (let x = from; way * (to - x) >= 0; x += way * 4) g.lineTo(x, at(x)); g.lineTo(to, TALL); g.lineTo(from - way * 150, TALL); for (let i = 0; i <= 14; i++) g.lineTo(from - way * 150 * (1 - i / 14) ** 0.7 + (rand() - 0.5) * 8, TALL - (i / 14) * (TALL - level - 30)); g.closePath(); };
    g.save(); path(); g.fillStyle = fade(g, level - 50, TALL, "#86a257", "#5a7a3c"); g.fill(); g.clip();
    fields(g, at, 190, ["#94b05c", "#7a9a4c", "#b3b562", "#a88f5c", "#6d8f49", "#86a94f"], seed + 1);
    // Cliffs down to the water.
    g.fillStyle = fade(g, level - 10, level + 90, "#a08e76", "#564c42");
    g.beginPath(); g.moveTo(from - way * 170, level - 10); for (let x = 0; x < 330; x += 9) g.lineTo(from + way * x, at(from + way * x) + 10 + x * 0.5 + rand() * 9); g.lineTo(from + way * 250, TALL); g.lineTo(from - way * 190, TALL); g.fill();
    g.strokeStyle = "rgba(40,34,28,.45)"; g.lineWidth = 1.6;
    for (let i = 0; i < 130; i++) { const x = from + way * (rand() * 330 - 140), y = at(x) + 18 + Math.max(0, way * (x - from)) * 0.5 + rand() * 150; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rand() - 0.5) * 12, y + 14 + rand() * 24); g.stroke(); }
    g.restore();
    return at;
  };
  const west = shore(middle - 150, 0, 31), east = shore(middle + 240, PANORAMA, 47);
  cottages(g, west, middle - 720, middle - 340, 26, 3);
  cottages(g, east, middle + 700, middle + 1200, 12, 8);
  mine(g, middle + 420, east(middle + 420) + 6, 1.15); mine(g, middle + 520, east(middle + 520) + 4, 0.85); mine(g, middle - 1100, west(middle - 1100) + 4, 1);
  lighthouse(g, middle + 70, level + 8);
  return c;
}

const PICTURE = /* glsl */ `
uniform sampler2D land; uniform vec3 from, ahead, right, up, eye, planes[5]; uniform float distances[5], span, front, time; uniform vec2 half_; uniform int kind; uniform bool mapped;
varying vec2 at;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float puffs(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.; a *= .5; } return v; }
vec3 paint(float round, float high) {
  bool night = kind == 3, dusk = kind == 2, moor = kind == 1;
  float lift = clamp(high / 1.2, 0., 1.);
  vec3 low = night ? vec3(.035, .06, .13) : dusk ? vec3(1., .42, .13) : moor ? vec3(.74, .8, .84) : vec3(.68, .84, .95), top = night ? vec3(.004, .008, .03) : dusk ? vec3(.1, .1, .32) : moor ? vec3(.2, .36, .58) : vec3(.07, .27, .66);
  vec3 sky = mix(low, top, pow(lift, .62));
  if (dusk) sky = mix(sky, vec3(.78, .2, .26), exp(-pow((high - .3) * 5., 2.)) * .55);
  vec2 lamp = night ? vec2(-.42, .62) : dusk ? vec2(.1, .05) : vec2(.7, .85);
  float off = length((vec2(round, high) - lamp) * vec2(cos(high), 1.));
  // Clouds lie on a flat layer, so they crowd together towards the horizon.
  float above = max(high, .02) + .1;
  vec2 cloud = vec2(sin(round), cos(round)) / above * .55 + vec2(time * .012, 0.);
  float thick = smoothstep(.5, .78, puffs(cloud * 2.1) + (moor ? .1 : 0.)) * smoothstep(.0, .12, high), shade = puffs(cloud * 2.1 + vec2(.13, .1));
  if (night) {
    vec2 grid = vec2(round * cos(high) * 60., high * 60.), cell = floor(grid); float star = hash(cell);
    sky += step(.93, star) * smoothstep(.16, .0, length(fract(grid) - .5 - (vec2(hash(cell + 3.), hash(cell + 9.)) - .5) * .5)) * (.5 + .5 * sin(time * (1. + star * 3.) + star * 90.)) * (star - .9) * 14. * smoothstep(0., .2, high);
    sky += vec3(.1, .12, .2) * pow(puffs(vec2(round * 3. + high * 2., high * 5. - round * 2.)), 3.) * smoothstep(.5, 0., abs(high - .5 - round * .35));
    sky += vec3(1., .96, .84) * smoothstep(.062, .056, off) * (.75 + .25 * noise(vec2(round, high) * 50.)) + vec3(.2, .24, .34) * exp(-off * 7.);
    sky = mix(sky, vec3(.05, .07, .13), thick * .7);
  } else {
    sky += (dusk ? vec3(1., .5, .15) : vec3(.5, .45, .35)) * (exp(-off * 5.) * .7 + smoothstep(.07, .055, off) * 1.4);
    sky = mix(sky, dusk ? mix(vec3(.3, .13, .25), vec3(1.2, .5, .22), shade) : mix(vec3(.55, .6, .68), vec3(1.), shade * 1.25), thick * .85);
  }
  vec3 colour = sky;
  if (high < 0. && !moor) {
    // The sea, with waves that shorten into the distance.
    float far = 1. / max(-high, .004), wave = puffs(vec2(round * far * 2.6, far * 1.3 + time * .35)) - .5;
    colour = mix(low * (night ? .7 : .8), night ? vec3(.008, .02, .05) : dusk ? vec3(.12, .09, .2) : vec3(.02, .2, .32), smoothstep(0., -.22, high)) * (1. + wave * .7);
    float path = exp(-pow((round - lamp.x) / (.05 - high * .35), 2.));
    colour += (night ? vec3(.5, .52, .5) : dusk ? vec3(1.3, .55, .18) : vec3(.35)) * path * smoothstep(.02, .2, wave) * 1.3;
    colour += vec3(.7) * (night ? .1 : 1.) * smoothstep(.24, .34, wave) * smoothstep(-.03, -.2, high);
  }
  vec4 ground = texture2D(land, vec2(round / 6.2831853 + .5, clamp((high - (${LOW})) / ${(HIGH - LOW).toFixed(3)}, .002, .998)));
  if (high < ${HIGH}) {
    vec3 tint = ground.rgb;
    if (dusk) tint = mix(tint * vec3(.5, .26, .3), vec3(.9, .36, .16), .16 + .12 * exp(-off * 2.));
    if (night) { float window = step(.62, dot(tint, vec3(.333))); tint = tint * vec3(.045, .06, .1) + window * vec3(.05, .035, .015); }
    // Shadows of the clouds slide over the hills.
    if (!night && !dusk) tint *= .72 + .42 * smoothstep(.35, .6, puffs(vec2(round * 5. - time * .03, high * 9.)));
    colour = mix(colour, tint, ground.a);
  }
  // The lighthouse turns.
  if (night || dusk) { float turn = pow(max(0., sin(time * .9)), 24.); vec2 d = vec2(round - .107, high - .065); colour += vec3(1., .86, .5) * (exp(-dot(d, d) * 5000.) * (.35 + turn * 3.) + turn * .35 * exp(-abs(d.y) * 40. - abs(d.x) * 3.)); }
  return colour;
}
void main() {
  vec2 p = at * span / half_;
  // Beyond the edge of the picture there is no light at all.
  if (abs(p.x) > 1. || abs(p.y) > 1.) { gl_FragColor = vec4(0., 0., 0., 1.); return; }
  vec3 colour;
  if (mapped) {
    vec3 way = normalize(ahead + right * at.x * span + up * at.y * span); float best = 1e6; int hit = -1;
    for (int i = 0; i < 5; i++) { float along = dot(planes[i], way), t = (distances[i] - dot(planes[i], from)) / along; if (along > 1e-5 && t < best) { best = t; hit = i; } }
    vec3 spot = from + way * best, look = spot - eye;
    // The board is masked off, with a soft edge, and nothing is sent out through the open side.
    colour = hit < 0 || hit == 4 || spot.z > front ? vec3(0.) : paint(atan(look.x, -look.z), atan(look.y, length(look.xz))) * smoothstep(0., 2.5, spot.y);
    // Walls it meets head on would look brighter than the slopes, so they are turned down to match.
    if (hit >= 0) colour *= min(1., .5 / max(.05, dot(planes[hit], way)));
  } else colour = paint(p.x * .72, p.y * .42 + .24);
  vec2 rim = smoothstep(vec2(1.), vec2(.985), abs(p));
  gl_FragColor = vec4(max(colour, 0.) * rim.x * rim.y + .006, 1.);
}`;

/** White lining for the end wall and slopes, which a picture needs to show up on. Seen only from within, like the walls. */
function lining() {
  const { x, back, front, eave, top, ridge: r } = ROOM, k = 5, pos: number[] = [], lean = Math.hypot(top - eave, x - r), ix = ((top - eave) / lean) * k, iy = ((x - r) / lean) * k;
  const quad = (a: P3, b: P3, c: P3, d: P3) => pos.push(...a, ...b, ...c, ...a, ...c, ...d), z = back + k, t = top - k;
  quad([-x, eave, z], [x, eave, z], [r, t, z], [-r, t, z]);
  quad([-x + ix, eave - iy, front], [-x + ix, eave - iy, back], [-r + ix, top - iy, back], [-r + ix, top - iy, front]);
  quad([x - ix, eave - iy, back], [x - ix, eave - iy, front], [r - ix, top - iy, front], [r - ix, top - iy, back]);
  quad([-r - 3, t, back], [r + 3, t, back], [r + 3, t, front], [-r - 3, t, front]);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xe6e3dc, roughness: 1, metalness: 0 }));
  mesh.receiveShadow = true;
  return mesh;
}

export class Projection {
  readonly group = new THREE.Group();
  private readonly light: THREE.SpotLight;
  private readonly picture = new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType, depthBuffer: false });
  private readonly paper: THREE.ShaderMaterial;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly body = new THREE.Group();
  private readonly rays: THREE.LineSegments;
  private readonly haze: THREE.Mesh;
  private readonly lands: Record<string, THREE.CanvasTexture> = {};
  private showing = "";
  private frames = 0;

  constructor() {
    const [w, h] = lens("end").half, span = Math.hypot(w, h) * 1.02, { uniforms } = this.paper = new THREE.ShaderMaterial({
      vertexShader: "varying vec2 at; void main() { at = position.xy; gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader: PICTURE, depthTest: false, depthWrite: false,
      uniforms: { land: { value: null }, from: { value: new THREE.Vector3() }, ahead: { value: new THREE.Vector3() }, right: { value: new THREE.Vector3() }, up: { value: new THREE.Vector3() }, eye: { value: new THREE.Vector3(...EYE) }, planes: { value: PLANES.map((p) => new THREE.Vector3(...p.n)) }, distances: { value: PLANES.map((p) => p.d) }, half_: { value: new THREE.Vector2(w, h) }, span: { value: span }, front: { value: ROOM.front }, time: { value: 0 }, kind: { value: 0 }, mapped: { value: true } },
    });
    uniforms.time.value = 20;
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.paper);
    sheet.frustumCulled = false;
    this.scene.add(sheet);
    // The light is a cone just wide enough for the corners of the picture, which is black outside its own shape.
    this.light = new THREE.SpotLight(0xffffff, BRIGHT, 0, Math.atan(span), 0, 0);
    this.light.map = this.picture.texture;
    this.light.castShadow = true;
    this.light.shadow.mapSize.setScalar(1024);
    this.light.shadow.bias = -0.0006;
    this.light.shadow.normalBias = 0.3;
    this.light.shadow.camera.near = 12;
    this.light.shadow.camera.far = 420;
    this.light.shadow.autoUpdate = false;
    // The box itself, hung from the roof.
    const shell = new THREE.MeshStandardMaterial({ color: 0xe9e7e2, roughness: 0.5 }), dark = new THREE.MeshStandardMaterial({ color: 0x16181a, roughness: 0.3 }), glow = new THREE.MeshBasicMaterial({ color: 0xdfeeff });
    const part = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => { const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); this.body.add(mesh); };
    part(new THREE.BoxGeometry(24, 8, 19), shell, 0, 0, 11);
    part(new THREE.CylinderGeometry(3.1, 3.1, 2.4, 24).rotateX(Math.PI / 2), dark, 0, 0, 1);
    part(new THREE.CircleGeometry(2.3, 24).rotateY(Math.PI), glow, 0, 0, -0.3);
    part(new THREE.CylinderGeometry(0.9, 0.9, 1, 12).translate(0, 0.5, 0), dark, 0, 4, 11);
    this.rays = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.75, depthWrite: false }));
    this.haze = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xbfdcff, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    this.group.add(lining(), this.light, this.light.target, this.body, this.rays, this.haze);
    this.group.visible = false;
  }

  set({ on, scene, aim, mapped, beam }: Projecting) {
    this.group.visible = on;
    const l = lens(aim), { uniforms } = this.paper, vector = (p: P3) => new THREE.Vector3(...p);
    uniforms.from.value.set(...l.from); uniforms.ahead.value.set(...l.ahead); uniforms.right.value.set(...l.right); uniforms.up.value.set(...l.up);
    uniforms.kind.value = SCENES.findIndex(([id]) => id === scene);
    uniforms.mapped.value = mapped;
    if (on) uniforms.land.value = this.lands[scene === "moor" ? "moor" : "coast"] ??= this.texture(land(scene === "moor"));
    this.rays.visible = this.haze.visible = beam;
    const now = [on, scene, aim, mapped].join();
    if (now === this.showing) return;
    this.showing = now;
    this.frames = 0;
    this.light.position.set(...l.from);
    this.light.target.position.copy(this.light.position).add(vector(l.ahead).multiplyScalar(100));
    this.body.position.set(...l.from);
    this.body.lookAt(vector(l.from).sub(vector(l.ahead)));
    // Its bracket reaches the roof above.
    const mount = this.body.children[3], up = 1 / Math.max(0.3, l.up[1]);
    mount.scale.y = Math.max(4, ((aim === "end" ? ROOM.top : ROOM.top - (Math.abs(l.from[0]) - ROOM.ridge) * ((ROOM.top - ROOM.eave) / (ROOM.x - ROOM.ridge))) - l.from[1] - 8) * up);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { const way = ray(l, u, v), hit = meets(l.from, way); return hit ? vector(hit.at) : vector(l.from).addScaledVector(vector(way), 150); });
    const start = vector(l.from);
    this.rays.geometry.setFromPoints(corners.flatMap((c, i) => [start, c, c, corners[(i + 1) % 4]]));
    this.haze.geometry.setFromPoints(corners.flatMap((c, i) => [start, c, corners[(i + 1) % 4]]));
    for (const g of [this.rays.geometry, this.haze.geometry]) { g.attributes.position.needsUpdate = true; g.computeBoundingSphere(); }
  }

  /** Moves the clouds and the sea on, and redraws the picture and its shadows every few frames, which is plenty for both. */
  tick(dt: number, renderer: THREE.WebGLRenderer, still: boolean) {
    if (!this.group.visible) return;
    if (!still) this.paper.uniforms.time.value += dt;
    const n = this.frames++;
    if (n % 3 === 0 || n < 4) this.light.shadow.needsUpdate = true;
    if (n > 3 && (still || n % 2)) return;
    renderer.setRenderTarget(this.picture);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(null);
  }

  private texture(c: HTMLCanvasElement) {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
    return t;
  }

  dispose() {
    this.picture.dispose();
    this.light.dispose();
    Object.values(this.lands).forEach((t) => t.dispose());
    for (const root of [this.scene, this.group]) root.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
  }
}
