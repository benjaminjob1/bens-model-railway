import * as THREE from "three";
import { hoursPassed, skyAt } from "./clock";
import { LAYOUTS, type LayoutId, type Seat, type View } from "./layouts";
import { Network, scaleMph, type Option, type Pt, type Run, type Waiting } from "./network";
import type { Materials, Vehicle } from "./trains";
import { CabInterior, SECOND_SEAT, cabKey, type CabStyle } from "./cab";
import type { Realism } from "./realism";
import { Traffic, type Movement } from "./traffic";
import { Projection } from "./projection";
import type { Projecting } from "./projector-plan";
import type { Snapshot } from "@/lib/room/protocol";
import { USUAL_MIX, type Mix, type PlaceId } from "./mix";
import { createWorld, streetsOf, type World } from "./worlds";

export interface Frame {
  trains: { mph: number; waiting: Waiting; vehicles: Pt[]; /** Whether anyone can ride in it. */ coaches: boolean }[];
  points: Record<string, Option>;
  zoom: number;
  /** Time of day, while the day and night cycle runs. */
  hour: number | null;
  /** Looking straight down. */
  above: boolean;
}

interface Train { kind: string; vehicles: Vehicle[]; run: Run; ahead: THREE.Vector3; headlight: THREE.SpotLight; puffGap: number; /** Distance run, which turns the wheels. */ gone: number }

export const MAX_ZOOM = 6;
/** Camera heights as angles above the board: almost level, and all but straight down. */
const LEVEL = 0.12, ABOVE = 1.55;

/** Light through the evening: after dark, sunset, full day. */
const LIGHT = [
  { sun: 0x8fb2e8, strength: 1.35, from: [-90, 150, 130], sky: 0x4a6a9a, ground: 0x10181c, glow: 1.05 },
  { sun: 0xffa860, strength: 2.1, from: [-170, 80, 90], sky: 0xc4a8ac, ground: 0x4c423c, glow: 1.15 },
  { sun: 0xfff1d6, strength: 3.1, from: [-90, 150, 130], sky: 0xdcecf4, ground: 0x8a8a5c, glow: 1.7 },
] as const;

const WHITE = new THREE.Color(0xffffff);

export class Railway {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(27, 1, 0.5, 2000);
  private readonly sun = new THREE.DirectionalLight(0xfff1d6, 3.1);
  private readonly sky = new THREE.HemisphereLight(0xdcecf4, 0x8a8a5c, 1.7);
  private readonly lamps: THREE.PointLight[] = [];
  private readonly plain: Materials;
  private materials: Materials;
  private world: World;
  private readonly puffs: { sprite: THREE.Sprite; age: number }[] = [];
  private readonly network: Network;
  private readonly traffic: Traffic;
  private projection: Projection | null = null;
  /** What else to show: people, and the magnets under the road. */
  readonly shown = { people: false, magnets: false };
  private readonly observer: ResizeObserver;
  private readonly watcher: IntersectionObserver;
  private trains: Train[] = [];
  private realism: Realism | null = null;
  private cab: CabInterior | null = null;
  /** How far the driver has turned to look round, in the cab. */
  private glance = 0;
  private realistic = false;
  /** Pixels drawn for each one shown in the realistic mode, and the time a frame has been taking. */
  /** Steps down on machines that cannot keep up. */
  private easing = 0;
  private sunClose = false;
  /** Which way the sun comes from. */
  private readonly from = new THREE.Vector3(-90, 150, 130);
  private frames = 0;
  private pace = 0.016;
  private light = 1;
  private lampsOn = false;
  /** Minutes in a day of the day and night cycle, or none when it is off, and the time it has reached. */
  private dayLength: number | null = null;
  hour = 11;
  private azimuth: number;
  /** Where the view is turning to by itself, if anywhere. */
  private turnTo: number | null = null;
  private tilt = 0;
  /** Null for the height that suits the shape of the screen. */
  private tiltTo: number | null = null;
  private readonly fingers = new Map<number, { x: number; y: number }>();
  private pinch: { gap: number; angle: number } | null = null;
  private touched = false;
  private last = 0;
  private visible = true;
  private gone = false;
  private handle = 0;
  private armAngle = 0;
  private readonly look = new THREE.Vector3(0, 6, 4);

  /** How close the view is, where it is heading, and what it is centred on once closer than the whole board. */
  private zoom = 1;
  private zoomTo = 1;
  private readonly centre = new THREE.Vector3();
  private following = true;
  private readonly rays = new THREE.Raycaster();
  private viewing: View = "board";

  /** The train being driven, which the cameras follow. */
  driving = 0;
  /** Whether the inside of the cab or coach shows round the view from it. */
  interior = true;
  seat: Seat = "driver";
  /** Which way is towards the middle of the layout, as seen from the train. */
  private inward = 0;
  calm = false;

  constructor(private readonly layout: LayoutId, trains: string[], private readonly canvas: HTMLCanvasElement, private readonly onFrame: (f: Frame) => void, private mix: Mix = USUAL_MIX) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, side: THREE.DoubleSide });
    const glass = new THREE.MeshStandardMaterial({ color: 0x2c3a42, roughness: 0.2, metalness: 0.2, emissive: 0xffc56a, emissiveIntensity: 0 });
    this.plain = this.materials = {
      paint, body: paint,
      glass, globe: new THREE.MeshStandardMaterial({ color: 0xf6efdc, roughness: 0.4, emissive: 0xffc56a, emissiveIntensity: 0 }),
    };
    const world = this.world = createWorld(layout, this.materials, mix);
    this.network = new Network(LAYOUTS[layout].plan);
    this.traffic = new Traffic(streetsOf(layout));
    this.centre.set(...world.board.look);
    this.azimuth = world.board.turn;
    this.tilt = world.board.tilt;
    this.scene.add(world.group, this.sky, this.sun, this.sun.target);
    this.scene.add(this.groundShadow());

    this.sun.position.set(-90, 150, 130);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.25;
    Object.assign(this.sun.shadow.camera, { left: -165, right: 165, top: 125, bottom: -125, near: 40, far: 420 });
    for (const [x, y, z, power] of world.lamps) {
      const l = new THREE.PointLight(0xffb45c, 0, 75, 1.6);
      l.position.set(x, y, z);
      l.userData.power = power;
      this.lamps.push(l);
      this.scene.add(l);
    }
    const smoke = this.smokeTexture();
    for (let i = 0; i < 44; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: smoke, transparent: true, opacity: 0, depthWrite: false }));
      this.scene.add(sprite);
      this.puffs.push({ sprite, age: 9 });
    }
    this.setTrains(trains);

    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("pointermove", this.onMove);
    canvas.addEventListener("pointerup", this.onUp);
    canvas.addEventListener("pointercancel", this.onUp);
    canvas.addEventListener("wheel", this.onWheel, { passive: false });
    canvas.addEventListener("touchstart", this.onTouch, { passive: false });
    canvas.addEventListener("touchmove", this.onTouch, { passive: false });
    document.addEventListener("visibilitychange", this.wake);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.watcher = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.wake(); });
    // The controls count as in view too, so that they still work when the railway itself has just scrolled away.
    this.watcher.observe(canvas.closest(".stage") ?? canvas);
    this.resize();
    this.wake();
  }

  setLever(id: string, option: Option) { this.network.wanted[id] = option; }
  setSignal(clear: boolean) { this.network.signalClear = clear; }
  /** Whether the railway is really running, and not asleep because nobody can see it. */
  get awake() { return this.last > 0 && performance.now() - this.last < 1500; }
  /** Where everything is, for the others who share this railway. */
  snapshot(): Snapshot { return { layout: this.layout, trains: this.trains.map((t) => t.kind), hour: this.dayLength ? Math.round(this.hour * 100) / 100 : null, ...this.network.snapshot(), ...this.traffic.snapshot() }; }
  /** Falls in with a snapshot this many seconds old, if it is of the same trains on the same layout. */
  restore(s: Snapshot, age: number) {
    if (this.dayLength && s.hour !== null) this.hour = (s.hour + hoursPassed(age, this.dayLength)) % 24;
    if (s.layout !== this.layout || s.trains.join() !== this.trains.map((t) => t.kind).join()) return;
    if (this.network.restore(s, age)) this.traffic.restore(s, age);
  }
  /** How fast cars and people go, from 0 to 1, and whether magnets pull them or they look after themselves. */
  setTraffic(throttle: number, movement: Movement) { this.traffic.throttle = throttle; this.traffic.movement = movement; }
  /** One projector and its picture on the walls. There is no loft round the harbour to put it in. */
  setProjector(projecting: Projecting) {
    if (this.layout === "harbour" || (!projecting.on && !this.projection)) return;
    if (!this.projection) this.scene.add((this.projection = new Projection()).group);
    this.projection.set(projecting);
  }
  setThrottle(train: number, throttle: number) { const t = this.trains[train]; if (t) t.run.throttle = throttle; }
  setSeat(seat: Seat) { if (seat !== this.seat) { this.seat = seat; this.glance = 0; this.inward = 0; this.resetZoom(); } }
  setView(view: View) { if (view !== this.viewing) { this.viewing = view; this.resetZoom(); this.zoom = 1; this.glance = 0; } }

  /** Puts these trains on the track. One train swapped for another carries on from the same place; two start again from the station. */
  setTrains(kinds: string[], rebuild = false) {
    const { network, world } = this, old = this.trains;
    if (!rebuild && kinds.join() === old.map((t) => t.kind).join()) return;
    old.forEach((t) => {
      this.scene.remove(t.headlight, t.headlight.target);
      t.headlight.dispose();
      t.vehicles.forEach((v) => {
        this.scene.remove(v.group);
        v.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
      });
    });
    const built = kinds.map((kind) => world.buildTrain(kind)), lengths = built.map((b) => b.reduce((n, v) => n + v.length, 0));
    if (rebuild) kinds.forEach((_, i) => { if (Math.abs(lengths[i] - old[i].vehicles.reduce((n, v) => n + v.length, 0)) > 0.1) network.resize(network.runs[i], lengths[i]); });
    else if (kinds.length === 1 && old.length === 1) network.resize(network.runs[0], lengths[0]);
    else network.place(lengths);
    world.arrange?.(kinds);
    this.trains = built.map((vehicles, i) => {
      const headlight = new THREE.SpotLight(0xffe3a8, 0, 90, 0.5, 0.7, 1.1), run = network.runs[i];
      run.throttle = old[i]?.run.throttle ?? 0;
      this.scene.add(headlight, headlight.target, ...vehicles.map((v) => v.group));
      return { kind: kinds[i], vehicles, run, ahead: new THREE.Vector3(1, 0, 0), headlight, puffGap: 0, gone: 0 };
    });
    this.setLight(this.light, this.lampsOn);
  }

  /** Moves in by this many times, or out for less than one. From the buttons, the view closes in on the train being driven. */
  zoomBy(times: number) {
    if (this.zoomTo === 1) this.following = true;
    this.zoomTo = THREE.MathUtils.clamp(this.zoomTo * times, 1, this.viewing === "board" ? MAX_ZOOM : 3);
    if (this.zoomTo < 1.02) this.zoomTo = 1;
  }
  resetZoom() { this.zoomTo = 1; }

  /** Looks straight down with the end wall at the top, or goes back to the usual angle. */
  lookFromAbove(above: boolean) {
    this.touched = true;
    this.tiltTo = above ? ABOVE : null;
    const whole = Math.PI * 2, turn = above ? 0 : this.world.board.turn;
    this.turnTo = turn + Math.round((this.azimuth - turn) / whole) * whole;
  }
  private get usualTilt() { return this.camera.aspect < 0.95 ? this.world.board.portraitTilt : this.world.board.tilt; }
  private turnBy(turn: number, tilt: number) {
    this.turnTo = null;
    this.azimuth += turn;
    if (tilt) this.tilt = this.tiltTo = THREE.MathUtils.clamp(this.tilt + tilt, LEVEL, ABOVE);
  }

  /** Runs the light by the clock, a day in this many minutes, or leaves it to be set by hand. */
  setCycle(dayLength: number | null) { this.dayLength = dayLength; }

  /** Sets the light from 0, after dark, through sunset to 1, full day. The lamps and headlights are switched on their own. */
  setLight(light: number, lampsOn: boolean, from?: [number, number, number]) {
    this.light = light;
    this.lampsOn = lampsOn;
    const low = light < 0.5 ? 0 : 1, t = light * 2 - low, a = LIGHT[low], b = LIGHT[low + 1], blend = (x: number, y: number) => THREE.MathUtils.lerp(x, y, t);
    const tint = (out: THREE.Color, x: number, y: number) => out.set(x).lerp(new THREE.Color(y), t);
    tint(this.sun.color, a.sun, b.sun);
    tint(this.sky.color, a.sky, b.sky);
    tint(this.sky.groundColor, a.ground, b.ground);
    this.sun.intensity = blend(a.strength, b.strength);
    // The realistic mode fills in some of the light from the room around the railway instead.
    this.sky.intensity = blend(a.glow, b.glow) * (this.realistic ? 0.5 : 1);
    if (this.realistic) this.sun.intensity *= 1.15;
    this.scene.environmentIntensity = 0.06 + light * 0.2;
    this.from.set(blend(a.from[0], b.from[0]), blend(a.from[1], b.from[1]), blend(a.from[2], b.from[2]));
    if (from) this.from.set(...from);
    this.sun.position.copy(this.from).add(this.sun.target.position);
    // Detailed glass is clear, so only a little of the light inside catches it.
    this.materials.glass.emissiveIntensity = lampsOn ? (this.materials.fine ? 0.7 : 1.5) : 0;
    this.materials.globe.emissiveIntensity = lampsOn ? 1.5 : 0;
    this.lamps.forEach((l) => { l.intensity = lampsOn ? l.userData.power : 0; });
    this.trains.forEach((t) => { t.headlight.intensity = lampsOn ? this.world.headlight : 0; });
  }

  /** Switches the realistic mode, which is fetched and built the first time. */
  async setRealistic(on: boolean) {
    this.realistic = on;
    if (on && !this.realism) {
      const { Realism } = await import("./realism");
      if (this.gone) return;
      this.realism ??= new Realism(this.renderer, this.scene, this.camera);
    }
    const materials = this.realistic ? this.realism!.materials : this.plain;
    if (materials === this.materials) return;
    this.materials = materials;
    this.rebuild();
    this.realism?.show(this.realistic);
    this.aimSun(false);
    this.sun.shadow.radius = this.realistic ? 2 : 1;
    this.sun.shadow.mapSize.setScalar(this.realistic ? 4096 : 2048);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
    this.frames = 0;
    this.renderer.shadowMap.autoUpdate = true;
    this.setLight(this.light, this.lampsOn);
    this.resize();
  }

  /** Changes the scenery sections on the layout that has them. */
  setMix(mix: Mix) {
    if (mix === this.mix) return;
    this.mix = mix;
    if (this.layout !== "g") return;
    this.rebuild();
    this.setLight(this.light, this.lampsOn);
  }
  /** Shows where the sections meet, with one standing out. */
  mark(on: boolean, chosen: PlaceId | null) { this.marked = [on, chosen]; this.world.mark?.(on, chosen); }
  private marked: [boolean, PlaceId | null] = [false, null];

  /** The whole railway is built again, and the trains carry on from where they were. */
  private rebuild() {
    this.scene.remove(this.world.group);
    this.world.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.world = createWorld(this.layout, this.materials, this.mix);
    this.world.mark?.(...this.marked);
    this.scene.add(this.world.group);
    this.setTrains(this.trains.map((t) => t.kind), true);
  }

  dispose() {
    this.gone = true;
    cancelAnimationFrame(this.handle);
    this.visible = false;
    this.observer.disconnect();
    this.watcher.disconnect();
    document.removeEventListener("visibilitychange", this.wake);
    this.canvas.removeEventListener("pointerdown", this.onDown);
    this.canvas.removeEventListener("pointermove", this.onMove);
    this.canvas.removeEventListener("pointerup", this.onUp);
    this.canvas.removeEventListener("pointercancel", this.onUp);
    this.canvas.removeEventListener("wheel", this.onWheel);
    this.canvas.removeEventListener("touchstart", this.onTouch);
    this.canvas.removeEventListener("touchmove", this.onTouch);
    this.scene.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.projection?.dispose();
    this.realism?.dispose();
    this.cab?.dispose();
    this.renderer.dispose();
  }

  // From far off, a sideways drag turns the board. Up and down tilts it with a mouse, but a finger is left to the
  // page so it can still scroll. Closer in, a drag slides the view, or turns it with Shift held.
  // Two fingers zoom, turn and, moving up or down together, tilt at any time.
  private readonly onDown = (e: PointerEvent) => {
    this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.pinch = this.spread();
    this.canvas.setPointerCapture(e.pointerId);
  };
  private readonly onMove = (e: PointerEvent) => {
    const from = this.fingers.get(e.pointerId);
    if (!from) return;
    const before = this.middle(), to = { x: e.clientX, y: e.clientY };
    this.fingers.set(e.pointerId, to);
    this.touched = true;
    const board = this.viewing === "board", now = this.spread();
    if (now && this.pinch) {
      let turn = now.angle - this.pinch.angle;
      if (Math.abs(turn) > Math.PI) turn -= Math.sign(turn) * Math.PI * 2;
      const middle = this.middle();
      if (board) this.turnBy(turn, ((middle.y - before.y) / this.canvas.clientHeight) * 2.4);
      this.zoomAt(now.gap / this.pinch.gap, middle);
      this.pinch = now;
    } else if (board && this.zoom > 1 && !e.shiftKey) this.slide(from, to);
    else if (this.viewing === "cab") {
      const free = this.seat === "outside" ? Math.PI : 1.9;
      this.glance = THREE.MathUtils.clamp(this.glance + ((to.x - from.x) / this.canvas.clientWidth) * (this.seat === "outside" ? -3.4 : 2), -free, free);
    }
    else if (board) this.turnBy(-((to.x - from.x) / this.canvas.clientWidth) * 3.2, e.pointerType === "touch" ? 0 : ((to.y - from.y) / this.canvas.clientHeight) * 2.4);
  };
  private readonly onUp = (e: PointerEvent) => { this.fingers.delete(e.pointerId); this.pinch = this.spread(); };
  // A plain wheel scrolls the page. A trackpad pinch arrives as a wheel with Ctrl held.
  private readonly onWheel = (e: WheelEvent) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    this.touched = true;
    this.zoomAt(Math.exp(-THREE.MathUtils.clamp(e.deltaY, -60, 60) * 0.008), { x: e.clientX, y: e.clientY });
  };
  /** Stops the page from scrolling or zooming itself while two fingers are on the railway. */
  private readonly onTouch = (e: TouchEvent) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); };

  private spread() {
    const [a, b] = [...this.fingers.values()];
    return b ? { gap: Math.max(20, Math.hypot(b.x - a.x, b.y - a.y)), angle: Math.atan2(b.y - a.y, b.x - a.x) } : null;
  }
  private middle() {
    const all = [...this.fingers.values()];
    return { x: all.reduce((n, p) => n + p.x, 0) / all.length, y: all.reduce((n, p) => n + p.y, 0) / all.length };
  }
  /** The spot on the board under a point on the screen. */
  private under({ x, y }: { x: number; y: number }) {
    const r = this.canvas.getBoundingClientRect();
    this.camera.updateMatrixWorld();
    this.rays.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), this.camera);
    return this.rays.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.world.railY), new THREE.Vector3());
  }
  private slide(from: { x: number; y: number }, to: { x: number; y: number }) {
    const a = this.under(from), b = this.under(to);
    if (!a || !b) return;
    this.following = false;
    this.centre.add(a.sub(b).clampLength(0, 60));
    this.frameBoard();
  }
  /** Zooms while keeping whatever is under this point in place. */
  private zoomAt(times: number, point: { x: number; y: number }) {
    const old = this.zoom, spot = this.viewing === "board" && this.under(point);
    this.zoomTo = this.zoom;
    this.zoomBy(times);
    this.zoom = this.zoomTo;
    this.following = false;
    if (spot) this.centre.copy(spot).lerp(this.look, old / this.zoom);
    if (this.viewing === "board") this.frameBoard();
  }

  private readonly wake = () => {
    cancelAnimationFrame(this.handle);
    this.last = 0;
    if (this.visible && !document.hidden) this.handle = requestAnimationFrame(this.tick);
  };

  private readonly tick = (now: number) => {
    this.handle = requestAnimationFrame(this.tick);
    const dt = this.last ? Math.min(0.25, (now - this.last) / 1000) : 0.016;
    this.last = now;
    this.advance(dt);
    if (this.realistic && this.realism) {
      // The first moments are slow everywhere. After that, slower machines get a slightly softer picture rather than a jerky one.
      if (this.frames++ > 40) this.pace += (dt - this.pace) * 0.03;
      if (this.pace > 0.044 && this.easing < 4) { this.easing++; this.pace = 0.02; this.resize(); }
      // Trains creep so little between frames that their shadows can be drawn every other time.
      this.renderer.shadowMap.autoUpdate = false;
      this.renderer.shadowMap.needsUpdate = this.frames % 2 === 0 || this.frames < 4;
      const inside = this.within;
      this.aimSun(inside);
      this.realism.render(this.easing > 2 ? 0 : !inside ? 2.6 : 0.45);
    }
    else this.renderer.render(this.scene, this.camera);
  };

  /** Move everything on by dt seconds. Public so a test can step the scene without waiting for frames. */
  advance(dt: number) {
    const { network, world } = this, { railY } = world, { plan } = LAYOUTS[this.layout];
    // Slow devices draw fewer pictures but keep the same time, so that people in a room stay together.
    for (let left = dt; left > 1e-6; left -= 0.05) {
      const t = Math.min(0.05, left);
      // The gates and the trains wait for each other, as on a real line.
      network.gatesShut = !plan.crossing || this.traffic.shut;
      network.advance(t);
      this.traffic.tick(t, network.nearCrossing);
    }
    world.moving.pose(this.traffic, this.shown);
    this.trains.forEach((t) => { t.gone += t.run.speed * dt; });
    const spots = this.trains.map((t) => {
      const placed: Pt[] = [];
      let behind = 0;
      for (const v of t.vehicles) {
        const middle = behind + v.length / 2, a = network.locate(t.run, middle - v.reach), b = network.locate(t.run, middle + v.reach);
        v.group.position.set((a[0] + b[0]) / 2, railY, (a[1] + b[1]) / 2);
        v.group.rotation.y = Math.atan2(-(a[1] - b[1]), a[0] - b[0]);
        placed.push([v.group.position.x, v.group.position.z]);
        behind += v.length;
        v.roll?.(t.gone);
      }
      const loco = t.vehicles[0].group;
      t.ahead.set(1, 0, 0).applyQuaternion(loco.quaternion);
      // From within the cab it shines from beyond the boiler that is drawn in front of the eyes.
      const past = this.within && t === this.trains[this.driving] ? 9 : 0.6;
      t.headlight.position.copy(loco.position).addScaledVector(t.ahead, t.vehicles[0].length / 2 + past).setY(railY + 3);
      t.headlight.target.position.copy(loco.position).addScaledVector(t.ahead, 60).setY(railY);
      this.smoke(dt, t);
      return placed;
    });
    this.fade(dt);
    if (this.dayLength) {
      this.hour = (this.hour + hoursPassed(dt, this.dayLength)) % 24;
      const { light, lamps, from } = skyAt(this.hour);
      this.setLight(light, lamps, from);
    }

    this.armAngle += ((network.signalClear ? 0.85 : 0) - this.armAngle) * Math.min(1, dt * 7);
    plan.signals.forEach((_, i) => {
      world.signals[i].arm.rotation.x = this.armAngle;
      world.signals[i].lamp.emissive.set(network.signalClear ? 0x22e06a : 0xff2a12);
    });

    this.projection?.tick(dt, this.renderer, this.calm);
    this.aim(dt);
    this.onFrame({ trains: this.trains.map((t, i) => ({ mph: scaleMph(t.run.speed), waiting: t.run.waiting, vehicles: spots[i], coaches: t.vehicles.some((v) => v.seats) })), points: network.points, zoom: this.zoomTo, hour: this.dayLength ? this.hour : null, above: (this.tiltTo ?? 0) > 1.45 });
  }

  private aim(dt: number) {
    const cam = this.camera, train = this.trains[this.driving] ?? this.trains[0], loco = train.vehicles[0].group, { ahead } = train;
    // A tall screen needs a wider view to take in what is to either side.
    cam.fov = this.viewing !== "cab" ? 27 : cam.aspect < 0.8 ? 72 : 58;
    const { riding } = this, coach = riding === "passenger" ? train.vehicles.find((v) => v.seats)! : null;
    // The coach being ridden in is swapped for its inside.
    this.trains.forEach((t) => t.vehicles.forEach((v) => { if (v.seats) v.group.visible = v !== coach; }));
    if (this.world.inside) this.world.inside.visible = this.viewing !== "board" && riding !== "outside";
    this.zoom += (this.zoomTo - this.zoom) * (this.calm ? 1 : 1 - Math.exp(-dt * 7));
    if (Math.abs(this.zoomTo - this.zoom) < 0.005) this.zoom = this.zoomTo;
    cam.zoom = this.viewing === "board" ? 1 : this.zoom;
    if (this.cab) this.cab.group.visible = this.viewing === "cab" && this.interior && riding !== "outside";
    cam.near = this.viewing === "cab" ? 0.1 : 0.5;
    if (riding === "outside") {
      // Beside the engine on the open side of the board, or anywhere round it by dragging.
      const across = new THREE.Vector3(-ahead.z, 0, ahead.x), side = Math.sign(across.dot(loco.position)) || 1;
      this.inward = this.inward ? this.inward + (-side - this.inward) * (this.calm ? 1 : 1 - Math.exp(-dt * 1.5)) : -side;
      const long = train.vehicles[0].length, far = (long * 0.55 + 13) * (cam.aspect < 1.3 ? 1.25 : 1);
      cam.fov = 40;
      cam.position.copy(ahead).multiplyScalar(-0.72).addScaledVector(across, this.inward * 0.7).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), this.glance).multiplyScalar(far).add(loco.position).setY(this.world.railY + far * 0.34);
      cam.lookAt(loco.position.clone().addScaledVector(ahead, long * 0.12).setY(this.world.railY + 2.2));
    } else if (coach) {
      const way = new THREE.Vector3(1, 0, 0).applyQuaternion(coach.group.quaternion), across = new THREE.Vector3(-way.z, 0, way.x), side = this.inward = Math.abs(this.inward) === 1 ? this.inward : Math.sign(-across.dot(coach.group.position)) || 1;
      cam.position.copy(coach.group.position).addScaledVector(across, side * 1.05).setY(this.world.railY + 3.5);
      cam.lookAt(cam.position.clone().add(way));
      if (this.interior) {
        this.show("coach", 0x7a3a30, 0, side);
        this.cab!.set(0, 0, this.lampsOn, this.light);
      }
      cam.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), this.glance - side * (cam.aspect < 0.8 ? 0.72 : 0.95));
      cam.rotateX(-0.06);
    } else if (this.viewing === "cab") {
      cam.position.copy(loco.position).addScaledVector(ahead, train.vehicles[0].length / 2 + 0.8).setY(this.world.railY + 4.6);
      cam.lookAt(cam.position.clone().addScaledVector(ahead, 40).setY(this.world.railY + 2.6));
      if (this.interior) {
        const { style, colour } = this.world.cab(train.kind);
        this.show(style, colour, riding === "second" ? SECOND_SEAT[style] : 0);
        this.cab!.set(train.run.throttle, scaleMph(train.run.speed), this.lampsOn, this.light);
      }
      cam.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), this.glance);
    } else if (this.viewing === "lineside") {
      this.world.watch(cam, this.look, loco.position, cam.aspect < 0.95, dt);
    } else {
      const ease = this.calm ? 1 : 1 - Math.exp(-dt * 5);
      this.tilt += ((this.tiltTo ?? this.usualTilt) - this.tilt) * ease;
      if (this.turnTo !== null) this.azimuth += (this.turnTo - this.azimuth) * ease;
      if (!this.touched && !this.calm && this.zoomTo === 1) this.azimuth = this.world.board.turn + Math.sin(performance.now() / 14000) * 0.12;
      if (this.following && this.zoom > 1) this.centre.lerp(loco.position, 1 - Math.exp(-dt * 5));
      this.frameBoard();
    }
    cam.updateProjectionMatrix();
  }

  /** Whether the view is from within a cab or coach that has an inside to see. */
  private get within() { return this.viewing === "cab" && this.interior && this.riding !== "outside"; }

  /** Sunlight and its shadows cover the whole railway or, from within a train, the part round the train more finely. */
  private aimSun(close: boolean) {
    const { target, shadow, position } = this.sun, at = this.camera.position, moved = Math.hypot(at.x - target.position.x, at.z - target.position.z);
    if (close === this.sunClose && (!close || moved < 12)) return;
    this.sunClose = close;
    target.position.set(close ? at.x : 0, 0, close ? at.z : 0);
    position.copy(this.from).add(target.position);
    shadow.normalBias = close ? 0.1 : 0.25;
    Object.assign(shadow.camera, close ? { left: -60, right: 60, top: 60, bottom: -60 } : { left: -165, right: 165, top: 125, bottom: -125 });
    shadow.camera.updateProjectionMatrix();
    target.updateMatrixWorld();
  }

  /** Where the view really is from: a train without coaches has nowhere to sit but the cab. */
  private get riding(): Seat | null {
    if (this.viewing !== "cab") return null;
    return this.seat === "passenger" && !(this.trains[this.driving] ?? this.trains[0]).vehicles.some((v) => v.seats) ? "driver" : this.seat;
  }

  /** Puts an interior round the camera, with the eyes this far across it. A negative side is its mirror image. */
  private show(style: CabStyle, colour: number, eyes: number, side = 1) {
    if (this.cab?.key !== cabKey(style, colour, this.materials.fine)) {
      this.cab?.dispose();
      this.cab = new CabInterior(style, colour, this.materials.fine);
      this.scene.add(this.cab.group);
    }
    const { group } = this.cab;
    group.quaternion.copy(this.camera.quaternion);
    group.scale.x = side;
    group.position.copy(this.camera.position).sub(new THREE.Vector3(eyes, 0, 0).applyQuaternion(group.quaternion));
  }

  /** Points the camera at the whole board or, closer in, at the chosen part of it. */
  private frameBoard() {
    const { board } = this.world, cam = this.camera, portrait = cam.aspect < 0.95;
    const width = portrait ? board.portraitWidth : board.width, tan = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))
    // Seen from above, the board shows its full depth, a little above the camera buttons.
    const { tilt } = this, usual = Math.sin(this.usualTilt), rise = THREE.MathUtils.clamp((Math.sin(tilt) - usual) / (1 - usual), 0, 1);
    const height = THREE.MathUtils.lerp(board.height, board.reach[1] * 2.45, rise), whole = new THREE.Vector3(...board.look).lerp(new THREE.Vector3(0, board.look[1], board.reach[1] * 0.17), rise);
    const dist = Math.max(width / 2 / (tan * cam.aspect), height / 2 / tan) * 1.06 + board.back;
    const from = new THREE.Vector3(Math.sin(this.azimuth) * Math.cos(tilt) * dist, Math.sin(tilt) * dist + 6, Math.cos(this.azimuth) * Math.cos(tilt) * dist).sub(new THREE.Vector3(0, whole.y, whole.z * (1 - rise)));
    // The nearer the view is to the whole board, the less it may wander from the middle.
    const free = 1 - 1 / this.zoom, clamp = THREE.MathUtils.clamp;
    this.centre.set(clamp(this.centre.x, -board.reach[0], board.reach[0]), clamp(this.centre.y, whole.y, this.world.railY), clamp(this.centre.z, -board.reach[1], board.reach[1]));
    const off = this.centre.clone().sub(whole), limit = free * 1.35;
    this.look.copy(whole).add(new THREE.Vector3(clamp(off.x, -board.reach[0] * limit, board.reach[0] * limit), off.y * free, clamp(off.z, -board.reach[1] * limit, board.reach[1] * limit)));
    if (!this.following) this.centre.set(this.look.x, this.centre.y, this.look.z);
    cam.position.copy(this.look).addScaledVector(from, 1 / this.zoom);
    cam.lookAt(this.look);
  }

  private smoke(dt: number, train: Train) {
    const loco = train.vehicles[0].group, speed = Math.abs(train.run.speed);
    train.puffGap -= dt * (0.5 + speed / 14);
    if (this.calm || speed < 1 || train.puffGap > 0 || !this.world.makesSmoke(train.kind, loco.position.x)) return;
    const puff = this.puffs.reduce((a, b) => (a.age > b.age ? a : b));
    puff.age = 0;
    puff.sprite.position.copy(loco.position).addScaledVector(train.ahead, 5).setY(this.world.railY + 6.2);
    train.puffGap = 0.22;
  }

  private fade(dt: number) {
    for (const p of this.puffs) {
      p.age += dt;
      const life = Math.min(1, p.age / 2.4);
      p.sprite.position.y += dt * 5 * (1 - life * 0.6);
      p.sprite.position.x += dt * 1.6;
      p.sprite.scale.setScalar(1.8 + life * 7.5);
      p.sprite.material.opacity = life < 1 ? 0.62 * (1 - life) : 0;
      p.sprite.visible = life < 1;
    }
  }

  private smokeTexture() { return this.radial(64, [[0, "rgba(255,255,255,.95)"], [0.5, "rgba(245,246,245,.5)"], [1, "rgba(240,242,242,0)"]]); }

  private groundShadow() {
    const map = this.radial(256, [[0, "rgba(8,24,28,.5)"], [0.62, "rgba(8,24,28,.32)"], [1, "rgba(8,24,28,0)"]]);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(this.world.ground.width, this.world.ground.depth).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, color: WHITE }));
    mesh.position.y = this.world.ground.y;
    mesh.renderOrder = -1;
    return mesh;
  }

  private radial(size: number, stops: [number, string][]) {
    const c = document.createElement("canvas"), g = c.getContext("2d")!;
    c.width = c.height = size;
    const fill = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(([at, colour]) => fill.addColorStop(at, colour));
    g.fillStyle = fill;
    g.fillRect(0, 0, size, size);
    return new THREE.CanvasTexture(c);
  }

  private resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    // The realistic mode draws as finely as the screen allows, up to a number of dots that the machine can hold.
    const most = Math.sqrt((w < 700 ? 1.9e6 : 3.6e6) / (w * h)) * (1 - this.easing * 0.12), ratio = Math.min(window.devicePixelRatio, this.realistic ? most : w < 700 ? 2 : 1.75);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.realism?.resize(Math.round(w * ratio), Math.round(h * ratio));
    this.camera.aspect = w / h;
  }
}
