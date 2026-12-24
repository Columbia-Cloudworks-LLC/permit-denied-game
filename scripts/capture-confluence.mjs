import { launch, openGame } from './perf/launch.mjs';
import { writeFile, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';

// Change the starting mark and camera only. Every contact, leak, fire and
// collapse below comes from the ordinary sandbox input + fixed step.
async function start({
  profile = false,
  site = 0,
  back = 5,
  side = 0,
  hold = 10,
  reverse = 80,
  angle = 0,
  height = 2.6,
  zoom = 1.72,
  pan = 0,
  lead = 0,
  wait = 0,
  run = 480,
  mode = 'bins',
}) {
  const { town: t, app, renderer: r, dozer: d } = game;
  r.airlift?.landForRecording();
  await game.ensureResponse();
  const a = t.confluence[site];
  if (!a || !a.ids.length) throw Error('No approach ' + JSON.stringify(t.confluence));
  const { x, y, dx, dy } = a;
  const b = t.buildings.find((b) => b.id === a.building);
  const [source, pair] = a.ids.map((id) => t.props.find((q) => q.id === id));
  // Match the projection in world/iso without importing development
  // modules in the production build.
  const worldToScreen = profile
    ? (x, y, z) => ({ x: (x - y) * 22, y: (x + y) * 11 - z * 14 })
    : (await import('/src/world/iso.ts')).worldToScreen;
  const xy = (along, lateral) => ({ x: x + dx * along - dy * lateral, y: y + dy * along + dx * lateral });
  const origin = xy(back, side),
    heading = Math.atan2(-dy, -dx) + angle;
  Object.assign(d, origin, {
    heading,
    vx: 0,
    vy: 0,
    bladeDown: true,
    elev: game.ground(origin.x, origin.y),
  });
  game.input.blade = () => true;
  let i = 0,
    breach = -1,
    first = -1,
    pop = -1,
    peak = 0,
    load = 0,
    wet = 0,
    flames = 0,
    out = 0,
    rubble = 0,
    body = 0,
    pile = 0;
  const trace = [],
    times = [],
    draws = [],
    prepare = [],
    completed = [];
  const gl = app.renderer.gl,
    pixel = new Uint8Array(4);
  const q = (x) => Math.round(x * 100) / 100;
  const ease = (u, v) => {
    const t = Math.max(0, Math.min(1, (i - u) / (v - u)));
    return t * t * (3 - 2 * t);
  };
  const pct = (a) => {
    let v = a.slice().sort((a, b) => a - b);
    return [0.5, 0.95, 0.99, 1].map((p) => q(v[Math.floor((v.length - 1) * p)] ?? 0));
  };
  window.jump = (n, save) => {
    while (i < n) {
      if (first < 0 && source.broken) first = i;
      if (pop < 0 && pair?.broken) pop = i;
      const mark =
        mode === 'bins'
          ? t.loose?.sources.length
          : mode === 'fuel'
            ? source.broken
            : source.broken && pair?.broken;
      if (breach < 0 && mark) breach = i;
      const since = breach === -1 ? -1 : i - breach;
      const throttle = i < wait ? 0 : since < hold ? 1 : since < hold + reverse ? -1 : 0;
      game.input.setTouch({ throttle, steer: 0, blade: true });
      const before = performance.now();
      game.step(1 / 60);
      times.push(performance.now() - before);
      const w = t.water,
        l = t.loose,
        h = t.hazards;
      const hot = (h?.fires.length ?? 0) + (h?.pools.length ?? 0) + (h?.burn.hot.length ?? 0);
      peak = Math.max(peak, l?.cargo.length ?? 0);
      load = Math.max(load, l?.cargo.reduce((s, p) => s + p.h * 0.25, 0) ?? 0);
      wet = Math.max(wet, w?.cells.size ?? 0);
      out = Math.max(out, w?.putOut ?? 0);
      flames = Math.max(flames, hot);
      rubble = Math.max(rubble, t.rubble.length);
      body = Math.max(body, l?.cells.size ?? 0);
      pile = Math.max(pile, l?.sources.length ?? 0);
      if (i % 45 === 0)
        trace.push([
          i,
          q(d.x),
          q(d.y),
          q(d.heading),
          w?.cells.size ?? 0,
          l?.cargo.length ?? 0,
          l?.cells.size ?? 0,
          hot,
          w?.putOut ?? 0,
        ]);
      i++;
    }
    const progress = ease(0, run),
      pull = ease(41, 129),
      settle = ease(135, run);
    const centre = xy(1.6 - 2.85 * pull - 0.93 * progress - 0.5 * settle - lead * (0.4 + 0.6 * pull), pan);
    const z = game.ground(x, y) + height - 0.85 + 1.8 * pull - 0.72 * settle;
    const p = worldToScreen(centre.x, centre.y, z);
    r.zoom = zoom * (1.12 - 0.24 * pull + 0.23 * settle);
    r.camX = p.x * r.zoom;
    r.camY = p.y * r.zoom;
    r.cashPopups.root.visible = false;
    r.landmarkPin.visible = r.hqPin.visible = false;
    r.layout(1600, 900, 0, 0);
    const ts = performance.now();
    r.draw(t, d, game.particles, game.birds, 1 / 24);
    prepare.push(performance.now() - ts);
    app.render();
    draws.push(performance.now() - ts);
    // Force completion in the benchmark only. CPU submission by itself
    // conceals the cost of software rasterisation. This includes readback,
    // so report this separately from the time spent on the game thread.
    if (profile) {
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      completed.push(performance.now() - ts);
    }
    const img = save ? app.canvas.toDataURL('image/jpeg', 0.96) : null;
    return [
      img,
      {
        i,
        first,
        pop,
        breach,
        peak,
        load: q(load),
        wet,
        flames,
        out,
        rubble,
        body,
        pile,
        stock: [...new Set(Array.from(t.loose?.cells.values() ?? [], (c) => c.kind))],
        step: pct(times),
        prepare: pct(prepare),
        draw: pct(draws),
        completed: profile ? pct(completed) : undefined,
        gl: app.renderer.gl.getError(),
        trace,
      },
    ];
  };
  return {
    a,
    b: b.archetypeId,
    source: source.assetId,
    other: pair?.assetId,
    pair: pair && [pair.x + pair.w / 2, pair.y + pair.d / 2],
    origin,
    heading,
    structures: t.buildings.length,
    props: t.props.length,
    mode: game.mode,
  };
}
// npm run build:dist then --profile replays the same inputs in the production build.
// node scripts/capture-confluence.mjs samples keyframes. --film writes the
// sequences at 24 fps. --profile samples a render every six ticks with a
// one-pixel fence. Times are median, p95, p99 and max milliseconds.
// --edit cuts the four sequences into a silent reel
// with FFmpeg and DejaVu Sans. ROUTES can be a JSON array of alternate runs.
const routes = [
  {
    id: 4059102,
    site: 2,
    mode: 'fuel',
    hold: 11,
    reverse: 47,
    zoom: 2.7,
    height: 2.91,
    tag: 'dothan',
    back: 5.15,
    run: 370,
    pan: 0,
    lead: 0.3,
    rate: 24,
    place: 'DOTHAN',
    subtitle: 'ALABAMA   /   HAY BARN',
  },
  {
    id: 4847460,
    tag: 'aurelia',
    height: 2.42,
    zoom: 2.85,
    back: 6,
    side: 1.68,
    hold: 19,
    reverse: 58,
    run: 325,
    pan: 0.87,
    lead: 0.96,
    rate: 32,
    place: 'AURELIA',
    subtitle: 'IOWA   /   CANOLA',
  },
  {
    id: 5061221,
    zoom: 3.22,
    back: 5.4,
    height: 2.31,
    tag: 'rugby',
    run: 325,
    pan: 0,
    lead: 1.27,
    hold: 19,
    reverse: 52,
    rate: 24,
    place: 'RUGBY',
    subtitle: 'NORTH DAKOTA   /   MUSTARD',
  },
  {
    id: 6174844,
    tag: 'wabush',
    height: 2.93,
    zoom: 2.64,
    back: 5.8,
    side: 1.64,
    hold: 21,
    run: 370,
    pan: 0.6,
    lead: 0.43,
    rate: 36,
    place: 'WABUSH',
    subtitle: 'LABRADOR   /   OATS',
  },
];
const cases = process.env.ROUTES ? JSON.parse(process.env.ROUTES) : routes;
const frameCount = (s) => Math.round(((s.run ?? 480) * (s.rate ?? 24)) / 60);
const folder = 'artifacts/confluence/';
function edit() {
  const ins = [],
    filters = [];
  let total = 0;
  const font = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
  function label(str, x, y, size, ink) {
    return (
      'drawtext=fontfile=' +
      font +
      ":text='" +
      str +
      "':x=" +
      x +
      ':y=' +
      y +
      ':fontsize=' +
      size +
      ':fontcolor=0x' +
      ink
    );
  }
  routes.forEach((s, i) => {
    ins.push('-threads', '2', '-framerate', '24', '-i', folder + 'film-' + s.tag + '/%04d.jpg');
    const n = frameCount(s);
    total += n;
    const hold = ":enable='lt(t,2.3)'";
    const decorations = [
      'drawbox=x=54:y=736:w=426:h=108:color=0x10161a@0.88:t=fill',
      'drawbox=x=54:y=736:w=7:h=108:color=0xffb627:t=fill',
      label(s.place, 83, 753, 38, 'fff9ea'),
      label(s.subtitle, 85, 806, 19, 'ffc448'),
    ];
    if (!i)
      decorations.push(
        'drawbox=x=54:y=49:w=398:h=51:color=0x10161a@0.88:t=fill',
        label('PERMIT DENIED', 74, 66, 20, 'fff9ea'),
        label('/   CONFLUENCE', 270, 66, 20, 'ffc448'),
      );
    filters.push(
      '[' +
        i +
        ':v]trim=end_frame=' +
        n +
        ',setpts=PTS-STARTPTS,scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p,' +
        decorations.map((d) => d + hold).join(',') +
        '[v' +
        i +
        ']',
    );
  });
  filters.push(
    routes.map((s, i) => '[v' + i + ']').join('') +
      'concat=n=' +
      routes.length +
      ':v=1:a=0,fade=in:s=0:n=4,fade=out:s=' +
      (total - 14) +
      ':n=13[reel]',
  );
  execFileSync(
    'ffmpeg',
    [
      '-nostdin',
      '-y',
      '-loglevel',
      'error',
      '-filter_complex_threads',
      '2',
      ...ins,
      '-filter_complex',
      filters.join(';'),
      '-map',
      '[reel]',
      '-r',
      '24',
      '-c:v',
      'libx264',
      '-threads',
      '4',
      '-crf',
      '16',
      '-preset',
      'fast',
      '-colorspace',
      'bt709',
      '-movflags',
      '+faststart',
      folder + 'CONFLUENCE.mp4',
    ],
    { stdio: 'inherit' },
  );
}
if (process.argv.includes('--edit')) {
  edit();
  process.exit(0);
}

// --live uses actual display intervals, the normal follow camera, HUD and
// game accumulator. Run with --edge on Windows. LOCAL_PORT selects a running
// production preview on loopback, so the build and GPU can live on different hosts.
async function measure({ site = 0, hold = 10, reverse = 80, mode = 'bins', run = 480, warmup = 60 }) {
  const { town: t, app, renderer: r, dozer: d } = game;
  const [source, pair] = t.confluence[site].ids.map((id) => t.props.find((q) => q.id === id));
  const raf = () => new Promise(requestAnimationFrame);
  const frames = [],
    costs = [],
    draws = [],
    submissions = [],
    stalls = [],
    idle = [],
    intervals = [];
  const step = game.step.bind(game);
  let tick = 0,
    first = -1,
    breach = -1,
    cargo = 0,
    wet = 0,
    hot = 0;
  // Warm the camera and initial town caches before the blade moves.
  game.input.setTouch({ throttle: 0, steer: 0, blade: true });
  for (let i = 0; i < warmup; i++) {
    await raf();
    const t0 = performance.now();
    game.frame(0);
    app.render();
    if (i >= warmup / 2) idle.push(performance.now() - t0);
  }
  const draw = r.draw.bind(r);
  r.draw = (...args) => {
    const start = performance.now();
    const result = draw(...args);
    draws.push(performance.now() - start);
    return result;
  };
  game.step = (dt) => {
    if (first < 0 && source.broken) first = tick;
    if (breach < 0 && (mode === 'bins' ? t.loose?.sources.length : source.broken)) breach = tick;
    const since = breach < 0 ? -1 : tick - breach;
    game.input.setTouch({
      throttle: since < hold ? 1 : since < hold + reverse ? -1 : 0,
      steer: 0,
      blade: true,
    });
    const start = performance.now();
    step(dt);
    costs.push(performance.now() - start);
    cargo = Math.max(cargo, t.loose?.cargo.length ?? 0);
    wet = Math.max(wet, t.water?.cells.size ?? 0);
    hot = Math.max(hot, t.hazards?.burn.hot.length ?? 0);
    tick++;
  };
  const start = await raf(),
    before = game.droppedSimSec;
  let last = start,
    clipped = 0;
  while (tick < run) {
    const stamp = await raf();
    const gap = stamp - last;
    last = stamp;
    if (last - start > 90000 || game.mode !== 'play')
      throw Error('Drive interrupted ' + game.mode + ' ' + tick);
    intervals.push(gap);
    const begin = performance.now();
    game.frame(Math.min(0.05, gap / 1000));
    const submitted = performance.now();
    app.render();
    const end = performance.now();
    submissions.push(end - submitted);
    frames.push(end - begin);
    if (end - begin > 50)
      stalls.push({
        tick,
        frame: Math.round(end - begin),
        draw: Math.round(draws.at(-1)),
        submit: Math.round(end - submitted),
      });
    clipped += Math.max(0, gap - 50);
  }
  const q = (x) => Math.round(x * 100) / 100;
  const pct = (v) => {
    const a = [...v].sort((l, r) => l - r);
    return [0.5, 0.95, 0.99, 1].map((p) => q(a[Math.ceil(a.length * p) - 1]));
  };
  return {
    tick,
    first,
    breach,
    cargo,
    wet,
    hot,
    zoom: r.zoom,
    frames: intervals.length,
    fps: q((1000 * intervals.length) / (last - start)),
    interval: pct(intervals),
    frame: pct(frames),
    step: pct(costs),
    draw: pct(draws),
    idle: pct(idle),
    submit: pct(submissions),
    pair: pair?.broken,
    longest: stalls.sort((a, b) => b.frame - a.frame).slice(0, 4),
    slow: intervals.filter((v) => v > 33.34).length,
    clippedMs: q(clipped),
    droppedMs: q(1000 * (game.droppedSimSec - before)),
    gl: app.renderer.gl.getError(),
  };
}

const film = process.argv.includes('--film');
const live = process.argv.includes('--live');
const profile = live || process.argv.includes('--profile');
const port = Number(process.env.LOCAL_PORT) || 0;
const server =
  port && profile
    ? undefined
    : profile
      ? await (
          await import('vite')
        ).preview({ preview: { host: '127.0.0.1', port: 5413, strictPort: false, open: false } })
      : await (
          await import('vite')
        ).createServer({
          server: { host: '127.0.0.1', port: 5364, strictPort: false, hmr: false, watch: null },
        });
if (!profile) await server.listen();
let browser;
try {
  browser = await launch(process.argv.includes('--edge'));
  for (const spec of cases) {
    const { id, tag = id, run = 480, season = 'autumn', daylight = 'late-afternoon' } = spec;
    if (!/^[a-z0-9-]+$/i.test(String(tag)) || !Number.isSafeInteger(id)) throw Error('Invalid route');
    const dir =
      process.cwd() +
      '/artifacts/confluence/' +
      (live ? 'live-' : profile ? 'perf-' : film ? 'film-' : 'shot-') +
      tag;
    await mkdir(dir, { recursive: true });
    const { page, errors, meta } = await openGame(
      browser,
      { origin: server ? server.resolvedUrls.local[0] : 'http://127.0.0.1:' + port, dev: !profile },
      'mode=sandbox&destination=gn-' +
        id +
        '&season=' +
        season +
        '&weather=clear&daylight=' +
        daylight +
        '&traffic=normal&debug=1',
    );
    const layout = await page.evaluate(start, { ...spec, profile });
    console.log(tag, JSON.stringify(layout));
    if (live) {
      const info = await page.evaluate(measure, spec);
      await page.screenshot({ path: dir + '/finish.jpg', quality: 94 });
      console.log(tag, meta.gpu, JSON.stringify(info));
      await writeFile(dir + '/stats.json', JSON.stringify({ spec, meta, layout, info }, null, 2));
      await page.close();
      if (info.gl || errors.length || info.first < 0 || info.breach < 0)
        throw Error('Live drive failed ' + errors.join());
      continue;
    }
    const frames = profile
      ? Array.from({ length: Math.ceil(run / 6) + 1 }, (_, i) => Math.min(run, i * 6))
      : film
        ? Array.from({ length: frameCount(spec) }, (_, i) => Math.round((i * 60) / (spec.rate ?? 24)))
        : [0, 42, 72, 94, 114, 132, 155, 180, 208, 235, 266, 325, 380, 445, run].filter((x) => x <= run);
    for (const [j, f] of frames.entries()) {
      const [image, info] = await page.evaluate(([n, save]) => window.jump(n, save), [f, !profile]);
      if (info.gl || errors.length) throw Error('Render failure ' + info.gl + ' ' + errors.join());
      if (j === frames.length - 1) {
        console.log(tag, JSON.stringify(info));
        await writeFile(dir + '/stats.json', JSON.stringify({ spec, meta, layout, info }, null, 2));
        if ((film || profile) && (info.first < 0 || ((spec.mode ?? 'bins') === 'bins' && !info.peak)))
          throw Error('Missed interaction');
      }
      if (profile) continue;
      if (film && j % 48 === 0) console.log(tag, j, info.step);
      await writeFile(
        dir + '/' + String(j).padStart(4, '0') + '.jpg',
        Buffer.from(image.split(',')[1], 'base64'),
      );
    }
    await page.close();
    if (film && !profile)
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
          '4',
          '-preset',
          'veryfast',
          '-crf',
          '15',
          '-vf',
          'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
          '-colorspace',
          'bt709',
          '-movflags',
          '+faststart',
          'game.mp4',
        ],
        { cwd: dir },
      );
  }
} finally {
  await browser?.close();
  if (profile) server?.httpServer.close();
  else await server.close();
}
