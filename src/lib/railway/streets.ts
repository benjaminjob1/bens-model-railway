import * as THREE from "three";
import { Kit, type Place } from "./kit";
import type { Pt } from "./network";
import { climb, type Streets, type Traffic } from "./traffic";
import type { Materials } from "./trains";

// Roads, and the cars, people and crossing gates that move. All in centimetres in the scene, apart from the models themselves.

const SIDES = [-1, 1], ROAD = 0.2, ROAD_AT_RAILS = 0.92, HALF_ROAD = 1.85, ASPHALT = 0x77756f, WHITE = 0xf4f4f0;
const CARS = [[0xb3261e, "saloon"], [0xd8b21c, "estate"], [0x2f6fb0, "saloon"], [0x5b8f5a, "van"]] as const;
const COATS = [0xb23a2f, 0x2f5f73, 0xd2a63a, 0x4b5a3d, 0x6c4a6e, 0x30343a, 0xb8a88a], SKINS = [0xe3b596, 0xc99474, 0x8a5a40], LEGS = [0x2b2d33, 0x4a4038, 0x31405a], HAIR = [0x2a1d14, 0x6b4a2c, 0x9a9690, 0x3a332c];

type Crossing = Streets["crossing"];
/** Height of the road at this point, which is level with the rails where it goes over them. */
const height = (crossing: Crossing, [x, z]: Pt) => (crossing ? climb(Math.abs((x - crossing.at[0]) * crossing.along[1] - (z - crossing.at[1]) * crossing.along[0]), ROAD, ROAD_AT_RAILS) : ROAD);

/** A strip along a line, with its edges running down to the board. */
export function strip(line: Pt[], half: number, top: (p: Pt) => number) {
  const pos: number[] = [], index: number[] = [];
  line.forEach((p, i) => {
    const closed = Math.hypot(line[0][0] - line[line.length - 1][0], line[0][1] - line[line.length - 1][1]) < 0.01, n = line.length;
    const a = line[i ? i - 1 : closed ? n - 2 : 0], b = line[i < n - 1 ? i + 1 : closed ? 1 : n - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, y = top(p);
    for (const [o, h] of [[-half - 0.05, 0], [-half, y], [half, y], [half + 0.05, 0]]) pos.push(p[0] + nx * o, h, p[1] + nz * o);
    if (i) for (let k = 0; k < 3; k++) { const q = (i - 1) * 4 + k, r = i * 4 + k; index.push(q, q + 1, r, r, q + 1, r + 1); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  return g;
}

/** Everything that stays still: the road, its pavements and any lane that only leads up to the crossing. */
export function layRoads(k: Kit, m: Materials, streets: Streets, lanes: Pt[][] = []) {
  k.at();
  const { fine } = m;
  if (fine) fine.as(k, "concrete");
  const every = (p: Pt[]) => p.filter((_, i) => i % 3 === 0 || i === p.length - 1);
  if (streets.road) k.add(strip(every(streets.road), HALF_ROAD, (p) => height(streets.crossing, p)), fine ? 0x5c5a56 : ASPHALT);
  for (const lane of lanes) k.add(strip(lane, 3.1, (p) => height(streets.crossing, p)), fine ? 0x5c5a56 : ASPHALT);
  for (const { path, y } of streets.walks) if (y < 1) k.add(strip(every(path), 0.95, () => y), fine ? 0xa7a297 : 0xc9c4b6);
  if (fine) fine.as(k, "paint");
}

const HINGE = 3.8, REACH = 4.4;
/** One leaf of a gate, hinged at the origin and reaching along x, in millimetres. */
function leaf(m: Materials) {
  const { fine } = m, k = (fine?.kit() ?? new Kit()).at({ scale: 0.1 });
  if (fine) fine.lineside(k, k, "gate");
  else {
    for (const y of [8, 17, 26]) k.box(36, 2, 2, WHITE, { x: 19, y });
    for (const x of [2.5, 35.5]) k.box(2.5, 22, 2.2, WHITE, { x, y: 7 });
    k.box(8, 8, 2.8, 0xb3261e, { x: 19, y: 14.5 });
  }
  return k.mesh(m.paint);
}

/** Four leaves at a crossing. At 1 they are shut across the road, and at 0 across the track. */
export function buildGates(m: Materials, { at, along }: NonNullable<Crossing>) {
  const group = new THREE.Group(), first = leaf(m), leaves: { mesh: THREE.Mesh; shut: number; swing: number }[] = [];
  for (const s of SIDES) for (const side of SIDES) {
    const mesh = leaves.length ? new THREE.Mesh(first.geometry, first.material) : first;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.set(s * HINGE, 0.45, side * REACH);
    leaves.push({ mesh, shut: s > 0 ? Math.PI : 0, swing: (Math.PI / 2) * side * -s });
    group.add(mesh);
  }
  group.position.set(at[0], 0, at[1]);
  group.rotation.y = Math.atan2(-along[1], along[0]);
  return { group, set(gate: number) { const t = 1 - gate, ease = t * t * (3 - 2 * t); for (const l of leaves) l.mesh.rotation.y = l.shut + l.swing * ease; } };
}

interface CarModel { group: THREE.Group; wheels: THREE.Object3D[]; steer: THREE.Object3D[] }
const AXLES = [-1.55, 1.65];

function buildCar(m: Materials, n: number): CarModel {
  const { fine } = m, [colour, kind] = CARS[n % CARS.length], place: Place = { scale: 0.1 }, group = new THREE.Group();
  const paint = (fine?.kit() ?? new Kit()).at(place), glass = (fine?.kit() ?? new Kit()).at(place), wheel = (fine?.kit() ?? new Kit()).at(place);
  if (fine) { fine.car(paint, glass, colour, kind); fine.wheel(wheel); }
  else {
    paint.box(53, 7, 20, colour, { y: 3.5 }).box(50, 2, 18.6, colour, { y: 10.5 }).box(24, 1.4, 16.4, kind === "saloon" ? WHITE : colour, { x: -3, y: 19.2 }).box(kind === "van" ? 14 : 1.4, 7, 16.8, colour, { x: kind === "van" ? -15 : -3, y: 12.4 });
    for (const s of SIDES) paint.box(1, 2.2, 3.4, 0xfff3cf, { x: 26.4, y: 7, z: s * 6.6 }).box(1, 2, 3, 0xa31c14, { x: -26.4, y: 7, z: s * 6.8 }).box(1.6, 1.4, 20.6, 0xc9cccb, { x: s * 26.8, y: 4 });
    glass.box(kind === "saloon" ? 28 : 34, 6.8, 17, 0xffffff, { x: kind === "saloon" ? -3 : -6, y: 12.5 });
    if (kind !== "saloon") paint.box(12, 1.4, 16.4, colour, { x: -17, y: 19.2 });
    wheel.lie(4, 2.6, 0x1d1e1f, { turn: Math.PI / 2 }, 18).lie(2.2, 2.9, 0xc9cccb, { turn: Math.PI / 2 }, 14);
  }
  group.add(paint.mesh(m.paint), glass.mesh(m.glass, false));
  const one = wheel.mesh(m.paint), wheels: THREE.Object3D[] = [], steer: THREE.Object3D[] = [];
  for (const x of AXLES) for (const s of SIDES) {
    // The front wheels turn to steer. Each holds one that rolls.
    const mount = new THREE.Group(), roll = new THREE.Group(), mesh = new THREE.Mesh(one.geometry, one.material);
    mesh.castShadow = mesh.receiveShadow = true;
    if (s < 0) mesh.rotation.y = Math.PI;
    roll.add(mesh);
    mount.add(roll);
    mount.position.set(x, 0.4, s * 0.9);
    group.add(mount);
    wheels.push(roll);
    if (x > 0) steer.push(mount);
  }
  return { group, wheels, steer };
}

const HIP = 1.03, SHOULDER = 1.62;
/** People in the parts that move: the coat, head, hair or hat, two legs and two arms. */
function buildPeople(m: Materials, count: number) {
  const { fine } = m, kit = () => fine?.kit() ?? new Kit(), cloth = (k: Kit) => { if (fine) fine.as(k, "cloth"); return k; }, n = fine ? 14 : 9;
  const turned = (points: [number, number][], scale: [number, number, number] = [1, 1, 1]) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), n).scale(...scale);
  const coat = cloth(kit()).add(turned([[0, 0.82], [0.24, 0.82], [0.21, 1.2], [0.25, 1.55], [0.19, 1.7], [0.08, 1.76], [0, 1.76]], [0.68, 1, 1]), 0xffffff);
  const head = kit().tube(0.06, 0.07, 0.14, 0xffffff, { y: 1.72 }, 8).add(new THREE.SphereGeometry(0.145, 14, 10), 0xffffff, { y: 1.97, scale: [1, 1.1, 0.88] }).add(new THREE.SphereGeometry(0.03, 6, 5), 0xffffff, { x: 0.145, y: 1.96 });
  const hair = cloth(kit()).add(new THREE.SphereGeometry(0.158, 14, 7, 0, 6.3, 0, 1.5), 0xffffff, { x: -0.02, y: 1.99 });
  const hat = cloth(kit()).tube(0.25, 0.25, 0.03, 0xffffff, { y: 2.04 }, 14).tube(0.13, 0.155, 0.14, 0xffffff, { y: 2.05 }, 14);
  const leg = cloth(kit()).tube(0.1, 0.08, HIP - 0.06, 0xffffff, { y: 0.06 - HIP }, 8).box(0.29, 0.09, 0.13, 0x3a3634, { x: 0.05, y: -HIP });
  const arm = cloth(kit()).tube(0.075, 0.058, 0.62, 0xffffff, { y: -0.62 }, 8).add(new THREE.SphereGeometry(0.062, 8, 6), 0xd9a989, { y: -0.66 });
  const group = new THREE.Group(), rows = (k: Kit, each: number, tints: readonly number[]) => {
    const source = k.mesh(m.paint), mesh = new THREE.InstancedMesh(source.geometry, m.paint, count * each);
    for (let i = 0; i < count * each; i++) mesh.setColorAt(i, new THREE.Color(tints[(Math.floor(i / each) * 5 + (i >> 3)) % tints.length]));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  };
  const parts = { coat: rows(coat, 1, COATS), head: rows(head, 1, SKINS), hair: rows(hair, 1, HAIR), hat: rows(hat, 1, HAIR), leg: rows(leg, 2, LEGS), arm: rows(arm, 2, COATS) };
  const body = new THREE.Matrix4(), limb = new THREE.Matrix4(), none = new THREE.Matrix4().makeScale(0, 0, 0), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  return { group, place(i: number, x: number, y: number, z: number, way: number, gone: number, stride: number) {
    // A pace of 1.9 cm takes both legs through one swing.
    const swing = Math.sin((gone / 1.9) * Math.PI * 2) * 0.46 * stride, bob = -0.05 * stride * Math.sin((gone / 1.9) * Math.PI * 2) ** 2;
    body.compose(at.set(x, y + bob, z), turn.setFromAxisAngle(up, way), one);
    parts.coat.setMatrixAt(i, body); parts.head.setMatrixAt(i, body);
    parts.hair.setMatrixAt(i, i % 3 ? body : none); parts.hat.setMatrixAt(i, i % 3 ? none : body);
    SIDES.forEach((s, j) => {
      parts.leg.setMatrixAt(i * 2 + j, limb.makeRotationZ(s * swing).setPosition(0, HIP, s * 0.11).premultiply(body));
      parts.arm.setMatrixAt(i * 2 + j, limb.makeRotationZ(-s * swing * 0.85 + 0.04).setPosition(0, SHOULDER, s * 0.27).premultiply(body));
    });
  }, done() { for (const p of Object.values(parts)) p.instanceMatrix.needsUpdate = true; } };
}

/** The magnets hidden under the surface, drawn over everything so that they can be seen. */
function buildChain(length: number) {
  const count = Math.floor(length / 1.5), mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.34, 0.34, 0.12, 12), new THREE.MeshBasicMaterial({ color: 0xffc21a, transparent: true, opacity: 0.9, depthTest: false, toneMapped: false }), count);
  mesh.renderOrder = 5;
  mesh.frustumCulled = false;
  return { mesh, count };
}

export interface Shown { people: boolean; magnets: boolean }
export interface Moving { group: THREE.Group; /** Puts everything where the traffic now is. */ pose(t: Traffic, show: Shown): void }

export function buildMoving(m: Materials, streets: Streets, gatesAt = streets.crossing): Moving {
  const group = new THREE.Group(), cars = Array.from({ length: streets.road ? streets.cars : 0 }, (_, i) => buildCar(m, i)), gates = gatesAt && buildGates(m, gatesAt);
  const crowd = streets.walks.reduce((n, w) => n + w.people, 0), people = buildPeople(m, crowd), chains = new THREE.Group();
  const lines: ReturnType<typeof buildChain>[] = [], matrix = new THREE.Matrix4(), high = (p: Pt) => height(streets.crossing, p);
  group.add(...cars.map((c) => c.group), people.group, chains);
  if (gates) group.add(gates.group);
  return { group, pose(t, show) {
    const { road } = t;
    if (road) t.cars.forEach((car, i) => {
      const { group: g, wheels, steer } = cars[i], a = road.locate(car.s + AXLES[1]), b = road.locate(car.s + AXLES[0]), ya = high(a), yb = high(b), long = AXLES[1] - AXLES[0];
      const way = Math.atan2(-(a[1] - b[1]), a[0] - b[0]);
      g.rotation.set(0, way, Math.atan2(ya - yb, long), "YXZ");
      g.position.set(a[0] - (Math.cos(way) * AXLES[1]), yb + ((ya - yb) * -AXLES[0]) / long, a[1] + Math.sin(way) * AXLES[1]);
      for (const w of wheels) w.rotation.z = -car.gone / 0.4;
      const p = road.locate(car.s + AXLES[1] + 0.4), lead = Math.atan2(-(p[1] - a[1]), p[0] - a[0]) - way;
      for (const s of steer) s.rotation.y = THREE.MathUtils.clamp(Math.atan2(Math.sin(lead), Math.cos(lead)), -0.6, 0.6);
    });
    people.group.visible = show.people;
    if (show.people) {
      const chained = t.movement === "magnet";
      t.walkers.forEach((w, i) => {
        const { loop, y } = t.walks[w.walk], [ax, az] = loop.locate(w.s - 0.3), [bx, bz] = loop.locate(w.s + 0.3), l = Math.hypot(bx - ax, bz - az) || 1, dx = (bx - ax) / l, dz = (bz - az) / l, aside = chained ? 0 : w.aside, way = chained ? 1 : w.way;
        // Someone who has stopped looks about.
        const idle = chained ? 0 : (1 - w.stride) * Math.sin(w.rest * 1.1 + i) * 0.9;
        people.place(i, (ax + bx) / 2 - dz * aside, y, (az + bz) / 2 + dx * aside, Math.atan2(-dz * way, dx * way) + idle, w.gone, chained ? 0 : w.stride);
      });
      people.done();
    }
    gates?.set(t.gate);
    chains.visible = show.magnets && t.movement === "magnet";
    if (chains.visible) {
      const loops = [...(road ? [{ loop: road, gone: t.chain, top: (p: Pt) => high(p) }] : []), ...(show.people ? t.walks.map(({ loop, y }) => ({ loop, gone: t.walkChain, top: () => y })) : [])];
      loops.forEach(({ loop, gone, top }, n) => {
        const line = (lines[n] ??= buildChain(loop.length)), pitch = loop.length / line.count;
        if (!line.mesh.parent) chains.add(line.mesh);
        for (let i = 0; i < line.count; i++) { const p = loop.locate(gone + i * pitch); line.mesh.setMatrixAt(i, matrix.makeTranslation(p[0], top(p) + 0.05, p[1])); }
        line.mesh.instanceMatrix.needsUpdate = true;
      });
      lines.forEach((l, n) => { l.mesh.visible = n < loops.length; });
    }
  } };
}
