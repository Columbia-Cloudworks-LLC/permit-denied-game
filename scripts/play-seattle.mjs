// Start Vite on port 5286, then run node scripts/play-seattle.mjs [--rain] [standard ship process climate mercer].
// Rows in log are event, seconds, x, y, heading (rad), heat, track wear and engine health.
// Full challenge runs in fresh browser contexts. All motion uses the game's
// touch controls, including braking, backing away and lining up the next hit.
import { launch, openGame } from './perf/launch.mjs';

const routes = {
  standard: [[84, 134], [96, 134], 'box'],
  ship: [[58, 134], [58, 183], 'bow', 'mid', 'stern'],
  process: [[84, 134], [84, 185], 'county'],
  climate: [[84, 134], [84, 104], [117, 104], 'sphere', 'sphere', 'sphere'],
  mercer: [
    [84, 134],
    [84, 44],
    [136, 44],
    [136, 14],
    [157, 14],
    'barrier',
    'barrier',
    'barrier',
    'signal',
    'signal',
    'signal',
    'signal',
    'signal',
    'signal',
  ],
};

function drive(route) {
  const g = window.game,
    d = g.dozer;
  const kit = g.loadout;
  if (
    kit.blade ||
    kit.aux ||
    kit.turnMul !== 1 ||
    kit.bladeWidthMul !== 1 ||
    kit.resistanceCut ||
    kit.salvageMul !== 1 ||
    Object.values(kit.survival).some(Boolean)
  ) {
    throw Error('Expected the unmodified stock dozer');
  }
  if (g.mode !== 'play' || d.x !== 19 || d.y !== 134 || g.elapsed !== 0 || g.loadout.topSpeed !== 8.6)
    throw Error('Unexpected start ' + JSON.stringify([g.mode, d.x, d.y, g.elapsed, g.loadout]));
  const clock = g.timeLeft;
  const parts = g.projects.projects.flatMap((p) => p.parts);
  const log = [];
  const record = (label) =>
    log.push(
      [label, g.elapsed, d.x, d.y, d.heading, d.heat, d.track, g.survival?.engine].map((v) =>
        typeof v === 'number' ? +v.toFixed(1) : v,
      ),
    );
  record('start');
  let tick = 0,
    cooling = false;
  const run = (throttle, steer, blade) => {
    g.input.setTouch({ throttle, steer, blade });
    for (let j = 0; j < 4 && g.mode === 'play'; j++) {
      g.step(1 / 60);
      tick++;
      if (tick % 300 === 0) record('drive');
    }
  };
  for (const step of route) {
    if (g.mode !== 'play') break;
    const b =
      typeof step === 'string'
        ? parts.find((p) => !p.done && p.building.archetypeId === 'sea-' + step)?.building
        : null;
    if (!b && typeof step === 'string') continue;
    const [x, y] = b ? [b.x + (b.w * b.cellSize) / 2, b.y + (b.d * b.cellSize) / 2] : step;
    const start = tick;
    let lastX = d.x,
      lastY = d.y,
      stuck = 0,
      reverse = 0;
    while (g.mode === 'play' && tick - start < 60 * (b ? 35 : 28)) {
      if (b && b.coreCollapse?.phase !== 'standing') {
        if (b.fullyDown || b.retired) break;
        run(0, 0, false);
        continue;
      }
      const dist = Math.hypot(x - d.x, y - d.y);
      if (!b && dist < 1.65) break;
      const theta = Math.atan2(y - d.y, x - d.x) - d.heading;
      const angle = Math.atan2(Math.sin(theta), Math.cos(theta));
      const steer = Math.max(-1, Math.min(1, angle * 2.6));
      if (d.heat > 78) cooling = true;
      if (d.heat < 38) cooling = false;
      if (cooling) {
        run(0, 0, false);
        continue;
      }
      if (reverse > 0) {
        reverse--;
        run(-1, 0, false);
        continue;
      }
      if (Math.hypot(lastX - d.x, lastY - d.y) < 0.35 && Math.abs(angle) < 0.65) stuck++;
      else {
        lastX = d.x;
        lastY = d.y;
        stuck = 0;
      }
      if (stuck > (b ? 75 : 33)) {
        stuck = 0;
        reverse = 13;
        continue;
      }
      const throttle = Math.abs(angle) > 0.86 ? 0 : b ? 1 : Math.min(1, dist / 6);
      run(throttle, steer, throttle > 0);
    }
    record(b ? step + '@' + b.x : step.join(','));
  }
  g.input.reset();
  record('end');
  return {
    job: g.arcade.job,
    weather: g.town.weather.condition,
    clock,
    won: g.campaign.complete,
    remaining: +g.timeLeft.toFixed(2),
    death: g.death,
    elapsed: +g.elapsed.toFixed(2),
    log,
    targets: parts.map((p) => [p.building.archetypeId, p.done]),
    bonus: g.objectives.bonusPaid,
  };
}

const browser = await launch(false);
try {
  const rain = process.argv.includes('--rain');
  const jobs = process.argv.slice(2).filter((arg) => arg !== '--rain');
  for (const key of jobs) if (!Object.hasOwn(routes, key)) throw Error('Unknown contract ' + key);
  const queue = jobs.length ? jobs : Object.keys(routes);
  async function worker() {
    while (queue.length) {
      const key = queue.shift();
      const query = new URLSearchParams({
        mode: 'challenge',
        destination: 'gn-5809844',
        season: rain ? 'spring' : 'summer',
        weather: rain ? 'precip' : 'clear',
        contract: key,
      });
      const { page, errors } = await openGame(
        browser,
        { origin: 'http://127.0.0.1:5286', dev: true, revision: 'local' },
        query.toString(),
      );
      const result = await page.evaluate(drive, routes[key]);
      console.log(JSON.stringify({ ...result, errors }));
      if (
        result.job !== key ||
        result.weather !== query.get('weather') ||
        !result.won ||
        result.remaining <= 0 ||
        result.targets.some((t) => !t[1]) ||
        errors.length
      )
        process.exitCode = 1;
      await page.context().close();
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, queue.length) }, worker));
} finally {
  await browser.close();
}
