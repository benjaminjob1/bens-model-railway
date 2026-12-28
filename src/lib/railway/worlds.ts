import * as THREE from "three";
import type { LayoutId } from "./layouts";
import { BASE, LOFT, isScenic, type LoftPlanId } from "./loft-plan";
import { OUTLINES, SETTINGS } from "./loft-sets";
import { RAIL_Y, buildLoft, loftStreets } from "./loft";
import { buildScenic } from "./scenic";
import type { Mix, PlaceId } from "./mix";
import type { Moving } from "./streets";
import type { Streets } from "./traffic";
import { buildLoftTrain, locoStyle } from "./loft-trains";
import { HARBOUR_STREETS, buildScenery, type Signal } from "./scenery";
import { TRACK_Y } from "./track";
import { buildHarbourTrain, type Materials, type Vehicle } from "./trains";

/** Everything the engine needs to run a train on one of the layouts. */
export interface World {
  group: THREE.Group;
  /** In the same order as the plan's signals. */
  signals: Signal[];
  /** Cars, people and gates. */
  moving: Moving;
  railY: number;
  lamps: [x: number, y: number, z: number, power: number][];
  /** Strength at night. The loft has walls close by for it to dazzle. */
  headlight: number;
  ground: { y: number; width: number; depth: number };
  board: { turn: number; width: number; portraitWidth: number; height: number; back: number; tilt: number; portraitTilt: number; look: [number, number, number]; /** How far from the middle a close-up may look. */ reach: [x: number, z: number] };
  buildTrain(id: string): Vehicle[];
  /** Parks whatever these trains are not using. */
  arrange?(trains: string[]): void;
  /** Shows the outlines of sections that can be swapped, with one standing out. */
  mark?(on: boolean, chosen: PlaceId | null): void;
  /** Shown only from within: it would hide the railway from outside. */
  inside?: THREE.Object3D;
  makesSmoke(id: string, x: number): boolean;
  /** What the driver sees: a boiler and a firebox, or a desk. */
  cab(id: string): { style: "steam" | "diesel"; colour: number };
  /** Aims the trackside camera. */
  watch(camera: THREE.PerspectiveCamera, look: THREE.Vector3, loco: THREE.Vector3, portrait: boolean, dt: number): void;
}

function loft(id: LoftPlanId, m: Materials, mix?: Mix): World {
  const { group, signals, moving, arrange, inside, mark } = isScenic(id) ? buildScenic(id, m, mix) : { ...buildLoft(id, m), mark: undefined }, base = BASE[id] / 10, { glow } = isScenic(id) ? OUTLINES[id] : SETTINGS[id];
  return {
    group, signals, moving, arrange, inside, mark, railY: base + RAIL_Y,
    lamps: glow.map(([x, y, z, power]) => [x, y + base, z, power]),
    headlight: 110,
    ground: { y: -LOFT.boardHeight / 10 - 2.6, width: 330, depth: 400 },
    board: { turn: 0.24, width: 250, portraitWidth: 214, height: 148, back: 32, tilt: 0.66, portraitTilt: 0.86, look: [0, -6, 6], reach: [LOFT.width / 20, LOFT.depth / 20] },
    buildTrain: (train) => buildLoftTrain(train, m),
    makesSmoke: (train) => train !== "intercity",
    cab: locoStyle,
    watch(camera, look, loco, portrait, dt) {
      // Standing in the hatch, turning to follow the train.
      camera.fov = portrait ? 62 : 46;
      camera.position.set(0, 34 + base, 2).addScaledVector(new THREE.Vector3(look.x, 0, look.z).normalize(), -30);
      look.lerp(new THREE.Vector3(loco.x, 2 + base, loco.z), 1 - Math.exp(-dt * 2.4));
      camera.lookAt(look);
    },
  };
}

function harbour(m: Materials): World {
  const { group, signals, moving } = buildScenery(m);
  return {
    group, signals, moving, railY: TRACK_Y,
    lamps: [[-14, 23, -53, 260], [26, 23, -45, 200], [-18, 19, 15, 260], [60, 19, 16, 240]],
    headlight: 420,
    ground: { y: -9, width: 430, depth: 220 },
    board: { turn: 0.42, width: 318, portraitWidth: 244, height: 128, back: 34, tilt: 0.44, portraitTilt: 0.76, look: [0, 5, 10], reach: [148, 66] },
    buildTrain: (id) => buildHarbourTrain(id, m),
    cab: (id) => (id === "steam" ? { style: "steam", colour: 0x173821 } : { style: "diesel", colour: 0x1d4f79 }),
    makesSmoke: (id, x) => id === "steam" && x > -90,
    watch(camera, look, loco, portrait, dt) {
      camera.fov = 34;
      camera.position.set(portrait ? 84 : 72, portrait ? 52 : 40, portrait ? 168 : 134);
      look.lerp(new THREE.Vector3(loco.z > 0 ? THREE.MathUtils.clamp(loco.x, -40, 60) : 20, 9, 40), 1 - Math.exp(-dt * 1.4));
      camera.lookAt(look);
    },
  };
}

export const streetsOf = (id: LayoutId): Streets => (id === "harbour" ? HARBOUR_STREETS : loftStreets(id));
export const createWorld = (id: LayoutId, m: Materials, mix?: Mix): World => (id === "harbour" ? harbour(m) : loft(id, m, mix));
