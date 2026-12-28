// Mix and match: which scenery section stands in which place. Kept free of the drawings, so the page and the room server can use it.

/** Places round the loft, named as they look from the front of the 3D view. */
export const PLACES = [
  { id: "end wall right", name: "Back left", kind: "corner" }, { id: "end wall", name: "Back", kind: "straight" }, { id: "end wall left", name: "Back right", kind: "corner" },
  { id: "right side", name: "Left side", kind: "straight" }, { id: "far right", name: "Front left", kind: "corner" },
] as const;
export type PlaceId = (typeof PLACES)[number]["id"];
export const SECTIONS = [
  { id: "beach", name: "Beach", kind: "straight" }, { id: "mountain", name: "Mountain and tunnel", kind: "straight" }, { id: "loch", name: "Loch viaduct", kind: "straight" }, { id: "canal", name: "Canal lock", kind: "straight" },
  { id: "headland", name: "Red cliffs and tunnel", kind: "corner" }, { id: "river_viaduct", name: "River viaduct", kind: "corner" }, { id: "village", name: "Village and stream", kind: "corner" },
] as const;

/** Section ids in the order of the places, joined by dots, so that it can be saved and shared. */
export type Mix = string;
export const MIXES: [name: string, mix: Mix][] = [
  ["Bit of everything", "river_viaduct.beach.headland.mountain.village"], ["Seaside", "village.beach.headland.canal.river_viaduct"], ["Highland", "river_viaduct.mountain.village.loch.headland"],
];
export const USUAL_MIX = MIXES[0][1];

/** Whether every place has a section that fits it, and none is used twice. */
export function isMix(v: unknown): v is Mix {
  if (typeof v !== "string") return false;
  const ids = v.split(".");
  return ids.length === PLACES.length && new Set(ids).size === ids.length && ids.every((id, i) => SECTIONS.some((s) => s.id === id && s.kind === PLACES[i].kind));
}
export const sectionAt = (mix: Mix, place: PlaceId) => mix.split(".")[PLACES.findIndex((p) => p.id === place)];
/** Puts a section in a place. If it stands somewhere else, the two change places. */
export function putIn(mix: Mix, place: PlaceId, section: string): Mix {
  const ids = mix.split("."), to = PLACES.findIndex((p) => p.id === place), from = ids.indexOf(section);
  if (from >= 0) ids[from] = ids[to];
  ids[to] = section;
  return ids.join(".");
}
