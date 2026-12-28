// Browser checks of driving together, with two real pages. `next start` cannot carry live connections, which Vercel does,
// so this runs the same room code on a small server of its own. Needs the built site running (npm run build && npm start).
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import fs from "node:fs";
import { WebSocketServer } from "ws";
import { LONGEST } from "../src/lib/room/protocol.ts";
import { MemoryStore, Rooms } from "../src/lib/room/server.ts";

const { chromium } = createRequire(import.meta.url)("@playwright/test");
const URL = `http://localhost:${process.env.PORT || 3000}`, ROOMS = Number(process.env.ROOM_PORT || 3003);
const executablePath = process.env.CHROMIUM_PATH || ["/usr/bin/chromium", "/opt/pw-browsers/chromium"].find((p) => fs.existsSync(p));

const rooms = new Rooms(new MemoryStore());
let server;
const open = () => new Promise((done) => {
  server = new WebSocketServer({ port: ROOMS, maxPayload: LONGEST * 2 }, done);
  server.on("connection", (ws) => {
    const line = rooms.connect({ send: (s) => ws.send(s), close: () => ws.close() });
    ws.on("message", (d) => line.hear(String(d)));
    ws.on("close", () => line.close());
  });
});
const shut = () => new Promise((done) => { server.clients.forEach((c) => c.terminate()); server.close(done); });
await open();

const browser = await chromium.launch({ executablePath, args: ["--no-sandbox", "--enable-unsafe-swiftshader"] });
const errors = [];
async function visit(path = "/", width = 390) {
  const context = await browser.newContext({ viewport: { width, height: 700 }, permissions: ["clipboard-read", "clipboard-write"] }), page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript((port) => { window.roomAddress = `ws://localhost:${port}`; window.played = []; HTMLMediaElement.prototype.play = function () { window.played.push(this.src); return Promise.resolve(); }; }, ROOMS);
  await page.goto(URL + path);
  await page.waitForSelector('canvas[data-ready="true"]', { timeout: 30000 });
  return page;
}
const button = (page, name) => page.getByRole("button", { name });
const more = (page) => button(page, "All controls").click();
const meet = async (page) => { await more(page); await button(page, /^Drive together/).click(); };
const here = (page, n) => page.locator(".here", { hasText: `${n} here` }).waitFor({ timeout: 15000 });
const speed = (page) => page.getByRole("slider", { name: "Controller" });
const front = (page) => page.locator(".d-train circle").first().evaluate((c) => c.getAttribute("transform").match(/-?[\d.]+/g).map(Number));
const until = async (what, f, ms = 15000) => { const end = Date.now() + ms; let last; while (Date.now() < end) { try { if (await f()) return; } catch (e) { last = e; } await new Promise((r) => setTimeout(r, 150)); } throw new Error(`${what} never happened ${last?.message ?? ""}`); };
let failed = 0;
async function check(name, run) { try { await run(); console.log("PASS", name); } catch (e) { failed++; console.log("FAIL", name, e.message); } }

const a = await visit();
let b, c, code;
await check("One person starts a room and gets a code and a link", async () => {
  await meet(a);
  await button(a, "Start a room").click();
  code = (await a.locator(".together-code").innerText()).trim();
  assert.match(code, /^[A-Z2-9]{6}$/);
  await button(a, "Copy invite link").click();
  assert.equal(await a.evaluate(() => navigator.clipboard.readText()), `${URL}/?room=${code}`);
  await button(a, "Done").click();
  await here(a, 1);
  await speed(a).fill("70");
  assert.equal(await a.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
});
await check("Another joins with the code, typed any way, and finds the controls as they are", async () => {
  b = await visit();
  await meet(b);
  await b.getByLabel("Or join with a code").fill("aaaaaa");
  await button(b, "Join").click();
  await b.getByRole("alert").filter({ hasText: "No room has that code" }).waitFor({ timeout: 30000 });
  await b.getByLabel("Or join with a code").fill(` ${code.slice(0, 3).toLowerCase()}-${code.slice(3)}`);
  await button(b, "Join").click();
  await b.getByText("2 people here").waitFor();
  await button(b, "Done").click();
  await Promise.all([here(a, 2), here(b, 2)]);
  assert.equal(await speed(b).inputValue(), "70");
});
await check("Changes go both ways, and settle", async () => {
  await speed(b).fill("30");
  await until("speed", async () => (await speed(a).inputValue()) === "30");
  await button(a, /^Signal/).click();
  await until("signal", async () => /Danger/.test(await button(b, /^Signal/).innerText()));
  await button(b, /^Signal/).click();
  await until("signal back", async () => /Clear/.test(await button(a, /^Signal/).innerText()));
  // A slider dragged on one page and another on the other, at once.
  const light = (p) => p.getByRole("slider", { name: "Light" });
  await Promise.all([(async () => { for (let v = 90; v >= 20; v -= 10) await light(a).fill(String(v)); })(), (async () => { for (let v = 35; v <= 60; v += 5) await speed(b).fill(String(v)); })()]);
  await a.waitForTimeout(1200);
  for (const p of [a, b]) assert.deepEqual([await light(p).inputValue(), await speed(p).inputValue()], ["20", "60"]);
  // Both on the same slider: whoever is last, everyone agrees.
  await Promise.all([speed(a).fill("41"), speed(b).fill("52")]);
  await a.waitForTimeout(1200);
  assert.equal(await speed(a).inputValue(), await speed(b).inputValue());
  await button(b, "Whistle").click();
  await until("whistle", () => a.evaluate(() => window.played.some((s) => /whistle/.test(s))));
});
await check("The trains are in the same place on both", async () => {
  await a.waitForTimeout(4000);
  // Slow pages draw only a few times a second, so note when each picture was drawn and compare the same moments.
  const trail = (p) => p.locator(".d-train circle").first().evaluate((c) => new Promise((done) => {
    const seen = [], watch = new MutationObserver(() => seen.push([Date.now(), ...c.getAttribute("transform").match(/-?[\d.]+/g).map(Number)]));
    watch.observe(c, { attributes: true, attributeFilter: ["transform"] });
    setTimeout(() => { watch.disconnect(); done(seen); }, 5000);
  }));
  const [p, q] = await Promise.all([trail(a), trail(b)]), apart = [];
  for (const [t, x, y] of p) {
    const i = q.findIndex((o) => o[0] >= t);
    if (i < 1) continue;
    const [u, v] = [q[i - 1], q[i]], f = (t - u[0]) / (v[0] - u[0]);
    apart.push(Math.hypot(x - u[1] - (v[1] - u[1]) * f, y - u[2] - (v[2] - u[2]) * f));
  }
  apart.sort((m, n) => m - n);
  console.log(`     drawn ${p.length} and ${q.length} times in 5 s; apart by ${apart[apart.length >> 1]?.toFixed(1)} cm, at most ${apart.at(-1)?.toFixed(1)} cm`);
  assert.ok(apart.length > 4 && apart[apart.length >> 1] < 3 && Math.hypot(p.at(-1)[1] - p[0][1], p.at(-1)[2] - p[0][2]) > 5, "too far apart, or not moving");
});
await check("A new layout and two trains reach the others, camera and heading aside", async () => {
  await a.getByText("Plan B", { exact: true }).click();
  await until("plan B", () => b.getByRole("radio", { name: "Plan B" }).isChecked());
  await a.waitForSelector('canvas[data-ready="true"]');
  await a.getByText("Two trains", { exact: true }).click();
  await until("two trains", async () => (await b.getByRole("combobox", { name: "Train 2" }).count()) === 1);
  await a.waitForTimeout(1000);
  const all = (p) => p.locator(".box-train select").evaluateAll((s) => s.map((e) => e.value));
  assert.deepEqual(await all(a), await all(b));
});
await check("Swapped scenery reaches the others", async () => {
  await a.getByText("Mix", { exact: true }).click();
  await until("the mix", () => b.getByRole("radio", { name: "Mix" }).isChecked());
  for (const p of [a, b]) { await p.waitForSelector('canvas[data-ready="true"]'); await button(p, "Swap scenery").click(); }
  await a.getByRole("combobox", { name: "Back", exact: true }).selectOption("canal");
  await until("the canal", async () => (await b.getByRole("combobox", { name: "Back", exact: true }).inputValue()) === "canal");
  await button(b, "Seaside").click();
  await until("the seaside", async () => (await a.getByRole("combobox", { name: "Back", exact: true }).inputValue()) === "beach");
  for (const p of [a, b]) await button(p, "Done").last().click();
  await a.getByText("Plan B", { exact: true }).click();
  await until("plan B again", () => b.getByRole("radio", { name: "Plan B" }).isChecked());
});
await check("An invite link joins straight away, full screen too", async () => {
  c = await visit(`/?room=${code}`, 1000);
  await c.getByText("3 people here").waitFor();
  assert.equal(await c.getByRole("radio", { name: "Plan B" }).isChecked(), true);
  await button(c, "Done").click();
  await button(c, "Full screen").click();
  await c.locator(".here").click();
  await c.getByRole("dialog", { name: "Drive together" }).waitFor();
  await button(c, "Leave the room").click();
  await here(a, 2);
  assert.equal(new globalThis.URL(c.url()).search, "");
  await c.context().close();
});
await check("The host leaves and the other carries on driving", async () => {
  await a.context().close();
  await here(b, 1);
  await speed(b).fill("80");
  const p = await front(b);
  await b.waitForTimeout(2000);
  const q = await front(b);
  assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) > 1);
});
await check("A dropped connection comes back by itself, with what was changed meanwhile", async () => {
  await shut();
  await b.locator(".here", { hasText: "Reconnecting" }).waitFor();
  await speed(b).fill("15");
  await open();
  await here(b, 1);
  assert.equal(await speed(b).inputValue(), "15");
  const d = await visit(`/?room=${code}`);
  await d.getByText("2 people here").waitFor();
  await button(d, "Done").click();
  await until("speed", async () => (await speed(d).inputValue()) === "15");
  await d.context().close();
});
await check("When there is no connection to be had, it says so", async () => {
  await shut();
  const e = await visit();
  await meet(e);
  await button(e, "Start a room").click();
  await e.getByRole("alert").filter({ hasText: "Could not connect" }).waitFor({ timeout: 20000 });
  if (process.env.SHOTS) await e.screenshot({ path: `${process.env.SHOTS}/together-none.png` });
});
await check("No errors on any page", async () => assert.deepEqual(errors, []));
await browser.close();
process.exit(failed ? 1 : 0);
