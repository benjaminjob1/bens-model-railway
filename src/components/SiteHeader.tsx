"use client";

import Link from "next/link";
import { useEffect } from "react";
import { usePreference, writePreference } from "@/lib/preferences";
import { THEME_KEY, useNight } from "@/lib/theme";

const LINKS = [["/#plan", "The plan"], ["/#journal", "Journal"], ["/#workbench", "Workbench"], ["/real-railways", "Real railways"]];

export default function SiteHeader() {
  const night = useNight();
  const chosen = usePreference(THEME_KEY);
  useEffect(() => { document.documentElement.dataset.theme = night ? "night" : "day"; }, [night, chosen]);
  return (
    <header className="site-header">
      <Link href="/" className="site-name">Ben&apos;s Model Railway</Link>
      <nav aria-label="Main">{LINKS.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}</nav>
      <button type="button" className="theme" aria-pressed={night} onClick={() => writePreference(THEME_KEY, night ? "day" : "night")}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          {night ? <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z" fill="currentColor" />
            : <><circle cx="12" cy="12" r="4.6" fill="currentColor" /><path d="M12 1.8v3M12 19.2v3M1.8 12h3M19.2 12h3M4.8 4.8l2.1 2.1M17.1 17.1l2.1 2.1M4.8 19.2l2.1-2.1M17.1 6.9l2.1-2.1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></>}
        </svg>
        <span>Night</span>
      </button>
    </header>
  );
}
