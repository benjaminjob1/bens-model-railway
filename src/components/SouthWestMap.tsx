import { COAST } from "@/lib/coast";
import { LINES, type Stop } from "@/lib/lines";

const LAT = 50.3, W = 1000, WEST = -5.78, EAST = -3.9, NORTH = 50.62, SOUTH = 49.93;
const k = W / (EAST - WEST), kLat = k / Math.cos((LAT * Math.PI) / 180);
const H = Math.round((NORTH - SOUTH) * kLat);
const px = (lon: number) => Math.round((lon - WEST) * k * 10) / 10;
const py = (lat: number) => Math.round((NORTH - lat) * kLat * 10) / 10;

const land = `M${COAST.split(" ").map((p) => { const [lon, lat] = p.split(",").map(Number); return `${px(lon)} ${py(lat)}`; }).join("L")}Z`;
const route = (stops: Stop[]) => `M${stops.map((s) => `${px(s.at[1])} ${py(s.at[0])}`).join("L")}`;
const offset = { n: [0, -14, "middle"], s: [4, 28, "start"], e: [13, 7, "start"], w: [-13, 7, "end"], bay: [2, 44, "start"] } as const;

/** Cornwall and west Devon, with stations in their real positions. Lines run straight between them. */
export default function SouthWestMap({ active, onPick }: { active?: string; onPick?: (id: string) => void }) {
  const seen = new Set<string>();
  const stops = LINES.flatMap((line) => line.stops.map((s) => ({ ...s, line: line.id }))).sort((a, b) => Number(b.line === active) - Number(a.line === active))
    .filter((s) => !seen.has(s.name) && seen.add(s.name));
  const ordered = [...LINES].sort((a, b) => Number(a.id === active) - Number(b.id === active));
  return (
    <svg className="map" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Map of the railways of Cornwall and west Devon">
      {/* On phones the land fades out to the north, clear of the words above the map. */}
      <linearGradient id="north" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="-20" y2="90"><stop offset="0" stopOpacity="0" /><stop offset="1" /></linearGradient>
      <path className="map-land" d={land} />
      {ordered.map((line) => (
        <g key={line.id} className="map-line" data-status={line.status} data-active={active === line.id} onClick={onPick && (() => onPick(line.id))}>
          <path className="map-hit" d={route(line.stops)} />
          <path className="map-bed" d={route(line.stops)} />
          <path className="map-rail" d={route(line.stops)} />
        </g>
      ))}
      {stops.map((s) => {
        const on = s.line === active, side = s.label ?? "e";
        return (
          <g key={s.name} className="map-stop" data-side={side} data-on={on} data-closed={s.closed} transform={`translate(${px(s.at[1])} ${py(s.at[0])})`}>
            <circle r={on ? 7 : 5} />
            {s.label && <text x={offset[side][0]} y={offset[side][1]} textAnchor={offset[side][2]}>{s.name}</text>}
          </g>
        );
      })}
    </svg>
  );
}
