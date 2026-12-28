// Browser checks. Needs the built site running at http://localhost:3000 (npm run build && npm start).
const { chromium } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const URL = 'http://localhost:3000';
const executablePath = process.env.CHROMIUM_PATH || ['/usr/bin/chromium', '/opt/pw-browsers/chromium'].find(p => fs.existsSync(p));

(async () => {
  const browser = await chromium.launch({ executablePath, args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
  async function check(name, run, options = {}) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, ...options.context });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/_vercel|Failed to load resource|WebGL/.test(m.text())) errors.push(m.text()); });
    await page.addInitScript(() => { window.played = []; HTMLMediaElement.prototype.play = function () { window.played.push(this.src); return Promise.resolve(); }; });
    if (options.setup) await page.addInitScript(options.setup);
    try { await page.goto(URL); await run(page); assert.deepEqual(errors, []); return { name, passed: true }; }
    catch (error) { return { name, passed: false, error: error.message }; }
    finally { await context.close(); }
  }
  const ready = page => page.waitForSelector('canvas[data-ready="true"]', { timeout: 30000 });
  const mph = page => page.locator('output').innerText().then(parseFloat);

  const results = [
    await check('Train runs, stops, and nothing plays until asked', async page => {
      await ready(page);
      await page.waitForFunction(() => parseFloat(document.querySelector('output').textContent) > 5, null, { timeout: 20000 });
      await page.getByRole('button', { name: 'Stop', exact: true }).click();
      await page.waitForFunction(() => parseFloat(document.querySelector('output').textContent) === 0, null, { timeout: 20000 });
      assert.deepEqual(await page.evaluate(() => window.played), []);
      await page.getByRole('button', { name: 'Whistle' }).click();
      assert.match((await page.evaluate(() => window.played)).join(), /whistle/);
    }),
    await check('Controller works from the keyboard and levers report their state', async page => {
      await ready(page);
      const controller = page.getByRole('slider', { name: 'Controller' });
      await controller.focus();
      await page.keyboard.press('Home');
      assert.equal(await controller.getAttribute('aria-valuetext'), '60% reverse');
      await page.getByRole('button', { name: /Signal/ }).click();
      assert.match(await page.getByRole('button', { name: /Signal/ }).innerText(), /Danger/);
      await page.getByRole('button', { name: /Points/ }).click();
      assert.match(await page.getByRole('button', { name: /Points/ }).innerText(), /Platform 2/);
      await page.getByText('In the cab').click();
      assert.equal(await page.getByRole('radio', { name: 'In the cab' }).isChecked(), true);
    }),
    await check('Every train can be picked, and the harbour layout opens and closes', async page => {
      await ready(page);
      const train = page.getByRole('combobox', { name: 'Train' });
      const names = await train.locator('option').allInnerTexts();
      assert.equal(names.length, 7);
      for (const label of names) { await train.selectOption({ label }); await page.waitForTimeout(150); }
      await page.getByRole('button', { name: 'Try the imagined harbour layout' }).click();
      await ready(page);
      assert.equal(await train.locator('option').count(), 2);
      await page.getByRole('button', { name: 'Back to the loft' }).click();
      await ready(page);
      assert.equal(await train.inputValue(), 'pullman');
    }),
    await check('Reduced motion starts with the train parked', async page => {
      await ready(page);
      await page.waitForTimeout(1000);
      assert.equal(await mph(page), 0);
      assert.equal(await page.getByRole('button', { name: 'Start', exact: true }).count(), 1);
    }, { context: { reducedMotion: 'reduce' } }),
    await check('Night is remembered on both pages, and nothing overflows', async page => {
      await page.getByRole('button', { name: 'Night' }).click();
      for (const path of ['/', '/real-railways']) {
        await page.goto(URL + path);
        assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'night');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      }
    }),
    await check('Map follows the line being read', async page => {
      await page.goto(URL + '/real-railways');
      await page.getByRole('link', { name: 'Helston branch' }).click();
      await page.waitForFunction(() => document.querySelector('.guide-map nav a[aria-current]')?.textContent === 'Helston branch', null, { timeout: 8000 });
    }, { context: { viewport: { width: 1280, height: 800 } } }),
    await check('Site works when browser storage is blocked', async page => {
      await page.getByRole('button', { name: 'Night' }).click();
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'night');
    }, { setup: () => { Storage.prototype.getItem = Storage.prototype.setItem = () => { throw new DOMException('Blocked', 'SecurityError'); }; } }),
    await check('Without WebGL the page explains itself', async page => {
      await page.getByText('needs WebGL').waitFor({ timeout: 15000 });
    }, { setup: () => { HTMLCanvasElement.prototype.getContext = () => null; } }),
  ];
  await browser.close();
  console.log(JSON.stringify(results, null, 2));
  if (results.some(r => !r.passed)) process.exitCode = 1;
})();
