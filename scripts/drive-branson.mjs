// Drive the real challenge at 60 Hz. Only the touch controls affect the run.
import { launch, openGame } from './perf/launch.mjs';
import { mkdir, writeFile } from 'node:fs/promises';

const browser = await launch(false);
const origin = 'http://127.0.0.1:' + (process.env.PORT || '5293');
const out = process.env.OUT || 'artifacts/branson-run';
await mkdir(out, { recursive: true });
try {
  const { page, errors, meta } = await openGame(
    browser,
    { origin, dev: true, revision: 'local' },
    'mode=challenge&destination=gn-4378219&season=summer&weather=clear&daylight=midday',
  );
  page.on('console', (m) => {
    if (m.text().startsWith('DRIVE')) console.log(m.text());
  });
  const result = await page.evaluate(() => {
    const g = window.game;
    g.startRecording(); // A fresh start, before the first control input.
    const d = g.dozer,
      jobs = g.projects.projects;
    const start = [d.x, d.y, g.timeLeft, g.elapsed];
    if (
      g.loadout.blade ||
      g.loadout.aux ||
      g.loadout.bladeWidthMul !== 1 ||
      g.loadout.topSpeed !== 8.6 ||
      g.loadout.resistanceCut !== 0 ||
      g.loadout.salvageMul !== 1 ||
      Object.values(g.loadout.survival).some(Boolean)
    )
      throw Error('Expected a stock rig');
    if (g.mode !== 'play' || g.elapsed !== 0 || g.timeLeft !== 420 || d.x !== 6 || d.y !== 76)
      throw Error(JSON.stringify(start));
    const parts = jobs.flatMap((j) => j.parts);
    // Keep the blade moving toward standing ground-floor cells, then reverse
    // out of stalled pushes. Reassess the route ten times per simulated second.
    const times = {},
      history = [];
    let stuck = 0,
      reverse = 0,
      tries = 0,
      lastX = d.x,
      lastY = d.y,
      cool = false;
    const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    const round = (x) => Math.round(x * 100) / 100;
    // Trace entries record the active site, progress and machine condition.
    let aim = '',
      peakHeat = 0,
      peakTrack = 0;
    for (let frame = 0; frame < 25200 && g.mode === 'play'; frame++) {
      if (frame % 6 === 0) {
        const part = parts.find((p) => !p.done),
          b = part?.building;
        let x = 37,
          y = 76;
        const barrier = g.projects.noticeTarget;
        if (barrier || frame === 0) {
          aim = '76';
          if (barrier && d.x > barrier.x + 1) {
            x = barrier.x + 0.7;
            y = barrier.y + 0.14;
          }
        } else if (b) {
          aim = b.name;
          x = b.x + (b.w * b.cellSize) / 2;
          y = b.y + (b.d * b.cellSize) / 2;
          let best = Infinity;
          for (const c of b.cells) {
            if (c.floor || c.state === 'gone' || c.state === 'falling') continue;
            const px = b.x + (c.gx + 0.5) * b.cellSize,
              py = b.y + (c.gy + 0.5) * b.cellSize;
            const r = Math.hypot(px - d.x, py - d.y);
            const score =
              Math.abs(r - 1.5) + 1.2 * Math.abs(wrap(Math.atan2(py - d.y, px - d.x) - d.heading));
            if (score < best) {
              best = score;
              x = px;
              y = py;
            }
          }
        }
        // Leave the Palace via the north lot, clear of the restroom wing.
        if (b?.archetypeId === 'bmo-liner' && d.x < 120) {
          x = 123;
          y = 52;
        }
        const delta = wrap(Math.atan2(y - d.y, x - d.x) - d.heading);
        let steer = Math.max(-1, Math.min(1, delta * 3.4)),
          throttle = Math.abs(delta) > 1.05 ? 0 : 1;
        if (Math.hypot(d.x - lastX, d.y - lastY) < 0.075) stuck++;
        else stuck = 0;
        lastX = d.x;
        lastY = d.y;
        if (stuck > 10) {
          reverse = 7;
          tries++;
          stuck = 0;
        }
        if (d.heat > 80 || d.track > 82) cool = true;
        if (d.heat < 45 && d.track < 45) cool = false;
        if (reverse > 0) {
          reverse--;
          steer = tries % 2 ? 0.52 : -0.52;
          throttle = -1;
        }
        if (cool) throttle = 0;
        const blade = throttle > 0;
        g.input.setTouch({ steer, throttle, blade });
        if (frame % 600 === 0 || history.at(-1)?.[1] !== aim) {
          const line = [
            round(g.elapsed),
            aim,
            round(d.x),
            round(d.y),
            round(part?.progress ?? 1),
            g.survival?.armor,
            g.survival?.engine,
            round(d.heat),
            round(d.track),
            g.projects.extras[0].detail(),
          ];
          history.push(line);
          console.log('DRIVE ' + JSON.stringify(line));
        }
      }
      g.step(1 / 60);
      peakHeat = Math.max(peakHeat, d.heat);
      peakTrack = Math.max(peakTrack, d.track);
      for (const j of jobs) if (j.done) times[j.label] ??= round(g.elapsed);
    }
    g.input.reset();
    const replay = g.stopPlaythrough();
    if (!replay || replay.steps !== Math.round(g.elapsed * 60)) throw Error('Incomplete recording');
    return {
      start,
      stock: g.loadout,
      death: g.death,
      mode: g.mode,
      win: g.campaign.complete,
      elapsed: round(g.elapsed),
      remaining: round(g.timeLeft),
      times,
      extras: g.projects.extras.map((e) => [e.text, e.detail(), e.earned() ? e.cash : 0]),
      bonus: g.objectives.bonusPaid,
      peakHeat,
      peakTrack,
      history,
      replay,
    };
  });
  const { replay, ...report } = result;
  const { history, ...summary } = report;
  await writeFile(out + '/branson.playthrough.json', JSON.stringify(replay));
  console.log(summary, errors);
  await writeFile(out + '/run.json', JSON.stringify({ meta, errors, ...report }, null, 2));
  await page.evaluate(() => {
    const g = window.game;
    g.encore?.skip();
    g.draw(1 / 60);
    g.app.render();
  });
  await page.screenshot({ path: out + '/finish.png' });
  if (
    errors.length ||
    !result.win ||
    result.elapsed >= 420 ||
    Object.keys(result.times).length !== 5 ||
    result.extras[0][2] !== 5000
  )
    process.exitCode = 1;
} finally {
  await browser.close();
}
