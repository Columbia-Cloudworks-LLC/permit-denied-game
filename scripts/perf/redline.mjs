// Run with Node on the GPU host. Only the loopback preview gets the test bridge.
// Example: node scripts/perf/redline.mjs --edge --tag=local --live --check
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, join, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, openGame } from './launch.mjs';
import { setup } from './setup.mjs';
import { scenario } from './scenes.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const args = process.argv.slice(2);
const option = (key, def) => args.find((a) => a.startsWith('--' + key + '='))?.slice(key.length + 3) ?? def;
const tag = option('tag', 'run');
const cases = {
  chicago: { city: 'overview' },
  skyline: { city: 'street' },
  pan: { city: 'pan' },
  wabush: { id: 6174844, back: 5.8, side: 1.64, hold: 21 },
  rugby: { id: 5061221, back: 5.4, hold: 19, reverse: 52 },
  aurelia: { id: 4847460, back: 6, side: 1.68, hold: 19, reverse: 58 },
  dothan: { id: 4059102, site: 2, back: 5.15, hold: 11, reverse: 47, fuel: true },
};
const routes = option('routes', 'wabush').split(',');
if (!/^[\w-]+$/.test(tag) || routes.some((k) => !Object.hasOwn(cases, k))) throw Error('Bad route or tag');
const dist = resolve(root, option('dist', 'dist'));
const out = resolve('artifacts/redline', tag);
const types = {
  '.js': 'text/javascript',
  '.html': 'text/html',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.json': 'application/json',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.ico': 'image/x-icon',
};
const server = createServer(async (req, res) => {
  try {
    const name = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    const file = resolve(dist, name === '/' ? 'index.html' : '.' + name);
    if (!file.startsWith(dist + sep) || !['GET', 'HEAD'].includes(req.method)) throw Error();
    const bytes = await readFile(file);
    res.writeHead(200, {
      'Content-Type': types[extname(file)] || 'application/octet-stream',
      'Content-Length': bytes.length,
    });
    res.end(bytes);
  } catch {
    res.writeHead(404);
    res.end();
  }
});

// Align the machine with an ordinary generated site. Leave the actual impacts to Game.
async function align({ site = 0, back, side = 0, hold, reverse = 80, fuel = false, city }) {
  const { app, renderer: r, town: t, dozer: d } = game;
  r.airlift?.landForRecording();
  await game.ensureResponse();
  let source, pair, elapsed = 0;
  if (city === 'overview') game.lookAtTown();
  else if (city) {
    const x0 = d.x, y = d.y;
    game.aimCamera = () => {
      const x = x0 + 14 * Math.sin(elapsed * .32);
      r.zoom = city === 'pan' ? .52 : t.batchOverview ? .20 : .42;
      r.camX = (x - y) * 22 * r.zoom;
      r.camY = ((x + y) * 11 - (.4 + (t.network.grade ? game.ground(x,y) : 0)) * 14) * r.zoom;
    };
  } else {
    const { x, y, dx, dy, ids } = t.confluence[site];
    [source, pair] = ids.map((id) => t.props.find((p) => p.id === id));
    d.x = x + dx * back - dy * side;
    d.y = y + dy * back + dx * side;
    Object.assign(d, {
      heading: Math.atan2(-dy, -dx),
      vx: 0,
      vy: 0,
      bladeDown: true,
      elev: game.ground(d.x, d.y),
    });
    game.input.blade = () => true;
  }
  const raf = () => new Promise(requestAnimationFrame);
  game.input.setTouch({ throttle: 0, steer: 0, blade: true });
  for (let n = 0; n < 60; n++) {
    await raf();
    game.frame(0);
    app.render();
  }
  // Only CameraShake samples unseeded noise. Match its trauma envelope
  // with the same sequence so a subpixel lurch cannot swamp the diff.
  const shake = game.shake.step.bind(game.shake);
  let seed = 173;
  game.shake.step = (dt) => {
    const saved = Math.random;
    try {
      Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
      return shake(dt);
    } finally {
      Math.random = saved;
    }
  };
  const step = game.step.bind(game),
    draw = r.draw.bind(r);
  window.releaseRoute = () => {
    game.step = step;
    r.draw = draw;
    game.shake.step = shake;
  };
  const m = (window.drive = { first: -1, propane: -1, breach: -1, tick: 0, sim: 0, scene: 0 });
  game.step = (dt) => {
    if (!city) {
      if (m.first < 0 && source.broken) m.first = m.tick;
      if (m.propane < 0 && pair?.broken) m.propane = m.tick;
      if (m.breach < 0 && (fuel ? source.broken : t.loose?.sources.length)) m.breach = m.tick;
      const elapsed = m.breach < 0 ? -1 : m.tick - m.breach;
      game.input.setTouch({
        throttle: elapsed < hold ? 1 : elapsed < hold + reverse ? -1 : 0,
        steer: 0,
        blade: true,
      });
    }
    const start = performance.now();
    step(dt);
    m.sim += performance.now() - start;
    m.tick++;
  };
  r.draw = (...a) => {
    const ts = performance.now();
    draw(...a);
    m.scene = performance.now() - ts;
  };
  window.frameData = (dt) => {
    const s = performance.now(),
      prev = m.tick;
    m.sim = 0;
    m.scene = 0;
    elapsed += dt;
    game.frame(dt);
    const prep = performance.now();
    app.render();
    const end = performance.now();
    const h = t.hazards;
    return {
      tick: m.tick,
      n: m.tick - prev,
      sim: m.sim,
      scene: m.scene,
      submit: end - prep,
      cpu: end - s,
      dt,
      wet: t.water?.cells.size || 0,
      grain: t.loose?.cargo.length || 0,
      bank: t.loose?.cells.size || 0,
      pools: h?.pools.length || 0,
      hot: h?.burn.hot.length || 0,
      fires: h?.fires.length || 0,
      rubble: t.rubble.length,
      particles: game.particles.items.length,
      ejecta: game.particles.ejecta.length,
      rebuilt: r.stats.rebuilt,
      zoom: r.zoom,
      commands: r.stats.commands,
      collisionRebuilds: game.lastMetrics?.collisionRebuilds,
    };
  };
  window.signature = () => {
    const w = t.water,
      l = t.loose,
      h = t.hazards;
    const sample = (o) =>
      Object.entries(o).filter(
        ([, n]) => typeof n === 'number' || typeof n === 'string' || typeof n === 'boolean',
      );
    const state = [
      sample(d),
      ...t.vehicles.map(sample),
      ...t.buildings.map(sample),
      ...[
        w?.cells.values(),
        l?.cells.values(),
        l?.cargo,
        h?.pools,
        h?.fires,
        h?.burn.hot,
        t.rubble,
        game.particles.items,
        game.particles.ejecta,
      ].map((list) => Array.from(list ?? [], sample)),
    ];
    // Synchronous comparison between two fixed-input runs outside the timed benchmark.
    const data = JSON.stringify(state);
    let a = 1,
      b = 0;
    for (let i = 0; i < data.length; i++) {
      a = Math.imul(a ^ data.charCodeAt(i), 16777619);
      b = (Math.imul(b, 31) + data.charCodeAt(i)) | 0;
    }
    return [data.length, a, b, d.x, d.y, d.heading];
  };
  return { city, source: source?.assetId, pair: pair?.assetId, zoom: r.zoom, vehicles:t.vehicles.length, buildings:t.buildings.length };
}

async function play({ limit, fixed, profile }) {
  const m = window.drive,
    r = game.renderer,
    t = game.town;
  const gl = game.app.renderer.gl,
    ext = fixed && gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const frames = [],
    queries = [],
    raf = () => new Promise(requestAnimationFrame);
  let disjoint = false,
    parts = {};
  if (profile) {
    const seen = new WeakSet();
    const mark = (obj, items, prefix = '') => {
      if (!obj || seen.has(obj)) return;
      seen.add(obj);
      for (const k of items) {
        if (typeof obj[k] !== 'function') continue;
        const fn = obj[k].bind(obj),
          id = prefix + k;
        obj[k] = (...a) => {
          const start = performance.now(),
            v = fn(...a);
          parts[id] = (parts[id] || 0) + performance.now() - start;
          return v;
        };
      }
    };
    mark(
      r,
      Object.getOwnPropertyNames(Object.getPrototypeOf(r)).filter(
        (k) => k.startsWith('pass') || ['beginDraw', 'groundPasses', 'submitDraw'].includes(k),
      ),
    );
    mark(r.drawing, ['draw'], 'commands.');
    mark(r.shadows, ['submit'], 'shadow.');
    const dev = game.app.renderer;
    mark(dev.graphicsContext, ['updateGpuContext', 'getContextRenderData'], 'pixi.');
    mark(dev.renderGroup, ['_buildInstructions', '_updateRenderGroups'], 'rg.');
    const mesh = r.overviewMesh;
    if (mesh) {
      const rebuild = mesh.rebuild.bind(mesh);
      mesh.rebuild = (cmd, ...args) => {
        const key =
          'make.' +
          (cmd.key?.startsWith('building:')
            ? cmd.key.split(':')[2]
            : cmd.key
              ? cmd.key.split(':')[0]
              : cmd.chunk || 'moving');
        const a = mesh.at,
          ts = performance.now();
        const value = rebuild(cmd, ...args);
        parts[key] = (parts[key] ?? 0) + performance.now() - ts;
        parts[key + '.faces'] = (parts[key + '.faces'] ?? 0) + (mesh.at - a) / 9;
        return value;
      };
    }
    const rd = r.draw.bind(r);
    r.draw = (...args) => {
      mark(r.overviewMesh, ['draw', 'upload'], 'mesh.');
      mark(t.water, ['step', 'flow', 'obstacles'], 'flood.');
      mark(t.loose, ['step', 'settle', 'drive', 'drift', 'wash', 'pour'], 'bulk.');
      mark(r.water, ['draw'], 'water.');
      mark(r.ignition, ['draw'], 'fire.');
      return rd(...args);
    };
  }
  const collect = () => {
    if (!ext) return;
    if (gl.getParameter(ext.GPU_DISJOINT_EXT)) disjoint = true;
    while (queries.length && gl.getQueryParameter(queries[0][0], gl.QUERY_RESULT_AVAILABLE)) {
      const [q, row] = queries.shift();
      row.gpu = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(q);
    }
  };
  let q;
  if (ext) {
    const render = game.app.render.bind(game.app);
    game.app.render = () => {
      q = gl.createQuery();
      gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
      render();
      gl.endQuery(ext.TIME_ELAPSED_EXT);
    };
  }
  const start = await raf();
  let prev = start;
  while (m.tick < limit) {
    const ts = await raf(),
      gap = ts - prev;
    prev = ts;
    if (ts - start > 150000 || game.mode !== 'play') throw Error('Drive interrupted');
    collect();
    parts = {};
    const row = window.frameData(fixed ? 1 / 60 : Math.min(0.05, gap / 1000));
    if (q) queries.push([q, row]);
    if (profile) Object.assign(row, parts);
    row.gap = gap;
    row.stamp = ts - start;
    frames.push(row);
  }
  for (let i = 0; i < 16 && queries.length; i++) {
    await raf();
    collect();
  }
  const finish = await raf();
  return {
    frames,
    disjoint,
    glError: gl.getError(),
    dropped: game.droppedSimSec,
    tick: m.tick,
    first: m.first,
    propane: m.propane,
    breach: m.breach,
    fps: (1000 * frames.length) / (prev - start),
    wall: prev - start,
    finish: finish - start,
    trees: r.garnish.length,
    water: t.water?.putOut || 0,
  };
}

// Record the visual output separately. A screenshot must never slow a measured run.
async function replay(page, folder, film, limit, meta) {
  const live = film ? JSON.parse(await readFile(join(folder, 'live.json'), 'utf8')) : undefined;
  if (live && ['entry', 'query', 'seed', 'width', 'height'].some((k) => live.meta[k] !== meta[k]))
    throw Error('Use the build and route from the recorded live drive');
  const log = live?.frames;
  const steps =
    log ??
    [1, 5, 12, 24, 30, 35, 52, 53, 55, 69, 88, 104, 119, 130, 141, 143, 151, 163, 175, 190, 210, 235, 260, 290, 325, 357, 390]
      .filter((t) => t <= limit)
      .map((tick) => ({ tick, dt: 1 / 60 }));
  await mkdir(join(folder, film ? 'frames' : 'checks'), { recursive: true });
  await page.evaluate(() => {
    // Use the same shake sequence as the profiled drive.
    game.advance = () => {
      while (window.drive.tick < window.target) game.step(1 / 60);
      return 0;
    };
  });
  const outputs = [];
  for (const [i, s] of steps.entries()) {
    const { data, mark, state } = await page.evaluate(
      ({ s, film }) => {
        let mark;
        do {
          window.target = film ? s.tick : window.drive.tick + 1;
          mark = window.frameData(s.dt);
        } while (window.drive.tick < s.tick);
        const data = game.app.canvas.toDataURL(film ? 'image/jpeg' : 'image/png', 0.966).split(',')[1];
        return { data, mark, state: film ? null : window.signature() };
      },
      { s, film },
    );
    if (film) {
      for (const key of [
        'tick',
        'wet',
        'grain',
        'bank',
        'pools',
        'hot',
        'fires',
        'rubble',
        'particles',
        'ejecta',
      ])
        if (s[key] !== mark[key]) throw Error('Playback drift ' + i + ' ' + key);
    }
    outputs.push({ mark, state });
    await writeFile(
      join(folder, film ? 'frames/' + String(i).padStart(4, '0') + '.jpg' : 'checks/' + s.tick + '.png'),
      Buffer.from(data, 'base64'),
    );
  }
  if (!film) await writeFile(join(folder, 'checks.json'), JSON.stringify(outputs));
  console.log(folder, film ? 'replayed' : 'sampled', outputs.length);
}

await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
// Exercise the real results camera, rush-hour render groups, and overlapping
// water sheets separately. These workloads never enter the paired drive.
async function stress(browser, origin) {
  const scenes = [['midtown'], ['overview'], ['flood'], ['collapse', 'Controlled Demolition']];
  const filter = option('only', '').split(',').filter(Boolean);
  if (filter.some((k) => !scenes.some(([name]) => name === k))) throw Error('Unknown stress scene');
  for (const [id, show] of scenes) {
    if (filter.length && !filter.includes(id)) continue;
    const scene = scenario(id === 'collapse' ? 'midtown' : id === 'flood' ? 'minimal' : id);
    const query =
      id === 'flood'
        ? 'mode=sandbox&destination=gn-6174844&season=autumn&weather=clear&daylight=late-afternoon&traffic=normal&debug=1'
        : scene.query;
    const { page, errors, meta } = await openGame(browser, { origin, dev: false }, query);
    const folder = join(out, id);
    await mkdir(folder, { recursive: true });
    try {
      if (id === 'flood') await page.evaluate(align, cases.wabush);
      else await page.evaluate(setup, { scene, dev: false });
      const result = await page.evaluate(
        async ({ id, show }) => {
          const g = window.game,
            t = g.town,
            app = g.app;
          const frame = () => new Promise(requestAnimationFrame);
          if (id !== 'flood') {
            await g.ensureResponse();
            for (let i = 0; i < 35; i++) {
              await frame();
              g.frame(0);
              app.render();
            }
            if (show) {
              g.mode = 'results';
              g.beginShow(show);
              if (!g.encore?.world) throw Error('No encore');
            }
          }
          const rows = [],
            images = [];
          let added = false,
            peak = 0,
            maxBodies = 0;
          for (let i = 1; i <= (show ? 705 : 240); i++) {
            await frame();
            if (window.lab) window.lab.elapsed = i / 60;
            const ts = performance.now();
            g.frame(1 / 60);
            app.render();
            rows.push(performance.now() - ts);
            if (id === 'flood' && t.water?.sources.length && !added) {
              const source = t.water.sources[0];
              // Synthetic neighbour for a simultaneous second release.
              t.water.sources.push({
                ...source,
                x: source.x - 8,
                y: source.y + 5,
                dx: -source.dx,
                dy: -source.dy,
              });
              added = true;
            }
            peak = Math.max(peak, t.water?.cells.size || 0);
            maxBodies = Math.max(maxBodies, t.rubble.length, g.encore?.world?.town?.rubble?.length || 0);
            if (i === (show ? 330 : 160) || (show && i === 700))
              images.push([i, app.canvas.toDataURL().split(',')[1]]);
          }
          const glError = app.renderer.gl.getError();
          if (glError || (show && !g.encore?.done) || (id === 'flood' && (!added || !peak)))
            throw Error('Incomplete ' + id + ' ' + glError);
          return {
            rows,
            images,
            vehicles: t.vehicles.length,
            buildings: t.buildings.length,
            peak,
            maxBodies,
            glError,
            done: g.encore?.done,
          };
        },
        { id, show },
      );
      const { images, rows, ...stats } = result;
      for (const [tick, data] of images)
        await writeFile(join(folder, tick + '.png'), Buffer.from(data, 'base64'));
      await writeFile(join(folder, 'stress.json'), JSON.stringify({ meta, stats, rows }));
      const sorted = rows.slice().sort((a, b) => a - b);
      console.log(
        id,
        stats,
        'CPU p50/p95 ms',
        ...[0.5, 0.95].map((p) => sorted[Math.ceil(p * rows.length) - 1].toFixed(2)),
      );
      if (errors.length) throw Error(errors.join('\n'));
    } finally {
      await page.close();
    }
  }
}

let browser;
try {
  browser = await launch(args.includes('--edge'));
  const origin = 'http://127.0.0.1:' + server.address().port;
  if (args.includes('--stress')) await stress(browser, origin);
  else
    for (const name of routes) {
      const spec = cases[name],
        limit = Number(option('ticks', 390));
      await mkdir(join(out, name), { recursive: true });
      const modes = ['live', 'fixed', 'check', 'film'].filter((mode) => args.includes('--' + mode));
      for (const mode of modes.length ? modes : ['live']) {
        const launched = performance.now();
        const { page, errors, meta } = await openGame(
          browser,
          { origin, dev: false },
          spec.city ? scenario('overview').query : 'mode=sandbox&destination=gn-' +
            spec.id +
            '&season=autumn&weather=clear&daylight=late-afternoon&traffic=normal&debug=1',
        );
        // Keep every cold run. Optional same-page restarts separately measure
        // the in-session cost after JS compilation and shader initialisation.
        const retries = mode === 'live' ? Number(option('retries', '0')) : 0;
        if (
          !Number.isSafeInteger(retries) ||
          retries < 0 ||
          (retries && (args.includes('--profile') || args.includes('--cpu')))
        )
          throw Error('Use --retries=N with uninstrumented live runs');
        for (let retry = 0; retry <= retries; retry++) {
          const trial = retry ? tag + '-retry' + retry : tag;
          const folder = retry ? join('artifacts/redline', trial, name) : join(out, name);
          if (retry) {
            await mkdir(folder, { recursive: true });
            await page.evaluate(() => {
              window.releaseRoute();
              game.reset('same');
            });
          }
          const layout = await page.evaluate(align, spec);
          meta.readyMs = performance.now() - launched;
          meta.route = name;
          if (mode === 'film' || mode === 'check') await replay(page, folder, mode === 'film', limit, meta);
          else {
            const tools = args.includes('--cpu') ? await page.context().newCDPSession(page) : null;
            if (tools) {
              await tools.send('Profiler.enable');
              await tools.send('Profiler.setSamplingInterval', { interval: 500 });
              await tools.send('Profiler.start');
            }
            const info = await page.evaluate(play, {
              limit,
              fixed: mode === 'fixed',
              profile: args.includes('--profile'),
            });
            if (tools) {
              const { profile } = await tools.send('Profiler.stop');
              await writeFile(join(folder, mode + '.cpuprofile'), JSON.stringify(profile));
            }
            const { frames } = info;
            await writeFile(
              join(folder, mode + '.json'),
              JSON.stringify({
                meta,
                layout,
                retry,
                instrumented: args.includes('--profile') || !!tools,
                ...info,
              }),
            );
            const p = (k, n, rows = frames) =>
              rows
                .map((f) => f[k] || 0)
                .sort((x, y) => x - y)
                [Math.ceil(n * rows.length) - 1]?.toFixed(2);
            const peak = frames.filter((f) => f.tick >= 143 && f.tick < 203);
            console.log(
              trial,
              name,
              mode,
              mode === 'live' ? info.fps.toFixed(2) + 'fps' : 'one step per image',
              'CPU p50/95',
              p('cpu', 0.5),
              p('cpu', 0.95),
              'peak',
              p('cpu', 0.5, peak),
              p('cpu', 0.95, peak),
              'GPU',
              p('gpu', 0.5, peak),
              'sim/scene/submit',
              ...['sim', 'scene', 'submit'].map((k) => p(k, 0.5, peak)),
              'miss',
              frames.filter((f) => f.cpu > 1000 / 60).length + '/' + frames.length,
              'cargo/wet',
              p('grain', 1),
              p('wet', 1),
              'dropped',
              info.dropped.toFixed(3),
            );
            if (info.glError || (!spec.city && (info.breach < 0 || info.first < 0)) || info.disjoint)
              throw Error('Invalid drive ' + JSON.stringify([info.glError, info.breach, info.disjoint]));
          }
        }
        await page.close();
        if (errors.length) throw Error(errors.join('\n'));
      }
    }
} finally {
  await browser?.close();
  server.close();
  server.closeAllConnections();
}
