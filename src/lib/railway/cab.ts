import * as THREE from "three";
import { Kit } from "./kit";

// The inside of a cab, built round the driver's eyes at the origin, looking along -z. Sizes are arbitrary:
// it sits so close to the camera that only the angles matter.

const BLACK = 0x17181a, BRASS = 0xc99a3b, COPPER = 0xb0683c, STEEL = 0x9a9ea0, CREAM = 0xe4dcc0;

type Hole = [x: number, y: number, w: number, h: number];

/** A wall in the x-y plane with rounded windows in it. */
function wall([x, y, w, h]: Hole, holes: Hole[], depth = 0.05) {
  const box = (path: THREE.Path, [cx, cy, bw, bh]: Hole, r: number) => {
    const [l, b, rt, t] = [cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2];
    path.moveTo(l + r, b).lineTo(rt - r, b).quadraticCurveTo(rt, b, rt, b + r).lineTo(rt, t - r).quadraticCurveTo(rt, t, rt - r, t).lineTo(l + r, t).quadraticCurveTo(l, t, l, t - r).lineTo(l, b + r).quadraticCurveTo(l, b, l + r, b);
  };
  const shape = new THREE.Shape();
  box(shape, [x, y, w, h], 0.001);
  for (const hole of holes) { const p = new THREE.Path(); box(p, hole, Math.min(hole[2], hole[3]) * 0.16); shape.holes.push(p); }
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 8 });
}

function face(label: string, marks: number) {
  const c = document.createElement("canvas"), g = c.getContext("2d")!;
  c.width = c.height = 128;
  g.fillStyle = "#f2efe4";
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = g.fillStyle = "#1b1c1e";
  g.lineWidth = 3;
  for (let i = 0; i <= marks; i++) {
    const a = Math.PI * (0.75 + (1.5 * i) / marks);
    g.beginPath();
    g.moveTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44);
    g.lineTo(64 + Math.cos(a) * 54, 64 + Math.sin(a) * 54);
    g.stroke();
  }
  g.font = "bold 17px sans-serif";
  g.textAlign = "center";
  g.fillText(label, 64, 100);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class CabInterior {
  readonly group = new THREE.Group();
  readonly key: string;
  private readonly paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide });
  private readonly dials: THREE.MeshStandardMaterial[] = [];
  private readonly fire = new THREE.MeshStandardMaterial({ color: 0x2a0e04, emissive: 0xff6a1c, emissiveIntensity: 1.6 });
  private readonly speed: THREE.Object3D;
  private readonly handle = new THREE.Group();

  constructor(style: "steam" | "diesel", colour: number) {
    this.key = `${style}${colour}`;
    const k = new Kit();
    this.speed = style === "steam" ? this.steam(k, colour) : this.diesel(k, colour);
    this.group.add(k.mesh(this.paint, false), this.handle);
  }

  /** Behind the right-hand window, where a Great Western driver stands, with the boiler running out ahead. */
  private steam(k: Kit, colour: number) {
    const x = -0.62, windows: Hole[] = [[x - 0.62, 0.06, 0.66, 0.78], [x + 0.62, 0.06, 0.66, 0.78]];
    this.shell(k, x, 1.3, windows, CREAM, BRASS);
    // Boiler, chimney, dome and safety valve, seen through the windows.
    k.add(new THREE.CylinderGeometry(0.56, 0.6, 7, 28).rotateX(Math.PI / 2), colour, { x, y: -0.66, z: -5.1 });
    for (const z of [-3, -4.6, -6.2]) k.add(new THREE.CylinderGeometry(0.6, 0.6, 0.07, 28).rotateX(Math.PI / 2), BRASS, { x, y: -0.66, z });
    k.tube(0.2, 0.24, 0.36, BRASS, { x, y: -0.14, z: -3.7 }).tube(0.21, 0.17, 0.55, BLACK, { x, y: -0.16, z: -7.6 }).tube(0.24, 0.24, 0.06, COPPER, { x, y: 0.36, z: -7.6 });
    // Backhead, with the firehole at the bottom.
    k.add(new THREE.CylinderGeometry(0.66, 0.66, 0.16, 32).rotateX(Math.PI / 2), 0x232527, { x, y: -0.72, z: -1.4 }).box(1.32, 0.7, 0.16, 0x232527, { x, y: -1.42, z: -1.4 });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.15), this.fire);
    glow.position.set(x, -1.0, -1.31);
    this.group.add(glow);
    k.box(0.46, 0.05, 0.05, STEEL, { x, y: -0.91, z: -1.3 }).box(0.46, 0.05, 0.05, STEEL, { x, y: -1.12, z: -1.3 });
    // Pipes, gauge glass and valves.
    for (const [px, r, c] of [[-0.44, 0.022, COPPER], [-0.36, 0.016, COPPER], [0.42, 0.022, COPPER], [0.5, 0.016, BRASS]] as const) k.tube(r, r, 1.1, c, { x: x + px, y: -1.2, z: -1.27 }, 10);
    k.tube(0.03, 0.03, 0.3, 0xcfe6ea, { x: x + 0.2, y: -0.62, z: -1.27 }, 10);
    for (const y of [-0.64, -0.34]) k.box(0.1, 0.05, 0.08, BRASS, { x: x + 0.2, y, z: -1.27 });
    for (const [vx, vy] of [[-0.24, -0.72], [0.36, -0.78]]) k.add(new THREE.TorusGeometry(0.06, 0.014, 8, 18), 0xa3231f, { x: x + vx, y: vy, z: -1.22 });
    k.lie(0.022, 1.2, BRASS, { x, y: -0.2, z: -1.28 }, 10);
    this.dial("STEAM", 8, 0.13, x - 0.14, -0.38, -1.27, 0.35);
    // Regulator: a long handle across the backhead.
    this.handle.add(new Kit().box(0.055, 0.6, 0.04, STEEL, { y: -0.08 }).add(new THREE.SphereGeometry(0.05, 12, 10), 0xa3231f, { y: 0.52 }).add(new THREE.SphereGeometry(0.06, 12, 10), BRASS).mesh(this.paint, false));
    this.handle.position.set(x + 0.06, -0.66, -1.18);
    return this.dial("MPH", 9, 0.15, 0.36, -0.42, -1.27, 0);
  }

  /** At the left-hand end of the desk. */
  private diesel(k: Kit, colour: number) {
    const x = 0.6;
    this.shell(k, x, 1.35, [[x - 0.64, 0.12, 1.14, 0.66], [x + 0.64, 0.12, 1.14, 0.66]], 0xa9b8b4, 0x24282a);
    // The nose of the loco, just in sight.
    k.box(2.6, 0.1, 0.5, colour, { x, y: -0.72, z: -1.95 });
    // Desk with a sloping panel.
    k.box(2.6, 0.06, 0.62, 0x3a3f42, { x, y: -0.62, z: -1.2 }).box(2.6, 0.7, 0.5, 0x5c6a6a, { x, y: -1.32, z: -1.24 });
    k.box(1.5, 0.3, 0.04, 0x23282b, { x: -0.1, y: -0.55, z: -1.36, tilt: -0.35 });
    [0x3fae5a, 0xd8b21c, 0xb3261e].forEach((c, i) => k.tube(0.025, 0.025, 0.05, c, { x: 0.5 + i * 0.1, y: -0.56, z: -1.05 }));
    for (const side of [-0.3, 1.5]) k.box(0.02, 0.5, 0.02, BLACK, { x: side, y: -0.2, z: -1.42, roll: 0.5 });
    k.tube(0.05, 0.06, 0.05, BLACK, { x: -0.5, y: -0.56, z: -1.02 }).box(0.03, 0.03, 0.24, STEEL, { x: -0.5, y: -0.5, z: -0.96 });
    this.handle.add(new Kit().box(0.03, 0.03, 0.24, STEEL, { z: 0.08 }).add(new THREE.SphereGeometry(0.04, 12, 10), BLACK, { z: 0.2 }).tube(0.06, 0.07, 0.05, BLACK, { y: -0.04 }).mesh(this.paint, false));
    this.handle.position.set(0.28, -0.5, -1.02);
    this.dial("BRAKE", 6, 0.1, -0.36, -0.42, -1.3, 0.6);
    this.dial("AMPS", 8, 0.1, 0.3, -0.42, -1.3, 0.3);
    return this.dial("MPH", 10, 0.13, -0.03, -0.4, -1.3, 0);
  }

  /** Walls, roof and floor, with windows ahead and to the sides. */
  private shell(k: Kit, x: number, half: number, windows: Hole[], colour: number, trim: number) {
    k.add(wall([x, -0.35, half * 2, 2.5], windows), colour, { z: -1.5 });
    for (const [wx, wy, w, h] of windows) k.add(wall([wx, wy, w + 0.07, h + 0.07], [[wx, wy, w, h]], 0.03), trim, { z: -1.44 });
    for (const s of [-1, 1]) {
      k.add(wall([0.2, -0.35, 2.6, 2.5], [[0.35, 0.12, 0.95, 0.66]]), colour, { x: x + s * half, turn: Math.PI / 2 });
      k.box(0.06, 0.05, 1.05, 0x6b4a33, { x: x + s * (half - 0.03), y: -0.26, z: -0.35 });
    }
    k.box(half * 2, 0.05, 2.7, 0xd6d0bb, { x, y: 0.72, z: -0.2 }).box(half * 2, 0.05, 2.7, 0x4a3a2c, { x, y: -1.55, z: -0.2 });
    for (const z of [-1, -0.3]) k.box(half * 2, 0.05, 0.05, 0xb7b19c, { x, y: 0.68, z });
    k.add(wall([x, -0.35, half * 2, 2.5], [[x, 0.05, 1.1, 0.7]]), colour, { z: 1.1 });
  }

  private dial(label: string, marks: number, r: number, x: number, y: number, z: number, at: number) {
    const material = new THREE.MeshStandardMaterial({ map: face(label, marks), roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.1 });
    material.emissiveMap = material.map;
    this.dials.push(material);
    const plate = new THREE.Mesh(new THREE.CircleGeometry(r, 32), material), needle = new THREE.Group();
    plate.position.set(x, y, z);
    needle.position.set(x, y, z + 0.012);
    needle.add(new Kit().box(r * 0.07, r * 0.75, 0.004, 0xa3231f).mesh(this.paint, false));
    const rim = new Kit().add(new THREE.TorusGeometry(r, r * 0.12, 10, 32), BRASS, { x, y, z }).mesh(this.paint, false);
    this.group.add(plate, needle, rim);
    needle.rotation.z = Math.PI * (0.75 - 1.5 * at);
    return needle;
  }

  /** Moves the controls and lights the cab. */
  set(throttle: number, mph: number, lamps: boolean, light: number) {
    this.speed.rotation.z = Math.PI * (0.75 - 1.5 * Math.min(1, mph / 90));
    if (this.key.startsWith("steam")) this.handle.rotation.z = 0.9 - Math.abs(throttle) * 1.5;
    else this.handle.rotation.y = 0.7 - throttle * 1.3;
    this.dials.forEach((d) => { d.emissiveIntensity = lamps ? 0.55 : 0.05 + light * 0.12; });
    this.fire.emissiveIntensity = 1.5 + Math.sin(performance.now() / 90) * 0.15 + Math.sin(performance.now() / 37) * 0.1;
  }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.dials.forEach((d) => { d.map!.dispose(); d.dispose(); });
    this.paint.dispose();
    this.fire.dispose();
  }
}
