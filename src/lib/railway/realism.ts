import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { createFine } from "./fine";
import type { Materials } from "./trains";

const target = (w: number, h: number) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });

/** The realistic mode: detailed models, reflections, and light that gathers in corners as it does in a photograph. */
export class Realism {
  readonly materials: Materials;
  private readonly fine = createFine();
  private readonly environment: THREE.Texture;
  private main = target(1, 1);
  private readonly shaded = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  private readonly corners: GTAOPass;
  private readonly output = new OutputPass();

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly scene: THREE.Scene, private readonly camera: THREE.Camera) {
    this.materials = this.fine.materials;
    const pmrem = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
    this.environment = pmrem.fromScene(room, 0.04).texture;
    pmrem.dispose();
    room.dispose();
    this.corners = new GTAOPass(scene, camera, 1, 1);
    // Works from the picture's own depth, which knows about the gaps between leaves. The constructor cannot take it.
    this.corners.setGBuffer(this.main.depthTexture!, undefined);
    this.corners.updateGtaoMaterial({ radius: 2.6, distanceExponent: 1.3, thickness: 3, scale: 1.25, samples: 16 });
    this.corners.updatePdMaterial({ radius: 10, samples: 16, rings: 2, lumaPhi: 10, depthPhi: 2, normalPhi: 3 });
    this.output.renderToScreen = true;
  }

  show(on: boolean) { this.scene.environment = on ? this.environment : null; }

  resize(width: number, height: number) {
    // A depth texture cannot change size, so the picture gets a new one.
    this.main.depthTexture!.dispose();
    this.main.dispose();
    this.main = target(width, height);
    this.corners.setGBuffer(this.main.depthTexture!, undefined);
    for (const t of [this.shaded, this.corners]) t.setSize(width, height);
    this.output.setSize(width, height);
  }

  /** @param corners whether to shade corners, which only suits views from a distance */
  render(corners: boolean) {
    this.renderer.setRenderTarget(this.main);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    if (corners) this.corners.render(this.renderer, this.shaded, this.main, 0, false);
    this.output.render(this.renderer, this.main, corners ? this.shaded : this.main, 0, false);
  }

  dispose() {
    for (const thing of [this.environment, this.main, this.shaded, this.corners, this.output, this.fine]) thing.dispose();
  }
}
