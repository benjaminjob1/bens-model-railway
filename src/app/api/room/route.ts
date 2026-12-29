import { upgradeWebSocket } from "@vercel/functions";
import { LONGEST } from "@/lib/room/protocol";
import { redisStore } from "@/lib/room/redis";
import { MemoryStore, Rooms } from "@/lib/room/server";

export const dynamic = "force-dynamic";
/** Seconds that a connection may last. Browsers connect again by themselves after that. */
export const maxDuration = 300;

let rooms: Promise<Rooms> | null = null;
/** Servers do not share memory, so people on different ones only meet if REDIS_URL names a Redis database. */
function open() {
  rooms ??= (async () => {
    const all = new Rooms(process.env.REDIS_URL ? await redisStore(process.env.REDIS_URL) : new MemoryStore());
    setInterval(() => all.sweep(), 10_000).unref();
    return all;
  })().catch((e) => { rooms = null; throw e; });
  return rooms;
}

export async function GET(request: Request) {
  if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") return new Response("This address is for driving together.", { status: 426 });
  const from = request.headers.get("origin");
  if (!from || !URL.canParse(from) || new URL(from).host !== (request.headers.get("x-forwarded-host") ?? request.headers.get("host"))) return new Response("Not from this site.", { status: 403 });
  let all: Rooms;
  try { all = await open(); } catch { return new Response("Rooms are not available just now.", { status: 503 }); }
  return upgradeWebSocket((ws) => {
    const line = all.connect({ send: (text) => ws.send(text), close: () => ws.close() });
    ws.on("message", (data) => { void line.hear(String(data)); });
    ws.on("close", () => { void line.close(); });
    ws.on("error", () => { void line.close(); });
  }, { maxPayload: LONGEST * 2 });
}
