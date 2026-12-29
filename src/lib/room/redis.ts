import { createClient } from "@redis/client";
import type { Controls } from "./protocol.ts";
import { EMPTY_FOR, type Member, type Note, type Store } from "./server.ts";

/** Keeps rooms in Redis, so that people reach each other whichever server each of them is connected to. */
export async function redisStore(url: string): Promise<Store> {
  const db = createClient({ url, socket: { connectTimeout: 5000 } }), ears = db.duplicate();
  // Without a listener, a dropped connection would end the whole server. The client connects again by itself.
  for (const c of [db, ears]) c.on("error", (e: Error) => console.error("Room store:", e.message));
  await Promise.all([db.connect(), ears.connect()]);
  const set = (code: string) => `railway:${code}:controls`, who = (code: string) => `railway:${code}:people`, told = (code: string) => `railway:${code}`;
  // Every sign of life keeps a room for a while longer. An empty one goes by itself.
  const keep = (code: string) => Promise.all([db.pExpire(set(code), EMPTY_FOR), db.pExpire(who(code), EMPTY_FOR)]);
  const written = (controls: Controls) => Object.fromEntries(Object.entries(controls).map(([k, v]) => [k, JSON.stringify(v)]));
  return {
    async create(code, controls) {
      if (!(await db.hSetNX(set(code), "layout", JSON.stringify(controls.layout)))) return false;
      await db.hSet(set(code), written(controls));
      await keep(code);
      return true;
    },
    async controls(code) {
      const all = await db.hGetAll(set(code));
      return "layout" in all ? Object.fromEntries(Object.entries(all).map(([k, v]) => [k, JSON.parse(v)])) as Controls : null;
    },
    async merge(code, patch) { await db.hSet(set(code), written(patch)); },
    async take(code, m) { const taken = await db.hSetNX(who(code), String(m.n), JSON.stringify(m)); if (taken) await keep(code); return Boolean(taken); },
    async update(code, m) { await db.hSet(who(code), String(m.n), JSON.stringify(m)); await keep(code); },
    async drop(code, m) { const held = await db.hGet(who(code), String(m.n)); if (held && (JSON.parse(held) as Member).id === m.id) await db.hDel(who(code), String(m.n)); },
    async members(code) { return Object.values(await db.hGetAll(who(code))).map((m) => JSON.parse(m) as Member); },
    async publish(code, note) { await db.publish(told(code), JSON.stringify(note)); },
    async subscribe(code, hear) {
      const listen = (text: string) => hear(JSON.parse(text) as Note);
      await ears.subscribe(told(code), listen);
      return () => { ears.unsubscribe(told(code), listen).catch(() => {}); };
    },
    tidy() {},
  };
}
