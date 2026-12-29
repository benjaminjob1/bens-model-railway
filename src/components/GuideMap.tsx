"use client";

import { useSyncExternalStore } from "react";
import { LINES, type Line } from "@/lib/lines";
import { H, W, land, px, py, route } from "./SouthWestMap";

type Point = [x: number, y: number];
type Box = [x0: number, y0: number, x1: number, y1: number];
interface Label { text: string; at: Point; anchor: "start" | "middle" | "end"; kind: "station" | "line"; on: boolean }

const PHONE = "(max-width: 48rem)";
const VIEW = 700, EDGE = 14;
/** Shown when no line is picked, most useful first. */
const MAIN = ["Plymouth", "Penzance", "Truro", "Newquay", "Falmouth Docks", "St Ives", "Looe", "Par", "Helston", "Liskeard"];

const stations = LINES.flatMap((line) => line.stops.map((s, i) => ({ name: s.name, closed: s.closed, line: line.id, end: i === 0 || i === line.stops.length - 1, x: px(s.at[1]), y: py(s.at[0]) })));

/** How far the map moves in, and where it sits, to show one line or the whole county. */
function frame(id: string | null, margin: number) {
  const points = stations.filter((s) => s.line === id), xs = points.map((s) => s.x), ys = points.map((s) => s.y);
  if (!points.length) return { z: 0.96, x: 24, y: (VIEW - H * 0.96) / 2 };
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const z = Math.min((W - margin * 2) / (x1 - x0), (VIEW - margin) / (y1 - y0), 4);
  return { z, x: W / 2 - ((x0 + x1) / 2) * z, y: VIEW / 2 - ((y0 + y1) / 2) * z };
}

const overlap = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/** Whether a line of the railway runs through a box, looked at in short steps. */
function crossed([x0, y0, x1, y1]: Box, [[ax, ay], [bx, by]]: [Point, Point]) {
  const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / 6) || 1;
  for (let i = 0; i <= steps; i++) {
    const x = ax + ((bx - ax) * i) / steps, y = ay + ((by - ay) * i) / steps;
    if (x > x0 && x < x1 && y > y0 && y < y1) return true;
  }
  return false;
}

/** Puts each name beside its place where it covers nothing. A name with no room is left out. */
function place(wanted: { text: string; spots: Point[]; kind: Label["kind"]; on: boolean }[], dots: Point[], tracks: [Point, Point][], size: number) {
  const taken: Box[] = dots.map(([x, y]) => [x - 7, y - 7, x + 7, y + 7]), labels: Label[] = [];
  for (const { text, spots, kind, on } of wanted) {
    const w = text.length * size * (on ? 0.53 : 0.5), up = size * 0.75, find = (clear: boolean) => {
      for (const reach of kind === "line" ? [16, 40, 75] : [13, 24]) for (const [x, y] of spots) {
        const sides: [Point, Label["anchor"]][] = [
          [[x + reach, y + up / 2], "start"], [[x - reach, y + up / 2], "end"], [[x, y - reach], "middle"], [[x, y + reach + up], "middle"],
          [[x + reach * 0.7, y - reach * 0.7], "start"], [[x - reach * 0.7, y - reach * 0.7], "end"], [[x + reach * 0.7, y + reach * 0.7 + up], "start"], [[x - reach * 0.7, y + reach * 0.7 + up], "end"],
        ];
        for (const [at, anchor] of sides) {
          const left = at[0] - (anchor === "end" ? w : anchor === "middle" ? w / 2 : 0), box: Box = [left - 3, at[1] - up - 3, left + w + 3, at[1] + size * 0.22 + 3];
          if (box[0] < EDGE || box[2] > W - EDGE || box[1] < EDGE || box[3] > VIEW - EDGE) continue;
          if (taken.some((t) => overlap(box, t)) || (clear && tracks.some((t) => crossed(box, t)))) continue;
          taken.push(box);
          labels.push({ text, at, anchor, kind, on });
          return true;
        }
      }
      return false;
    };
    // Better across a railway than missing, but only for the line picked out.
    if (!find(true) && on) find(false);
  }
  return labels;
}

function watchPhone(changed: () => void) {
  const query = matchMedia(PHONE);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
}

interface Props { picked: string | null; reading: string | null; showStations: boolean; showLines: boolean; onPick: (id: string) => void }

/** The full map of the Real Railways page. It moves in on a picked line, and names only what there is room for. */
export default function GuideMap({ picked, reading, showStations, showLines, onPick }: Props) {
  const phone = useSyncExternalStore(watchPhone, () => matchMedia(PHONE).matches, () => false);
  const size = phone ? 31 : 21, lit = picked ?? reading, { z, x, y } = frame(picked, phone ? 130 : 110);
  const at = (p: { x: number; y: number }): Point => [p.x * z + x, p.y * z + y];

  // A picked line has its two ends named. The options add the rest of it, or the main places when no line is picked.
  const seen = new Set<string>();
  const shown = [...stations].sort((a, b) => Number(b.line === lit) - Number(a.line === lit))
    .filter((s) => (picked ? s.line === picked : s.line === lit || (showStations && MAIN.includes(s.name)))).filter((s) => !seen.has(s.name) && seen.add(s.name));
  const named = shown.filter((s) => showStations ? picked || s.end || MAIN.includes(s.name) : s.end && s.line === lit)
    .sort((a, b) => Number(b.end && b.line === lit) - Number(a.end && a.line === lit) || rank(a.name) - rank(b.name));
  // Short lines go first, as they have the fewest places for a name.
  const lines = showLines ? LINES.filter((l) => !picked || l.id === picked).sort((a, b) => reach(a) - reach(b)) : [];
  const middle = (id: string) => {
    const p = stations.filter((s) => s.line === id).map(at), halves = p.slice(1).map((b, i): Point => [(p[i][0] + b[0]) / 2, (p[i][1] + b[1]) / 2]), c = halves.length / 2;
    return halves.map((h, i) => ({ h, far: Math.abs(i + 0.5 - c) })).sort((a, b) => a.far - b.far).map(({ h }) => h);
  };
  const labels = place([
    ...named.filter((s) => s.line === lit && s.end).map((s) => ({ text: s.name, spots: [at(s)], kind: "station" as const, on: true })),
    ...lines.map((l) => ({ text: l.name, spots: middle(l.id), kind: "line" as const, on: l.id === lit })),
    ...named.filter((s) => !(s.line === lit && s.end)).map((s) => ({ text: s.name, spots: [at(s)], kind: "station" as const, on: s.line === lit })),
  ], shown.map(at), LINES.flatMap((l) => l.stops.slice(1).map((s, i): [Point, Point] => [at({ x: px(l.stops[i].at[1]), y: py(l.stops[i].at[0]) }), at({ x: px(s.at[1]), y: py(s.at[0]) })])), size);

  return (
    <svg className="map" viewBox={`0 0 ${W} ${VIEW}`} role="img" aria-label="Map of the railways of Cornwall and west Devon">
      <g className="map-move" style={{ transform: `translate(${x}px, ${y}px) scale(${z})`, "--z": z } as React.CSSProperties}>
        <path className="map-land" d={land} />
        {[...LINES].sort((a, b) => Number(a.id === lit) - Number(b.id === lit)).map((line) => (
          <g key={line.id} className="map-line" data-status={line.status} data-active={lit === line.id} onClick={() => onPick(line.id)}>
            <path className="map-hit" d={route(line.stops)} />
            <path className="map-bed" d={route(line.stops)} />
            <path className="map-rail" d={route(line.stops)} />
          </g>
        ))}
      </g>
      {/* Drawn afresh for each view, once the map has moved. */}
      <g key={`${picked}`} className="map-names" fontSize={size}>
        {shown.map((s) => <g key={s.name} className="map-stop" data-on={s.line === lit} data-closed={s.closed}><circle cx={at(s)[0]} cy={at(s)[1]} r={s.line === lit ? 7 : 5} /></g>)}
        {labels.map((l) => <text key={l.kind + l.text} data-kind={l.kind} data-on={l.on} x={l.at[0]} y={l.at[1]} textAnchor={l.anchor}>{l.text}</text>)}
      </g>
    </svg>
  );
}

/** Roughly how long a line is, end to end. */
const reach = ({ stops: [a, ...rest] }: Line) => Math.hypot(px(a.at[1]) - px(rest.at(-1)!.at[1]), py(a.at[0]) - py(rest.at(-1)!.at[0]));
const rank = (name: string) => (MAIN.indexOf(name) + 1 || 99);
