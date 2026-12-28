"use client";

import { useEffect, useRef, useState } from "react";
import SouthWestMap, { LineStrip } from "./SouthWestMap";
import { LINES } from "@/lib/lines";

/** The map stays in view and follows whichever line is being read. On phones it scrolls away, and a slim strip stands in for it. */
export default function LineGuide() {
  const [active, setActive] = useState(LINES[0].id);
  const [mapGone, setMapGone] = useState(false);
  // On phones a line can be picked out on the full map without leaving it.
  const [picked, setPicked] = useState<string | null>(null);
  const map = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sections = LINES.map((l) => document.getElementById(l.id)).filter((el): el is HTMLElement => !!el);
    let frame = 0, gone = false;
    const read = () => {
      frame = 0;
      const mark = window.innerHeight * 0.55;
      const passed = sections.filter((el) => el.getBoundingClientRect().top < mark);
      setActive((passed.at(-1) ?? sections[0]).id);
      const nowGone = (map.current?.getBoundingClientRect().bottom ?? 1) <= 0;
      if (nowGone && !gone) setPicked(null);
      gone = nowGone;
      setMapGone(nowGone);
    };
    const onScroll = () => { frame ||= requestAnimationFrame(read); };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => { window.removeEventListener("scroll", onScroll); cancelAnimationFrame(frame); };
  }, []);

  const show = (el: HTMLElement | null) => el?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  const go = (id: string) => show(document.getElementById(id));

  const pick = (id: string) => (matchMedia("(max-width: 48rem)").matches ? setPicked(id) : go(id));
  const shown = LINES.find((l) => l.id === (picked ?? active))!;

  return (
    <div className="guide">
      <div className="guide-map" ref={map}>
        <SouthWestMap active={shown.id} onPick={pick} />
        <nav aria-label="Lines">
          {LINES.map((l) => <a key={l.id} href={`#${l.id}`} aria-current={shown.id === l.id ? "true" : undefined} onClick={(e) => { e.preventDefault(); pick(l.id); }}>{l.name}</a>)}
        </nav>
        <button type="button" className="button guide-read" onClick={() => go(shown.id)}>Read about the {shown.name}</button>
      </div>
      <div className="guide-strip" data-shown={mapGone}>
        <select aria-label="Line" value={active} onChange={(e) => go(e.target.value)}>{LINES.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
        <button type="button" aria-label="Back to the full map" onClick={() => { setPicked(active); show(map.current); }}>
          <LineStrip active={active} />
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
