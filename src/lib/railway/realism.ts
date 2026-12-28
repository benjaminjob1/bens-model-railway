import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { random } from "./landscape";
import { real } from "./surfaces";

// The realistic mode. Surfaces gain grain and wear, trees gain leaves, and light gathers in corners the way it
// does in a photograph. Nothing here is built until someone turns it on.

/** A clump of small leaves on a clear background, with a solid corner for trunks. */
function leafTexture() {
  const c = document.createElement("canvas"), g = c.getContext("2d")!, rand = random(11);
  c.width = c.height = 128;
  for (let i = 0; i < 95; i++) {
    const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * 50, shade = 150 + rand() * 105;
    g.save();
    g.translate(64 + Math.cos(a) * d, 64 + Math.sin(a) * d);
    g.rotate(rand() * 6.3);
    g.fillStyle = `rgb(${shade},${shade},${shade * 0.9})`;
    g.beginPath();
    g.ellipse(0, 0, 8, 3.8, 0, 0, 6.3);
    g.fill();
    g.restore();
  }
  g.fillStyle = "#fff";
  g.fillRect(0, 120, 8, 8);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Covers the white parts of a simple tree in clumps of leaves, and keeps its trunk. */
function leafy(simple: THREE.BufferGeometry, size: number, density: number) {
  const p = simple.attributes.position, tint = simple.attributes.color, rand = random(23);
  const pos: number[] = [], normal: number[] = [], uv: number[] = [], colour: number[] = [];
  const [a, b, c, n, u, v, spot] = Array.from({ length: 7 }, () => new THREE.Vector3());
  simple.computeBoundingBox();
  const { min, max } = simple.boundingBox!;
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    n.crossVectors(u.subVectors(b, a), v.subVectors(c, a));
    const area = n.length() / 2;
    n.normalize();
    if (tint.getX(i) < 0.75) {
      for (const q of [a, b, c]) { pos.push(q.x, q.y, q.z); normal.push(n.x, n.y, n.z); uv.push(0.02, 0.02); }
      for (let k = 0; k < 3; k++) colour.push(tint.getX(i), tint.getY(i), tint.getZ(i));
      continue;
    }
    for (let k = area * density + rand(); k >= 1; k--) {
      let s = rand(), t = rand();
      if (s + t > 1) { s = 1 - s; t = 1 - t; }
      spot.copy(a).addScaledVector(u.subVectors(b, a), s).addScaledVector(v.subVectors(c, a), t).addScaledVector(n, (rand() - 0.6) * size * 0.6);
      const half = (size / 2) * (0.75 + rand() * 0.5), shade = 0.5 + 0.5 * ((spot.y - min.y) / (max.y - min.y)) + (rand() - 0.5) * 0.2;
      u.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize().multiplyScalar(half);
      v.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).cross(u).normalize().multiplyScalar(half);
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
        pos.push(spot.x + u.x * x + v.x * y, spot.y + u.y * x + v.y * y, spot.z + u.z * x + v.z * y);
        normal.push(n.x, n.y + 0.35, n.z);
        uv.push((x + 1) / 2, (y + 1) / 2);
        colour.push(shade, shade, shade);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, data, width] of [["position", pos, 3], ["normal", normal, 3], ["uv", uv, 2], ["color", colour, 3]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(data, width));
  return g;
}

export class Realism {
  readonly environment: THREE.Texture;
  private readonly main: THREE.WebGLRenderTarget;
  private readonly shaded: THREE.WebGLRenderTarget;
  private readonly corners: GTAOPass;
  private readonly output = new OutputPass();
  private readonly leaves: THREE.MeshStandardMaterial;
  private readonly swaps: [simple: THREE.Object3D, detailed: THREE.Object3D][] = [];

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly scene: THREE.Scene, private readonly camera: THREE.Camera, detail?: THREE.Object3D) {
    const pmrem = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
    this.environment = pmrem.fromScene(room, 0.04).texture;
    pmrem.dispose();
    room.dispose();
    this.main = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
    this.shaded = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    this.corners = new GTAOPass(scene, camera, 1, 1);
    // Works from the picture's own depth, which knows about the gaps between leaves. The constructor cannot take it.
    this.corners.setGBuffer(this.main.depthTexture!, undefined);
    this.corners.updateGtaoMaterial({ radius: 4.5, distanceExponent: 1.2, thickness: 6, scale: 1.7, samples: 12 });
    this.corners.updatePdMaterial({ radius: 6, samples: 12 });
    this.output.renderToScreen = true;

    this.leaves = new THREE.MeshStandardMaterial({ map: leafTexture(), alphaTest: 0.45, vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
    // Both sides of a leaf are lit as the tree is, so that a crown has one bright side and one dark.
    this.leaves.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;"); };
    const simple: THREE.InstancedMesh[] = [];
    scene.traverse((o) => { if (o instanceof THREE.InstancedMesh && o.userData.leaves) simple.push(o); });
    for (const o of simple) {
      const { size, density } = o.userData.leaves, mesh = new THREE.InstancedMesh(leafy(o.geometry, size, density), this.leaves, o.count);
      mesh.instanceMatrix = o.instanceMatrix;
      mesh.instanceColor = o.instanceColor;
      mesh.castShadow = mesh.receiveShadow = true;
      o.parent!.add(mesh);
      this.swaps.push([o, mesh]);
    }
    if (detail) { scene.add(detail); this.swaps.push([new THREE.Object3D(), detail]); }
  }

  show(on: boolean) {
    real.value = on ? 1 : 0;
    this.scene.environment = on ? this.environment : null;
    this.swaps.forEach(([simple, detailed]) => { simple.visible = !on; detailed.visible = on; });
    this.scene.traverse((o) => {
      const material = o instanceof THREE.Mesh ? (o.material as THREE.Material) : null;
      if (material?.userData.real) Object.assign(material, on ? material.userData.real : material.userData.plain);
    });
  }

  resize(width: number, height: number) {
    for (const t of [this.main, this.shaded, this.corners]) t.setSize(width, height);
    this.output.setSize(width, height);
  }

  render() {
    this.renderer.setRenderTarget(this.main);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    this.corners.render(this.renderer, this.shaded, this.main, 0, false);
    this.output.render(this.renderer, this.main, this.shaded, 0, false);
  }

  dispose() {
    real.value = 0;
    for (const thing of [this.environment, this.main, this.shaded, this.corners, this.output, this.leaves, this.leaves.map!]) thing.dispose();
  }
}
