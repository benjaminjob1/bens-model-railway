"use client";

import { useEffect, useRef, useState } from "react";
import SouthWestMap, { LineStrip } from "./SouthWestMap";
import { LINES } from "@/lib/lines";

/** The map starts plain. Names and lines are picked by the reader, and until then it follows the line being read. On phones it scrolls away, and a slim strip stands in for it. */
export default function LineGuide() {
  const [active, setActive] = useState<string | null>(null);
  const [mapGone, setMapGone] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [names, setNames] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const map = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sections = LINES.map((l) => document.getElementById(l.id)).filter((el): el is HTMLElement => !!el);
    let frame = 0, gone = false, reading: string | null = null;
    const read = () => {
      frame = 0;
      const mark = window.innerHeight * 0.55;
      const passed = sections.filter((el) => el.getBoundingClientRect().top < mark);
      const box = map.current?.getBoundingClientRect(), nowGone = !!box && box.bottom <= 0;
      const phone = matchMedia("(max-width: 48rem)").matches, reached = phone ? nowGone : !!box && box.top <= 1;
      const now = reached ? passed.at(-1)?.id ?? null : null;
      // Moving on to read something else hands the map back to the line being read.
      if (phone ? nowGone && !gone : now !== reading) setPicked([]);
      gone = nowGone;
      reading = now;
      setActive(now);
      setMapGone(nowGone);
    };
    const onScroll = () => { frame ||= requestAnimationFrame(read); };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => { window.removeEventListener("scroll", onScroll); cancelAnimationFrame(frame); };
  }, []);

  const show = (el: HTMLElement | null) => el?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  const go = (id: string) => show(document.getElementById(id));

  const pick = (id: string) => setPicked((all) => (all.includes(id) ? all.filter((l) => l !== id) : [...all, id]));
  const last = LINES.find((l) => l.id === picked.at(-1)), current = active ?? LINES[0].id;

  return (
    <div className="guide">
      <div className="guide-map" ref={map}>
        <SouthWestMap picked={picked.length ? picked : active ? [active] : []} names={names} onPick={pick} />
        <div className="guide-options" role="group" aria-label="Map options">
          <button type="button" aria-pressed={names} onClick={() => setNames(!names)}>Station names</button>
          <button type="button" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>Choose lines</button>
        </div>
        {choosing && (
          <div className="guide-options" role="group" aria-label="Lines">
            {LINES.map((l) => <button type="button" key={l.id} aria-pressed={picked.includes(l.id)} onClick={() => pick(l.id)}>{l.name}</button>)}
          </div>
        )}
        {last && <button type="button" className="button guide-read" onClick={() => go(last.id)}>Read about the {last.name}</button>}
      </div>
      <div className="guide-strip" data-shown={mapGone}>
        <select aria-label="Line" value={current} onChange={(e) => go(e.target.value)}>{LINES.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
        <button type="button" aria-label="Back to the full map" onClick={() => { setPicked([current]); show(map.current); }}>
          <LineStrip active={current} />
          <span>Full map</span>
        </button>
      </div>
      <div className="guide-lines">
        {LINES.map((l) => (
          <section key={l.id} id={l.id}>
            <h2>{l.name}</h2>
            <p className="guide-route">{l.route}</p>
            <dl className="facts">
              <div><dt>Today</dt><dd>{l.status === "Open" ? "Open" : l.status === "Heritage" ? "Part open as a heritage railway" : "Closed"}</dd></div>
              <div><dt>Opened</dt><dd>{l.opened}</dd></div>
              <div><dt>Length</dt><dd>{l.length}</dd></div>
            </dl>
            <p>{l.intro}</p>
            <ol className="events">{l.events.map(([year, text]) => <li key={year + text}><b>{year}</b><span>{text}</span></li>)}</ol>
            <p className="small"><a href={l.source} target="_blank" rel="noopener noreferrer">Source: Wikipedia</a></p>
          </section>
        ))}
      </div>
    </div>
  );
}
