import * as THREE from "three";
import { wall } from "./cab";
import { random } from "./landscape";
import type { Coach, Item, Steam, Wagon } from "./loft-trains";
import { FineKit } from "./skins";
import type { Materials, Vehicle } from "./trains";

// Trains for the realistic mode, built from the same measurements as the simple ones. Millimetres, facing +x,
// standing on the rail at y = 0.

const DARK = 0x1d1e20, FRAME = 0x26282a, RED = 0xa3231f, STEEL = 0xb9bcbd, GREY = 0x55585a, BRASS = 0xc99a3b, COPPER = 0xb0683c, GOLD = 0xc9a24a, WHITE = 0xe9e7df;
const SIDES = [-1, 1];

const kit = () => new FineKit(1, 0.06).at({ scale: 0.1 });

/** Each part that turns or slides, given how far the train has rolled in millimetres. */
type Moves = ((rolled: number) => void)[];

/** The curved top of a roof or cab, w wide and h high at the middle, from the height of its edges. */
function arc(w: number, h: number, edge: number, thick: number) {
  const s = new THREE.Shape(), n = 14, y = (t: number) => edge + (h - edge) * (1 - Math.pow(Math.abs(t), 2.3));
  for (let i = 0; i <= n; i++) { const t = (i / n) * 2 - 1; if (i) s.lineTo((t * w) / 2, y(t)); else s.moveTo((t * w) / 2, y(t)); }
  if (thick) for (let i = n; i >= 0; i--) { const t = (i / n) * 2 - 1; s.lineTo((t * w) / 2 * (1 - (2 * thick) / w), y(t) - thick); } else { s.lineTo(w / 2, 0); s.lineTo(-w / 2, 0); }
  return s;
}
const along = (s: THREE.Shape, length: number) => new THREE.ExtrudeGeometry(s, { depth: length, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -length / 2).rotateY(Math.PI / 2);

/** A thin painted line round a rectangle on both sides of a vehicle. */
function lining(k: FineKit, x0: number, x1: number, y0: number, y1: number, z: number, colour: number, t = 0.45) {
  k.as("paint");
  for (const s of SIDES) {
    for (const y of [y0, y1 - t]) k.box(x1 - x0, t, 0.3, colour, { x: (x0 + x1) / 2, y, z: s * z });
    for (const x of [x0, x1]) k.box(t, y1 - y0, 0.3, colour, { x, y: y0, z: s * z });
  }
  k.as();
}
function handrail(k: FineKit, x0: number, x1: number, y: number, z: number) {
  k.as("metal").lie(0.35, x1 - x0, STEEL, { x: (x0 + x1) / 2, y, z }, 5);
  for (let x = x0 + 3; x < x1; x += 22) k.box(0.7, 0.7, 1.8, STEEL, { x, y: y - 0.35, z: z - Math.sign(z) * 0.8 });
  k.as();
}
function buffers(k: FineKit, ends: number[], beam = RED) {
  for (const x of ends) {
    const s = Math.sign(x);
    k.box(2.4, 7, 33, beam, { x: x - s * 2, y: 10.5 });
    for (const z of [-11, 11]) {
      k.as("metal").turned([[2.6, 0], [2.2, 1], [1.7, 4.2], [1.2, 4.2], [1.2, 6.4]], FRAME, { x: x - s * 0.8, y: 14, z, roll: -s * Math.PI / 2 }, 16).turned([[0, 7.6], [2.6, 7.4], [3.2, 6.8], [3.2, 6.3], [0, 6.3]], STEEL, { x: x - s * 0.8, y: 14, z, roll: -s * Math.PI / 2 }, 20);
      for (const [dy, dz] of [[-2.6, -2.6], [-2.6, 2.6], [2.6, -2.6], [2.6, 2.6]]) k.add(new THREE.SphereGeometry(0.4, 6, 4), beam, { x: x - s * 0.7, y: 14 + dy, z: z + dz });
    }
    // Hook, links and a vacuum pipe.
    k.box(3, 1.4, 1, GREY, { x, y: 13.4 }).add(new THREE.TorusGeometry(1.5, 0.35, 6, 12), GREY, { x: x + s * 1.6, y: 11.8, turn: 0.4 }).add(new THREE.TorusGeometry(1.5, 0.35, 6, 12), GREY, { x: x + s * 1.8, y: 9.6, turn: 1.5 }).tube(0.7, 0.7, 8, DARK, { x: x + s * 0.4, y: 11.5, z: 5.5 }, 7).as();
  }
}

function wheelset(r: number, spokes: number, colour: number, crank = 0) {
  const k = kit(), w = 2.4;
  for (const s of SIDES) {
    const place = { z: s * 9.4, tilt: Math.PI / 2 };
    k.as("metal").turned([[r - 1.5, -w / 2], [r - 0.2, -w / 2], [r, 0], [r - 0.2, w / 2], [r - 1.5, w / 2], [r - 1.5, -w / 2]], 0x8f9294, place, 36).turned([[r - 1.6, -0.3], [r + 0.7, -0.3], [r + 0.7, 0.3], [r - 1.6, 0.3]], 0x8f9294, { z: s * 8.2, tilt: Math.PI / 2 }, 36);
    k.as("paint").turned([[r - 2.6, -0.9], [r - 1.4, -0.9], [r - 1.4, 0.9], [r - 2.6, 0.9], [r - 2.6, -0.9]], colour, place, 36);
    if (spokes) for (let i = 0; i < spokes; i++) { const a = (i / spokes) * Math.PI * 2; k.box(0.75, r - 2.6, 1, colour, { x: -Math.sin(a) * 1.2, y: Math.cos(a) * 1.2, z: s * 9.4, roll: a }); }
    else k.turned([[0, 0.5], [r - 2, 0.2], [r - 2, -0.2], [0, -0.5]], colour, place, 28);
    k.turned([[0, 1.5], [1.7, 1.3], [1.9, -1], [0, -1]], colour, { ...place, tilt: s * Math.PI / 2 }, 14);
    if (crank) {
      const phase = s > 0 ? 0 : Math.PI / 2;
      k.box(crank + 3, 2.6, 1.2, colour, { x: (Math.cos(phase) * crank) / 2, y: (Math.sin(phase) * crank) / 2 - 1.3, z: s * 10.2, roll: phase }).as("metal").add(new THREE.CylinderGeometry(0.9, 0.9, 3, 12).rotateX(Math.PI / 2), STEEL, { x: Math.cos(phase) * crank, y: Math.sin(phase) * crank, z: s * 11.6 });
      // Balance weight, opposite the crank.
      k.as("paint").add(new THREE.CylinderGeometry(r - 2, r - 2, 1.1, 14, 1, false, -0.5, 1).rotateX(Math.PI / 2), colour, { z: s * 9.6, roll: phase + Math.PI / 2 });
    }
  }
  return k.as("metal").add(new THREE.CylinderGeometry(1, 1, 18, 8).rotateX(Math.PI / 2), GREY);
}

function axles(group: THREE.Group, m: Materials, moves: Moves, xs: number[], r: number, spokes: number, colour: number, crank = 0) {
  const shape = wheelset(r, spokes, colour, crank).mesh(m.body);
  xs.forEach((x, i) => {
    const one = i ? new THREE.Mesh(shape.geometry, m.body) : shape;
    one.castShadow = one.receiveShadow = true;
    one.position.set(x / 10, r / 10, 0);
    moves.push((rolled) => { one.rotation.z = -rolled / r; });
    group.add(one);
  });
}

/** A heap of coal or clay: lumps on a mound. */
function heap(k: FineKit, l: number, w: number, y: number, h: number, colour: number, x = 0) {
  const rand = random(Math.round(l * w));
  k.as("ballast");
  const g = new THREE.PlaneGeometry(l, w, 16, 9).rotateX(-Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = (p.getX(i) / l) * 2, v = (p.getZ(i) / w) * 2; p.setY(i, h * (1 - u ** 4) * (1 - v ** 4) * (0.6 + rand() * 0.4)); }
  k.add(g, colour, { x, y });
  for (let i = 0; i < 90; i++) {
    const u = rand() * 1.84 - 0.92, v = rand() * 1.8 - 0.9, s = 0.7 + rand() * 1.3;
    k.add(new THREE.DodecahedronGeometry(s, 0), colour, { x: x + (u * l) / 2, y: y + h * (1 - u ** 4) * (1 - v ** 4) * 0.85, z: (v * w) / 2, turn: rand() * 6, tilt: rand() * 6 });
  }
  k.as();
}

/** Words painted on both sides. */
function lettering(group: THREE.Group, text: string, x: number, y: number, z: number, height: number, colour: string) {
  const c = document.createElement("canvas"), g = c.getContext("2d")!, font = "bold 72px 'Gill Sans', 'Gill Sans MT', 'Cabin', sans-serif";
  g.font = font;
  c.width = Math.ceil(g.measureText(text).width) + 16;
  c.height = 88;
  g.font = font;
  g.fillStyle = colour;
  g.textBaseline = "middle";
  g.fillText(text, 8, 46);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const material = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const s of SIDES) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(((height * c.width) / c.height) / 10, height / 10), material);
    mesh.position.set(x / 10, y / 10, (s * z) / 10);
    if (s < 0) mesh.rotation.y = Math.PI;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
}

function steam(k: FineKit, g: FineKit, group: THREE.Group, m: Materials, moves: Moves, c: Steam) {
  const L = c.length - 8, f = L / 2, r = c.boiler, cab = c.cab ?? 28, run = L - cab - 8, axis = 32, plate = 18.5, smoke = run * 0.2, front = f - 8, green = c.colour, band = c.band ?? GOLD, black = green === 0x1c1d1f;
  const line = black ? 0xb3403a : band, first = c.driving[0], last = c.driving[c.driving.length - 1];
  // Frames, running plate and steps.
  for (const z of [-6.2, 6.2]) k.box(L - 6, 11, 1.2, FRAME, { y: 6.5, z });
  k.box(L, 1, 31, DARK, { y: plate - 1 });
  for (const z of [-15.6, 15.6]) k.box(L, 2.6, 0.8, black ? DARK : green, { y: plate - 2.8, z }).as("paint").box(L - 2, 0.4, 0.2, line, { y: plate - 2.6, z: z * 1.028 }).as();
  for (const x of [f - 8, -f + 6]) for (const s of SIDES) for (const y of [4, 9]) k.box(7, 0.7, 3.4, DARK, { x, y, z: s * 14.6 }).box(0.7, 13, 2.6, DARK, { x: x + 3.4, y: 4, z: s * 14 });
  // Boiler, tapering back to a square-shouldered firebox, with the smokebox at the front.
  const barrel = run * 0.52, box = run * 0.28;
  k.as("paint").add(new THREE.CylinderGeometry(r, r * 0.93, barrel, 48, 1).rotateZ(Math.PI / 2), green, { x: front - smoke - barrel / 2, y: axis });
  k.as("metal").lie(r * 0.97, smoke, 0x202224, { x: front - smoke / 2, y: axis }, 28).as();
  for (let i = 0; i < 4; i++) k.as("paint").lie(r * (0.94 + 0.02 * i) + 0.35, 0.9, c.tank === "pannier" ? green : band, { x: front - smoke - 1 - ((barrel - 3) * i) / 3, y: axis }, 28);
  k.as("paint").box(box, r * 2 - 1, r * 1.95, green, { x: front - smoke - barrel - box / 2, y: axis - r }).lie(r * 1.02, box, green, { x: front - smoke - barrel - box / 2, y: axis + 0.6 }, 28).box(box, 12, r * 1.6, black ? DARK : green, { x: front - smoke - barrel - box / 2, y: 12 }).as();
  // Smokebox door, dished, with its hinges, handles and rim of rivets.
  const door = { x: front, y: axis, roll: -Math.PI / 2 };
  k.as("metal").turned([[0, 2.6], [r * 0.35, 2.2], [r * 0.7, 1], [r * 0.78, 0], [r * 0.97, 0], [r * 0.97, -1]], 0x232527, door, 40).box(0.7, 0.9, r * 1.3, GREY, { x: front + 1.6, y: axis + 3, z: r * 0.15 }).box(0.7, 0.9, r * 1.3, GREY, { x: front + 1.6, y: axis - 4, z: r * 0.15 });
  k.tube(0.3, 0.3, 4.4, STEEL, { x: front + 3.4, y: axis - 2.2 }, 6).add(new THREE.SphereGeometry(0.9, 10, 8), STEEL, { x: front + 2.8, y: axis });
  for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; k.add(new THREE.SphereGeometry(0.36, 5, 4), 0x2a2c2e, { x: front + 0.1, y: axis + Math.cos(a) * r * 0.88, z: Math.sin(a) * r * 0.88 }); }
  k.box(smoke, axis - r - plate + 4, 13, 0x202224, { x: front - smoke / 2, y: plate }).as();
  // Chimney, dome, safety valves and whistle.
  const top = axis + r - 1.4, lift = c.tank === "saddle" ? 4 : 0, chimney = Math.max(6, 47 - top);
  k.as("metal").turned([[5.2, 0], [4, 1.6], [3.4, 3], [3.5, chimney - 2.4], [4.3, chimney - 1.6], [4.4, chimney - 0.4], [3.4, chimney], [2.7, chimney - 0.3], [2.6, 1]], 0x202224, { x: front - smoke * 0.55, y: top });
  if (c.dome) k.as("brass").turned([[3.7, chimney - 2.2], [4.55, chimney - 1.5], [4.6, chimney - 0.3], [3.4, chimney + 0.2]], COPPER, { x: front - smoke * 0.55, y: top });
  const crown: [number, number][] = [[4.8, 0], [3.8, 1.4], [3.6, 3.6], [3.1, 5.4], [1.9, 6.7], [0, 7.2]];
  k.as(c.dome ? "brass" : "paint").turned(crown, c.dome ?? green, { x: front - run * 0.5, y: top + lift });
  k.as("brass");
  for (const z of [-1.6, 1.6]) k.turned([[1.2, 0], [1, 3], [1.3, 3.2], [0.6, 4.4], [0, 4.6]], BRASS, { x: front - run * 0.78, y: top + 0.8, z }, 12);
  k.tube(0.4, 0.4, 3, BRASS, { x: -f + cab + 2, y: top + 1, z: 4 }, 8).as();
  if (!c.tank) for (const s of SIDES) handrail(k, front - run * 0.95, front - 2, axis + r * 0.62, s * (r * 0.85 + 1));
  // Tanks.
  const from = front - run * 0.97, to = front - smoke * (c.tank === "pannier" ? 0.1 : 0.9), long = to - from, middle = (from + to) / 2;
  if (c.tank === "pannier") {
    for (const s of SIDES) k.as("paint").box(long, 18, 8, green, { x: middle, y: 26, z: s * 11.6 }).as();
    for (let x = from + 9; x < to - 4; x += long / 5) k.as("paint").box(0.5, 17.4, 23.6 + 8, black ? 0x26282a : green, { x, y: 26.3 }).as();
    lining(k, from + 2, to - 2, 28, 42, 15.7, line);
    k.as("brass").tube(2.2, 2.6, 2.4, BRASS, { x: middle + long * 0.32, y: 43.6, z: -10 }).as();
    for (const s of SIDES) handrail(k, from + 4, to - 4, 45, s * 14);
  }
  if (c.tank === "saddle") {
    k.as("paint").add(new THREE.CylinderGeometry(r + 4.6, r + 4.6, long, 40, 1, false, Math.PI * 0.42, Math.PI * 1.16).rotateZ(Math.PI / 2).rotateX(Math.PI * 1.0), green, { x: middle, y: axis });
    for (const x of [from + 1, to - 1]) k.lie(r + 4.5, 1, green, { x, y: axis + 0.2 }, 24);
    for (const x of [from + 4, to - 4]) k.add(new THREE.TorusGeometry(r + 4.6, 0.3, 5, 40, Math.PI * 1.1).rotateZ(-0.16).rotateY(Math.PI / 2), line, { x, y: axis });
    k.tube(2.4, 2.8, 2.6, green, { x: middle + long * 0.2, y: axis + r + 4 }).as();
    for (const s of SIDES) handrail(k, from + 4, to - 4, axis + 6, s * (r + 4.6));
  }
  if (c.deflectors) for (const s of SIDES) k.as("paint").add(wall([0, 0, 24, 18], [[2, 4, 9, 3]], 0.8), green, { x: f - 17, y: 28, z: s * 14.6 - 0.4 }).as();
  // Cab: sides with a window, a front with two more, and a curved roof with a rain strip.
  const back = -f, mid = back + cab / 2;
  for (const s of SIDES) {
    k.as("paint").add(wall([0, 0, cab, 28], [[cab * 0.08, 7.4, cab * 0.42, 9]], 1), green, { x: mid, y: plate + 14, z: s * 14.8 - 0.5 });
    k.as("brass").add(wall([cab * 0.08, 7.4, cab * 0.42 + 1.4, 10.4], [[cab * 0.08, 7.4, cab * 0.42, 9]], 0.4), BRASS, { x: mid, y: plate + 14, z: s * 15.4 - 0.2 });
    k.as("metal").tube(0.4, 0.4, 19, STEEL, { x: back - 0.6, y: plate + 1, z: s * 14.6 }, 6);
  }
  k.as("paint").add(wall([0, 0, 29, 28], [[-9.4, 7.6, 6.4, 8], [9.4, 7.6, 6.4, 8]], 1), green, { x: back + cab - 1, y: plate + 14, turn: Math.PI / 2 }).add(along(arc(32.5, 6, 0, 1), cab + 5), DARK, { x: mid - 0.5, y: 45.4 });
  for (const s of SIDES) k.box(cab + 4, 0.5, 0.6, DARK, { x: mid, y: 47.4, z: s * 13.4 });
  k.as().box(cab - 2, 0.8, 28, 0x4a3a2c, { x: mid, y: plate });
  if (c.tank) k.as("paint").add(wall([0, 0, 29, 28], [[-7, 7.6, 7, 7], [7, 7.6, 7, 7]], 1), green, { x: back, y: plate + 14, turn: Math.PI / 2 }).as();
  k.as("metal").add(new THREE.CylinderGeometry(r * 0.9, r * 0.9, 2, 28).rotateZ(Math.PI / 2), 0x232527, { x: back + cab - 3, y: axis }).as();
  g.box(0.3, 7.6, 6.2, 0xffffff, { x: back + cab - 0.6, y: plate + 17.8, z: -9.4 }).box(0.3, 7.6, 6.2, 0xffffff, { x: back + cab - 0.6, y: plate + 17.8, z: 9.4 });
  lining(k, back + 2, back + cab - 2, plate + 1.6, plate + 13, 15.4, line);
  // Splashers over the drivers, sandboxes and lamp irons.
  if (c.wheel > 9.2) for (const d of c.driving) for (const s of SIDES) k.as("paint").add(new THREE.CylinderGeometry(c.wheel + 1.6, c.wheel + 1.6, 4.6, 32, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), green, { x: f - d, y: c.wheel + 0.4, z: s * 11.5 }).as("brass").add(new THREE.TorusGeometry(c.wheel + 1.7, 0.35, 5, 28, Math.PI), black ? DARK : BRASS, { x: f - d, y: c.wheel + 0.4, z: s * 13.8 }).as();
  k.as("paint").tube(1.5, 1.7, 4.6, WHITE, { x: f - 3, y: plate, z: 0 }, 12).as("brass").add(new THREE.CylinderGeometry(1.1, 1.1, 0.8, 14).rotateZ(Math.PI / 2), BRASS, { x: f - 1.3, y: plate + 2.4 }).as();
  buffers(k, c.tank ? [-f - 1, f + 1] : [f + 1]);
  // Cylinders, wheels and rods. The two sides are a quarter turn apart.
  const r1 = c.wheel, crank = r1 * 0.45, lead = c.driving[Math.min(1, c.driving.length - 1)], cylinder = f - Math.max(16, (c.leading ? (c.leading[0] + (c.leading[1] ?? c.leading[0] + 16)) / 2 : first - r1 - 11));
  axles(group, m, moves, c.driving.map((x) => f - x), r1, r1 > 11 ? 18 : 13, black ? DARK : green, crank);
  if (c.leading) axles(group, m, moves, c.leading.map((x) => f - x), 5.5, 9, black ? DARK : green);
  const outside = Math.abs(f - lead - cylinder) > 30 && !c.tank;
  for (const s of SIDES) {
    if (outside) k.as("paint").lie(4.4, 15, black ? DARK : green, { x: cylinder, y: r1 + 1, z: s * 13.4 }, 18).as("metal").lie(3.6, 16.4, GREY, { x: cylinder, y: r1 + 1, z: s * 13.4 }, 16).box(22, 0.8, 1, STEEL, { x: cylinder - 18, y: r1 + 2.6, z: s * 13.6 }).box(22, 0.8, 1, STEEL, { x: cylinder - 18, y: r1 - 1.8, z: s * 13.6 }).as();
    const rod = kit().as("metal").box(last - first + 3, 1.7, 0.8, STEEL, { y: -0.85 }).at({ scale: 0.1 });
    for (const d of c.driving) rod.add(new THREE.CylinderGeometry(1.5, 1.5, 1.2, 14).rotateX(Math.PI / 2), STEEL, { x: (first + last) / 2 - d });
    const coupling = rod.mesh(m.body), phase = s > 0 ? 0 : Math.PI / 2, reach = Math.abs(cylinder - 24 - (f - lead));
    group.add(coupling);
    const main = outside ? kit().as("metal").box(reach, 1.5, 0.7, STEEL, { x: reach / 2, y: -0.75 }).add(new THREE.CylinderGeometry(1.6, 1.6, 1.2, 14).rotateX(Math.PI / 2), STEEL).box(3.4, 3.4, 1.6, GREY, { x: reach, y: -1.7 }).mesh(m.body) : null;
    const piston = outside ? kit().as("metal").lie(0.6, 18, STEEL, { x: 9 }, 8).mesh(m.body) : null;
    if (main && piston) group.add(main, piston);
    moves.push((rolled) => {
      const a = phase - rolled / r1, x = Math.cos(a) * crank, y = Math.sin(a) * crank;
      coupling.position.set((f - (first + last) / 2 + x) / 10, (r1 + y) / 10, s * 1.24);
      if (!main || !piston) return;
      const tilt = -Math.asin((y - 0) / reach);
      main.position.set((f - lead + x) / 10, (r1 + y) / 10, s * 1.34);
      main.rotation.z = tilt;
      piston.position.set((f - lead + x + Math.cos(tilt) * reach) / 10, (r1 + 0.4) / 10, s * 1.34);
    });
  }
  // Brake gear between the wheels.
  for (const d of c.driving) for (const s of SIDES) k.box(1.2, 7, 1.4, FRAME, { x: f - d - r1 - 1.2, y: 3, z: s * 9.2, roll: 0.12 });
}

function tender(k: FineKit, group: THREE.Group, m: Materials, moves: Moves, length: number, colour: number) {
  const L = length - 6;
  k.box(L, 1, 31, DARK, { y: 16.5 }).as("paint").box(L - 2, 17, 29, colour, { y: 17.5 }).as();
  for (const z of [-15, 15]) k.box(L, 8.5, 1.2, FRAME, { y: 8, z });
  // Flared top, coal space and water filler.
  const flare = new THREE.Shape([[-14.5, 0], [-17, 3.6], [-16.4, 3.8], [-13.7, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
  k.as("paint").add(along(flare, L - 2), colour, { y: 34.4 }).add(along(flare, L - 2), colour, { y: 34.4, turn: Math.PI }).box(1, 4, 30, colour, { x: L * 0.42, y: 34 }).box(1, 4, 30, colour, { x: -L * 0.2, y: 34 }).as();
  heap(k, L * 0.58, 26, 34, 7, 0x1c1d20, L * 0.11);
  k.as("metal").tube(3, 3.2, 2.6, colour, { x: -L * 0.36, y: 34.4 }).as();
  lining(k, -L / 2 + 4, L / 2 - 4, 20, 32, 14.6, GOLD);
  for (const x of [-L / 3, 0, L / 3]) for (const s of SIDES) {
    k.box(4, 4.4, 1.6, GREY, { x, y: 5, z: s * 15.6 });
    for (let i = 0; i < 4; i++) k.as("metal").box(13 - i * 2.8, 0.55, 1.3, 0x3a3d40, { x, y: 10 + i * 0.6, z: s * 15.9 }).as();
  }
  for (const s of SIDES) k.as("metal").tube(0.4, 0.4, 14, STEEL, { x: L / 2 - 1, y: 19, z: s * 14.8 }, 6).as().box(7, 0.7, 3, DARK, { x: L / 2 - 4, y: 5, z: s * 14.6 });
  for (let i = 0; i < 6; i++) k.as("metal").box(0.5, 0.5, 5, GREY, { x: -L / 2 + 0.3, y: 19 + i * 2.6, z: 9 }).as();
  axles(group, m, moves, [-L / 3, 0, L / 3], 7, 10, colour);
  buffers(k, [-L / 2 - 1]);
}

function bogie(k: FineKit, group: THREE.Group, m: Materials, moves: Moves, x: number, spread: number[], r: number) {
  const half = Math.max(...spread) + 7;
  for (const s of SIDES) {
    k.box(half * 2, 2.8, 1.4, FRAME, { x, y: r + 1.4, z: s * 12.4 });
    for (const d of spread) {
      k.box(3.8, 4.4, 2, GREY, { x: x + d, y: r - 2.4, z: s * 13 });
      for (const o of [-3.8, 3.8]) k.as("metal").turned(Array.from({ length: 13 }, (_, i): [number, number] => [i % 2 ? 1.5 : 1, i * 0.32]), 0x3a3d40, { x: x + d + o, y: r - 1.6, z: s * 13 }, 10).as();
    }
    k.box(8, 1, 2, FRAME, { x, y: r - 2.6, z: s * 13 });
  }
  k.box(6, 3, 26, FRAME, { x, y: r + 1 });
  axles(group, m, moves, spread.map((d) => x + d), r, 0, FRAME);
}

function coach(k: FineKit, g: FineKit, group: THREE.Group, m: Materials, moves: Moves, c: Coach) {
  const L = c.length - 12, w = 36, n = c.windows ?? 11, gap = (L - 24) / n, pullman = c.windows === 9, seat = pullman ? 0x8a3b32 : c.upper === 0xdfe0da ? 0x35608a : 0x6d3a2c;
  const panes = Array.from({ length: n - (c.brake ? 3 : 0) }, (_, i): [number, number, number, number] => [-L / 2 + 12 + gap * (i + (c.brake ? 3.5 : 0.5)), 0.4, gap * 0.7, 9]);
  for (const s of SIDES) {
    const z = s * (w / 2 - 0.6) - 0.6;
    // Below the waist a plain panel, above it real openings with glass set back in them.
    k.as("paint").box(L, 15, 1.2, c.lower, { y: 10, z: z + 0.6 }).add(wall([0, 0, L, 14], panes, 1.2), c.upper, { y: 32, z });
    for (const p of panes) k.as(pullman ? "brass" : "metal").add(wall([p[0], p[1], p[2] + 1, p[3] + 1], [p], 0.35), pullman ? BRASS : 0xc9ccc9, { y: 32, z: s * (w / 2 + 0.05) - 0.17 });
    for (const [x, y, pw, ph] of panes) {
      g.box(pw, ph, 0.3, 0xffffff, { x, y: 32 + y - ph / 2, z: s * (w / 2 - 1) });
      if (!pullman) k.as("metal").box(pw, 0.5, 0.5, 0xc9ccc9, { x, y: 34.4, z: s * (w / 2 - 0.4) });
    }
    k.as("paint");
    if (c.line) for (const y of [24.2, 11.4]) k.box(L, y > 20 ? 1.1 : 0.5, 0.3, c.line, { y, z: s * (w / 2 + 0.05) });
    // Doors: a fine gap all round, hinges, a handle and a grab rail.
    for (const x of [-L / 2 + 6, L / 2 - 6, ...(c.brake ? [-L / 2 + 34, -L / 2 + 47] : [])]) {
      for (const o of [-4.4, 4.4]) k.as("metal").box(0.35, 27, 0.3, 0x15161a, { x: x + o, y: 11, z: s * (w / 2 + 0.02) });
      k.box(8.8, 0.35, 0.3, 0x15161a, { x, y: 37.8, z: s * (w / 2 + 0.02) }).as("brass").box(1.7, 0.5, 0.9, BRASS, { x: x + 3, y: 23, z: s * (w / 2 + 0.4) }).tube(0.25, 0.25, 7, BRASS, { x: x + 5.6, y: 21, z: s * (w / 2 + 0.6) }, 6).as();
      k.box(9, 0.7, 2.4, DARK, { x, y: 7, z: s * (w / 2 - 0.4) });
    }
    k.as("metal").box(L, 0.5, 0.9, c.roof, { y: 39.2, z: s * (w / 2 + 0.2) }).as().box(L, 2.6, 1.4, DARK, { y: 7.8, z: s * (w / 2 - 2.6) });
    // Truss rods and boxes under the floor.
    k.as("metal").box(L * 0.34, 0.8, 0.8, DARK, { y: 2.4, z: s * 13 });
    for (const e of SIDES) k.box(20, 0.8, 0.8, DARK, { x: e * (L * 0.17 + 9.4), y: 5, z: s * 13, roll: e * 0.27 }).box(0.8, 5.4, 0.8, DARK, { x: e * L * 0.12, y: 2.6, z: s * 13 });
    k.as().box(24, 6, 6, FRAME, { x: -L * 0.05, y: 2.6, z: s * 11 }).as("metal").lie(2.4, 16, GREY, { x: L * 0.12, y: 5, z: s * 6 }, 12).as();
  }
  k.box(L, 1.4, w - 4, 0x4a3a2c, { y: 9.4 }).as("paint");
  for (const s of SIDES) k.add(wall([0, 0, w - 0.4, 29], [[0, -2, 9, 21]], 1.2), c.lower, { x: s * (L / 2 - 0.6) - 0.6, y: 24.5, turn: Math.PI / 2 });
  // Roof, with its seams, vents and rain strips.
  const top = arc(w + 0.6, 11.4, 0.5, 0);
  k.as("metal").add(along(top, L + 0.6), c.roof, { y: 39 });
  for (let x = -L / 2 + 17; x < L / 2; x += 34) k.add(along(arc(w + 1, 11.7, 0.6, 0), 0.7), c.roof, { x, y: 39 });
  panes.forEach(([x], i) => { if (i % 2 === 0) k.add(new THREE.CapsuleGeometry(1.3, 3.4, 4, 10).rotateX(Math.PI / 2), c.roof, { x, y: 50.4, z: i % 4 ? 5 : -5 }); });
  k.as();
  for (const s of SIDES) {
    // Corridor connection.
    for (let i = 0; i < 4; i++) k.as("cloth").add(wall([0, 0, 15 - (i % 2), 28 - (i % 2)], [[0, 0, 10, 23]], 0.9), 0x1a1b1d, { x: s * (L / 2 + 0.5 + i * 1.1) - 0.4, y: 25, turn: Math.PI / 2 }).as();
    bogie(k, group, m, moves, s * (L / 2 - 38), [-16, 16], 6.5);
  }
  buffers(k, [-L / 2 - 0.5, L / 2 + 0.5], DARK);
  // Seats and tables, seen through the glass.
  panes.forEach(([x], i) => {
    for (const s of SIDES) {
      k.as("cloth").box(6, 5, 12, seat, { x: x + gap * 0.42 - 3, y: 11, z: s * 10 }).box(2, 13, 12, seat, { x: x + gap * 0.42, y: 11, z: s * 10 });
      if (i % 2 === 0) k.as("wood").box(8, 0.6, 11, 0x7a4d2c, { x: x - 1, y: 20, z: s * 10.5 }).as("paint").tube(1.1, 1.8, 2, 0xf3dfae, { x: x - 1, y: 22.5, z: s * 14 }, 10).as("brass").tube(0.3, 0.6, 2, BRASS, { x: x - 1, y: 20.6, z: s * 14 }, 8);
    }
  });
  k.as();
}

function diesel(k: FineKit, g: FineKit, group: THREE.Group, m: Materials, moves: Moves, length: number) {
  const L = length - 10, blue = 0x1f4f78, yellow = 0xe9b01c, body = L - 34, h = 40, side = arc(36, h, 31, 0);
  k.as("paint").add(along(side, body), blue, { y: 11 }).as();
  k.box(L - 8, 2.4, 33, DARK, { y: 8.8 });
  for (const s of SIDES) {
    // Cab: a raked front with two windscreens in rubber, side windows, a door and a headcode panel.
    const e = s * (L / 2), from = body / 2 - 1, reach = L / 2 - from;
    // Slices of the body, each a little shorter and lower towards the front, make the rounded nose.
    const slices = 12, wide = (t: number) => 36 - 5 * t ** 3, tall = (t: number) => h - 7.4 * t ** 2.2;
    const pos: number[] = [], index: number[] = [], ring = 15, set = (t: number) => { for (let i = 0; i < ring; i++) {
      const u = (i / (ring - 1)) * 2 - 1, up = i === 0 || i === ring - 1, y = up ? 0 : tall(t) - (tall(t) - (31 - 5 * t ** 2)) * Math.pow(Math.abs((i - 7) / 6), 2.3), v = up ? Math.sign(u) : (i - 7) / 6;
      // The windscreens lean back above the waist.
      pos.push(s * (from + t * reach - t * Math.max(0, y - 20) * 0.32), 11 + y, (v * wide(t)) / 2);
    } };
    for (let n = 0; n <= slices; n++) { set(n / slices); if (n) for (let i = 0; i < ring - 1; i++) { const p = (n - 1) * ring + i, q = n * ring + i; index.push(p, q, p + 1, q, q + 1, p + 1); } }
    const shell = new THREE.BufferGeometry();
    shell.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    shell.setIndex(index);
    k.as("paint").add(shell, blue);
    const front = new THREE.BufferGeometry(), edge = pos.slice(-ring * 3), mid = [s * (L / 2 + 0.6), 11 + 17, 0], fan: number[] = [];
    for (let i = 0; i < ring; i++) { const j = (i + 1) % ring; fan.push(...mid, ...edge.slice(i * 3, i * 3 + 3), ...edge.slice(j * 3, j * 3 + 3)); }
    front.setAttribute("position", new THREE.Float32BufferAttribute(fan, 3));
    k.add(front, yellow).as();
    const lean = s * 0.31, face = (y: number) => s * (L / 2 - Math.max(0, y - 31) * 0.32);
    for (const z of [-7, 7]) {
      g.box(0.5, 9, 12, 0xffffff, { x: face(33) + s * 0.55, y: 33, z, roll: lean });
      k.as("cloth").add(wall([0, 0, 13.4, 10.4], [[0, 0, 12, 9]], 0.6).rotateY(Math.PI / 2).rotateZ(lean), 0x141517, { x: face(37.4) + s * 0.5, y: 37.3, z }).as("metal").box(0.4, 7, 0.4, 0x141517, { x: face(33) + s * 1.1, y: 33, z: z + 2, roll: lean }).as();
    }
    k.as("paint").box(0.8, 5.4, 15, 0x15171a, { x: e + s * 1, y: 22.5 });
    for (const z of [-4, 4]) k.as("paint").add(new THREE.CylinderGeometry(1.6, 1.6, 0.6, 16).rotateZ(Math.PI / 2), WHITE, { x: e + s * 1.4, y: 25.2, z });
    for (const z of [-12, 12]) k.as("metal").add(new THREE.CylinderGeometry(1.5, 1.5, 1, 16).rotateZ(Math.PI / 2), RED, { x: e + s * 1.2, y: 17, z }).tube(0.35, 0.35, 8, STEEL, { x: e + s * 1.3, y: 20, z: z * 1.1 }, 6);
    k.as();
    for (const z of SIDES) {
      g.box(8, 8, 0.6, 0xffffff, { x: s * (body / 2 + 4), y: 34, z: z * 17.4 });
      k.as("metal").add(wall([0, 0, 9.4, 9.4], [[0, 0, 8, 8]], 0.4), 0xc9ccc9, { x: s * (body / 2 + 4), y: 38, z: z * 17.8 - 0.2 });
      const door = s * (body / 2 - 8);
      for (const o of [-4.6, 4.6]) k.box(0.4, 31, 0.3, 0x12161a, { x: door + o, y: 12, z: z * 18.02 }).tube(0.35, 0.35, 16, STEEL, { x: door + o * 1.35, y: 16, z: z * 18.6 }, 6);
      k.as().box(8, 0.7, 2, DARK, { x: door, y: 5, z: z * 16.6 }).box(8, 0.7, 2, DARK, { x: door, y: 8, z: z * 16.6 });
      g.box(5.4, 7, 0.4, 0xffffff, { x: door, y: 33, z: z * 17.9 });
    }
    bogie(k, group, m, moves, s * (L / 2 - 52), [-20, 0, 20], 7);
  }
  // Grilles, engine room windows, tanks and roof fans.
  for (const z of SIDES) {
    for (const x of [-50, -16, 18, 52]) {
      k.as("metal").box(22, 10, 0.4, 0x14191d, { x, y: 28, z: z * 17.95 });
      for (let i = 0; i < 9; i++) k.box(21, 0.35, 0.9, 0x3b4952, { x, y: 28.7 + i * 1.05, z: z * 18.2, tilt: z * 0.5 });
      k.add(wall([0, 0, 23.4, 11.4], [[0, 0, 21.8, 9.8]], 0.6), 0x2b5c84, { x, y: 33, z: z * 18.2 - 0.3 }).as();
    }
    k.as("paint").box(body, 0.5, 0.3, 0x173a58, { y: 24, z: z * 18 }).as().box(L * 0.28, 8, 7, FRAME, { y: 2.4, z: z * 11.5 }).as("metal").lie(2.6, 20, GREY, { x: 0, y: 5.4, z: z * 5 }, 14).as();
  }
  for (const x of [-34, -8, 30]) {
    k.as("metal").turned([[8, 0], [8, 1], [7, 1.2], [6.6, 0.4], [0, 0.4]], 0x33393d, { x, y: 50.6 }, 28);
    for (let i = 0; i < 5; i++) k.box(14, 0.3, 0.5, 0x4a5257, { x, y: 51.4, z: 0, turn: (i / 5) * Math.PI });
  }
  k.box(16, 0.8, 9, 0x33393d, { x: 64, y: 50.4 }).as();
  buffers(k, [-L / 2 - 1.4, L / 2 + 1.4], DARK);
}

const MARKS: Record<string, [text: string, colour: string, height?: number]> = { arrows: ["ARROWS", "#fff"], texaco: ["TEXACO", "#fff"], ne: ["NE", "#fff", 9], bp: ["BP", "#f4e04d", 9], warrener: ["WARRENER", "#fff"], blidworth: ["BLIDWORTH", "#fff"], stevenson: ["STEVENSON", "#fff"], ronuk: ["RONUK", "#1d3f66"], pratts: ["PRATTS", "#fff"] };

function wagon(k: FineKit, group: THREE.Group, m: Materials, moves: Moves, c: Wagon, name: string) {
  const L = c.length - 14, spread = L * 0.3;
  for (const s of SIDES) {
    k.as("wood").box(L, 3.6, 1.6, 0x2c2723, { y: 12, z: s * 12.6 }).as();
    for (const x of [-spread, spread]) {
      // Axleguard, axlebox and leaf spring.
      k.as("metal").add(new THREE.ExtrudeGeometry(new THREE.Shape([[-6, 7], [6, 7], [2, 0], [-2, 0]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: 0.6, bevelEnabled: false }), FRAME, { x, y: 5, z: s * 12.6 - 0.3 }).as().box(3, 3.4, 2, GREY, { x, y: 5, z: s * 13.4 });
      for (let i = 0; i < 4; i++) k.as("metal").box(11 - i * 2.2, 0.5, 1.2, 0x3a3d40, { x, y: 8.8 + i * 0.6, z: s * 13.6 }).as();
    }
    k.as("metal").box(L * 0.42, 0.7, 0.6, 0xc9ccc9, { x: L * 0.12, y: 7.4, z: s * 14.6, roll: 0.05 }).box(3, 5, 1, FRAME, { x: spread - 8, y: 4, z: s * 10.4 }).box(3, 5, 1, FRAME, { x: -spread + 8, y: 4, z: s * 10.4 }).as();
  }
  k.as("wood").box(L, 1.4, 27, 0x3a322b, { y: 14.6 }).as();
  axles(group, m, moves, [-spread, spread], 6.5, c.kind === "tank" ? 0 : 8, FRAME);
  if (c.kind === "tank") {
    const l = L - 4, r = 13.4;
    k.as("paint").turned([[0, -l / 2 - 1.6], [r * 0.6, -l / 2 - 1], [r * 0.93, -l / 2 + 0.6], [r, -l / 2 + 2.4], [r, l / 2 - 2.4], [r * 0.93, l / 2 - 0.6], [r * 0.6, l / 2 + 1], [0, l / 2 + 1.6]], c.colour, { y: 31, roll: Math.PI / 2 }, 44);
    if (c.band) k.lie(r + 0.15, L * 0.5, c.band, { y: 31 }, 26);
    k.as("metal");
    for (const x of [-l * 0.36, 0, l * 0.36]) k.lie(r + 0.3, 1, 0x2d2f31, { x, y: 31 }, 26);
    k.turned([[4.2, 0], [4.2, 3.4], [4.8, 3.6], [4.8, 4.4], [3, 5.2], [0, 5.4]], c.colour, { y: 43.4 });
    for (const x of [-l * 0.36, l * 0.36]) k.box(3, 5, 22, FRAME, { x, y: 15 });
    for (const x of [6, 10]) for (const s of SIDES) k.box(0.5, 28, 0.5, GREY, { x, y: 17, z: s * 13.8 });
    for (let i = 0; i < 9; i++) for (const s of SIDES) k.box(4.4, 0.4, 0.4, GREY, { x: 8, y: 18.6 + i * 3, z: s * 13.8 });
    k.as();
  } else {
    const van = c.kind === "van", h = van ? 25 : 17.5, w = 31;
    for (const s of SIDES) {
      k.as("planks").box(L, h, 1.4, c.colour, { y: 16, z: s * (w / 2 - 0.7) }).box(1.4, h, w, c.colour, { x: s * (L / 2 - 0.7), y: 16 });
      k.as("metal");
      for (const x of [-L / 2 + 0.8, -L * 0.16, L * 0.16, L / 2 - 0.8]) k.box(1.4, h, 0.7, van ? c.colour : 0x26282a, { x, y: 16, z: s * (w / 2 + 0.2) });
      for (const z of [-w / 2 + 0.8, -5, 5, w / 2 - 0.8]) k.box(0.7, h, 1.4, van ? c.colour : 0x26282a, { x: s * (L / 2 + 0.2), y: 16, z });
      if (van) {
        k.as("planks").box(L * 0.3, h - 3, 0.8, c.band ?? c.colour, { y: 17, z: s * (w / 2 + 0.5) }).as("metal");
        for (const e of SIDES) k.box(0.9, h - 1, 0.5, c.colour, { x: e * L * 0.32, y: 16.5, z: s * (w / 2 + 0.2), roll: e * 0.35 });
        for (const y of [20, 35]) k.box(L * 0.3, 0.9, 0.5, 0x26282a, { y, z: s * (w / 2 + 1) });
      } else k.box(L, 0.7, 2, 0x26282a, { y: 16 + h, z: s * (w / 2 - 0.7) }).box(0.7, 0.7, w, 0x26282a, { x: s * (L / 2 - 0.7), y: 16 + h });
      k.as();
    }
    if (van) k.as("metal").add(along(arc(w + 3, 6.6, 0.6, 0), L + 2), c.roof ?? 0x8d8f90, { y: 40.9 }).add(along(arc(w + 3.4, 6.9, 0.7, 0), 0.8), c.roof ?? 0x8d8f90, { x: -L * 0.2, y: 40.6 }).add(along(arc(w + 3.4, 6.9, 0.7, 0), 0.8), c.roof ?? 0x8d8f90, { x: L * 0.2, y: 40.6 }).as();
    else heap(k, L - 3, w - 3, 29, 6, c.load ?? 0x1c1d20);
  }
  buffers(k, [-L / 2 - 0.5, L / 2 + 0.5], 0x2c2723);
  const mark = MARKS[name];
  if (mark) lettering(group, mark[0], c.kind === "tank" ? -L * 0.12 : c.kind === "van" ? -L * 0.33 : 0, c.kind === "tank" ? 31 : c.kind === "van" ? 28 : 24.6, c.kind === "tank" ? 13.75 : 16.3, Math.min(mark[2] ?? 7, (L * (c.kind === "van" ? 0.32 : 0.8)) / (mark[0].length * 0.62)), mark[1]);
}

export function buildFine(item: Item, m: Materials, name = ""): Vehicle {
  const k = kit(), g = kit(), group = new THREE.Group(), moves: Moves = [];
  let glazed = true;
  if (item.kind === "steam") steam(k, g, group, m, moves, item);
  else if (item.kind === "coach") coach(k, g, group, m, moves, item);
  else if (item.kind === "diesel") diesel(k, g, group, m, moves, item.length);
  else {
    glazed = false;
    if (item.kind === "tender") tender(k, group, m, moves, item.length, item.colour);
    else wagon(k, group, m, moves, item, name);
  }
  group.add(k.mesh(m.body));
  if (glazed) group.add(g.mesh(m.glass, false));
  const roll = (cm: number) => moves.forEach((move) => move(cm * 10));
  roll(0);
  return { group, length: item.length / 10, reach: (item.length / 10) * (item.kind === "coach" || item.kind === "diesel" ? 0.34 : 0.28), roll, seats: item.kind === "coach" };
}
