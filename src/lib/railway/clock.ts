// The time of day, for the day and night cycle. Kept free of three.js so it can be tested in Node.

/** Dawn and dusk, by the 24-hour clock. */
const DAWN = [5.5, 8], DUSK = [18, 20.5];
export const DAY_LENGTHS = { shortest: 1, longest: 10, usual: 2 };

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const wrapHour = (hour: number) => ((hour % 24) + 24) % 24;

export interface Sky { /** From 0, after dark, through 0.5 at sunset to 1, full day. */ light: number; lamps: boolean; /** Where the sun or moon stands, in centimetres. */ from: [x: number, y: number, z: number] }

export function skyAt(time: number): Sky {
  const hour = wrapHour(time), light = smooth(DAWN[0], DAWN[1], hour) - smooth(DUSK[0], DUSK[1], hour);
  // The sun crosses from one side of the loft to the other, and the moon goes back over by night.
  const day = hour >= DAWN[0] && hour < DUSK[1], across = day ? (hour - DAWN[0]) / (DUSK[1] - DAWN[0]) : 1 - wrapHour(hour - DUSK[1]) / (24 - DUSK[1] + DAWN[0]), arch = Math.sin(across * Math.PI);
  return { light, lamps: light < 0.55, from: [170 * Math.cos(across * Math.PI), 75 + 95 * arch, 90 + 30 * arch] };
}

/** A time of day that looks like this light, to start from without a jump: evening for anything short of full day. */
export function hourFor(light: number) {
  if (light >= 0.995) return 11;
  if (light <= 0.005) return 4.5;
  let [low, high] = DUSK;
  for (let i = 0; i < 20; i++) { const mid = (low + high) / 2; if (skyAt(mid).light > light) low = mid; else high = mid; }
  return low;
}

/** Hours to add after this many real seconds, for a day of this many minutes. */
export const hoursPassed = (seconds: number, dayLength: number) => (seconds * 24) / (dayLength * 60);

export function clockText(hour: number) {
  // To five minutes, because a quick day would only blur the last digit.
  const all = (Math.floor(wrapHour(hour) * 12) * 5) % 1440;
  return `${String(Math.floor(all / 60)).padStart(2, "0")}:${String(all % 60).padStart(2, "0")}`;
}
