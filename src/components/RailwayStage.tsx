"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { DAY_LENGTHS, clockText, hourFor, skyAt } from "@/lib/railway/clock";
import type { Frame, Railway } from "@/lib/railway/engine";
import { LAYOUTS, canPair, type LayoutId, type Seat, type TrainChoice, type View } from "@/lib/railway/layouts";
import { MIXES, PLACES, SECTIONS, USUAL_MIX, isMix, putIn, sectionAt, type Mix, type PlaceId } from "@/lib/railway/mix";
import type { Option, Pt, Waiting } from "@/lib/railway/network";
import type { Movement } from "@/lib/railway/traffic";
import { AIMS, SCENES, type Projecting } from "@/lib/railway/projector-plan";
import { usePreference, writePreference } from "@/lib/preferences";
import { RoomLink } from "@/lib/room/client";
import type { Controls } from "@/lib/room/protocol";
import Together from "./Together";
import { useNight, usePrefersLessMotion } from "@/lib/theme";

const MIX_KEY = "railway-mix";
const SOUND_KEY = "railway-sound";
const CHOICES: LayoutId[] = ["a", "b", "c", "d", "e", "f", "g", "harbour"];
/** Trains that can really run here together, whatever was asked for. */
function pick(layout: LayoutId, first: string, second: string | null) {
  const { trains } = LAYOUTS[layout], a = trains.find((t) => t.id === first) ?? trains[0], b = trains.find((t) => t.id === second);
  return b && canPair(layout, a, b) ? [a.id, b.id] : [a.id];
}
const draw = (points: Pt[]) => `M${points.filter((_, i) => i % 4 === 0 || i === points.length - 1).map(([x, z]) => `${x.toFixed(1)} ${z.toFixed(1)}`).join("L")}`;
const WAITING = { gates: "Waiting for the crossing gates", signal: "Held at the signal", train: "Waiting for the other train", end: "At the buffers, turning back" };

interface Lighting { light: number; lamps: boolean; /** Lets the clock run the light and lamps, a day in this many minutes. */ cycle: boolean; dayLength: number }
interface Look { realistic: boolean; interior: boolean; seat: Seat; /** Nothing over the picture but a button to bring the controls back. */ bare: boolean; /** All the controls rather than the main ones. */ more: boolean; /** Cameras, seats, zoom and the rest, over the picture. */ tools: boolean; /** How cars and people move: by magnets under the road or by themselves. */ road: number; movement: Movement; people: boolean; magnets: boolean; projector: Projecting }
const SEATS: [Seat, string][] = [["driver", "Driver"], ["second", "Second seat"], ["passenger", "Passenger"], ["outside", "Outside"]];

export default function RailwayStage() {
  const [layout, setLayout] = useState<LayoutId>("c");
  const [look, setLook] = useState<Look>({ realistic: false, interior: true, seat: "driver", bare: false, more: false, tools: false, road: 45, movement: "magnet", people: false, magnets: false, projector: { on: false, scene: "coast", aim: "end", mapped: true, beam: false } });
  const night = useNight();
  // Day and Night for the whole site set the light, until someone changes it here.
  const [chosen, setChosen] = useState<Lighting & { night: boolean }>();
  const lighting = chosen?.night === night ? chosen : { light: night ? 0 : 100, lamps: night, cycle: false, dayLength: chosen?.dayLength ?? DAY_LENGTHS.usual };
  // The time the cycle has reached, which carries on when the layout changes.
  const hour = useRef(11);
  // The scenery sections are kept for next time. In a room they follow the others, without changing what is kept.
  const kept = usePreference(MIX_KEY), [shared, setShared] = useState<Mix>(), mix = shared ?? (isMix(kept) ? kept : USUAL_MIX);
  // People who share this railway through a room share its controls. How each of them looks at it stays their own.
  const [room] = useState(() => new RoomLink());
  const [meeting, setMeeting] = useState(false);
  const { road, movement, people, magnets, projector: { on: projector, scene, aim, mapped, beam } } = look, { light, lamps, cycle, dayLength } = lighting;
  useEffect(() => { room.offer({ layout, mix, light, lamps, cycle, dayLength, road, movement, people, magnets, projector, scene, aim, mapped, beam }); });
  useEffect(() => room.listen((given) => {
    if ("mix" in given) setShared(given.mix as Mix);
    if ("layout" in given) setLayout(given.layout as LayoutId);
    const sky = only(given, "light", "lamps", "cycle", "dayLength");
    if (Object.keys(sky).length) setChosen((old) => {
      const now = old?.night === night ? old : { light: night ? 0 : 100, lamps: night, cycle: false, dayLength: DAY_LENGTHS.usual };
      if (sky.cycle && !now.cycle) hour.current = hourFor(now.light / 100);
      return { ...now, ...sky, night };
    });
    setLook((old) => ({ ...old, ...only(given, "road", "movement", "people", "magnets"), projector: { ...old.projector, ...only(given, "scene", "aim", "mapped", "beam"), ...("projector" in given ? { on: given.projector as boolean } : {}) } }));
  }), [room, night]);
  // Fills the window by itself, because iPhones only let videos go full screen. Elsewhere the browser's own bars go too.
  const [full, setFull] = useState(false);
  const fill = (on: boolean) => {
    setFull(on);
    if (on) document.documentElement.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  };
  useEffect(() => {
    if (!full) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") fill(false); };
    const changed = () => { if (!document.fullscreenElement) setFull(false); };
    document.documentElement.classList.add("filled");
    window.addEventListener("keydown", key);
    document.addEventListener("fullscreenchange", changed);
    return () => { document.documentElement.classList.remove("filled"); window.removeEventListener("keydown", key); document.removeEventListener("fullscreenchange", changed); };
  }, [full]);

  return (
    <>
      <div className="hero-text wrap">
        <h1>{LAYOUTS[layout].title}</h1>
        <p>A 00 gauge layout inspired by Cornwall and Devon. Take the controls here while the real one gets built.</p>
      </div>
      <fieldset className="switch plans"><legend className="sr">Layout</legend>
        {CHOICES.map((id) => <label key={id}><input type="radio" name="layout" checked={layout === id} onChange={() => setLayout(id)} /><span>{LAYOUTS[id].name}</span></label>)}
      </fieldset>
      {/* A new layout starts from a fresh stage, with everything back at its beginning. */}
      <Stage key={layout} layout={layout} lighting={lighting} onLight={(change) => setChosen({ ...lighting, ...change, night })} look={look} onLook={(change) => setLook({ ...look, ...change })}
        mix={mix} onMix={(next) => { setShared(next); writePreference(MIX_KEY, next); }} hour={hour} full={full} onFull={fill} onLayout={setLayout} room={room} onMeet={() => setMeeting(true)} />
      <Together room={room} open={meeting} onOpen={setMeeting} />
    </>
  );
}

/** The controls with these names, out of a change. */
const only = (given: Controls, ...names: string[]) => Object.fromEntries(names.filter((n) => n in given).map((n) => [n, given[n]]));

function Stage({ layout, mix, onMix, lighting: { light: setLight, lamps: setLamps, cycle, dayLength }, hour, onLight, look: { realistic, interior, seat, bare, more, tools, road, movement, people, magnets, projector }, onLook, full, onFull, onLayout, room, onMeet }: {
  layout: LayoutId; mix: Mix; onMix: (mix: Mix) => void; hour: React.RefObject<number>; lighting: Lighting; onLight: (change: Partial<Lighting>) => void; look: Look; onLook: (change: Partial<Look>) => void;
  full: boolean; onFull: (on: boolean) => void; onLayout: (id: LayoutId) => void; room: RoomLink; onMeet: () => void;
}) {
  const { plan, trains, views, describe, about, diagram } = LAYOUTS[layout];
  const { phase, you, people: others } = useSyncExternalStore(room.watch, room.look, room.before), together = phase === "in" || phase === "back";
  const canvas = useRef<HTMLCanvasElement>(null);
  const railway = useRef<Railway | null>(null);
  const marks = useRef<SVGGElement>(null);
  const speedText = useRef<HTMLOutputElement>(null);
  const engineSound = useRef<HTMLAudioElement | null>(null);
  const whistle = useRef<HTMLAudioElement | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  // In a room, start from what the others have.
  const [running, setRunning] = useState(() => pick(layout, room.value("train0", trains[0].id), room.value<string | null>("train1", null)));
  const [throttles, setThrottles] = useState(() => [room.value<number>("power0", 45), room.value<number>("power1", 45)]);
  const [driving, setDriving] = useState(0);
  const [clear, setClear] = useState(() => room.value<boolean>("signal", true));
  const [levers, setLevers] = useState<Record<string, Option>>(() => Object.fromEntries(plan.levers.map((l) => [l.id, room.value<number>(`lever.${l.id}`, 0) as Option])));
  const [live, setLive] = useState<{ points: Record<string, Option>; waiting: Waiting[]; coaches: boolean[]; /** Time of day to five minutes, in hours. */ hour: number | null; zoom: number; above: boolean }>({ points: levers, waiting: [], coaches: [true], hour: null, zoom: 1, above: false });
  const [view, setView] = useState<View>("board");
  const calm = usePrefersLessMotion();
  const sound = usePreference(SOUND_KEY) === "on";
  const current = useRef(0);

  // Visitors who ask for less motion get parked trains until they open the controller themselves.
  const [moved, setMoved] = useState(false);
  const [roadMoved, setRoadMoved] = useState(false);
  const traffic = calm && !roadMoved && !together ? 0 : road, streets = layout !== "harbour";
  const parked = calm && !moved && !together, power = parked ? 0 : throttles[driving];

  useEffect(() => {
    let gone = false, told = 0;
    const onFrame = (f: Frame) => {
      f.trains.forEach(({ vehicles }, n) => {
        const dots = marks.current?.children[n]?.children;
        for (let i = 0; i < (dots?.length ?? 0); i++) {
          // Shorter trains leave spare dots, which wait out of sight.
          const [x, z] = vehicles[i] ?? [999, 999];
          dots![i].setAttribute("transform", `translate(${x.toFixed(1)} ${z.toFixed(1)})`);
        }
      });
      const mph = `${Math.round(f.trains[current.current]?.mph ?? 0)} mph`;
      if (speedText.current && speedText.current.textContent !== mph) speedText.current.textContent = mph;
      if (engineSound.current) engineSound.current.volume = Math.min(0.35, Math.max(...f.trains.map((t) => t.mph)) / 160);
      const waiting = f.trains.map((t) => t.waiting), coaches = f.trains.map((t) => t.coaches);
      if (f.hour !== null) hour.current = f.hour;
      // The panel follows the clock three times a second.
      const due = f.hour === null || performance.now() - told > 330;
      if (due) told = performance.now();
      setLive((old) => { const time = due ? f.hour : old.hour; return JSON.stringify([old.points, old.waiting, old.coaches, old.hour, old.zoom, old.above]) === JSON.stringify([f.points, waiting, coaches, time, f.zoom, f.above]) ? old : { points: { ...f.points }, waiting, coaches, hour: time, zoom: f.zoom, above: f.above }; });
    };
    import("@/lib/railway/engine").then(({ Railway }) => {
      if (gone || !canvas.current) return;
      railway.current = new Railway(layout, [LAYOUTS[layout].trains[0].id], canvas.current, onFrame);
      setStatus("ready");
    }).catch(() => { if (!gone) setStatus("failed"); });
    return () => { gone = true; railway.current?.dispose(); railway.current = null; };
  }, [layout, hour]);

  useEffect(() => {
    const r = railway.current;
    if (!r || status !== "ready") return;
    current.current = driving;
    r.setTrains(running);
    running.forEach((_, i) => r.setThrottle(i, parked ? 0 : throttles[i] / 100));
    r.driving = driving;
    r.setSignal(clear);
    for (const id in levers) r.setLever(id, levers[id]);
    r.setView(view);
    r.calm = calm;
    r.interior = interior;
    r.setSeat(seat);
  }, [status, running, throttles, parked, driving, clear, levers, view, calm, interior, seat]);
  useEffect(() => {
    const r = railway.current;
    if (!r || status !== "ready") return;
    r.setTraffic(traffic / 100, movement);
    Object.assign(r.shown, { people, magnets });
  }, [status, traffic, movement, people, magnets]);
  useEffect(() => {
    const r = railway.current;
    if (!r || status !== "ready") return;
    r.hour = hour.current;
    r.setCycle(cycle ? dayLength : null);
    if (!cycle) r.setLight(setLight / 100, setLamps);
  }, [status, setLight, setLamps, cycle, dayLength, hour]);
  useEffect(() => { if (status === "ready") railway.current?.setProjector(projector); }, [status, projector]);
  const project = (change: Partial<Projecting>) => onLook({ projector: { ...projector, ...change } });
  // The room shares what each control is set to, and the engine where everything has got to.
  useEffect(() => { room.offer({ train0: running[0], train1: running[1] ?? null, power0: throttles[0], power1: throttles[1], signal: clear, ...Object.fromEntries(plan.levers.map(({ id }) => [`lever.${id}`, levers[id]])) }); });
  useEffect(() => { room.hold(driving); }, [room, driving]);
  useEffect(() => {
    if (status !== "ready") return;
    room.attach(railway.current);
    return () => room.attach(null);
  }, [room, status]);
  useEffect(() => room.listen((given) => {
    // A new layout brings a new stage, which starts from what the room has.
    if ("layout" in given && given.layout !== layout) return;
    if ("train0" in given || "train1" in given) {
      setRunning((old) => pick(layout, (given.train0 ?? old[0]) as string, ("train1" in given ? given.train1 : old[1] ?? null) as string | null));
      if (given.train1 === null) setDriving(0);
    }
    if ("power0" in given || "power1" in given) setThrottles((old) => [Number(given.power0 ?? old[0]), Number(given.power1 ?? old[1])]);
    if ("signal" in given) setClear(given.signal as boolean);
    setLevers((old) => ({ ...old, ...Object.fromEntries(Object.keys(old).filter((id) => `lever.${id}` in given).map((id) => [id, given[`lever.${id}`] as Option])) }));
  }), [room, layout]);
  // The sections of the layout made for swapping. Their outlines show while they are being chosen.
  const mixable = layout === "g", [mixing, setMixing] = useState(false), [place, setPlace] = useState<PlaceId | null>(null);
  useEffect(() => { if (status === "ready") railway.current?.mark(mixing, place); }, [status, mixing, place]);
  // Building the detailed railway takes a moment, so say so before it starts.
  const [building, setBuilding] = useState(false);
  useEffect(() => {
    if (status !== "ready") return;
    let gone = false;
    const t = setTimeout(async () => {
      setBuilding(realistic);
      await new Promise((done) => setTimeout(done, 40));
      if (gone) return;
      railway.current?.setMix(mix);
      await railway.current?.setRealistic(realistic).catch(() => {});
      if (!gone) setBuilding(false);
    });
    return () => { gone = true; clearTimeout(t); };
  }, [status, realistic, mix]);

  // At the end of the line a train rests, then comes back the way it went.
  const ended = live.waiting.map((w) => w === "end").join();
  useEffect(() => {
    if (!ended.includes("true")) return;
    // In a room, one person's page does this for everybody.
    const t = setTimeout(() => { if (room.leads) setThrottles((old) => old.map((v, i) => (ended.split(",")[i] === "true" ? Math.max(-60, -v) : v))); }, 2500);
    return () => clearTimeout(t);
  }, [ended, room]);

  useEffect(() => {
    if (!sound || status !== "ready") return;
    const a = new Audio("/sounds/train-move.mp3");
    a.loop = true;
    a.volume = 0;
    engineSound.current = a;
    // A saved preference may be blocked until the first tap, so try again then.
    const play = () => { a.play().catch(() => {}); };
    play();
    window.addEventListener("pointerdown", play, { once: true });
    return () => { window.removeEventListener("pointerdown", play); a.pause(); engineSound.current = null; };
  }, [sound, status]);

  const blow = () => { sing(); room.whistle(); };
  useEffect(() => room.onWhistle(sing), [room]);
  function sing() {
    whistle.current ??= new Audio("/sounds/whistle.mp3");
    whistle.current.volume = 0.45;
    whistle.current.currentTime = 0;
    whistle.current.play().catch(() => {});
  }
  const drive = (value: number) => { setMoved(true); setThrottles((old) => old.map((v, i) => (i === driving ? (Math.abs(value) < 6 ? 0 : value) : v))); };

  const choice = (id: string) => trains.find((t) => t.id === id)!;
  const swap = (which: number, id: string) => setRunning((old) => old.map((v, i) => (i === which ? id : v)));
  const setCount = (two: boolean) => {
    setDriving(0);
    if (!two) return setRunning([running[0]]);
    // Keep the first train if anything can run with it.
    const partner = (t: TrainChoice) => trains.find((o) => canPair(layout, t, o)), first = [choice(running[0]), ...trains].find(partner)!;
    setRunning([first.id, partner(first)!.id]);
  };

  // What the clock makes of the light, or what was chosen by hand. Taking hold of either stops the clock.
  const time = cycle ? live.hour : null, sky = time === null ? null : skyAt(time), light = sky ? Math.round(sky.light * 100) : setLight, lamps = sky ? sky.lamps : setLamps;
  const startDay = () => { if (cycle) return onLight({ cycle: false, light, lamps }); hour.current = hourFor(setLight / 100); onLight({ cycle: true }); };
  const coaches = live.coaches[driving] ?? false, riding = seat === "passenger" && !coaches ? "driver" : seat;
  const waiting = live.waiting[driving], locked = plan.levers.some(({ id }) => levers[id] !== live.points[id]);
  const message = waiting ? WAITING[waiting] : locked ? "Points locked until the train is clear" : power === 0 ? "Stopped" : power < 0 ? "Running in reverse" : "Line clear";
  const sections = Object.entries(plan.sections).map(([id, { points, when }]) => ({ id, path: draw(points), set: !when || live.points[when[0]] === when[1] })).sort((a, b) => Number(a.set) - Number(b.set));

  return (
    <section className="stage" aria-label="Drive the railway" data-full={full} data-bare={bare} data-tools={tools}>
      <div className="stage-view">
        <canvas ref={canvas} aria-label={describe} role="img" data-ready={status === "ready"} data-close={view === "board" && live.zoom > 1} style={{ "--dark": 1 - light / 100 } as React.CSSProperties} />
        {status === "failed" && <p className="stage-failed" role="status">The 3D railway needs WebGL, which this browser has turned off. The rest of the site works without it.</p>}
        <div className="looks">
          <button type="button" aria-expanded={tools} aria-label={tools ? "Fewer view options" : "View options"} onClick={() => onLook({ tools: !tools })}>{tools ? "Less" : "View"}</button>
          <button type="button" aria-pressed={full} onClick={() => onFull(!full)}>{full ? "Close" : "Full screen"}</button>
          {mixable && <button type="button" aria-expanded={mixing} onClick={() => setMixing(!mixing)}>{mixing ? "Done" : "Swap scenery"}</button>}
          {tools && <button type="button" aria-pressed={realistic} onClick={() => onLook({ realistic: !realistic })}>Realistic</button>}
          {(tools || full || bare) && <button type="button" className="bare" aria-label={bare ? "Show controls" : "Hide controls"} onClick={() => onLook({ bare: !bare })}>{bare ? "Show" : "Hide"}</button>}
          {together && <button type="button" className="here" aria-label={`${others.length} driving together. Open the room`} onClick={onMeet}>{phase === "back" ? "Reconnecting" : `${others.length} here`}</button>}
        </div>
        {tools && <div className="zoom" role="group" aria-label="Zoom and tilt">
          {view === "board" && <button type="button" aria-pressed={live.above} onClick={() => railway.current?.lookFromAbove(!live.above)}>Top view</button>}
          {view === "cab" && riding !== "outside" && <button type="button" aria-pressed={interior} onClick={() => onLook({ interior: !interior })}>Interior</button>}
          <button type="button" aria-label="Zoom in" onClick={() => railway.current?.zoomBy(1.6)}>+</button>
          <button type="button" aria-label="Zoom out" disabled={live.zoom <= 1} onClick={() => railway.current?.zoomBy(1 / 1.6)}>−</button>
          {live.zoom > 1 && <button type="button" onClick={() => railway.current?.resetZoom()}>Reset</button>}
        </div>}
        {building && <p className="stage-busy" role="status">Adding the detail…</p>}
        {tools && view === "cab" && (
          <fieldset className="switch seats"><legend className="sr">Seat</legend>
            {SEATS.filter(([id]) => id !== "passenger" || coaches).map(([id, label]) => <label key={id}><input type="radio" name="seat" checked={riding === id} onChange={() => onLook({ seat: id })} /><span>{label}</span></label>)}
          </fieldset>
        )}
        {tools && <fieldset className="switch views"><legend className="sr">Camera</legend>
          {views.map(([id, label]) => <label key={id}><input type="radio" name="view" checked={view === id} onChange={() => setView(id)} /><span>{label}</span></label>)}
        </fieldset>}
      </div>

      <div className="box" data-more={more} data-held={Boolean(waiting || locked)}>
        {mixing && <div className="mixer" role="group" aria-label="Swap scenery">
          <div className="mixer-sets">{MIXES.map(([name, set]) => <button key={name} type="button" aria-pressed={mix === set} onClick={() => onMix(set)}>{name}</button>)}</div>
          {PLACES.map(({ id, name, kind }) => <label key={id} className="box-pick" onPointerEnter={() => setPlace(id)}><span>{name}</span><select aria-label={name} value={sectionAt(mix, id)} onFocus={() => setPlace(id)} onChange={(e) => { setPlace(id); onMix(putIn(mix, id, e.target.value)); }}>
            {SECTIONS.filter((s) => s.kind === kind).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>)}
        </div>}
        <svg className="box-diagram" viewBox={diagram.box} data-layout={layout} aria-hidden="true">
          {diagram.extra.map(([name, path]) => <path key={name} className={`d-${name}`} d={path} />)}
          <g className="d-line">
            {plan.sidings.map((s, i) => <path key={i} d={draw(s)} data-set="false" />)}
            {sections.map(({ id, path, set }) => <path key={id} d={path} data-set={set} />)}
          </g>
          {diagram.signals.map(([x, y]) => <circle key={x} className="d-signal" cx={x} cy={y} r="4.5" data-clear={clear} />)}
          {diagram.labels.map(([text, x, y]) => <text key={text} x={x} y={y}>{text}</text>)}
          <g ref={marks}>{running.map((_, n) => <g key={n} className="d-train" data-driving={n === driving}>{Array.from({ length: 12 }, (_, i) => <circle key={i} cx="999" r={(i ? 4.5 : 7) * diagram.scale} />)}</g>)}</g>
        </svg>

        <div className="box-drive">
          {full && <select className="box-layout" aria-label="Layout" value={layout} onChange={(e) => onLayout(e.target.value as LayoutId)}>{CHOICES.map((id) => <option key={id} value={id}>{LAYOUTS[id].name}</option>)}</select>}
          <fieldset className="switch count"><legend className="sr">How many trains</legend>
            {["One train", "Two trains"].map((label, i) => <label key={label}><input type="radio" name="count" checked={running.length === i + 1} onChange={() => setCount(i === 1)} /><span>{label}</span></label>)}
          </fieldset>
          {running.map((id, n) => (
            <div key={n} className="box-train">
              {running.length > 1 && <label><input type="radio" name="driving" checked={driving === n} onChange={() => setDriving(n)} aria-label={`Drive train ${n + 1}`} /><span>{driving === n ? "Driving" : "Drive"}</span></label>}
              <select aria-label={running.length > 1 ? `Train ${n + 1}` : "Train"} value={id} onChange={(e) => swap(n, e.target.value)}>
                {trains.map((t) => <option key={t.id} value={t.id} disabled={running.length > 1 && !canPair(layout, t, choice(running[1 - n]))}>{t.name}</option>)}
              </select>
            </div>
          ))}
          <div className="box-read"><output ref={speedText}>0 mph</output><span role="status">{message}</span></div>
          <input className="regulator" type="range" min={-60} max={100} step={1} value={power} style={{ "--at": `${((power + 60) / 160) * 100}%` } as React.CSSProperties}
            aria-label="Controller" aria-valuetext={power === 0 ? "Stop" : `${Math.abs(power)}% ${power < 0 ? "reverse" : "forward"}`}
            onChange={(e) => drive(Number(e.target.value))} />
          <div className="box-scale" aria-hidden="true"><span>Reverse</span><span>Stop</span><span>Forward</span></div>
        </div>

        <div className="box-levers" data-many={plan.levers.length > 1}>
          <label className="box-light"><span>Light</span><input type="range" min={0} max={100} step={1} value={light} aria-valuetext={light < 20 ? "Night" : light < 75 ? "Sunset" : "Day"} onChange={(e) => onLight({ light: Number(e.target.value), lamps, cycle: false })} /></label>
          {cycle && <label className="box-light"><span>Day length</span><input type="range" min={DAY_LENGTHS.shortest} max={DAY_LENGTHS.longest} step={0.5} value={dayLength} aria-valuetext={`${dayLength} minutes`} onChange={(e) => onLight({ dayLength: Number(e.target.value) })} /><span className="box-time">{dayLength} min</span></label>}
          <button type="button" onClick={startDay} aria-pressed={cycle}><b>Day cycle</b><span>{time === null ? "Off" : clockText(time)}</span></button>
          <button type="button" onClick={() => setClear(!clear)} aria-pressed={!clear}><b>{plan.signals.length > 1 ? "Signals" : "Signal"}</b><span data-tone={clear ? "clear" : "danger"}>{clear ? "Clear" : "Danger"}</span></button>
          <button type="button" onClick={() => writePreference(SOUND_KEY, sound ? "off" : "on")} aria-pressed={sound}><b>Sound</b><span>{sound ? "On" : "Off"}</span></button>
          <button type="button" onClick={() => onLight({ light, lamps: !lamps, cycle: false })} aria-pressed={lamps}><b>Lamps</b><span>{lamps ? "On" : "Off"}</span></button>
          {(streets || people) && <label className="box-light"><span>{streets ? "Road speed" : "Walking speed"}</span><input type="range" min={0} max={100} step={1} value={traffic} aria-valuetext={traffic ? `${traffic}%` : "Stopped"} onChange={(e) => { setRoadMoved(true); onLook({ road: Number(e.target.value) }); }} /></label>}
          <button type="button" onClick={() => onLook({ movement: movement === "magnet" ? "life" : "magnet" })}><b>Movement</b><span>{movement === "magnet" ? "Magnets" : "Real life"}</span></button>
          <button type="button" onClick={() => onLook({ people: !people })} aria-pressed={people}><b>People</b><span>{people ? "Moving" : streets ? "Off" : "Still"}</span></button>
          <button type="button" disabled={movement !== "magnet"} onClick={() => onLook({ magnets: !magnets })} aria-pressed={magnets && movement === "magnet"}><b>Magnet track</b><span>{magnets && movement === "magnet" ? "Shown" : "Hidden"}</span></button>
          {streets && <button type="button" onClick={() => project({ on: !projector.on })} aria-pressed={projector.on}><b>Projector</b><span>{projector.on ? "On" : "Off"}</span></button>}
          {streets && projector.on && <>
            <button type="button" onClick={() => project({ mapped: !projector.mapped })} aria-pressed={projector.mapped}><b>Mapping</b><span>{projector.mapped ? "Corrected" : "Uncorrected"}</span></button>
            <button type="button" onClick={() => project({ beam: !projector.beam })} aria-pressed={projector.beam}><b>Beam</b><span>{projector.beam ? "Shown" : "Hidden"}</span></button>
            <label className="box-pick"><span>Picture</span><select value={projector.scene} onChange={(e) => project({ scene: e.target.value as Projecting["scene"] })}>{SCENES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
            <label className="box-pick"><span>Aimed at</span><select value={projector.aim} onChange={(e) => project({ aim: e.target.value as Projecting["aim"] })}>{AIMS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
            {light > 60 && <p className="box-hint">The picture shows best with the light turned down.</p>}
          </>}
          {plan.levers.map(({ id, name, options }) => <button key={id} type="button" className="points" onClick={() => setLevers({ ...levers, [id]: levers[id] ? 0 : 1 })}><b>{name}</b><span>{options[levers[id]]}</span></button>)}
          <button type="button" onClick={onMeet} aria-haspopup="dialog"><b>Drive together</b><span>{together ? `Driver ${you}` : "Off"}</span></button>
          <button type="button" className="more" aria-expanded={more} onClick={() => onLook({ more: !more })}>{more ? "Fewer" : "All controls"}</button>
          <button type="button" className="whistle" onClick={blow}>Whistle</button>
          <button type="button" className="stop" onClick={() => drive(power === 0 ? 45 : 0)}>{power === 0 ? "Start" : "Stop"}</button>
        </div>
      </div>

      <p className="stage-note">{about}</p>
    </section>
  );
}
