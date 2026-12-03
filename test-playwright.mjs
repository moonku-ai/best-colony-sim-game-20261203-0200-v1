// Playtest + screenshot script for Emberfall Vale (Node, Playwright).
// Serves game/ with the repo's serve.ts, plays a real session through
// the mouse and keyboard, checks state at each step, runs the
// autopilot to prove a full game plays through, and takes the 4
// staged shots.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { statSync } from 'node:fs';
const require = createRequire('/home/hatch/workspace/makefun/playtest/node_modules/');
const { chromium } = require('playwright');

const BASE = 'http://localhost:8902';
const ROOT = new URL('.', import.meta.url).pathname;

const server = spawn('node', ['serve.ts', '--port', '8902'], { cwd: ROOT, stdio: 'pipe' });
await new Promise((r) => setTimeout(r, 3000));

const errors = [];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url()));
page.on('request', (r) => {
  const u = r.url();
  if (u.startsWith('http') && !u.startsWith(BASE)) errors.push('external request: ' + u);
});

const st = async () => page.evaluate(() => {
  const g = window.__game;
  const w = g.world;
  return {
    day: w.day, hour: Math.floor(w.hour), season: w.seasonIndex,
    wood: w.resources.wood, stone: w.resources.stone, food: w.resources.food,
    gold: w.resources.gold, tools: w.resources.tools,
    pop: w.colonists.filter((c) => c.alive).length,
    buildings: w.buildings.length, done: w.buildings.filter((b) => b.done).length,
    raiders: w.raiders.length, over: w.over, won: w.won,
    roles: w.colonists.filter((c) => c.alive).map((c) => `${c.name}:${c.role}:${c.state}`).join(','),
  };
});
const check = (name, cond, extra = '') => console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);

try {
  // ---- live playtest ----
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  let s = await st();
  check('title screen loads, day 1', s.day === 1 && s.pop === 5, JSON.stringify(s));

  await page.click('text=Found the colony');
  await page.waitForTimeout(400);
  s = await st();
  check('play starts', s.day === 1);

  // Select Farm with key 2, place on soil tile (7,9): map offset 250,66.
  await page.keyboard.press('2');
  await page.mouse.click(250 + 7 * 30 + 15, 66 + 9 * 30 + 15);
  await page.waitForTimeout(300);
  s = await st();
  check('farm placed under construction', s.buildings === 1 && s.done === 0, `bld=${s.buildings} done=${s.done}`);

  // Select House with key 1, place on (10,8).
  await page.keyboard.press('1');
  await page.mouse.click(250 + 10 * 30 + 15, 66 + 8 * 30 + 15);
  await page.waitForTimeout(300);
  s = await st();
  check('house placed', s.buildings === 2, `bld=${s.buildings}`);

  // Speed 3x and wait for the builder to finish both.
  await page.click('#speed-3');
  await page.waitForTimeout(12000);
  s = await st();
  check('builder finishes buildings', s.done >= 1, `done=${s.done} day=${s.day}`);
  check('day advanced', s.day >= 2, `day=${s.day}`);

  // Cycle Mira's role via the roster (first row).
  const roleBefore = (await st()).roles;
  await page.click('.roster-row >> nth=0');
  await page.waitForTimeout(200);
  const roleAfter = (await st()).roles;
  check('roster click cycles role', roleBefore !== roleAfter, `${roleBefore} -> ${roleAfter}`);

  // Pause with Space, resume with Space.
  await page.keyboard.press(' ');
  await page.waitForTimeout(300);
  const paused = await page.evaluate(() => !document.getElementById('pause-screen').classList.contains('hidden'));
  check('pause screen shows', paused);
  await page.keyboard.press(' ');
  await page.waitForTimeout(300);
  const resumed = await page.evaluate(() => document.getElementById('pause-screen').classList.contains('hidden'));
  check('resume hides pause screen', resumed);

  // Trade buttons disabled without a market.
  const tradeDisabled = await page.evaluate(() => document.getElementById('trade-sell').disabled);
  check('trade disabled without market', tradeDisabled === true);

  // ---- staged shots ----
  for (const shot of ['colony', 'harvest', 'night', 'winter']) {
    const shotPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    shotPage.on('pageerror', (e) => errors.push(`shot ${shot} pageerror: ` + e.message));
    shotPage.on('console', (m) => { if (m.type() === 'error') errors.push(`shot ${shot} console: ` + m.text()); });
    await shotPage.goto(`${BASE}/?shot=${shot}&seed=7`, { waitUntil: 'networkidle' });
    await shotPage.waitForFunction(() => window.__shotReady === true, null, { timeout: 30000 });
    await shotPage.waitForTimeout(300);
    const info = await shotPage.evaluate(() => {
      const w = window.__game.world;
      return {
        day: w.day, season: w.seasonIndex, hour: Math.floor(w.hour),
        pop: w.colonists.filter((c) => c.alive).length,
        bld: w.buildings.filter((b) => b.done).length,
        working: w.colonists.filter((c) => c.alive && c.state === 'working').length,
        food: w.resources.food, wood: w.resources.wood,
      };
    });
    console.log(`SHOT ${shot}: day=${info.day} season=${info.season} hour=${info.hour} pop=${info.pop} bld=${info.bld} working=${info.working} food=${info.food} wood=${info.wood}`);
    await shotPage.screenshot({ path: `${ROOT}screenshots/${shot === 'colony' ? '1-colony' : shot === 'harvest' ? '2-harvest' : shot === 'night' ? '3-night' : '4-winter'}.jpg`, type: 'jpeg', quality: 82 });
    await shotPage.close();
  }
  for (const f of ['1-colony.jpg', '2-harvest.jpg', '3-night.jpg', '4-winter.jpg']) {
    const sz = statSync(`${ROOT}screenshots/${f}`).size;
    check(`screenshot ${f} <= 256 KiB`, sz <= 262144, `${Math.round(sz / 1024)} KiB`);
  }

  // ---- autopilot full game ----
  const auto = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  auto.on('pageerror', (e) => errors.push('autoplay pageerror: ' + e.message));
  auto.on('console', (m) => { if (m.type() === 'error') errors.push('autoplay console: ' + m.text()); });
  await auto.goto(`${BASE}/?autoplay=1`, { waitUntil: 'networkidle' });
  // 28 days * 45s / 3x = 420s real; poll for the ending.
  let final = null;
  for (let i = 0; i < 46; i++) {
    await auto.waitForTimeout(10000);
    final = await auto.evaluate(() => {
      const w = window.__game.world;
      return { over: w.over, won: w.won, day: w.day, pop: w.colonists.filter((c) => c.alive).length, reason: w.overReason };
    });
    if (final.over) break;
    if (i % 6 === 5) console.log(`autoplay ... day=${final.day} pop=${final.pop}`);
  }
  check('autoplay reaches an ending', final && final.over, JSON.stringify(final));
  if (final) check('autoplay wins', final.won === true, final.reason || '');
  await auto.close();
} finally {
  console.log(errors.length ? `ERRORS (${errors.length}):\n` + errors.join('\n') : 'ERRORS: none (0 console/page/network errors)');
  await browser.close();
  server.kill();
}
