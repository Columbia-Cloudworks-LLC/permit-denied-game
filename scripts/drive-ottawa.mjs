// In an isolated, offline Playwright profile, drive from Wellington Street
// to the canal, the market and Gatineau using just standard touch controls.
import { launch, openGame } from './perf/launch.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { ottawaSave } from './ottawa-save.mjs';

const browser = await launch(!!process.env.EDGE);
const out = process.env.OUT || 'artifacts/ottawa';
await mkdir(out, { recursive: true });
try {
  const { page, errors } = await openGame(
    browser,
    {
      origin: 'http://127.0.0.1:' + (process.env.PORT || 5360),
      dev: !process.env.PREVIEW,
      revision: 'local',
      prepare: ottawaSave,
    },
    'mode=challenge&destination=gn-6094817&season=summer&weather=clear&daylight=midday',
  );
  page.on('console', (m) => {
    if (m.text().startsWith('DRIVE')) console.log(m.text());
  });
  const r = await page.evaluate(() => {
    const g = window.game;
    g.startRecording();
    const d = g.dozer,
      jobs = g.projects.projects,
      locks = g.town.ottawaLocks;
    if (
      d.x !== 461 ||
      d.y !== 733 ||
      g.elapsed !== 0 ||
      g.mode !== 'play' ||
      g.loadout.blade ||
      g.loadout.aux ||
      g.loadout.topSpeed !== 8.6 ||
      g.loadout.resistanceCut ||
      g.loadout.bladeWidthMul !== 1 ||
      Object.values(g.loadout.survival).some(Boolean)
    )
      throw Error('Expected stock rig on Wellington');
    const legs = [
      [],
      [
        [508, 723],
        [588, 723],
        [594, 715],
        [594, 691],
        [594, 594],
        [594, 518],
      ],
      [
        [594, 501],
        [716, 501],
        [716, 605],
        [776, 605],
      ],
      [
        [776, 615],
        [716, 615],
        [716, 501],
        [550, 501],
        [550, 160],
        [460, 160],
        [427, 151],
      ],
    ];
    const history = [],
      times = {};
    let previous = '',
      stuck = 0,
      reverse = 0,
      tries = 0,
      lastX = d.x,
      lastY = d.y,
      cool = false;
    const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    for (let f = 0; g.mode === 'play' && f < 45000; f++) {
      if (!(f % 6)) {
        const q = jobs.findIndex((j) => !j.done),
          leg = legs[q] || [];
        const b = jobs[q]?.parts[0]?.building;
        while (leg.length && Math.hypot(d.x - leg[0][0], d.y - leg[0][1]) < 2.1) leg.shift();
        const next = locks.chambers.find((c) => !c.tripped);
        let [x, y] =
          leg[0] || (b ? [b.x + (b.w * b.cellSize) / 2, b.y + (b.d * b.cellSize) / 2] : [594, next?.y ?? 510]);
        const aim = leg[0]?.join(',') || b?.name || 'winch';
        if (!leg.length && b) {
          let best = Infinity;
          for (const c of b.cells) {
            if (c.floor || c.state === 'gone' || c.state === 'falling') continue;
            const a = b.x + (c.gx + 0.5) * b.cellSize,
              k = b.y + (c.gy + 0.5) * b.cellSize;
            const score =
              Math.abs(Math.hypot(a - d.x, k - d.y) - 1.5) +
              1.2 * Math.abs(wrap(Math.atan2(k - d.y, a - d.x) - d.heading));
            if (score < best) {
              best = score;
              x = a;
              y = k;
            }
          }
        }
        const delta = wrap(Math.atan2(y - d.y, x - d.x) - d.heading);
        let steer = Math.max(-1, Math.min(1, delta * 3.4)),
          throttle = Math.abs(delta) > 1.05 ? 0 : 1;
        stuck = Math.hypot(d.x - lastX, d.y - lastY) < 0.075 ? stuck + 1 : 0;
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
        g.input.setTouch({ steer, throttle, blade: throttle > 0 && (!leg.length || q === 1) });
        if (previous !== aim || !(f % 600)) {
          const row = [
            g.elapsed.toFixed(1),
            aim,
            d.x.toFixed(1),
            d.y.toFixed(1),
            locks.tripped,
            locks.cleared,
            d.heat.toFixed(0),
            g.survival?.armor,
            g.survival?.engine,
          ];
          history.push(row);
          console.log('DRIVE ' + row.join(' '));
          previous = aim;
        }
      }
      g.step(1 / 60);
      for (const j of jobs) if (j.done) times[j.label] ??= g.elapsed;
    }
    g.input.reset();
    const replay = g.stopPlaythrough();
    if (!replay || replay.steps !== Math.round(g.elapsed * 60)) throw Error('Incomplete recording');
    return {
      mode: g.mode,
      win: g.campaign.complete,
      elapsed: g.elapsed,
      remaining: g.timeLeft,
      times,
      bonus: g.objectives.bonusPaid,
      locks: locks.cleared,
      discharged: locks.discharged,
      replay,
      history,
    };
  });
  const { history, replay, ...summary } = r;
  console.log(summary, errors);
  await writeFile(out + '/run.json', JSON.stringify({ ...summary, history, errors }, null, 2));
  await writeFile(out + '/ottawa.playthrough.json', JSON.stringify(replay));
  await page.evaluate(() => {
    const g = window.game;
    g.encore?.skip();
    g.draw(1 / 60);
    g.app.render();
  });
  await page.screenshot({ path: out + '/finish.png' });
  if (errors.length || !r.win || r.locks !== 8 || r.bonus !== 7000) process.exitCode = 1;
} finally {
  await browser.close();
}
