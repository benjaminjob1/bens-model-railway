// What the control panel needs to know about each layout. Kept free of three.js so the page loads without it.
import { LOFT, LOFT_PLAN, LOFT_SIGNAL, toScene } from "./loft-plan";
import { HARBOUR, SIGNAL_X, VIADUCT, type Plan } from "./track";

export type LayoutId = "loft" | "harbour";
export type View = "board" | "lineside" | "cab";

export interface Layout {
  plan: Plan;
  /** First is the one that runs to begin with. */
  trains: [id: string, name: string][];
  views: [View, string][];
  describe: string;
  diagram: { box: string; extra: [name: string, path: string][]; labels: [text: string, x: number, y: number][]; signal: [x: number, y: number]; scale: number };
}

const [gx0, gy0] = toScene(LOFT.gap[2], LOFT.gap[1]), [gx1, gy1] = toScene(LOFT.gap[0], LOFT.gap[3]);
const [sx, sy] = toScene(LOFT_SIGNAL.x, LOFT_SIGNAL.y);

export const LAYOUTS: Record<LayoutId, Layout> = {
  loft: {
    plan: LOFT_PLAN,
    trains: [
      ["pullman", "Caerphilly Castle and the Pullmans"], ["riviera", "GWR 9410 and the Cornish Riviera coach"], ["intercity", "D6830 and the blue and grey coaches"],
      ["goods", "Evening Star and ten wagons"], ["b12", "LNER 8556 and the red and cream coach"], ["j52", "LNER 3972 and four wagons"], ["pug", "Smokey Joe and two wagons"],
    ],
    views: [["board", "Whole loft"], ["lineside", "From the hatch"], ["cab", "In the cab"]],
    describe: "The loft in 3D: baseboards round the hatch under a sloping roof, with a station, a passing loop and a goods yard. Drag sideways to turn it.",
    diagram: {
      box: "-112 -97 224 194", scale: 0.8, signal: [sx + 9, sy], extra: [["gap", `M${gx0} ${gy0}H${gx1}V${gy1}H${gx0}Z`]],
      labels: [["Hatch", 0, 6], ["Station", 6, -58], ["Yard", -22, 74]],
    },
  },
  harbour: {
    plan: HARBOUR,
    trains: [["steam", "Pannier tank and cream coaches"], ["diesel", "Blue diesel and grey coaches"]],
    views: [["board", "Whole layout"], ["lineside", "By the viaduct"], ["cab", "In the cab"]],
    describe: "An imagined model railway in 3D, with a harbour, a viaduct, a station and a tunnel. Drag sideways to turn it.",
    diagram: {
      box: "-150 -66 300 132", scale: 1, signal: [SIGNAL_X, 62],
      extra: [["tunnel", "M-92 -58H-146M-92 58H-146M-92 -42H-112M-92 42H-112"], ["viaduct", `M${VIADUCT.from} 43H${VIADUCT.to}M${VIADUCT.from} 57H${VIADUCT.to}`]],
      labels: [["Station", 0, -9], ["Viaduct", 24, 34], ["Tunnel", -100, 4]],
    },
  },
};
