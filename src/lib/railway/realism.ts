import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { FXAAPass } from "three/examples/jsm/postprocessing/FXAAPass.js";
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
  private readonly screen = new THREE.WebGLRenderTarget(1, 1);
  private readonly smooth = new FXAAPass();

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
    this.smooth.renderToScreen = true;
  }

  show(on: boolean) { this.scene.environment = on ? this.environment : null; }

  resize(width: number, height: number) {
    // A depth texture cannot change size, so the picture gets a new one.
    this.main.depthTexture!.dispose();
    this.main.dispose();
    this.main = target(width, height);
    this.corners.setGBuffer(this.main.depthTexture!, undefined);
    for (const t of [this.shaded, this.output, this.screen, this.smooth]) t.setSize(width, height);
    // Shade in corners is soft, so half the size is plenty.
    this.corners.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
  }

  /** @param corners how far shade spreads out from a corner, in centimetres, or 0 for none */
  render(corners: number) {
    this.renderer.setRenderTarget(this.main);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    if (corners) this.corners.updateGtaoMaterial({ radius: corners, thickness: corners * 1.15 });
    // Up close the shade itself can be seen, so there it stays faint.
    this.corners.blendIntensity = corners < 1 ? 0.6 : 1;
    if (corners) this.corners.render(this.renderer, this.shaded, this.main, 0, false);
    this.output.render(this.renderer, this.screen, corners ? this.shaded : this.main, 0, false);
    this.smooth.render(this.renderer, this.screen, this.screen, 0, false);
  }

  dispose() {
    for (const thing of [this.environment, this.main, this.shaded, this.corners, this.output, this.screen, this.smooth, this.fine]) thing.dispose();
  }
}
