// Run node scripts/capture-cascade.mjs for keyframes or add --film.
import { createServer } from 'vite';
import { launch, openGame } from './perf/launch.mjs';
import { writeFile, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
// Only the breaches, initial spark and driving inputs are staged. Never
// force a collapse, pick a flow vector or clear fires from the recording.
async function stage() {
  const { town: t, renderer: r, app, dozer: d } = game;
  r.airlift?.landForRecording();
  await game.ensureResponse();
  const { spawnAsset } = await import('/src/world/catalog.ts');
  const { igniteCell } = await import('/src/sim/hazards.ts');
  const { worldToScreen } = await import('/src/world/iso.ts');
  const { heightAt } = await import('/src/world/elevation.ts');
  const center = (b) => [b.x + (b.w * b.cellSize) / 2, b.y + (b.d * b.cellSize) / 2];
  const xy = (x, y) => (t.network.grade ? heightAt(t.network.grade, x, y) : 0);
  const locate = (x, y, z, zoom) => {
    const p = worldToScreen(x, y, z);
    r.zoom = zoom;
    r.camX = p.x * zoom;
    r.camY = p.y * zoom;
  };
  const park = (x, y, a = 0) =>
    Object.assign(d, { x, y, heading: a, vx: 0, vy: 0, bladeDown: true, elev: xy(x, y) });
  const { createBuildingFromArchetype: make, applyCellDamage } = await import('/src/structure/building.ts');
  const { siloCells } = await import('/src/structure/silos.ts');
  const X = 40,
    Y = 3;
  t.buildings = t.buildings.filter(
    (b) => b.x > X + 25 || b.x + b.w * b.cellSize < X - 32 || b.y > Y + 26 || b.y + b.d * b.cellSize < Y - 26,
  );
  t.props = t.props.filter((p) => p.x > X + 25 || p.x < X - 32 || p.y > Y + 26 || p.y < Y - 26);
  const prop = (id, x, y, a = 0, v = 0, size = undefined) => {
    const p = spawnAsset(id, X + x, Y + y, a, v, size);
    p.elev = xy(p.x + p.w / 2, p.y + p.d / 2);
    t.props.push(p);
    return p;
  };
  const build = (id, x, y, label) => {
    const b = make(id, label, X + x, Y + y);
    b.elev = xy(...center(b));
    t.buildings.push(b);
    return b;
  };
  const b = build('elevated-water-tower', 0, 0, 'SWIFT CURRENT');

  const elev = build('prairie-elevator', -25.45, -2.85, 'PRAIRIE POOL');
  const barn = build('gable-barn', -1.78, -13.24, 'NORTH FIELD');
  for (let i = 0; i < 17; i++) prop(i % 3 ? 'pine' : 'oak', -26 + 3.3 * i, -16.4 - Math.sin(i) * 1.8, 0, i % 4);
  for (let i = 0; i < 6; i++) prop('hay-bale-round', -17 + 2 * i, 12.8 + Math.sin(i) * 0.34, 0.14 * i, i % 3);
  prop('tractor', 10.16, -2.15, 1.6);
  prop('hay-bale-round', 4.46, -1.44);
  prop('hay-bale-round', 5.62, -1.44);
  for (let i = 0; i < 8; i++) prop('fence', 13.51, -10 + i * 1.14, Math.PI / 2, 0, { w: 1.11, d: 0.18 });
  t.ground.push({ x: X - 26.5, y: Y - 14.55, w: 38.9, d: 23.8, z: 0, heading: 0, cover: 'lot', seed: 345 });
  const go = (throttle, blade = true) => (
    game.input.setTouch({ throttle, steer: 0, blade }),
    (game.input.blade = () => blade)
  );
  park(X + 0.575, Y + 11.42, -Math.PI / 2);
  t.siteRevision++;
  t.visualRevision++;
  r.invalidate();

  let tick = 0,
    impact = -1,
    firstWet = -1,
    clear = -1,
    peak = 0,
    hay = false,
    baseline,
    initial,
    peakLoad = 0;
  const inventory = () => {
    const m = {};
    const add = (k, h) => (m[k] = (m[k] ?? 0) + 0.25 * h);
    for (const c of t.loose.cells.values())
      if (c.mix) for (const [k, h] of c.mix) add(k, h);
      else add(c.kind, c.h);
    for (const p of t.loose.cargo) add(p.kind, p.h);
    return m;
  };
  const spill = (i) => {
    const bin = elev.silos[i];
    for (const c of siloCells(elev, bin)) {
      const a = c.silo.angle;
      if (Math.sin(a) > 0.65) applyCellDamage(elev, c, 9999, 0, 1, game.particles, []);
    }
  };

  window.advance = (n) => {
    while (tick < n) {
      if (tick === 140) igniteCell(t, barn, barn.grid[0][3][barn.d - 1], 15);
      if (tick === 1) spill(3);
      if (tick === 24) spill(4);
      if (tick === 48) spill(5);
      if (tick === 34) go(1);
      if (tick === 209) go(-1, false);
      if (tick === 320) go(0, false);

      if (b.elevatedTank.progress > 0.95 && !baseline) {
        baseline = new Set(t.loose.cells.keys());
        initial = inventory();
      }
      game.step(1 / 60);
      tick++;
      const h = t.hazards;
      if (impact < 0 && b.elevatedTank.phase === 'gone') impact = tick;
      if (impact < 0) peak = Math.max(peak, h?.fires.length ?? 0);
      if (h?.burn.hot.some((a) => a.fuel === 'hay' && a.prop !== undefined)) hay = true;
      if ((t.water?.putOut ?? 0) > 0 && firstWet < 0) firstWet = tick;
      if (firstWet > 0 && h) {
        if (h.fires.length + h.burn.hot.length + h.pools.length) clear = -1;
        else if (clear < 0) clear = tick;
      }
      if (initial) {
        const now = inventory();
        for (const k of Object.keys(initial))
          if (!(Math.abs(now[k] - initial[k]) < 1e-7)) throw Error('Inventory changed ' + k + ' at ' + tick);
        peakLoad = Math.max(
          peakLoad,
          t.loose.cargo.reduce((a, p) => a + p.h * 0.25, 0),
        );
      }
    }
    const ease = (a, b) => {
      const u = Math.min(1, Math.max(0, (n - a) / (b - a)));
      return u * u * (3 - 2 * u);
    };
    const push = ease(30, 227),
      tight = ease(205, 342),
      out = ease(355, 434),
      wash = ease(429, 606),
      end = ease(585, 715);
    locate(
      X - 6.3 + 6.55 * push + 1.36 * tight - 1.8 * out - 3.23 * wash + 1.2 * end,
      Y - 0.15 + 2.23 * push - 1.77 * tight + 0.22 * out + 2.67 * wash - 1.28 * end,
      xy(X, Y) + 4.14 - 1.05 * push - 1.68 * tight - 0.22 * out - 0.65 * wash + 1.47 * end,
      1.12 + 0.71 * push + 0.37 * tight - 0.46 * out + 0.41 * wash - 0.54 * end,
    );
    r.cashPopups.root.visible = false;
    r.landmarkPin.visible = r.hqPin.visible = false;
    r.layout(1600, 900, 0, 0);
    r.draw(t, d, game.particles, game.birds, 1 / 24);
    app.render();
    if (app.renderer.gl?.getError()) throw Error('Rendering error ' + n);
    let outside = 0;
    if (baseline) for (const [k, c] of t.loose.cells) if (!baseline.has(k)) outside += 0.25 * c.h;
    const stats = {
      tick,
      peak,
      hay,
      impact,
      firstWet,
      clear,
      peakLoad,
      outside,
      initial,
      carrying: t.loose?.cargo.length,
      flames: t.hazards?.fires.length,
    };
    return [app.canvas.toDataURL('image/jpeg', 0.963), stats];
  };
}
const film = process.argv.includes('--film');
const dir = process.cwd() + '/artifacts/cascade/' + (film ? 'film' : 'keys');
await mkdir(dir, { recursive: true });
const server = await createServer({ server: { host: '127.0.0.1', port: 5366, strictPort: false, hmr: false } });
await server.listen();
let browser;
try {
  browser = await launch(false);
  const { page, errors } = await openGame(
    browser,
    { origin: server.resolvedUrls.local[0], dev: true },
    'mode=sandbox&destination=gn-6160603&season=autumn&weather=clear&daylight=golden-hour&traffic=normal&debug=1',
  );
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.evaluate(stage);
  const frames = [];
  for (let i = 0; i < 144; i++) frames.push(Math.round(i * 2.5));
  for (let i = 360; i < 444; i++) frames.push(i);
  for (let i = 0; i < 109; i++) frames.push(Math.round(444 + i * 2.5));
  const keys = [0, 78, 158, 220, 288, 350, 383, 407, 444, 474, 537, 607, 714];
  for (const [i, n] of (film ? frames : keys).entries()) {
    const [pic, m] = await page.evaluate((n) => window.advance(n), n);
    console.log(i, JSON.stringify(m));
    await writeFile(
      dir + '/' + String(film ? i : n).padStart(4, '0') + '.jpg',
      Buffer.from(pic.split(',')[1], 'base64'),
    );
    if (
      n === 714 &&
      !(
        m.peak >= 3 &&
        m.hay &&
        m.impact > 0 &&
        m.firstWet > m.impact &&
        m.clear >= m.firstWet &&
        m.clear < 560 &&
        m.peakLoad > 1 &&
        m.outside > 2 &&
        m.carrying === 0
      )
    )
      throw Error('Cascade failed ' + JSON.stringify(m));
  }
  if (errors.length) throw Error(errors.join('\n'));
  if (film)
    execFileSync(
      'ffmpeg',
      [
        '-nostdin',
        '-y',
        '-loglevel',
        'error',
        '-framerate',
        '24',
        '-i',
        '%04d.jpg',
        '-frames:v',
        String(frames.length),
        '-c:v',
        'libx264',
        '-threads',
        '5',
        '-preset',
        'veryfast',
        '-crf',
        '16',
        '-vf',
        'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
        '-colorspace',
        'bt709',
        '-movflags',
        '+faststart',
        'CASCADE.mp4',
      ],
      { cwd: dir },
    );
} finally {
  await browser?.close();
  await server.close();
}
