// Local deterministic staging for the ignition, spill and handoff checks.
// By default, save key frames. --film writes the full 30 fps take and mono PCM.
import { stageDeluge } from './capture-deluge.mjs';
import { createServer } from 'vite';
import { launch, openGame } from './perf/launch.mjs';
import { writeFile, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
const root = process.cwd() + '/artifacts/ignition';
const samples = !process.argv.includes('--film');
const barn = process.argv.includes('--barn');
const deluge = process.argv.includes('--deluge');
const label = deluge
  ? samples
    ? 'water-keys'
    : 'Deluge'
  : barn
    ? samples
      ? 'barn-keys'
      : 'hayloft'
    : samples
      ? 'keyframes'
      : 'sunset';
const server = await createServer({ server: { host: '127.0.0.1', port: 5327, strictPort: false, hmr: false } });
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
  await mkdir(root + '/' + label, { recursive: true });
  await page.evaluate(
    async ({ barn, deluge }) => {
      const { town: t, renderer: r, app, dozer: d } = game;
      r.airlift?.landForRecording();
      await game.ensureResponse();
      const { destroyProp } = await import('/src/sim/assets.ts');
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
      const draw = () => {
        r.cashPopups.root.visible = false;
        r.landmarkPin.visible = r.hqPin.visible = false;
        r.layout(1600, 900, 0, 0);
        r.draw(t, d, game.particles, game.birds, 1 / 30);
        app.render();
      };
      Object.assign(window, { t, r, app, d, locate, draw });
      if (deluge) {
        const { lightGroundFire } = await import('/src/sim/fuse.ts');
        Object.assign(window, { lightGroundFire, spawnAsset, xy, park, center });
        return;
      }

      const { createBuildingFromArchetype: make } = await import('/src/structure/building.ts');
      const X = barn ? 40 : 35,
        Y = 3;
      // Dress an open patch of prairie with the regular sim builders.
      t.buildings = t.buildings.filter(
        (b) =>
          b.x > X + 40 ||
          b.x + b.w * b.cellSize < X - (barn ? 25 : 11) ||
          b.y > Y + 28 ||
          b.y + b.d * b.cellSize < Y - 20,
      );
      t.props = t.props.filter((p) => p.x > X + 40 || p.x < X - (barn ? 25 : 11) || p.y > Y + 28 || p.y < Y - 20);
      const add = (id, x, y, a = 0, v = 0, size = undefined) => {
        const p = spawnAsset(id, X + x, Y + y, a, v, size);
        p.elev = xy(p.x + p.w / 2, p.y + p.d / 2);
        t.props.push(p);
        return p;
      };
      const build = (id, x, y, color) => {
        const b = make(id, id.toUpperCase(), X + x, Y + y);
        b.elev = xy(...center(b));
        if (color) b.wallColor = color;
        t.buildings.push(b);
        return b;
      };
      if (barn) {
        // A single ignition at the corner. No timed structural damage.
        const { lightGroundFire } = await import('/src/sim/fuse.ts');
        const b = build('gable-barn', 0, 0);
        build('farmhouse-rear-wing', -18, 7);
        for (let i = 0; i < 17; i++) {
          add(i % 4 ? 'oak' : 'pine', -14 + i * 2, -10 - Math.sin(i * 1.3) * 2, 0.15, i % 6);
          if (i % 2) add('oak', -8 + Math.sin(i * 13.6), -7 + i * 0.72, 0, i % 5);
          if (i < 13) add('fence', -7.4 + i * 1.11, 13.26, 0, 0, { w: 1.1, d: 0.18 });
          if (i < 11) add('fence', 13.54 + i * 1.11, 13.26, 0, 0, { w: 1.1, d: 0.18 });
        }
        for (const [x, y] of [
          [-3.86, 9],
          [-2.25, 8.83],
          [-2.41, 7.15],
          [11.6, 1.4],
          [11.6, 3.12],
          [13.06, 1.4],
        ])
          add('hay-bale-round', x, y);
        add('tractor', 14.7, 7.1, 2.8);
        add('farm-implement', 16.2, 6.5);
        add('woodpile', -2.9, 3);
        add('oak', -4, 16, 0, 2);
        add('oak', 21.7, 10.8, 0, 4);
        b.gardens = [
          [-9, -8, 69, 14],
          [18.2, -2, 22, 28],
          [-7.6, 14.1, 24, 19],
          [13.6, 14.4, 24, 20],
        ].map(([x, y, cols, rows], i) => ({
          kind: 'field',
          id: 'field' + i,
          x: X + x,
          y: Y + y,
          w: cols * 0.48,
          d: rows * 0.48,
          heading: 0,
          cell: 0.48,
          cols,
          rows,
          state: 'mature',
          seed: i,
          crop: i === 2 ? 'soy' : 'corn',
          churn: new Uint8Array(cols * rows),
          value: 0,
        }));
        park(X + 11.62, Y + 14.68, -2.24);
        t.siteRevision++;
        t.visualRevision++;
        r.invalidate();
        let tick = 0;
        window.advance = (n) => {
          while (tick < n) {
            if (tick === 36) lightGroundFire(t, X + 7.68, Y + 10.63, 1.52, 15);
            game.step(1 / 60);
            tick++;
          }
        };
        Object.assign(window, { b, X, Y });
        window.metrics = () => [
          tick,
          b.cells.filter((c) => c.burning).length,
          b.cells.filter((c) => c.state === 'gone' || c.state === 'breached').length,
          b.roofs.filter((r) => r.state === 'gone').length,
          b.roofs.filter((r) => r.state === 'falling').length,
          b.loft?.filter((l) => l.state === 'gone').length,
          t.hazards?.burn.hot.length,
          b.fullyDown,
          b.retired,
          app.renderer.gl?.getError(),
        ];

        return;
      }
      const b = build('prairie-elevator', 0, 0),
        house = build('gable-barn', 16, -14, 0xad3025),
        shed = build('farmhouse-rear-wing', 4.3, 10.8, 0x883327);
      const prop = add('propane-tank', 22, -1),
        other = add('propane-tank', 13.3, 12.08);
      for (let i of [0, 1, 2]) {
        add('hay-bale-round', 26 + i * 0.65, -9 + i * 2.2);
        add('hay-bale-square', 15 + i * 2, -1.64);
        add('hay-bale-square', 13 + i * 1.5, 16.3);
      }
      add('tractor', 26.5, -1.2, 0.14);
      add('farm-implement', 30.1, -1.2, 0.14);
      add('tractor', 1, 10, 2.18);
      add('woodpile', 8, 8);
      for (let i = 0; i < 22; i++) {
        add(i % 3 ? 'oak' : 'pine', -9 + Math.sin(i * 16.79) * 1.8, -16 + i * 1.88, 0, i % 5);
        add(i % 4 ? 'oak' : 'pine', -5 + i * 2, -18 + Math.sin(i * 33.25) * 1.67, 0, i % 5);
        if (i % 2) add('oak', 37 + Math.cos(i * 3.42) * 2, -15 + i * 1.56, 0, i % 3);
        if (i !== 8 && i !== 9) add('fence', 14 + i * 1.09, 13.85, 0, i % 3, { w: 1.08, d: 0.18 });
      }
      for (let i = 0; i < 6; i++) add('hay-bale-round', 17 + 2.73 * i, 16.24 + Math.sin(i) * 1.07);
      house.gardens = [
        [-5, -13, 35, 22],
        [13, 14, 48, 18],
        [31, -15, 10, 28],
        [-9, 7, 15, 34],
      ].map(([x, y, cols, rows], i) => ({
        kind: 'field',
        id: 'garden' + i,
        x: X + x,
        y: Y + y,
        w: cols * 0.48,
        d: rows * 0.48,
        heading: 0,
        cell: 0.48,
        cols,
        rows,
        state: 'mature',
        seed: i,
        crop: i === 1 ? 'soy' : 'corn',
        churn: new Uint8Array(cols * rows),
        value: 0,
      }));
      const p = { x: b.x + (b.w - 1.5) * b.cellSize, y: b.y + 3.5 * b.cellSize };
      park(p.x + 6.85, p.y + 0.22, Math.PI);
      t.siteRevision++;
      t.visualRevision++;
      r.invalidate();
      const go = (throttle, steer = 0, blade = true) => game.input.setTouch({ throttle, steer, blade });
      window.tick = 0;
      window.go = go;
      const ignite = (h, secs) => {
        for (const c of h.cells.filter((c) => c.floor === 0 && c.exterior.south && c.gx % 3 === 1))
          igniteCell(t, h, c, secs);
      };
      window.advance = (n) => {
        while (tick < n) {
          if (tick === 2) {
            destroyProp(t, prop, game.particles, [], prop.x - 1, prop.y + 3);
            game.audio.fuseHiss(1.5);
          }
          if (tick === 58) ignite(house, 15);
          if (tick === 93) go(1);
          if (tick === 239) {
            destroyProp(t, other, game.particles, [], other.x + 3, other.y - 2);
            game.audio.fuseHiss(1.5);
          }
          if (tick === 282) ignite(shed, 15);
          if (tick === 640) go(-1, 0, false);
          if (tick > 700 && !window.turn && d.x > p.x + 4) {
            window.turn = tick;
            go(1);
          }
          if (tick > 1200 && d.x < p.x - 16.5) {
            window.stopTick ??= tick;
            go(tick - window.stopTick < 132 ? -1 : 0, 0, false);
          }
          game.step(1 / 60);
          tick++;
        }
      };
      Object.assign(window, { b, p, house, X, Y, shed });
    },
    { barn, deluge },
  );
  if (deluge) await page.evaluate(stageDeluge);
  const end = deluge ? 704 : barn ? 1116 : 1512;
  const frames = Array.from({ length: end + 1 }, (_, n) => n).filter((n) =>
    deluge
      ? n >= 34 && (n % 2 === 0 || (n >= 340 && n < 466))
      : n % 2 === 0 || (!barn && ((n >= 84 && n < 130) || (n >= 227 && n < 281) || (n >= 416 && n < 460))),
  );

  if (!samples)
    await page.evaluate(async (len) => {
      // A direct session can already have an unlocked live context.
      const native = window.AudioContext;
      game.audio.setMuted(true);
      const bus = game.audio = new game.audio.constructor();
      window.time = 0;
      const offline = (window.offline = new OfflineAudioContext(1, 48000 * Math.ceil(len / 30 + 2), 48000));
      Object.defineProperties(offline, { currentTime: { get: () => window.time }, state: { get: () => 'running' } });
      window.AudioContext = class {
        constructor() {
          return offline;
        }
      };
      try {
        await bus.unlock();
        const stage = await bus.loadStage();
        await stage?.warm();
      } finally {
        window.AudioContext = native;
      }
      if (bus.ctx !== offline) throw Error('offline bus not attached');
      bus.cash = () => {};
      bus.engineLevel(0, 0);
    }, frames.length);
  const keys = deluge
    ? [34, 64, 126, 200, 266, 310, 352, 366, 383, 396, 414, 437, 466, 518, 570, 616, 704]
    : barn
      ? [0, 72, 162, 240, 336, 426, 510, 600, 686, 752, 844, 936, 1026, 1116]
      : [0, 78, 111, 192, 233, 262, 342, 402, 445, 578, 700, 912, 1032, 1214, 1280, 1512];
  for (const [frame, n] of frames.entries()) {
    if (samples && !keys.includes(n)) continue;
    const [pic, metrics] = await page.evaluate(
      ({ n, frame, barn, deluge }) => {
        window.time = frame / 30;
        advance(n);
        if (deluge) {
          draw();
          return [app.canvas.toDataURL('image/jpeg', 0.965), window.metrics()];
        }
        const ease = (a, b) => {
          let u = Math.max(0, Math.min(1, (n - a) / (b - a)));
          return u * u * (3 - 2 * u);
        };
        if (barn) {
          const push = ease(0, 177),
            wide = ease(184, 398),
            settle = ease(602, 873),
            out = ease(853, 1116);
          locate(
            X + 5.15 + 1.51 * push - 2.11 * wide + 0.5 * settle,
            Y + 6.66 + 2.72 * push - 4.26 * wide + 0.97 * settle + 0.8 * out,
            b.elev + 2.35 + 0.93 * push - 0.33 * wide - 0.79 * settle,
            1.68 + 1.21 * push - 1.19 * wide + 0.44 * settle - 0.58 * out,
          );
          draw();
          return [app.canvas.toDataURL('image/jpeg', 0.965), window.metrics()];
        }
        const z =
          1.062 +
          1.22 * ease(30, 150) -
          1.11 * ease(243, 352) +
          0.83 * ease(352, 563) -
          0.81 * ease(611, 816) +
          0.29 * ease(864, 1032) +
          0.59 * ease(1037, 1197) -
          0.85 * ease(1205, 1490);
        const a =
          14 +
          ease(24, 149) * 7.7 -
          ease(217, 355) * 9.9 -
          ease(350, 596) * 4.4 +
          ease(640, 930) * 6 -
          ease(972, 1120) * 5 -
          3.42 * ease(1050, 1217) +
          4.4 * ease(1220, 1490);
        const shake = game.shake.step(1 / 30);
        locate(
          X + a,
          Y + 2.1 + 3.7 * ease(235, 355) - 1.15 * ease(390, 552) - 0.9 * ease(660, 920) + 1.65 * ease(1040, 1320),
          b.elev + 2.21,
          z,
        );
        r.camX += shake.x * 0.66;
        r.camY += shake.y * 0.66;
        draw();
        return [
          app.canvas.toDataURL('image/jpeg', 0.965),
          [
            n,
            frame,
            +(d.x - p.x).toFixed(2),
            +(d.y - p.y).toFixed(2),
            t.hazards?.fires.length,
            t.hazards?.pools.length,
            t.loose?.sources.length,
            t.loose?.cells.size,
            t.loose?.displaced,
            b.silos.map((s) => s.phase[0]).join(''),
            r.ignition?.active,
          ],
        ];
      },
      { n, frame, barn, deluge },
    );
    if (
      barn &&
      (metrics.at(-1) || (n === 240 && metrics[1] < 4) || (n === 600 && !metrics[3]) || (n === end && !metrics[7]))
    )
      throw Error('Barn did not burn and collapse cleanly at tick ' + n + ' ' + metrics.join(','));
    if (
      deluge &&
      (metrics[11] ||
        (n === 200 && (metrics[4] !== 2 || metrics[6] !== 6)) ||
        (n === 396 && (metrics[6] === 0 || metrics[6] >= 6)) ||
        (n === end &&
          (metrics[3] !== 'gone' || metrics[6] + metrics[7] + metrics[8] !== 0 || metrics[10] < 6 || !metrics[9])))
    )
      throw Error('Flood failed at tick ' + n + ' ' + JSON.stringify(metrics));
    if (n === 111 && !metrics.at(-1)) throw Error('Missing ignition pass');
    if (n === 1512 && (metrics.at(-2) !== 'gggggg' || metrics[8] < 1))
      throw Error('The driver did not clear the six bins');
    console.log('frame', JSON.stringify(metrics));
    await writeFile(
      root + '/' + label + '/' + String(samples ? n : frame).padStart(4, '0') + '.jpg',
      Buffer.from(pic.split(',')[1], 'base64'),
    );
  }
  if (!samples) {
    const sound = await page.evaluate(async () => {
      const samples = await offline.startRendering(),
        data = samples.getChannelData(0),
        bytes = new Uint8Array(data.buffer);
      let str = '';
      for (let i = 0; i < bytes.length; i += 16384) str += String.fromCharCode(...bytes.subarray(i, i + 16384));
      return btoa(str);
    });
    await writeFile(root + '/' + label + '/sound.f32', Buffer.from(sound, 'base64'));
    const duration = frames.length / 30;
    execFileSync(
      'ffmpeg',
      [
        '-hide_banner',
        '-nostdin',
        '-y',
        '-loglevel',
        'error',
        '-framerate',
        '30',
        '-i',
        '%04d.jpg',
        '-f',
        'f32le',
        '-ar',
        '48000',
        '-ac',
        '1',
        '-i',
        'sound.f32',
        '-af',
        `volume=8dB,afade=t=in:d=0.16,afade=t=out:st=${(duration - 1).toFixed(3)}:d=0.93`,
        '-vf',
        `scale=1600:900:in_range=full:out_range=tv:out_color_matrix=bt709:flags=lanczos,format=yuv420p,fade=out:st=${(duration - 0.55).toFixed(3)}:d=0.535`,
        '-colorspace',
        'bt709',
        '-color_primaries',
        'bt709',
        '-color_trc',
        'bt709',
        '-b:a',
        '160k',
        '-threads',
        '4',
        '-c:v',
        'libx264',
        '-crf',
        '17',
        '-preset',
        'veryfast',
        '-c:a',
        'aac',
        '-shortest',
        '-movflags',
        '+faststart',
        label + '.mp4',
      ],
      { cwd: root + '/' + label },
    );
  }

  if (errors.length) throw Error(errors.join('\n'));
} finally {
  await browser?.close();
  await server.close();
}
