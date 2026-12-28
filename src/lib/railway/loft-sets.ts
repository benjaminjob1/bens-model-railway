import type { LoftPlanId } from "./loft-plan";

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
  cars: Painted[];
  /** Which wagons wait in which siding, nearest the buffers first. */
  parked: string[][];
}

const Q = Math.PI / 2, YELLOW = 0xd9b93a, BLACK = 0x2b2b2c, BROWN = 0x8a6846, CARS = [0xb3261e, 0xd8b21c, 0x2f6fb0, 0x5b8f5a];
const huts = (...spots: Spot[]): Painted[] => spots.map(([x, y, turn = 0], i) => [x, y, turn, [YELLOW, YELLOW, BLACK, BROWN, BROWN][i]]);
const cars = (...spots: Spot[]): Painted[] => spots.map(([x, y, turn = 0], i) => [x, y, turn, CARS[i]]);

export const SETTINGS: Record<LoftPlanId, Setting> = {
  c: {
    platforms: [[700, 30, 1520, 106], [720, 219, 1200, 285]],
    roads: [[1895, 696, 2225, 742], [1660, 500, 1700, 940], [1700, 696, 1900, 742]],
    buildings: [
      { x: 1790, y: 600, length: 130, depth: 62, height: 88, turned: true }, { x: 1790, y: 850, length: 150, depth: 64, height: 95, turned: true },
      { x: 960, y: 340, length: 300, depth: 70, height: 105 }, { x: 430, y: 1005, length: 260, depth: 130, height: 110, turned: true }, { x: 1050, y: 1575, length: 260, depth: 100, height: 100 },
    ],
    lamps: [[780, 44], [1010, 44], [1240, 44], [1470, 44], [800, 262], [1120, 262]],
    glow: [[0, 12, -82, 230], [-60, 14, -10, 200], [66, 14, 4, 170], [0, 14, 70, 230]],
    crossing: [2036, 719, Q], mail: [1130, 1880, Math.PI], tower: [330, 1230], crane: [745, 1590], gauges: [[800, 1744], [620, 1678]],
    huts: huts([1330, 1590], [1690, 1560, 0.4], [570, 330], [1880, 1290, Q], [335, 1330, Q]),
    poles: [[1935, 960], [1935, 1150], [1935, 1340], [1800, 1660], [350, 700], [1560, 1690]],
    cars: cars([1682, 640, Q], [1682, 860, -Q], [1800, 727], [2130, 711]),
    parked: [["blidworth", "warrener", "bp", "ne"], ["clay", "stevenson", "pratts"]],
  },
  b: {
    platforms: [[700, 30, 1520, 106], [700, 219, 1520, 285]],
    roads: [[1660, 660, 1700, 1160]],
    buildings: [
      { x: 1780, y: 800, length: 150, depth: 62, height: 88, turned: true }, { x: 1780, y: 1000, length: 170, depth: 64, height: 95, turned: true },
      { x: 1120, y: 340, length: 320, depth: 80, height: 105 }, { x: 505, y: 1050, length: 250, depth: 110, height: 100, turned: true }, { x: 1110, y: 1585, length: 330, depth: 80, height: 95 },
    ],
    lamps: [[780, 44], [1010, 44], [1240, 44], [1470, 44], [800, 262], [1420, 262]],
    glow: [[0, 12, -82, 230], [-60, 14, -10, 200], [66, 14, 4, 170], [0, 14, 70, 230]],
    tower: [500, 760], crane: [380, 640, Q], gauges: [[321, 800, -Q]],
    huts: huts([720, 1600], [1500, 1590], [590, 330], [1800, 1290, Q], [440, 1330, Q]),
    poles: [[1870, 700], [1870, 900], [1870, 1100], [1870, 1300], [1650, 1640], [560, 1640]],
    cars: cars([1682, 760, Q], [1682, 960, -Q], [1682, 1100, Q], [1665, 700, Q]),
    parked: [["blidworth", "warrener", "bp"]],
  },
  a: {
    platforms: [[353, 650, 425, 1750]],
    roads: [[1087, 0, 1133, 440], [900, 420, 1320, 460]],
    buildings: [
      { x: 1000, y: 320, length: 140, depth: 66, height: 90 }, { x: 1220, y: 320, length: 140, depth: 66, height: 95 },
      { x: 485, y: 1175, length: 290, depth: 90, height: 105, turned: true }, { x: 500, y: 1640, length: 160, depth: 90, height: 95, turned: true }, { x: 1735, y: 655, length: 150, depth: 120, height: 110 },
    ],
    lamps: [[405, 720], [405, 960], [405, 1200], [405, 1440], [405, 1680]],
    glow: [[72, 12, -10, 230], [70, 14, 60, 200], [0, 14, -72, 200], [-76, 14, 20, 200]],
    crossing: [1110, 69, 0], tower: [430, 560], crane: [389, 600, Q], gauges: [[198, 1560, -Q]],
    huts: huts([1700, 1000, Q], [1880, 1300, Q], [700, 300], [1540, 300], [1200, 1600]),
    poles: [[1920, 700], [1920, 900], [1920, 1100], [1920, 1300], [800, 180], [1450, 180]],
    cars: cars([1102, 200, Q], [1000, 440], [1250, 440], [1118, 380, -Q]),
    parked: [["blidworth", "warrener", "bp"], ["clay", "stevenson", "pratts"]],
  },
};
