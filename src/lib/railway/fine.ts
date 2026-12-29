import * as THREE from "three";
import { Nursery, house, person, platform, track, type House, type Plant } from "./fine-scenery";
import { coachInside, type CoachInside } from "./fine-coach";
import { boat, car, lineside, wheel, type CarKind, type Lineside } from "./fine-lineside";
import { buildFine } from "./fine-trains";
import type { Kit } from "./kit";
import type { Item } from "./loft-trains";
import type { Pt } from "./network";
import { FineKit, createSkins, skinned, type Skin } from "./skins";
import type { Materials, Vehicle } from "./trains";

/** Everything the layouts need to build themselves in detail. Fetched only when the realistic mode is turned on. */
export interface Fine {
  kit(size?: number, soft?: number): Kit;
  /** Names the surface that later shapes in a kit wear. With none, it follows from the colour. */
  as(kit: Kit, skin?: Skin): Kit;
  material(options?: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial;
  land(geometry: THREE.BufferGeometry, skin: Skin): THREE.BufferGeometry;
  /** Swaps the shapes in a group for softened ones with this surface. */
  reskin(group: THREE.Object3D, skin: Skin, colour: number): void;
  house(kit: Kit, glass: Kit, house: House): void;
  platform(kit: Kit, box: readonly [number, number, number, number]): void;
  person(kit: Kit, x: number, y: number, z: number, coat: number, rand: () => number): void;
  /** A car without its wheels, and one wheel. */
  car(kit: Kit, glass: Kit, colour: number, kind: CarKind): void;
  wheel(kit: Kit): void;
  /** The inside of a coach, round eyes at the origin. */
  coach(material: THREE.Material, colour: number): CoachInside;
  boat(kit: Kit, colour: number, mast: boolean): void;
  /** The same boat where a kit in millimetres stands. `size` is how many millimetres one of its centimetres takes up. */
  boatAt(kit: Kit, colour: number, mast: boolean, size: number, y?: number): void;
  /** Something from beside the line. A pole takes its number of arms in place of a colour. */
  lineside(kit: Kit, glass: Kit, what: Lineside, colour?: number): void;
  track(lines: Pt[][], railY: number, group: THREE.Group): void;
  plant(kind: Plant, places: THREE.Matrix4[], tints: THREE.Color[]): THREE.Object3D;
  train(item: Item, m: Materials, name?: string): Vehicle;
}

export function createFine(): { materials: Materials; dispose(): void } {
  const skins = createSkins(), paint = skins.make(), nursery = new Nursery(paint), made: THREE.Material[] = [paint];
  const glass = new THREE.MeshStandardMaterial({ color: 0x18242a, roughness: 0.04, metalness: 0, envMapIntensity: 3, transparent: true, opacity: 0.55, emissive: 0xffc56a, emissiveIntensity: 0 });
  const globe = new THREE.MeshStandardMaterial({ color: 0xf6efdc, roughness: 0.25, emissive: 0xffc56a, emissiveIntensity: 0 });
  const fine: Fine = {
    kit: (size, soft) => new FineKit(size, soft),
    as: (kit, skin) => (kit as FineKit).as(skin),
    material(options) { const m = skins.make(options); made.push(m); return m; },
    land: skinned,
    reskin(group, skin, colour) {
      group.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const mesh = new FineKit().as(skin).add(o.geometry, colour).mesh(paint);
        o.geometry = mesh.geometry;
        o.material = paint;
      });
    },
    house, platform, person, car, wheel, boat, lineside,
    boatAt(kit, colour, mast, size, y = 0) { kit.within({ scale: size, y }, () => boat(kit, colour, mast)); }, coach: coachInside,
    track: (lines, railY, group) => track(lines, railY, group, paint),
    plant: (kind, places, tints) => nursery.plant(kind, places, tints),
    train: buildFine,
  };
  return { materials: { paint, body: paint, glass, globe, fine }, dispose() { nursery.dispose(); skins.dispose(); glass.dispose(); globe.dispose(); made.forEach((m) => m.dispose()); } };
}
