import * as THREE from "three";
import { buildScenery } from "./scenery";
import { buildTrain, type Materials, type TrainKind, type Vehicle } from "./trains";
import { Circuit, SIGNAL_AT, TRACK_Y, nextSpeed, scaleMph, type Platform, type Pt } from "./track";

export type View = "board" | "lineside" | "cab";
export interface Frame { mph: number; platform: Platform; waitingAtSignal: boolean; vehicles: Pt[] }

const WHITE = new THREE.Color(0xffffff);

export class Railway {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(27, 1, 0.5, 2000);
  private readonly sun = new THREE.DirectionalLight(0xfff1d6, 3.1);
  private readonly sky = new THREE.HemisphereLight(0xdcecf4, 0x8a8a5c, 1.7);
  private readonly lamps: THREE.PointLight[] = [];
  private readonly headlight = new THREE.SpotLight(0xffe3a8, 0, 90, 0.5, 0.7, 1.1);
  private readonly materials: Materials;
  private readonly signalArm: THREE.Object3D;
  private readonly signalLamp: THREE.MeshStandardMaterial;
  private readonly puffs: { sprite: THREE.Sprite; age: number }[] = [];
  private readonly circuit = new Circuit();
  private readonly observer: ResizeObserver;
  private readonly watcher: IntersectionObserver;
  private train: Vehicle[] = [];
  private kind: TrainKind = "steam";
  private front = 14 + Math.PI * 50 + 62;
  private speed = 0;
  private puffGap = 0;
  private azimuth = 0.42;
  private drag: { id: number; x: number; from: number } | null = null;
  private touched = false;
  private last = 0;
  private visible = true;
  private handle = 0;
  private armAngle = 0;
  private readonly look = new THREE.Vector3(0, 6, 4);

  throttle = 0;
  signalClear = true;
  view: View = "board";
  calm = false;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly onFrame: (f: Frame) => void) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.materials = {
      paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, side: THREE.DoubleSide }),
      glass: new THREE.MeshStandardMaterial({ color: 0x2c3a42, roughness: 0.2, metalness: 0.2, emissive: 0xffc56a, emissiveIntensity: 0 }),
    };
    const scenery = buildScenery(this.materials);
    this.signalArm = scenery.signalArm;
    this.signalLamp = scenery.signalLamp;
    this.scene.add(scenery.group, this.sky, this.sun, this.sun.target, this.headlight, this.headlight.target);
    this.scene.add(this.groundShadow());

    this.sun.position.set(-90, 150, 130);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.25;
    Object.assign(this.sun.shadow.camera, { left: -165, right: 165, top: 105, bottom: -95, near: 40, far: 400 });
    for (const [x, y, z, power] of [[-14, 23, -53, 260], [26, 23, -45, 200], [-18, 19, 15, 260], [60, 19, 16, 240]]) {
      const l = new THREE.PointLight(0xffb45c, 0, 75, 1.6);
      l.position.set(x, y, z);
      l.userData.power = power;
      this.lamps.push(l);
      this.scene.add(l);
    }
    const smoke = this.smokeTexture();
    for (let i = 0; i < 26; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: smoke, transparent: true, opacity: 0, depthWrite: false }));
      this.scene.add(sprite);
      this.puffs.push({ sprite, age: 9 });
    }
    this.setTrain("steam");

    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("pointermove", this.onMove);
    canvas.addEventListener("pointerup", this.onUp);
    canvas.addEventListener("pointercancel", this.onUp);
    document.addEventListener("visibilitychange", this.wake);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.watcher = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.wake(); });
    this.watcher.observe(canvas);
    this.resize();
    this.wake();
  }

  setPlatform(platform: Platform) { this.circuit.wanted = platform; }

  setTrain(kind: TrainKind) {
    this.train.forEach((v) => {
      this.scene.remove(v.group);
      v.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    });
    this.kind = kind;
    this.train = buildTrain(kind, this.materials);
    this.train.forEach((v) => this.scene.add(v.group));
  }

  setNight(night: boolean) {
    this.sun.color.set(night ? 0x8fb2e8 : 0xfff1d6);
    this.sun.intensity = night ? 1.35 : 3.1;
    this.sky.color.set(night ? 0x4a6a9a : 0xdcecf4);
    this.sky.groundColor.set(night ? 0x10181c : 0x8a8a5c);
    this.sky.intensity = night ? 1.05 : 1.7;
    this.materials.glass.emissiveIntensity = night ? 1.5 : 0;
    this.lamps.forEach((l) => { l.intensity = night ? l.userData.power : 0; });
    this.headlight.intensity = night ? 420 : 0;
  }

  dispose() {
    cancelAnimationFrame(this.handle);
    this.visible = false;
    this.observer.disconnect();
    this.watcher.disconnect();
    document.removeEventListener("visibilitychange", this.wake);
    this.canvas.removeEventListener("pointerdown", this.onDown);
    this.canvas.removeEventListener("pointermove", this.onMove);
    this.canvas.removeEventListener("pointerup", this.onUp);
    this.canvas.removeEventListener("pointercancel", this.onUp);
    this.scene.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.renderer.dispose();
  }

  // Sideways drags turn the board; up and down is left to the page so it can still scroll.
  private readonly onDown = (e: PointerEvent) => {
    this.drag = { id: e.pointerId, x: e.clientX, from: this.azimuth };
    this.canvas.setPointerCapture(e.pointerId);
  };
  private readonly onMove = (e: PointerEvent) => {
    if (this.drag?.id !== e.pointerId) return;
    this.touched = true;
    this.azimuth = this.drag.from - ((e.clientX - this.drag.x) / this.canvas.clientWidth) * 3.2;
  };
  private readonly onUp = () => { this.drag = null; };

  private readonly wake = () => {
    cancelAnimationFrame(this.handle);
    this.last = 0;
    if (this.visible && !document.hidden) this.handle = requestAnimationFrame(this.tick);
  };

  private readonly tick = (now: number) => {
    this.handle = requestAnimationFrame(this.tick);
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0.016;
    this.last = now;
    this.advance(dt);
    this.renderer.render(this.scene, this.camera);
  };

  /** Move everything on by dt seconds. Public so a test can step the scene without waiting for frames. */
  advance(dt: number) {
    const { circuit } = this, trainLength = this.train.reduce((n, v) => n + v.length, 0);
    circuit.trySetPoints(this.front, trainLength);
    const toSignal = SIGNAL_AT - 3 - circuit.wrap(this.front);
    const held = !this.signalClear && toSignal > -0.5;
    this.speed = nextSpeed(this.speed, this.throttle, dt, held ? toSignal : Infinity);
    this.front = circuit.wrap(this.front + this.speed * dt);

    const vehicles: Pt[] = [];
    let at = this.front;
    for (const v of this.train) {
      const middle = at - v.length / 2, a = circuit.locate(middle + v.reach), b = circuit.locate(middle - v.reach);
      v.group.position.set((a[0] + b[0]) / 2, TRACK_Y, (a[1] + b[1]) / 2);
      v.group.rotation.y = Math.atan2(-(a[1] - b[1]), a[0] - b[0]);
      vehicles.push([v.group.position.x, v.group.position.z]);
      at -= v.length;
    }
    const loco = this.train[0].group, ahead = new THREE.Vector3(1, 0, 0).applyQuaternion(loco.quaternion);
    this.headlight.position.copy(loco.position).addScaledVector(ahead, this.train[0].length / 2 + 0.6).setY(TRACK_Y + 3);
    this.headlight.target.position.copy(loco.position).addScaledVector(ahead, 60).setY(TRACK_Y);

    this.armAngle += ((this.signalClear ? 0.85 : 0) - this.armAngle) * Math.min(1, dt * 7);
    this.signalArm.rotation.x = this.armAngle;
    this.signalLamp.emissive.set(this.signalClear ? 0x22e06a : 0xff2a12);

    this.smoke(dt, loco, ahead);
    this.aim(dt, loco, ahead);
    this.onFrame({ mph: scaleMph(this.speed), platform: circuit.platform, waitingAtSignal: held && this.throttle > 0 && this.speed < 0.2 && toSignal < 6, vehicles });
  }

  private aim(dt: number, loco: THREE.Object3D, ahead: THREE.Vector3) {
    const cam = this.camera, portrait = cam.aspect < 0.95;
    cam.fov = this.view === "board" ? 27 : this.view === "cab" ? 58 : 34;
    if (this.view === "cab") {
      cam.position.copy(loco.position).addScaledVector(ahead, this.train[0].length / 2 + 0.8).setY(TRACK_Y + 4.6);
      cam.lookAt(cam.position.clone().addScaledVector(ahead, 40).setY(TRACK_Y + 2.6));
    } else if (this.view === "lineside") {
      cam.position.set(portrait ? 84 : 72, portrait ? 52 : 40, portrait ? 168 : 134);
      const x = THREE.MathUtils.clamp(loco.position.x, -40, 60), near = loco.position.z > 0 ? x : 20;
      this.look.lerp(new THREE.Vector3(near, 9, 40), 1 - Math.exp(-dt * 1.4));
      cam.lookAt(this.look);
    } else {
      if (!this.touched && !this.calm) this.azimuth = 0.42 + Math.sin(performance.now() / 14000) * 0.12;
      const width = portrait ? 244 : 318, tan = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
      const dist = Math.max(width / 2 / (tan * cam.aspect), 128 / 2 / tan) * 1.06 + 34, tilt = portrait ? 0.76 : 0.44;
      cam.position.set(Math.sin(this.azimuth) * Math.cos(tilt) * dist, Math.sin(tilt) * dist + 6, Math.cos(this.azimuth) * Math.cos(tilt) * dist);
      this.look.set(0, 5, 10);
      cam.lookAt(this.look);
    }
    cam.updateProjectionMatrix();
  }

  private smoke(dt: number, loco: THREE.Object3D, ahead: THREE.Vector3) {
    const steaming = this.kind === "steam" && !this.calm && Math.abs(this.speed) > 1 && loco.position.x > -90;
    this.puffGap -= dt * (0.5 + Math.abs(this.speed) / 14);
    if (steaming && this.puffGap <= 0) {
      const puff = this.puffs.reduce((a, b) => (a.age > b.age ? a : b));
      puff.age = 0;
      puff.sprite.position.copy(loco.position).addScaledVector(ahead, 5).setY(TRACK_Y + 6.2);
      this.puffGap = 0.22;
    }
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
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(430, 220).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, color: WHITE }));
    mesh.position.y = -9;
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
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, w < 700 ? 2 : 1.75));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
  }
}
