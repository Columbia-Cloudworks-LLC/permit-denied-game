// ATLAS_URL=http://localhost:4173 OUT=artifacts/atlas node scripts/bench-atlas.mjs production-quiet
// Explicit labels describe host conditions. The driver detects Vite development mode separately.
import { chromium } from 'playwright';
import { writeFile, mkdir } from 'node:fs/promises';
import { privacyTestSetup } from './privacy-test-setup.mjs';
import assert from 'node:assert/strict';

const name = process.argv[2] || 'sample';
const out = process.env.OUT || 'artifacts/atlas';
const url = process.env.ATLAS_URL || 'http://localhost:4173';
const runs = Number(process.env.ATLAS_RUNS || 3);
const duration = Number(process.env.ATLAS_MS || 3200);
// Restrict expensive endurance runs to the three continuous gestures plus rapid reversal.
// The default seven-scenario protocol and timings stay comparable with the original reports.
const sustained = process.env.ATLAS_SUSTAINED === '1';
const gestures = sustained ? ['wheel','pan','pinch','reverse'] : ['wheel','pan','scrub','combined','pinch','stateZoom','selection'];
const rates = (process.env.ATLAS_RATES || '1,4').split(',').map(Number);
assert.ok(runs >= 1 && duration >= 500 && rates.every(rate => rate >= 1));
await mkdir(out, { recursive: true });
const browser = await chromium.launch();
const viewport = { width: 1440, height: 900 };
const report = { name, url, runs, duration, viewport, gestures, chromium: browser.version(), samples: [], lifecycle: [], summary: [] };
const round = n => Math.round(n * 100) / 100;
const percentile = (a, q) => a.slice().sort((x,y) => x - y)[Math.max(0, Math.ceil(q * a.length) - 1)];
const median = a => percentile(a, 0.5);

async function sample({ kind, duration, sustained }) {
  const root = document.querySelector(kind === 'stateZoom' || kind === 'selection' ? '.atlas-sheet' : '.atlas-macro');
  const svg = root.querySelector('svg.atlas-map');
  const host = svg.closest('.atlas-viewport');
  const plate = svg.closest('.atlas-plate') ?? svg;
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const targets = Array.from(svg.querySelectorAll('[data-region-id]'));
  const pins = Array.from(root.querySelectorAll('[data-stop-id]:not(.sealed)'));
  const places = pins.length ? pins : Array.from(svg.querySelectorAll('[data-county-index]'));
  const rect = host.getBoundingClientRect();
  const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
  const pointer = (type, clientX, pointerId = 1) => host.dispatchEvent(new PointerEvent(type, {
    pointerId, clientX, clientY: y, bubbles: true, pointerType: kind === 'pinch' ? 'touch' : 'mouse'
  }));
  // A synthetic drag has no trailing browser click. In the sustained sequence the
  // next gesture can therefore start with the guard against accidental selection armed.
  if (sustained) root.querySelector('[data-zoom=reset]').click();
  root.querySelector('[data-zoom=reset]').click();
  if (kind === 'pan') for (let i = 0; i < 3; i++) root.querySelector('[data-zoom=in]').click();
  await wait(240);
  let writes = 0;
  const observer = new MutationObserver(records => writes += records.length);
  observer.observe(svg, { attributes: true, attributeFilter: ['viewBox'] });
  const tasks = [];
  const taskObserver = new PerformanceObserver(list => tasks.push(...list.getEntries().map(e => e.duration)));
  taskObserver.observe({ type: 'longtask' });
  const intervals = [];
  let i = 0, inputMs = 0, changes = 0, lastChange = -1e3, previous;
  if (kind === 'pan') pointer('pointerdown', x);
  if (kind === 'pinch') {
    pointer('pointerdown', x - 80);
    pointer('pointerdown', x + 80, 2);
  }
  const start = await frame();
  let last = start;
  while (last - start < duration) {
    const t = last - start;
    const before = performance.now();
    if (['wheel', 'combined', 'stateZoom', 'reverse'].includes(kind)) {
      for (let k = 0; k < 4; k++) {
        const half = kind === 'reverse' ? 160 : 800;
        const deltaY = t % (half * 2) < half ? -6 : 6;
        host.dispatchEvent(new WheelEvent('wheel', { clientX: x + 60, clientY: y + 45, deltaY, bubbles: true, cancelable: true }));
      }
    }
    if (kind === 'pan') {
      for (let k = 0; k < 4; k++) pointer('pointermove', x + 215 * Math.sin((t + k * 4) / 220));
    }
    if (kind === 'pinch') {
      const r = 146 - 66 * Math.cos(t / 295);
      const offset = 45 * Math.sin(t / 375);
      pointer('pointermove', x + offset - r);
      pointer('pointermove', x + offset + r, 2);
    }
    if (kind === 'scrub' || kind === 'combined') {
      const next = targets[i % targets.length];
      previous?.dispatchEvent(new PointerEvent('pointerout', { relatedTarget: next, bubbles: true }));
      next.dispatchEvent(new PointerEvent('pointerover', { relatedTarget: previous, bubbles: true }));
      previous = next;
    }
    if (kind === 'selection' && t - lastChange >= 180) {
      places[changes++ % Math.min(6, places.length)].dispatchEvent(new MouseEvent('click', { bubbles: true }));
      lastChange = t;
    }
    inputMs += performance.now() - before;
    const now = await frame();
    intervals.push(now - last);
    i++;
    last = now;
  }
  if (kind === 'pan' || kind === 'pinch') pointer('pointerup', x);
  if (kind === 'pinch') pointer('pointerup', x, 2);
  if (previous) previous.dispatchEvent(new PointerEvent('pointerout', { bubbles: true }));
  observer.disconnect();
  taskObserver.disconnect();
  if (kind === 'selection' && !root.querySelector('.county-card')) throw Error('No destination card');
  // Compare the geographical location at a fixed client point before and after refinement.
  const anchor = new DOMPoint(x + 60, y + 45).matrixTransform(svg.getScreenCTM().inverse());
  const stretch = new DOMMatrix(getComputedStyle(plate).transform).a;
  const started = performance.now();
  while (plate.style.willChange && performance.now() - started < 3000) await frame();
  if (plate.style.willChange) throw Error('Camera failed to settle');
  const settleMs = performance.now() - started;
  const settled = anchor.matrixTransform(svg.getScreenCTM());
  const driftPx = Math.hypot(settled.x - x - 60, settled.y - y - 45);
  return { intervals, inputMs, writes, tasks, stretch, settleMs, driftPx, changes };
}

try {
  const page = await browser.newPage({ viewport, hasTouch: true });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await privacyTestSetup(page);
  await page.routeWebSocket('**/*', () => {});
  await page.goto(url, { timeout: 90000 });
  report.build = await page.locator('script[src*="@vite/client"]').count() ? 'development' : 'production';
  const system = await browser.newBrowserCDPSession();
  const { gpu } = await system.send('SystemInfo.getInfo');
  report.graphics = { renderer: gpu.auxAttributes?.glRenderer, features: gpu.featureStatus, dpr: await page.evaluate(() => devicePixelRatio) };
  await system.detach();
  const cdp = await page.context().newCDPSession(page);
  const open = async () => {
    await page.locator('[data-menu-action=open-map]').click();
    await page.waitForSelector('.atlas-macro [data-region-id="US-IL"]');
    await page.waitForFunction(() => !document.querySelector('.atlas-flap'));
    await page.waitForTimeout(240);
  };
  const heap = async () => {
    // Playwright locators can leave inspected nodes in the DevTools console's handles.
    // Release those before measuring and distinguish live DOM from CDP's total nodes.
    await cdp.send('Runtime.discardConsoleEntries');
    await cdp.send('HeapProfiler.collectGarbage');
    return { liveElements: await page.evaluate(() => document.getElementsByTagName('*').length),
      heapMiB: round((await cdp.send('Runtime.getHeapUsage')).usedSize / 1048576), ...await cdp.send('Memory.getDOMCounters') };
  };
  await open();
  report.before = await heap();
  for (const rate of rates) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    for (let run = 1; run <= runs; run++) {
      for (const kind of gestures) {
        if (kind === 'stateZoom') {
          await page.locator('.atlas-macro [data-zoom=reset]').click();
          await page.locator('[data-region-id="US-IL"]').click();
          await page.locator('.atlas-macro .atlas-go').click();
          await page.waitForSelector('.atlas-sheet');
          await page.waitForFunction(() => !document.querySelector('.atlas-flap'));
        }
        const { intervals, inputMs, writes, tasks, stretch, settleMs, driftPx, changes } = await page.evaluate(sample, { kind, duration, sustained });
        const ms = intervals.reduce((a,b) => a + b, 0);
        const row = { rate, run, kind, intervals: intervals.map(round), frames: intervals.length, ms: round(ms), fps: round(1000 * intervals.length / ms),
          p05fps: round(1000 / percentile(intervals, .95)), p50ms: round(median(intervals)), p95ms: round(percentile(intervals, .95)),
          p99ms: round(percentile(intervals,.99)), slow33: intervals.filter(t => t > 33.4).length, slow50: intervals.filter(t => t > 50).length,
          longTasks: tasks.length, longestTaskMs: Math.max(...tasks, 0), inputMs: round(inputMs), writes, changes,
          stretch: round(stretch), settleMs: round(settleMs), driftPx: round(driftPx) };
        console.log(rate, run, kind, row.fps, row.p95ms, row.driftPx);
        report.samples.push(row);

      }
      if (!sustained) await page.locator('.atlas-sheet [data-nav=back]').click();
      const t0 = performance.now();
      for (const query of ['nyc','chicago','san','il','zzzzz']) {
        await page.locator('.atlas-macro .find-stop').click();
        const input = page.locator('.place-finder input');
        await input.fill(query);
        await input.press('Escape');
        await page.waitForSelector('.place-finder', { state: 'detached' });
      }
      const t1 = performance.now();
      await page.setViewportSize({ width: 768, height: 1024 });
      await page.waitForTimeout(200);
      await page.setViewportSize(viewport);
      await page.waitForTimeout(200);
      const t2 = performance.now();
      await page.locator('.atlas-macro [data-nav=back]').click();
      await open();
      report.lifecycle.push({ rate, run, searches: 5, searchMs: round(t1 - t0), resizeMsIncluding400msWait: round(t2 - t1),
        roundTripMsIncluding240msWait: round(performance.now() - t2), ...await heap() });
      await writeFile(out + '/bench-' + name + '.json', JSON.stringify(report, null, 2));
    }
    for (const kind of new Set(report.samples.map(s => s.kind))) {
      const rows = report.samples.filter(s => s.kind === kind && s.rate === rate);
      const summary = { rate, kind };
      for (const key of ['fps','p05fps','p50ms','p95ms','p99ms','slow33','slow50','longTasks','inputMs','writes','settleMs']) summary[key] = median(rows.map(s => s[key]));
      summary.maxDriftPx = Math.max(...rows.map(s => s.driftPx));
      report.summary.push(summary);
    }
  }
  // Persist all traces before signalling failures so a regression can be diagnosed.
  console.table(report.summary);
  await writeFile(out + '/bench-' + name + '.json', JSON.stringify(report, null, 2));
  assert.deepEqual(errors, []);
  for (const row of report.samples) {
    assert.ok(row.driftPx < 1, row.kind + ' settlement shifted the map by ' + row.driftPx + ' px');
  }
} finally {
  await browser.close();
}
