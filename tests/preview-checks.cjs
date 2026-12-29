// Browser checks. Add part of a check's name to run only the checks that match.
// Needs the built site running at http://localhost:3000 (npm run build && npm start).
const { chromium } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const URL = `http://localhost:${process.env.PORT || 3000}`;
const executablePath = process.env.CHROMIUM_PATH || ['/usr/bin/chromium', '/opt/pw-browsers/chromium'].find(p => fs.existsSync(p));

(async () => {
  const browser = await chromium.launch({ executablePath, args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
  async function check(name, run, options = {}) {
    if (process.argv[2] && !name.includes(process.argv[2])) return { name, passed: true, skipped: true };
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
  // Ready, with everything opened: the controls below the picture and the options over it.
  const options = page => page.getByRole('button', { name: 'View options', exact: true }).click();
  const opened = async page => { await ready(page); await page.getByRole('button', { name: 'All controls' }).click(); await options(page); };
  const built = async page => { await page.waitForTimeout(300); await page.waitForFunction(() => !document.querySelector('.stage-busy'), null, { timeout: 60000 }); };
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
      await opened(page);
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
    await check('Every train can be picked, on every layout, and the heading follows', async page => {
      await opened(page);
      const train = page.getByRole('combobox', { name: 'Train' });
      const names = await train.locator('option').allInnerTexts();
      assert.equal(names.length, 7);
      for (const label of names) { await train.selectOption({ label }); await page.waitForTimeout(150); }
      for (const [name, heading, count] of [['Plan A', 'Drive the loft railway', 7], ['Plan B', 'Drive the loft railway', 7], ['Beach', 'Drive the sea wall', 7], ['Mountain', 'Drive the mountain line', 7], ['Canal', 'Drive the canal valley', 7], ['Mix', 'Mix and match', 7], ['Harbour', 'Drive the harbour railway', 2], ['Plan C', 'Drive the loft railway', 7]]) {
        await page.getByText(name, { exact: true }).click();
        await ready(page);
        assert.equal(await page.locator('h1').innerText(), heading);
        assert.equal(await train.locator('option').count(), count);
      }
    }),
    await check('Two trains each have their own controller, and never share a wagon', async page => {
      await opened(page);
      await page.getByText('Two trains', { exact: true }).click();
      const controller = page.getByRole('slider', { name: 'Controller' });
      await controller.fill('80');
      await page.getByRole('radio', { name: 'Drive train 2' }).check();
      assert.equal(await controller.inputValue(), '45');
      await controller.fill('0');
      await page.waitForFunction(() => parseFloat(document.querySelector('output').textContent) === 0, null, { timeout: 20000 });
      await page.getByRole('radio', { name: 'Drive train 1' }).check();
      assert.equal(await controller.inputValue(), '80');
      await page.getByRole('combobox', { name: 'Train 1' }).selectOption('goods');
      const barred = await page.getByRole('combobox', { name: 'Train 2' }).locator('option:disabled').evaluateAll(all => all.map(o => o.value));
      assert.deepEqual(barred.sort(), ['goods', 'j52', 'pug']);
      await page.getByText('One train', { exact: true }).click();
      assert.equal(await page.getByRole('combobox', { name: 'Train' }).count(), 1);
    }),
    await check('On plan A a train comes back from the end of the line', async page => {
      await ready(page);
      await page.getByText('Plan A', { exact: true }).click();
      await ready(page);
      await page.getByRole('slider', { name: 'Controller' }).fill('-60');
      await page.waitForFunction(() => Number(document.querySelector('.regulator').value) === 60, null, { timeout: 20000 });
    }),
    await check('Zoom works from the buttons and by pinching, without moving the page', async page => {
      await ready(page);
      await options(page);
      const out = page.getByRole('button', { name: 'Zoom out' }), reset = page.getByRole('button', { name: 'Reset' });
      assert.equal(await out.isDisabled(), true);
      await page.getByRole('button', { name: 'Zoom in' }).click();
      await reset.click();
      await page.waitForFunction(() => document.querySelector('canvas').dataset.close === 'false');
      const box = await page.locator('.stage canvas').boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
      const cdp = await page.context().newCDPSession(page), scroll = await page.evaluate(() => scrollY);
      const touch = (type, gap) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: gap ? [{ x: x - gap, y: y - gap / 2, id: 1 }, { x: x + gap, y: y + gap / 2, id: 2 }] : [] });
      await touch('touchStart', 25);
      for (let gap = 30; gap <= 90; gap += 10) await touch('touchMove', gap);
      await touch('touchEnd', 0);
      await page.waitForFunction(() => document.querySelector('canvas').dataset.close === 'true');
      assert.equal(await page.evaluate(() => scrollY), scroll);
      assert.equal(await page.evaluate(() => visualViewport.scale), 1);
    }),
    await check('Top view, and lighting that can be changed and follows Day and Night', async page => {
      await opened(page);
      const top = page.getByRole('button', { name: 'Top view' }), light = page.getByRole('slider', { name: 'Light' }), lamps = page.getByRole('button', { name: /Lamps/ });
      await top.click();
      await page.waitForFunction(() => document.querySelector('.zoom button').getAttribute('aria-pressed') === 'true');
      await top.click();
      await page.waitForFunction(() => document.querySelector('.zoom button').getAttribute('aria-pressed') === 'false');
      assert.equal(await light.inputValue(), '100');
      await light.fill('40');
      await lamps.click();
      await page.getByText('Plan B', { exact: true }).click();
      await ready(page);
      assert.equal(await light.inputValue(), '40', 'kept when the layout changes');
      assert.match(await lamps.innerText(), /On/);
      await page.getByRole('button', { name: 'Night' }).click();
      assert.equal(await light.inputValue(), '0');
    }),
    await check('Cars and people can be controlled, and their magnets shown', async page => {
      await opened(page);
      const button = name => page.locator('.box').getByRole('button', { name }), road = page.getByRole('slider', { name: 'Road speed' });
      assert.equal(await road.getAttribute('aria-valuetext'), '45%');
      await road.fill('0');
      assert.equal(await road.getAttribute('aria-valuetext'), 'Stopped');
      await road.fill('80');
      await button('People').click();
      assert.match(await button('People').innerText(), /Moving/);
      await button('Magnet track').click();
      assert.match(await button('Magnet track').innerText(), /Shown/);
      await page.waitForTimeout(400);
      await button('Movement').click();
      assert.match(await button('Movement').innerText(), /Real life/);
      assert.ok(await button('Magnet track').isDisabled(), 'nobody uses magnets in real life');
      await page.waitForTimeout(400);
      await page.getByText('Harbour', { exact: true }).click();
      await ready(page);
      assert.equal(await road.count(), 0, 'no roads there');
      assert.equal(await page.getByRole('slider', { name: 'Walking speed' }).inputValue(), '80');
      await button('People').click();
      assert.match(await button('People').innerText(), /Still/);
    }),
    await check('The day cycle runs the light and lamps, carries on across layouts, and stops when either is changed', async page => {
      await opened(page);
      const day = page.getByRole('button', { name: 'Day cycle' }), light = page.getByRole('slider', { name: 'Light' }), length = page.getByRole('slider', { name: 'Day length' });
      const time = async () => { const [, h, m] = (await day.innerText()).match(/(\d\d):(\d\d)/); return h * 60 + +m; };
      assert.equal(await length.count(), 0);
      assert.match(await day.innerText(), /Off/);
      await light.fill('50');
      await day.click();
      await length.fill('1');
      await page.waitForFunction(() => Number(document.querySelector('.box-light input').value) === 0, null, { timeout: 40000 });
      assert.match(await page.getByRole('button', { name: /Lamps/ }).innerText(), /On/);
      const before = await time();
      await page.getByText('Plan B', { exact: true }).click();
      await ready(page);
      await page.waitForFunction(() => /\d\d:\d\d/.test(document.querySelector('.box-levers').innerText));
      const gone = (await time() - before + 1440) % 1440;
      assert.ok(gone < 600, `the clock went on by ${gone} minutes`);
      await light.fill('70');
      assert.match(await day.innerText(), /Off/);
      assert.equal(await light.inputValue(), '70');
      await day.click();
      await page.getByRole('button', { name: /Lamps/ }).click();
      assert.match(await day.innerText(), /Off/);
    }),
    await check('The cab interior and realistic mode turn on and off, and stay on when the layout changes', async page => {
      await ready(page);
      await options(page);
      const interior = page.getByRole('button', { name: 'Interior' }), realistic = page.getByRole('button', { name: 'Realistic' });
      assert.equal(await interior.count(), 0, 'only offered in the cab');
      await page.getByText('In the cab').click();
      assert.equal(await interior.getAttribute('aria-pressed'), 'true');
      await interior.click();
      assert.equal(await interior.getAttribute('aria-pressed'), 'false');
      await realistic.click();
      await page.waitForFunction(() => [...document.querySelectorAll('button')].find(b => b.textContent === 'Realistic').getAttribute('aria-pressed') === 'true');
      await built(page);
      await page.getByText('Harbour', { exact: true }).click();
      await ready(page);
      assert.equal(await realistic.getAttribute('aria-pressed'), 'true');
      await built(page);
      await realistic.click();
      assert.equal(await realistic.getAttribute('aria-pressed'), 'false');
    }),
    await check('The cab offers the seats that the train has, and a view from outside', async page => {
      await opened(page);
      const seat = name => page.getByRole('radio', { name, exact: true }), interior = page.getByRole('button', { name: 'Interior' });
      assert.equal(await seat('Driver').count(), 0, 'only offered in the cab');
      await page.getByText('In the cab').click();
      assert.equal(await seat('Driver').isChecked(), true);
      for (const name of ['Second seat', 'Passenger', 'Outside']) {
        await page.getByText(name, { exact: true }).click();
        assert.equal(await seat(name).isChecked(), true);
        assert.equal(await interior.count(), name === 'Outside' ? 0 : 1);
      }
      await page.getByText('Passenger', { exact: true }).click();
      const trains = await page.getByRole('combobox', { name: 'Train' }).locator('option').evaluateAll(all => all.map(o => o.value));
      let without = 0;
      for (const id of trains) {
        await page.getByRole('combobox', { name: 'Train' }).selectOption(id);
        await page.waitForTimeout(400);
        if (await seat('Passenger').count()) continue;
        without++;
        assert.equal(await seat('Driver').isChecked(), true, 'a train without coaches puts you back in the cab');
      }
      assert.ok(without > 0 && without < trains.length);
    }),
    await check('Full screen fills the window, keeps every control, and closes', async page => {
      await ready(page);
      const stage = page.locator('.stage'), before = await stage.boundingBox();
      for (const leave of ['button', 'key']) {
        await page.getByRole('button', { name: 'Full screen' }).click();
        await page.waitForFunction(() => document.querySelector('.stage').dataset.full === 'true');
        await page.waitForTimeout(500);
        const box = await stage.boundingBox(), window = await page.evaluate(() => [innerWidth, innerHeight]);
        assert.deepEqual([box.x, box.y, box.width, box.height], [0, 0, ...window]);
        const slider = page.getByRole('slider', { name: /controller/i }).first(), at = await slider.boundingBox();
        assert.ok(at.y > 0 && at.y + at.height <= window[1], 'the controller is on screen');
        const speed = await slider.inputValue();
        await slider.press('ArrowLeft');
        assert.notEqual(await slider.inputValue(), speed);
        const button = name => page.locator('.box').getByRole('button', { name });
        for (const name of ['Whistle', /^(Start|Stop)$/]) assert.ok(await button(name).isVisible(), `${name} is always there`);
        await button('All controls').click();
        for (const name of ['Signal', 'Sound', 'Lamps', 'Movement', 'People', 'Magnet track', 'Day cycle', 'points', 'Whistle', 'Fewer']) {
          // Points are named after the place they are at.
          const one = name === 'points' ? page.locator('.box .points').first() : button(name);
          await one.scrollIntoViewIfNeeded();
          const b = await one.boundingBox();
          assert.ok(b.y >= 0 && b.y + b.height <= window[1] + 1, `${name} can be reached`);
        }
        for (const name of ['Train', 'Layout']) assert.ok(await page.getByRole('combobox', { name }).isVisible());
        assert.ok(await page.getByRole('slider', { name: 'Light' }).isVisible() && await page.getByText('Two trains').isVisible());
        // Changing the layout stays in full screen.
        await page.getByRole('combobox', { name: 'Layout' }).selectOption(leave === 'button' ? 'a' : 'c');
        await ready(page);
        assert.equal(await stage.getAttribute('data-full'), 'true');
        await button('Fewer').click();
        if (leave === 'button') await page.getByRole('button', { name: 'Close' }).click(); else await page.keyboard.press('Escape');
        await page.waitForFunction(() => document.querySelector('.stage').dataset.full !== 'true');
      }
      await page.waitForTimeout(500);
      assert.equal((await stage.boundingBox()).height, before.height);
    }),
    await check('The page starts with the main controls, and opens the rest', async page => {
      await ready(page);
      const box = page.locator('.box'), small = (await box.boundingBox()).height;
      for (const name of ['All controls', 'Whistle', 'Stop']) assert.ok(await box.getByRole('button', { name }).isVisible());
      assert.ok(await page.getByRole('slider', { name: 'Controller' }).isVisible());
      assert.equal(await box.getByRole('button', { name: 'Lamps' }).isVisible(), false);
      assert.ok(small < 200, `${small}px is not small`);
      assert.deepEqual(await page.locator('.stage-view').locator('button, label').allInnerTexts(), ['View', 'Full screen'], 'little covers the picture');
      await box.getByRole('button', { name: 'All controls' }).click();
      assert.ok(await box.getByRole('button', { name: 'Lamps' }).isVisible() && await page.getByRole('combobox', { name: 'Train' }).isVisible());
      await box.getByRole('button', { name: 'Fewer' }).click();
      assert.equal((await box.boundingBox()).height, small);
    }),
    await check('Hiding the controls leaves the picture, on the page and in full screen', async page => {
      await ready(page);
      await options(page);
      await page.getByText('In the cab').click();
      const over = page.locator('.views, .seats, .zoom'), box = page.locator('.box'), full = page.getByRole('button', { name: 'Full screen' });
      const hidden = async () => (await over.evaluateAll(all => all.filter(e => e.checkVisibility()).length)) === 0;
      await page.getByRole('button', { name: 'Hide controls' }).click();
      assert.ok(await hidden() && !(await full.isVisible()) && await box.isVisible(), 'on the page the signal box stays below the picture');
      await page.getByRole('button', { name: 'Show controls' }).click();
      assert.ok(!(await hidden()));
      await full.click();
      await page.getByRole('button', { name: 'Hide controls' }).click();
      assert.ok(await hidden() && !(await box.isVisible()));
      await page.waitForTimeout(400);
      const picture = await page.locator('.stage canvas').boundingBox();
      assert.equal(picture.height, await page.evaluate(() => innerHeight));
      await page.getByRole('button', { name: 'Show controls' }).click();
      assert.ok(!(await hidden()) && await box.isVisible());
    }),
    await check('The projector has one button until it is on, keeps its choices, and is not offered at the harbour', async page => {
      await opened(page);
      const box = page.locator('.box'), button = name => box.getByRole('button', { name }), picture = page.getByRole('combobox', { name: 'Picture' });
      assert.equal(await button('Mapping').count() + await picture.count(), 0);
      await button('Projector').click();
      assert.equal(await button('Projector').getAttribute('aria-pressed'), 'true');
      await picture.selectOption('sunset');
      await page.getByRole('combobox', { name: 'Aimed at' }).selectOption('left');
      await button('Mapping').click();
      await button('Beam').click();
      assert.match(await button('Mapping').innerText(), /Uncorrected/);
      assert.ok(await box.getByText('best with the light turned down').isVisible());
      await page.getByRole('slider', { name: 'Light' }).fill('10');
      assert.equal(await box.getByText('best with the light turned down').count(), 0);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      await page.getByText('Harbour', { exact: true }).click();
      await ready(page);
      assert.equal(await button('Projector').count(), 0);
      await page.getByText('Plan B', { exact: true }).click();
      await ready(page);
      assert.equal(await picture.inputValue(), 'sunset');
      await button('Projector').click();
      assert.equal(await picture.count(), 0);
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
      const on = page.locator('.guide-map .map-line[data-active="true"]');
      assert.equal(await on.count(), 0, 'plain at first');
      await page.evaluate(() => document.getElementById('helston').scrollIntoView({ behavior: 'instant' }));
      await on.waitFor();
      await page.getByRole('combobox', { name: 'Line on the map' }).selectOption({ label: 'Looe Valley Line' });
      await page.getByRole('button', { name: 'Read about the Looe Valley Line' }).click();
      await page.waitForFunction(() => Math.abs(document.getElementById('looe-valley').getBoundingClientRect().top) < 100, null, { timeout: 8000 });
      await page.waitForFunction(() => document.querySelector('.guide-read').dataset.off === 'true', null, { timeout: 8000 });
      assert.equal(await on.count(), 1);
    }, { context: { viewport: { width: 1280, height: 800 } } }),
    await check('On a phone a slim strip stands in for the map once it is gone, picks the line, and leads back', async page => {
      await page.goto(URL + '/real-railways');
      const line = page.getByRole('combobox', { name: 'Line', exact: true }), back = page.getByRole('button', { name: 'Back to the full map' });
      assert.equal(await line.count(), 0);
      await page.locator('.guide-map').scrollIntoViewIfNeeded();
      assert.equal(await line.count(), 0, 'hidden while the full map is in view');
      await page.evaluate(() => scrollTo({ top: 2000, behavior: 'instant' }));
      await line.selectOption({ label: 'Helston branch' });
      await page.waitForFunction(() => Math.abs(document.getElementById('helston').getBoundingClientRect().top - 80) < 3, null, { timeout: 8000 });
      assert.equal(await line.inputValue(), 'helston');
      assert.ok((await page.locator('.guide-strip').boundingBox()).height <= 82);
      assert.ok(await page.evaluate(() => document.querySelector('.guide-map').getBoundingClientRect().bottom < 0));
      await back.click();
      await page.waitForFunction(() => { const r = document.querySelector('.guide-map').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }, null, { timeout: 8000 });
      await back.waitFor({ state: 'hidden' });
    }),
    await check('On a phone the full map starts plain, names and lines are optional, and a line leads to its story', async page => {
      await page.goto(URL + '/real-railways');
      const map = page.locator('.guide-map');
      await map.scrollIntoViewIfNeeded();
      const before = await page.evaluate(() => scrollY);
      const on = map.locator('.map-line[data-active="true"]'), line = map.getByRole('combobox', { name: 'Line on the map' });
      const names = kind => map.locator(`text[data-kind="${kind}"]`).allTextContents();
      assert.equal(await on.count() + await map.locator('text').count(), 0, 'plain at first');
      await map.getByRole('button', { name: 'Station names' }).click();
      const main = await names('station');
      assert.ok(main.includes('Truro') && !main.includes('Roche'), 'main places only');
      await line.selectOption({ label: 'Atlantic Coast Line' });
      assert.deepEqual((await names('station')).sort(), ['Bugle', 'Luxulyan', 'Newquay', 'Par', 'Quintrell Downs', 'Roche', 'St Columb Road'], 'every station on the picked line, and no others');
      await line.selectOption({ label: 'Helston branch' });
      await map.getByRole('button', { name: 'Station names' }).click();
      assert.deepEqual((await names('station')).sort(), ['Gwinear Road', 'Helston'], 'a picked line always has its ends named');
      assert.equal(await on.count(), 1);
      await line.selectOption({ label: 'All lines' });
      await map.getByRole('button', { name: 'Line names' }).click();
      assert.equal((await names('line')).length, 9);
      await line.selectOption({ label: 'Helston branch' });
      assert.deepEqual(await names('line'), ['Helston branch']);
      assert.ok(Math.abs(await page.evaluate(() => scrollY) - before) < 60, 'stays on the map');
      await map.getByRole('button', { name: 'Read about the Helston branch' }).click();
      await page.waitForFunction(() => Math.abs(document.getElementById('helston').getBoundingClientRect().top - 80) < 3, null, { timeout: 8000 });
      await page.getByRole('button', { name: 'Back to the full map' }).click();
      await page.waitForTimeout(1500);
      assert.equal(await line.inputValue(), 'helston');
    }),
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
