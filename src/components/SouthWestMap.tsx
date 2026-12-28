import { COAST } from "@/lib/coast";
import { LINES, type Stop } from "@/lib/lines";

const LAT = 50.3, W = 1000, WEST = -5.78, EAST = -3.9, NORTH = 50.62, SOUTH = 49.93;
const k = W / (EAST - WEST), kLat = k / Math.cos((LAT * Math.PI) / 180);
const H = Math.round((NORTH - SOUTH) * kLat);
const px = (lon: number) => Math.round((lon - WEST) * k * 10) / 10;
const py = (lat: number) => Math.round((NORTH - lat) * kLat * 10) / 10;

const land = `M${COAST.split(" ").map((p) => { const [lon, lat] = p.split(",").map(Number); return `${px(lon)} ${py(lat)}`; }).join("L")}Z`;
const route = (stops: Stop[]) => `M${stops.map((s) => `${px(s.at[1])} ${py(s.at[0])}`).join("L")}`;
const offset = { n: [0, -14, "middle"], s: [4, 28, "start"], e: [13, 7, "start"], w: [-13, 7, "end"], bay: [2, 44, "start"], nw: [16, -14, "end"] } as const;

// The line sits in the left part, clear of the button on the right.
const STRIP = { width: 220, line: 148, height: 80, margin: 14 };

/** A small map without names, moved in on one line. */
export function LineStrip({ active }: { active: string }) {
  const points = LINES.find((l) => l.id === active)!.stops.map((s) => [px(s.at[1]), py(s.at[0])]);
  const [xs, ys] = [0, 1].map((i) => points.map((p) => p[i])), [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = Math.min((STRIP.line - STRIP.margin * 2) / (x1 - x0), (STRIP.height - STRIP.margin * 2) / (y1 - y0), 0.7);
  const move = `translate(${STRIP.line / 2 - ((x0 + x1) / 2) * scale}px, ${STRIP.height / 2 - ((y0 + y1) / 2) * scale}px) scale(${scale})`;
  return (
    <svg className="strip" viewBox={`0 0 ${STRIP.width} ${STRIP.height}`} aria-hidden="true">
      <g style={{ transform: move }}>
        <path className="map-land" d={land} />
        {[...LINES].sort((a, b) => Number(a.id === active) - Number(b.id === active)).map((line) => (
          <g key={line.id} className="map-line" data-status={line.status} data-active={active === line.id}><path className="map-rail" d={route(line.stops)} /></g>
        ))}
        {points.map(([x, y]) => <circle key={`${x} ${y}`} cx={x} cy={y} r={2.6 / scale} />)}
      </g>
    </svg>
  );
}

/** Cornwall and west Devon, with stations in their real positions. Lines run straight between them. Without `names`, only the picked lines show their stations. */
export default function SouthWestMap({ picked = [], names = true, onPick }: { picked?: string[]; names?: boolean; onPick?: (id: string) => void }) {
  const seen = new Set<string>();
  const stops = LINES.flatMap((line) => line.stops.map((s) => ({ ...s, line: line.id }))).sort((a, b) => Number(picked.includes(b.line)) - Number(picked.includes(a.line)))
    .filter((s) => !seen.has(s.name) && seen.add(s.name)).filter((s) => names || picked.includes(s.line));
  const ordered = [...LINES].sort((a, b) => Number(picked.includes(a.id)) - Number(picked.includes(b.id)));
  return (
    <svg className="map" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Map of the railways of Cornwall and west Devon">
      {/* On phones the land fades out to the north, clear of the words above the map. */}
      <linearGradient id="north" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="-20" y2="90"><stop offset="0" stopOpacity="0" /><stop offset="1" /></linearGradient>
      <path className="map-land" d={land} />
      {ordered.map((line) => (
        <g key={line.id} className="map-line" data-status={line.status} data-active={picked.includes(line.id)} onClick={onPick && (() => onPick(line.id))}>
          <path className="map-hit" d={route(line.stops)} />
          <path className="map-bed" d={route(line.stops)} />
          <path className="map-rail" d={route(line.stops)} />
        </g>
      ))}
      {stops.map((s) => {
        const on = picked.includes(s.line), side = s.label ?? "e";
        return (
          <g key={s.name} className="map-stop" data-side={side} data-on={on} data-closed={s.closed} transform={`translate(${px(s.at[1])} ${py(s.at[0])})`}>
            <circle r={on ? 7 : 5} />
            {names && s.label && <text x={offset[side][0]} y={offset[side][1]} textAnchor={offset[side][2]}>{s.name}</text>}
          </g>
        );
      })}
    </svg>
  );
}
