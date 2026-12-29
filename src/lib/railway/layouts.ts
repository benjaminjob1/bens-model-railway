// What the control panel needs to know about each layout. Kept free of three.js so the page loads without it.
import { LOFT, LOFT_PLANS, toScene, type LoftPlanId } from "./loft-plan";
import type { Plan, Pt } from "./network";
import { HARBOUR, SIGNAL_X, VIADUCT } from "./track";

export type LayoutId = LoftPlanId | "harbour";
/** Where to ride, in the cab view. */
export type Seat = "driver" | "second" | "passenger" | "outside";
export type View = "board" | "lineside" | "cab";

export interface TrainChoice { id: string; name: string; /** Wagons that another train also uses. */ wagons?: string[]; /** Too long to share plan A's storage roads. */ long?: boolean }

export interface Layout {
  plan: Plan;
  name: string;
  title: string;
  about: string;
  /** The first two run to begin with. */
  trains: TrainChoice[];
  views: [View, string][];
  describe: string;
  diagram: { box: string; extra: [name: string, path: string][]; labels: [text: string, x: number, y: number][]; signals: Pt[]; scale: number };
}

const [gx0, gy0] = toScene(LOFT.gap[2], LOFT.gap[1]), [gx1, gy1] = toScene(LOFT.gap[0], LOFT.gap[3]);

const LOFT_TRAINS: TrainChoice[] = [
  { id: "pullman", name: "Caerphilly Castle and the Pullmans", long: true }, { id: "riviera", name: "GWR 9410 and the Cornish Riviera coach" },
  { id: "intercity", name: "D6830 and the blue and grey coaches", long: true }, { id: "goods", name: "Evening Star and ten wagons", wagons: ["ne", "bp", "pratts"], long: true },
  { id: "b12", name: "LNER 8556 and the red and cream coach" }, { id: "j52", name: "LNER 3972 and four wagons", wagons: ["ne", "bp"] }, { id: "pug", name: "Smokey Joe and two wagons", wagons: ["pratts"] },
];
const WHITE = "White shapes mark space for platforms and buildings still to come.";

function loft(id: LoftPlanId, about: string, labels: Layout["diagram"]["labels"], trains = LOFT_TRAINS, title = "Drive the loft railway", note = WHITE, name = `Plan ${id.toUpperCase()}`): Layout {
  const plan = LOFT_PLANS[id];
  return {
    plan, trains, name, title, about: `${about} ${note}`,
    views: [["board", "Whole loft"], ["lineside", "From the hatch"], ["cab", "In the cab"]],
    describe: `The loft in 3D with track plan ${id.toUpperCase()}: baseboards round the hatch, under a sloping roof. Drag to turn it, pinch to zoom, and drag two fingers up or down to tilt.`,
    diagram: {
      box: "-112 -101 224 202", scale: 0.8, signals: plan.posts.map(({ x, y }) => toScene(x, y)), labels: [["Hatch", 0, 6], ...labels],
      extra: [["gap", `M${gx0} ${gy0}H${gx1}V${gy1}H${gx0}Z`]],
    },
  };
}

const byName = (id: string) => LOFT_TRAINS.find((t) => t.id === id)!;

export const LAYOUTS: Record<LayoutId, Layout> = {
  a: loft("a", "Mum's loft at true size. Plan A runs from a station to two storage roads and back, end to end.", [["Station", 48, 50], ["Storage", -62, 80]],
    [byName("b12"), byName("j52"), ...LOFT_TRAINS.filter((t) => t.id !== "b12" && t.id !== "j52")]),
  b: loft("b", "Mum's loft at true size. Plan B has two circuits, so two trains can run without waiting for each other.", [["Station", 6, -58]]),
  c: loft("c", "Mum's loft at true size. Plan C is one circuit with a long passing loop, and needs the least new track.", [["Station", 6, -58], ["Yard", -22, 74]]),
  d: loft("d", "Plan D: two tracks along a sea wall, with a beach, red cliffs, two tunnels, a pier and an estuary bridge. It uses plan B's track.", [["Beach", 0, -58], ["Estuary", -80, 4]], LOFT_TRAINS, "Drive the sea wall", "An idea for the loft, inspired by Dawlish and Teignmouth.", "Beach"),
  e: loft("e", "Plan E: a single line through a mountain and round a curved viaduct, with a loch, a waterfall and a distillery. It needs its own track plan.", [["Mountain", 12, -72], ["Loch", -64, -8], ["Station", 0, 78]], LOFT_TRAINS, "Drive the mountain line", "An idea for the loft, inspired by Glenfinnan.", "Mountain"),
  f: loft("f", "Plan F: a canal climbs three locks and crosses over the railway and a river on an aqueduct. It uses plan C's track.", [["River", 40, -58], ["Locks", -66, 0], ["Canal", 0, 68]], LOFT_TRAINS, "Drive the canal valley", "An idea for the loft, inspired by Avoncliff.", "Canal"),
  g: loft("g", "Plan G: the station stays put, and five places round the loft take scenery that you can swap. Every section joins the next with the track in the same place.", [["Station", 0, 78]], LOFT_TRAINS, "Mix and match", "An idea for the loft, with a bit of each scenic plan.", "Mix"),
  harbour: {
    plan: HARBOUR, name: "Harbour", title: "Drive the harbour railway",
    about: "An imagined layout, made up for this site. It is not a plan for the real one.",
    trains: [{ id: "steam", name: "Pannier tank and cream coaches" }, { id: "diesel", name: "Blue diesel and grey coaches" }],
    views: [["board", "Whole layout"], ["lineside", "By the viaduct"], ["cab", "In the cab"]],
    describe: "An imagined model railway in 3D, with a harbour, a viaduct, a station and a tunnel. Drag to turn it, pinch to zoom, and drag two fingers up or down to tilt.",
    diagram: {
      box: "-150 -66 300 132", scale: 1, signals: [[SIGNAL_X, 62]],
      extra: [["tunnel", "M-92 -58H-146M-92 58H-146M-92 -42H-112M-92 42H-112"], ["viaduct", `M${VIADUCT.from} 43H${VIADUCT.to}M${VIADUCT.from} 57H${VIADUCT.to}`]],
      labels: [["Station", 0, -9], ["Viaduct", 24, 34], ["Tunnel", -100, 4]],
    },
  },
};

/** Whether two trains can be out at once here. They may not be the same, share a wagon, or be too long for the storage roads. */
export const canPair = (layout: LayoutId, a: TrainChoice, b: TrainChoice) =>
  a.id !== b.id && !a.wagons?.some((w) => b.wagons?.includes(w)) && !(layout === "a" && (a.long || b.long));
