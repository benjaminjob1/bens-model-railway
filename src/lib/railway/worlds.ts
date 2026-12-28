import * as THREE from "three";
import { LAYOUTS, type LayoutId } from "./layouts";
import { LOFT, LOFT_PLAN } from "./loft-plan";
import { RAIL_Y, buildLoft } from "./loft";
import { buildLoftTrain } from "./loft-trains";
import { buildScenery, type Signal } from "./scenery";
import { TRACK_Y, type Plan } from "./track";
import { buildHarbourTrain, type Materials, type Vehicle } from "./trains";

/** Everything the engine needs to run a train on one of the layouts. */
export interface World {
  plan: Plan;
  group: THREE.Group;
  signal: Signal;
  railY: number;
  /** Where the front of the train starts, as a distance round the circuit. */
  start: number;
  lamps: [x: number, y: number, z: number, power: number][];
  /** Strength at night. The loft has walls close by for it to dazzle. */
  headlight: number;
  ground: { y: number; width: number; depth: number };
  board: { turn: number; width: number; portraitWidth: number; height: number; back: number; tilt: number; portraitTilt: number; look: [number, number, number] };
  buildTrain(id: string): Vehicle[];
  makesSmoke(id: string, x: number): boolean;
  /** Aims the trackside camera. */
  watch(camera: THREE.PerspectiveCamera, look: THREE.Vector3, loco: THREE.Vector3, portrait: boolean, dt: number): void;
}

function loft(m: Materials): World {
  const { group, signal, arrange } = buildLoft(m), length = (505 * Math.PI * 1.5 + 838 + 671) / 10;
  return {
    plan: LOFT_PLAN, group, signal, railY: RAIL_Y, start: length + 84,
    lamps: [[0, 12, -82, 230], [-60, 14, -10, 200], [66, 14, 4, 170], [0, 14, 70, 230]],
    headlight: 110,
    ground: { y: -LOFT.boardHeight / 10 - 2.6, width: 330, depth: 400 },
    board: { turn: 0.24, width: 250, portraitWidth: 214, height: 148, back: 32, tilt: 0.66, portraitTilt: 0.86, look: [0, -6, 6] },
    buildTrain(id) { arrange(id); return buildLoftTrain(id, m); },
    makesSmoke: (id) => id !== "intercity",
    watch(camera, look, loco, portrait, dt) {
      // Standing in the hatch, turning to follow the train.
      camera.fov = portrait ? 62 : 46;
      camera.position.set(0, 34, 2).addScaledVector(new THREE.Vector3(look.x, 0, look.z).normalize(), -30);
      look.lerp(new THREE.Vector3(loco.x, 2, loco.z), 1 - Math.exp(-dt * 2.4));
      camera.lookAt(look);
    },
  };
}

function harbour(m: Materials): World {
  const { group, signal } = buildScenery(m);
  return {
    plan: LAYOUTS.harbour.plan, group, signal, railY: TRACK_Y, start: 14 + Math.PI * 50 + 62,
    lamps: [[-14, 23, -53, 260], [26, 23, -45, 200], [-18, 19, 15, 260], [60, 19, 16, 240]],
    headlight: 420,
    ground: { y: -9, width: 430, depth: 220 },
    board: { turn: 0.42, width: 318, portraitWidth: 244, height: 128, back: 34, tilt: 0.44, portraitTilt: 0.76, look: [0, 5, 10] },
    buildTrain: (id) => buildHarbourTrain(id, m),
    makesSmoke: (id, x) => id === "steam" && x > -90,
    watch(camera, look, loco, portrait, dt) {
      camera.fov = 34;
      camera.position.set(portrait ? 84 : 72, portrait ? 52 : 40, portrait ? 168 : 134);
      look.lerp(new THREE.Vector3(loco.z > 0 ? THREE.MathUtils.clamp(loco.x, -40, 60) : 20, 9, 40), 1 - Math.exp(-dt * 1.4));
      camera.lookAt(look);
    },
  };
}

export const createWorld = (id: LayoutId, m: Materials): World => (id === "loft" ? loft(m) : harbour(m));
