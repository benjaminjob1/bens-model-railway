import type { LoftPlanId, ScenicId } from "./loft-plan.ts";
import type { Corner } from "./traffic.ts";

// What stands round the track on each plan, in millimetres on the boards. Positions are suggestions.

export type Box = readonly [x0: number, y0: number, x1: number, y1: number];
type Spot = readonly [x: number, y: number, turn?: number];
type Painted = readonly [x: number, y: number, turn: number, colour: number];

export interface Setting {
  platforms: Box[];
  roads: Box[];
  buildings: { x: number; y: number; length: number; depth: number; height: number; turned?: boolean }[];
  /** Platform lamps, and four pools of light in the scene after dark. */
  lamps: Spot[];
  glow: [x: number, y: number, z: number, power: number][];
  crossing?: Spot;
  mail?: Spot;
  tower: Spot;
  crane: Spot;
  gauges: Spot[];
  huts: Painted[];
  poles: Spot[];
  /** The way cars go round, as corners. It doubles back over the crossing where there is room to turn beyond it. */
  loop: Corner[];
  cars: number;
  /** Pavements, and how many people are out on each. */
  walks: { corners: Corner[]; people: number }[];
  /** Which wagons wait in which siding, nearest the buffers first. */
  parked: string[][];
}

const Q = Math.PI / 2, YELLOW = 0xd9b93a, BLACK = 0x2b2b2c, BROWN = 0x8a6846;
const huts = (...spots: Spot[]): Painted[] => spots.map(([x, y, turn = 0], i) => [x, y, turn, [YELLOW, YELLOW, BLACK, BROWN, BROWN][i]]);
const block = (x0: number, y0: number, x1: number, y1: number, r: number): Corner[] => [[x0, y0, r], [x0, y1, r], [x1, y1, r], [x1, y0, r]];

/** What a scenic plan needs besides its drawing, which has the platforms, buildings and scenery. */
export type Outline = Pick<Setting, "platforms" | "lamps" | "glow" | "loop" | "cars" | "walks" | "parked">;

/** Cars go up one side of a lane and back down the other, turning at each end. `x` and `y` are its middle line. */
function upAndDown(x0: number, y0: number, x1: number, y1: number): Corner[] {
  const l = Math.hypot(x1 - x0, y1 - y0), u = (x1 - x0) / l, v = (y1 - y0) / l;
  const put = (along: number, across: number, r: number): Corner => [x0 + u * along - v * across, y0 + v * along + u * across, r];
  return [put(94, 15, 30), put(72, 36, 30), put(0, 36, 36), put(0, -36, 36), put(72, -36, 30), put(94, -15, 30), put(l - 94, -15, 30), put(l - 72, -36, 30), put(l, -36, 36), put(l, 36, 36), put(l - 72, 36, 30), put(l - 94, 15, 30)];
}

export const OUTLINES: Record<ScenicId, Outline> = {
  d: {
    platforms: [[700, 30, 1520, 106], [700, 219, 1520, 285]], lamps: [[780, 44], [1340, 44], [1470, 44], [800, 262], [1040, 262], [1420, 262]],
    glow: [[0, 12, -82, 230], [-60, 14, 30, 200], [66, 14, 4, 170], [0, 14, 70, 230]],
    loop: upAndDown(690, 1650, 1560, 1650), cars: 4, walks: [{ corners: [[720, 298, 3], [720, 306, 3], [1290, 306, 3], [1290, 298, 3]], people: 7 }], parked: [["blidworth", "warrener", "bp"]],
  },
  e: {
    platforms: [[790, 1834, 1440, 1905], [362, 975, 430, 1300]], lamps: [[850, 1890], [1380, 1890], [374, 1040], [374, 1240]],
    glow: [[0, 14, 88, 230], [70, 14, 12, 200], [-50, 14, 40, 170], [-20, 14, 64, 200]],
    loop: upAndDown(478, 1030, 478, 1430), cars: 2, walks: [], parked: [["clay", "stevenson", "pratts"]],
  },
  f: {
    platforms: [[700, 30, 1400, 106], [720, 219, 1200, 285]], lamps: [[780, 44], [1180, 44], [1340, 44], [800, 262], [1120, 262]],
    glow: [[0, 12, -82, 230], [-60, 14, 40, 200], [62, 14, 20, 170], [0, 14, 64, 230]],
    loop: upAndDown(553, 1076, 553, 1424), cars: 2, walks: [{ corners: [[1100, 1615, 4], [1100, 1629, 4], [1500, 1629, 4], [1500, 1615, 4]], people: 4 }], parked: [["blidworth", "warrener", "bp", "ne"], ["clay", "stevenson", "pratts"]],
  },
  g: {
    platforms: [[790, 1834, 1440, 1905], [362, 975, 430, 1300]], lamps: [[850, 1890], [1380, 1890], [374, 1040], [374, 1240]],
    glow: [[0, 14, 88, 230], [70, 14, 12, 200], [-50, 14, 40, 170], [-20, 14, 64, 200]],
    loop: upAndDown(478, 1030, 478, 1430), cars: 2, walks: [], parked: [["clay", "stevenson", "pratts"]],
  },
};

export const SETTINGS: Record<Exclude<LoftPlanId, ScenicId>, Setting> = {
  c: {
    platforms: [[700, 30, 1520, 106], [720, 219, 1200, 285]],
    roads: [],
    buildings: [
      { x: 1790, y: 600, length: 130, depth: 62, height: 88, turned: true }, { x: 1790, y: 850, length: 150, depth: 64, height: 95, turned: true },
      { x: 960, y: 340, length: 300, depth: 70, height: 105 }, { x: 430, y: 1005, length: 260, depth: 130, height: 110, turned: true }, { x: 1050, y: 1575, length: 260, depth: 100, height: 100 },
    ],
    lamps: [[780, 44], [1010, 44], [1240, 44], [1470, 44], [800, 262], [1120, 262]],
    glow: [[0, 12, -82, 230], [-60, 14, -10, 200], [66, 14, 4, 170], [0, 14, 70, 230]],
    crossing: [2036, 719, Q], mail: [1130, 1880, Math.PI], tower: [330, 1230], crane: [745, 1590], gauges: [[800, 1744], [620, 1678]],
    huts: huts([1330, 1590], [1690, 1560, 0.4], [570, 330], [1880, 1290, Q], [335, 1330, Q]),
    poles: [[1935, 960], [1935, 1150], [1935, 1340], [1800, 1660], [350, 700], [1560, 1690]],
    loop: [[1680, 480, 45], [1680, 985, 45], [1870, 985, 45], [1870, 734, 34], [2084, 734, 30], [2102, 755, 30], [2168, 755, 36], [2168, 683, 36], [2102, 683, 30], [2084, 704, 30], [1870, 704, 34], [1870, 480, 45]],
    cars: 4, walks: [{ corners: block(1728, 511, 1837, 954, 16), people: 8 }],
    parked: [["blidworth", "warrener", "bp", "ne"], ["clay", "stevenson", "pratts"]],
  },
  b: {
    platforms: [[700, 30, 1520, 106], [700, 219, 1520, 285]],
    roads: [],
    buildings: [
      { x: 1780, y: 800, length: 150, depth: 62, height: 88, turned: true }, { x: 1780, y: 1000, length: 170, depth: 64, height: 95, turned: true },
      { x: 1120, y: 340, length: 320, depth: 80, height: 105 }, { x: 505, y: 1050, length: 250, depth: 110, height: 100, turned: true }, { x: 1110, y: 1585, length: 330, depth: 80, height: 95 },
    ],
    lamps: [[780, 44], [1010, 44], [1240, 44], [1470, 44], [800, 262], [1420, 262]],
    glow: [[0, 12, -82, 230], [-60, 14, -10, 200], [66, 14, 4, 170], [0, 14, 70, 230]],
    tower: [500, 760], crane: [380, 640, Q], gauges: [[321, 800, -Q]],
    huts: huts([720, 1600], [1500, 1590], [590, 330], [1800, 1290, Q], [440, 1330, Q]),
    poles: [[1922, 720], [1922, 900], [1922, 1100], [1922, 1300], [1650, 1640], [560, 1640]],
    loop: block(1680, 640, 1870, 1175, 45), cars: 4, walks: [{ corners: block(1728, 680, 1832, 1135, 16), people: 8 }],
    parked: [["blidworth", "warrener", "bp"]],
  },
  a: {
    platforms: [[353, 650, 425, 1750]],
    roads: [[1080, 0, 1140, 226]],
    buildings: [
      { x: 1000, y: 320, length: 140, depth: 66, height: 90 }, { x: 1220, y: 320, length: 140, depth: 66, height: 95 },
      { x: 485, y: 1175, length: 290, depth: 90, height: 105, turned: true }, { x: 500, y: 1640, length: 160, depth: 90, height: 95, turned: true }, { x: 1735, y: 655, length: 150, depth: 120, height: 110 },
    ],
    lamps: [[414, 720], [414, 960], [414, 1200], [414, 1440], [414, 1680]],
    glow: [[72, 12, -10, 230], [70, 14, 60, 200], [0, 14, -72, 200], [-76, 14, 20, 200]],
    crossing: [1110, 69, 0], tower: [430, 560], crane: [389, 600, Q], gauges: [[198, 1560, -Q]],
    huts: huts([1700, 1000, Q], [1880, 1300, Q], [700, 300], [1540, 300], [1200, 1600]),
    poles: [[1920, 700], [1920, 900], [1920, 1100], [1920, 1300], [800, 180], [1450, 180]],
    loop: block(880, 245, 1340, 440, 45), cars: 4, walks: [{ corners: block(914, 275, 1306, 402, 16), people: 7 }],
    parked: [["blidworth", "warrener", "bp"], ["clay", "stevenson", "pratts"]],
  },
};

/** People go up one side of a platform and back down the other. */
const along = ([x0, y0, x1, y1]: Box): Corner[] => (x1 - x0 > y1 - y0 ? block(x0 + 22, (y0 + y1) / 2 - 17, x1 - 22, (y0 + y1) / 2 + 17, 15) : block((x0 + x1) / 2 - 17, y0 + 22, (x0 + x1) / 2 + 17, y1 - 22, 15));
/** Everyone's way round, platforms last. */
export const walksOf = ({ walks, platforms }: Pick<Setting, "walks" | "platforms">) => [...walks.map((w) => ({ ...w, platform: false })), ...platforms.map((p) => ({ corners: along(p), people: Math.round(Math.max(p[2] - p[0], p[3] - p[1]) / 150), platform: true }))];
