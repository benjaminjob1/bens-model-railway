"use client";

import { useEffect, useRef, useState } from "react";
import type { Frame, Railway, View } from "@/lib/railway/engine";
import { PLATFORM_ROADS, SHARED, SIGNAL_X, VIADUCT, YARD, type Platform, type Pt } from "@/lib/railway/track";
import type { TrainKind } from "@/lib/railway/trains";
import { usePreference, writePreference } from "@/lib/preferences";
import { useNight, usePrefersLessMotion } from "@/lib/theme";

const SOUND_KEY = "railway-sound";
const draw = (points: Pt[]) => `M${points.filter((_, i) => i % 4 === 0 || i === points.length - 1).map(([x, z]) => `${x.toFixed(1)} ${z.toFixed(1)}`).join("L")}`;
const VIEWS: [View, string][] = [["board", "Whole layout"], ["lineside", "By the viaduct"], ["cab", "In the cab"]];
const TRAINS: [TrainKind, string][] = [["steam", "Steam"], ["diesel", "Diesel"]];

export default function RailwayStage() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const railway = useRef<Railway | null>(null);
  const marks = useRef<SVGGElement>(null);
  const speedText = useRef<HTMLOutputElement>(null);
  const engineSound = useRef<HTMLAudioElement | null>(null);
  const whistle = useRef<HTMLAudioElement | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [throttle, setThrottle] = useState(45);
  const [clear, setClear] = useState(true);
  const [wanted, setWanted] = useState<Platform>(1);
  const [live, setLive] = useState<{ platform: Platform; waiting: boolean }>({ platform: 1, waiting: false });
  const [view, setView] = useState<View>("board");
  const [train, setTrain] = useState<TrainKind>("steam");
  const night = useNight(), calm = usePrefersLessMotion();
  const sound = usePreference(SOUND_KEY) === "on";

  // Visitors who ask for less motion get a parked train until they open the controller themselves.
  const [moved, setMoved] = useState(false);
  const power = calm && !moved ? 0 : throttle;

  useEffect(() => {
    let gone = false;
    const onFrame = (f: Frame) => {
      const dots = marks.current?.children;
      f.vehicles.forEach(([x, z], i) => dots?.[i]?.setAttribute("transform", `translate(${x.toFixed(1)} ${z.toFixed(1)})`));
      const mph = `${Math.round(f.mph)} mph`;
      if (speedText.current && speedText.current.textContent !== mph) speedText.current.textContent = mph;
      if (engineSound.current) engineSound.current.volume = Math.min(0.35, f.mph / 160);
      setLive((old) => (old.platform === f.platform && old.waiting === f.waitingAtSignal ? old : { platform: f.platform, waiting: f.waitingAtSignal }));
    };
    import("@/lib/railway/engine").then(({ Railway }) => {
      if (gone || !canvas.current) return;
      railway.current = new Railway(canvas.current, onFrame);
      setStatus("ready");
    }).catch(() => { if (!gone) setStatus("failed"); });
    return () => { gone = true; railway.current?.dispose(); railway.current = null; };
  }, []);

  useEffect(() => {
    const r = railway.current;
    if (!r || status !== "ready") return;
    r.throttle = power / 100;
    r.signalClear = clear;
    r.view = view;
    r.calm = calm;
    r.setPlatform(wanted);
  }, [status, power, clear, view, calm, wanted]);
  useEffect(() => { if (status === "ready") railway.current?.setNight(night); }, [status, night]);
  useEffect(() => { if (status === "ready") railway.current?.setTrain(train); }, [status, train]);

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

  const blow = () => {
    whistle.current ??= new Audio("/sounds/whistle.mp3");
    whistle.current.volume = 0.45;
    whistle.current.currentTime = 0;
    whistle.current.play().catch(() => {});
  };
  const drive = (value: number) => { setMoved(true); setThrottle(Math.abs(value) < 6 ? 0 : value); };

  const message = live.waiting ? "Held at the viaduct signal" : wanted !== live.platform ? "Points locked until the train is clear" : power === 0 ? "Stopped" : power < 0 ? "Running in reverse" : "Line clear";

  return (
    <section className="stage" aria-label="Drive the railway">
      <div className="stage-view">
        <canvas ref={canvas} aria-label="A 3D model railway with a harbour, a viaduct, a station and a tunnel. Drag sideways to turn it." role="img" data-ready={status === "ready"} />
        {status === "failed" && <p className="stage-failed" role="status">The 3D railway needs WebGL, which this browser has turned off. The rest of the site works without it.</p>}
        <fieldset className="switch views"><legend className="sr">Camera</legend>
          {VIEWS.map(([id, label]) => <label key={id}><input type="radio" name="view" checked={view === id} onChange={() => setView(id)} /><span>{label}</span></label>)}
        </fieldset>
      </div>

      <div className="box">
        <svg className="box-diagram" viewBox="-150 -66 300 132" aria-hidden="true">
          <g className="d-line">
            <path d={draw(SHARED)} />
            <path d={draw(PLATFORM_ROADS[1])} data-set={live.platform === 1} />
            <path d={draw(PLATFORM_ROADS[2])} data-set={live.platform === 2} />
            <path d={draw(YARD)} data-set="false" />
          </g>
          <path className="d-tunnel" d="M-92 -58H-146M-92 58H-146M-92 -42H-112M-92 42H-112" />
          <path className="d-viaduct" d={`M${VIADUCT.from} 43H${VIADUCT.to}M${VIADUCT.from} 57H${VIADUCT.to}`} />
          <circle className="d-signal" cx={SIGNAL_X} cy="62" r="4.5" data-clear={clear} />
          <text x="0" y="-9">Station</text><text x="24" y="34">Viaduct</text><text x="-100" y="4">Tunnel</text>
          <g ref={marks} className="d-train">{[0, 1, 2, 3].map((i) => <circle key={i} r={i ? 5 : 7} />)}</g>
        </svg>

        <div className="box-drive">
          <div className="box-read"><output ref={speedText}>0 mph</output><span role="status">{message}</span></div>
          <input className="regulator" type="range" min={-60} max={100} step={1} value={power} style={{ "--at": `${((power + 60) / 160) * 100}%` } as React.CSSProperties}
            aria-label="Controller" aria-valuetext={power === 0 ? "Stop" : `${Math.abs(power)}% ${power < 0 ? "reverse" : "forward"}`}
            onChange={(e) => drive(Number(e.target.value))} />
          <div className="box-scale" aria-hidden="true"><span>Reverse</span><span>Stop</span><span>Forward</span></div>
        </div>

        <div className="box-levers">
          <button type="button" onClick={() => setClear(!clear)} aria-pressed={!clear}><b>Signal</b><span data-tone={clear ? "clear" : "danger"}>{clear ? "Clear" : "Danger"}</span></button>
          <button type="button" onClick={() => setWanted(wanted === 1 ? 2 : 1)}><b>Points</b><span>Platform {wanted}</span></button>
          <button type="button" onClick={() => setTrain(train === "steam" ? "diesel" : "steam")}><b>Train</b><span>{TRAINS.find(([id]) => id === train)![1]}</span></button>
          <button type="button" onClick={() => writePreference(SOUND_KEY, sound ? "off" : "on")} aria-pressed={sound}><b>Sound</b><span>{sound ? "On" : "Off"}</span></button>
          <button type="button" className="whistle" onClick={blow}>Whistle</button>
          <button type="button" className="stop" onClick={() => drive(power === 0 ? 45 : 0)}>{power === 0 ? "Start" : "Stop"}</button>
        </div>
      </div>
    </section>
  );
}
