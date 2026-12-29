"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { RoomLink } from "@/lib/room/client";
import { readCode } from "@/lib/room/protocol";

const TRAIN = ["the first train", "the second train"];

/** Start a room, or join one, to share the railway with someone else. */
export default function Together({ room, open, onOpen }: { room: RoomLink; open: boolean; onOpen: (open: boolean) => void }) {
  const { phase, code, you, people, trouble } = useSyncExternalStore(room.watch, room.look, room.before);
  const panel = useRef<HTMLDialogElement>(null);
  const [typed, setTyped] = useState("");
  const [copied, setCopied] = useState("");
  const inside = phase === "in" || phase === "back";

  useEffect(() => {
    const d = panel.current;
    if (open && !d?.open) d?.showModal(); else if (!open && d?.open) d.close();
  }, [open]);

  // An invite link joins straight away. The address keeps the code while you are in, so that a reload brings you back.
  useEffect(() => {
    const invited = new URLSearchParams(location.search).get("room");
    if (invited === null) return;
    onOpen(true);
    room.join(invited);
  }, [room, onOpen]);
  const was = useRef(phase);
  useEffect(() => {
    if (phase === was.current) return;
    was.current = phase;
    const url = new URL(location.href);
    if (phase === "in") url.searchParams.set("room", code); else if (phase === "out") url.searchParams.delete("room"); else return;
    history.replaceState(history.state, "", url);
  }, [phase, code]);
  useEffect(() => () => room.leave(), [room]);

  const link = () => `${location.origin}/?room=${code}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(link()); setCopied("Link copied"); } catch { setCopied(link()); }
  };
  const share = () => { navigator.share({ title: "Drive the railway with me", url: link() }).catch(() => {}); };

  return (
    <dialog ref={panel} className="together" aria-labelledby="together-title" onClose={() => { onOpen(false); setCopied(""); }} onClick={(e) => { if (e.target === e.currentTarget) onOpen(false); }}>
      <div>
        <header><h2 id="together-title">Drive together</h2><button type="button" onClick={() => onOpen(false)}>Done</button></header>
        {!inside && phase === "out" && <>
          <p>Share this railway with other people. Everyone sees the same trains and can work all the controls.</p>
          {trouble && <p className="together-trouble" role="alert">{trouble}</p>}
          <button type="button" className="main" onClick={() => { setCopied(""); room.start(); }}>Start a room</button>
          <form onSubmit={(e) => { e.preventDefault(); room.join(typed); }}>
            <label htmlFor="room-code">Or join with a code</label>
            <div><input id="room-code" value={typed} onChange={(e) => setTyped(e.target.value.toUpperCase())} placeholder="K7M2QX" autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} enterKeyHint="go" />
              <button type="submit" disabled={!typed.trim()}>Join</button></div>
          </form>
        </>}
        {phase === "joining" && <><p role="status">{code ? `Joining ${readCode(code)}…` : "Opening a room…"}</p><button type="button" onClick={() => room.leave()}>Cancel</button></>}
        {inside && <>
          <p>Give someone this code, or send them the link.</p>
          <output className="together-code" aria-label={`Room code ${[...code].join(" ")}`}>{code}</output>
          <div className="together-send">
            <button type="button" className="main" onClick={copy}>Copy invite link</button>
            {typeof navigator !== "undefined" && "share" in navigator && <button type="button" onClick={share}>Share</button>}
          </div>
          <p className="together-note" role="status">{phase === "back" ? "The connection dropped. Getting back in…" : copied}</p>
          <h3>{people.length === 1 ? "Only you so far" : `${people.length} people here`}</h3>
          <ul>{people.map(({ n, train }) => <li key={n}><b>Driver {n}{n === you ? " (you)" : ""}</b> has {TRAIN[train]}</li>)}</ul>
          <button type="button" onClick={() => room.leave()}>Leave the room</button>
        </>}
      </div>
    </dialog>
  );
}
