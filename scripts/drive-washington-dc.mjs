// Drive the real challenge at 60 Hz. Only the touch controls affect the run.
import { districtSave } from './district-save.mjs';
import { launch, openGame } from './perf/launch.mjs';
import { mkdir, writeFile } from 'node:fs/promises';

const browser = await launch(false);
const origin = 'http://127.0.0.1:' + (process.env.PORT || '5297');
const out =
  process.env.OUT ||
  (process.argv.includes('--sweep') ? 'artifacts/washington-dc-sweep' : 'artifacts/washington-dc-run');
await mkdir(out, { recursive: true });
try {
  const { page, errors, meta } = await openGame(
    browser,
    { origin, dev: !process.argv.includes('--preview'), revision: 'local', prepare: districtSave },
    'mode=challenge&destination=gn-4140963&season=summer&weather=clear&daylight=midday',
  );
  page.on('console', (m) => {
    if (m.text().startsWith('DRIVE')) console.log(m.text());
  });
  const sweep = process.argv.includes('--sweep');
  const result = await page.evaluate((sweep) => {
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
    if (g.mode !== 'play' || g.elapsed !== 0 || d.x !== 710 || d.y !== 56) throw Error(JSON.stringify(start));
    const parts = jobs.flatMap((j) => j.parts);
    const legs = [
      [],
      [
        [775, 83],
        [832, 109],
        [990, 142],
        [990, 163],
        [1000, 163],
        [999, 169],
      ],
      [
        [1071, 164],
        [1036, 164],
        [1036, 808],
        [1022, 813],
        [1022, 821],
      ],
      [
        [1041, 812],
        [930, 812],
        [888, 812],
        [888, 570],
        [700, 570],
        [700, 509],
      ],
    ];
    const detour = [
      [710, 59],
      [710, 163],
      [710, 305],
      [621, 305],
      [621, 311],
    ];
    const boards = g.town.buildings.filter((b) => b.archetypeId === 'dc-price').sort((a, b) => b.x - a.x);
    const big = g.town.buildings.find((b) => b.archetypeId === 'dc-hoover');
    let returnToStreet = sweep;
    if (sweep) legs[1].splice(0, 1, [710, 305], [710, 109], [778, 109]);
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
    for (let frame = 0; frame <= start[2] * 60 + 600 && g.mode === 'play'; frame++) {
      if (frame % 6 === 0) {
        const part = parts.find((p) => !p.done);
        const q = jobs.findIndex((j) => !j.done);
        const bonus =
          sweep &&
          q === 1 &&
          (boards.find((b) => !b.fullyDown && !b.retired && b.cells.some((c) => c.state !== 'gone' && !c.floor)) ||
            (g.projects.extras[5].detail() !== '100%' && !big.fullyDown && !big.retired && big));
        const b = bonus || part?.building;
        let x = d.x,
          y = d.y;
        if (returnToStreet && q === 1 && !bonus) {
          // Leave a settled site through the nearest side. Driving diagonally
          // back across fresh rubble can beach the tracks on the long block.
          const left = big.x - 8,
            right = big.x + big.cellSize * big.w + 8,
            below = big.y + big.cellSize * big.d + 7,
            above = big.y - 5;
          const side = d.x < (left + right) / 2 ? left : right;
          if (Math.abs(d.y - below) < Math.abs(d.x - side)) legs[1].unshift([d.x, below]);
          else if (Math.abs(d.y - above) < Math.abs(d.x - side))
            legs[1].unshift([d.x, above], [right, above], [right, below]);
          else legs[1].unshift([side, d.y], [side, below]);
          returnToStreet = false;
        }
        const leg = bonus ? detour : (legs[q] ?? []);
        while (leg.length && Math.hypot(d.x - leg[0][0], d.y - leg[0][1]) < 2.35) leg.shift();
        if (leg.length) {
          [x, y] = leg[0];
          aim = x + ',' + y;
        } else if (b) {
          aim = b.name;
          x = b.x + (b.w * b.cellSize) / 2;
          y = b.y + (b.d * b.cellSize) / 2;
          let best = Infinity;
          for (const c of b.cells) {
            if (c.floor || c.state === 'gone' || c.state === 'falling') continue;
            let px = b.x + (c.gx + 0.5) * b.cellSize,
              py = b.y + (c.gy + 0.5) * b.cellSize;
            // On long walls the middle of the tile is several metres inside
            // the open bay. Steer toward the actual standing face instead.
            if (b === big) {
              const distance = b.cellSize * 0.5 - 0.09;
              if (c.role === 'column' && c.cladding?.hp === 0) py += (c.gy === b.d - 1 ? 1 : -1) * (distance - 0.09);
              else if (c.exterior.north || c.exterior.south) py += c.exterior.north ? -distance : distance;
              else px += c.exterior.east && !c.exterior.west ? distance : -distance;
            }
            const r = Math.hypot(px - d.x, py - d.y);
            const score = Math.abs(r - 1.5) + 1.2 * Math.abs(wrap(Math.atan2(py - d.y, px - d.x) - d.heading));
            if (score < best) {
              best = score;
              x = px;
              y = py;
            }
          }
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
            b === big ? g.projects.extras[5].detail() : round(part?.progress ?? 1),
            g.survival?.armor,
            g.survival?.engine,
            round(d.heat),
            round(d.track),
            g.projects.extras[0].detail(),
            b === big ? big.cells.filter((c) => !c.floor && c.state !== 'gone').length : null,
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
      earned: g.objectives.extras.filter((e) => e.done).length,
      peakHeat,
      peakTrack,
      history,
      replay,
    };
  }, sweep);
  const { replay, ...report } = result;
  const { history, ...summary } = report;

  console.log(summary, errors);
  await writeFile(out + '/run.json', JSON.stringify({ meta, errors, ...report }, null, 2));
  await page.evaluate(() => {
    const g = window.game;
    g.encore?.skip();
    g.draw(1 / 60);
    g.app.render();
  });
  await page.screenshot({ path: out + '/finish.png' });
  await writeFile(out + '/washington-dc.playthrough.json', JSON.stringify(replay));
  if (
    errors.length ||
    !result.win ||
    (sweep && (result.earned !== 10 || result.bonus !== 16650)) ||
    result.remaining <= 0 ||
    Object.keys(result.times).length !== 4 ||
    result.extras[0][2] !== 1800
  )
    process.exitCode = 1;
} finally {
  await browser.close();
}
