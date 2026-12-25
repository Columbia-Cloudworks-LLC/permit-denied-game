// Real fixed-step county. Only the driver's inputs affect the simulation.
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { CHROMIUM_ARGS, injectConsent, reservePort } from './capture/harness.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';

const out = process.env.OUT || 'artifacts/county-drive';
await mkdir(out, { recursive: true });
const port = await reservePort();
const server = await createServer({ server: { port, host: '127.0.0.1', hmr: false, open: false } });
await server.listen();
const browser = await chromium.launch({ args: [...CHROMIUM_ARGS, '--mute-audio'] });
const name = process.argv[2] || 'survey';
const record = name !== 'survey';
const fps = 20;
const tape = record ? JSON.parse(await readFile(out + '/drive.json', 'utf8')) : undefined;
let video;
try {
  const page = await browser.newPage({ viewport: { width: 1088, height: 640 } });
  const errors = [];
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  await injectConsent(page);
  await page.route('**/src/main.ts*', async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replaceAll('void boot()', 'void boot().then(g=>{g.app.stop();window.game=g})');
    await route.fulfill({ response, body });
  });
  const query = 'destination=gn-4243951&mode=challenge&noHud=1&season=summer&weather=clear';
  await page.goto('http://127.0.0.1:' + port + '/?' + query, { timeout: 90000 });
  await page.waitForFunction(() => window.game?.town, undefined, { timeout: 90000 });
  const init = await page.evaluate(
    ({ tape, fps }) => {
      const g = window.game,
        d = g.dozer;
      if (g.elapsed !== 0 || !g.noHud || g.mode !== 'play' || g.loadout.blade || g.loadout.aux)
        throw Error('Expected a fresh stock start');
      g.audio.setMuted(true);
      const dt = 1 / 60;
      const key = (key, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { key }));
      // Enter is the regular arrival skip. No landing, camera or state overrides.
      key('Enter', true);
      g.frame(dt);
      key('Enter', false);
      for (let i = 0; g.renderer.airlift?.active && i < 1200; i++) g.frame(dt);
      if (g.renderer.airlift?.active) throw Error('Arrival did not complete');
      const begin = g.elapsed;
      let old = { ...d },
        stall = 0,
        reverse = 0,
        panic = 0,
        cool = false,
        turn = 0,
        prior = '',
        tick = 0;
      const inputs = [],
        log = [];
      const distance = (p) => Math.hypot(d.x - p.x, d.y - p.y);
      const delta = (p) => {
        const a = Math.atan2(p.y - d.y, p.x - d.x) - d.heading;
        return Math.atan2(Math.sin(a), Math.cos(a));
      };
      function pilot() {
        const b = g.objectives.next?.target;
        if (!b || b.retired || b.fullyDown || g.objectives.next.settling || (b.canopy && g.arcade.supports >= 3))
          return '';
        let best = Infinity,
          aim = { x: b.x + (b.w * b.cellSize) / 2, y: b.y + (b.d * b.cellSize) / 2 };
        for (const cell of b.cells) {
          if (cell.floor || !['intact', 'cracked'].includes(cell.state)) continue;
          const point = { x: b.x + (cell.gx + 0.5) * b.cellSize, y: b.y + (cell.gy + 0.5) * b.cellSize };
          const score = distance(point) + 0.55 * Math.abs(delta(point));
          if (score < best) {
            best = score;
            aim = point;
          }
        }
        if (distance(old) < 0.12 && prior.includes('w')) stall++;
        else stall = 0;
        old = { x: d.x, y: d.y };
        if (stall >= 9) {
          reverse = 9;
          stall = 0;
          panic++;
          turn = panic % 2 ? 'a' : 'd';
        }
        if (d.heat > 59 || d.track > 76) cool = true;
        if (d.heat < 24 && d.track < 36) cool = false;
        if (reverse > 0) {
          reverse--;
          return 's' + (reverse < 4 ? turn : '');
        }
        const angle = delta(aim);
        return (Math.abs(angle) < 1.15 && !cool ? 'w ' : '') + (angle < -0.14 ? 'a' : angle > 0.14 ? 'd' : '');
      }
      window.drive = () => {
        if (tick % 6 === 0) {
          const command = tape ? tape.inputs[tick / 6] : pilot();
          if (command === undefined) throw Error('Inputs exhausted before results');
          for (const k of 'wasd ') if (prior.includes(k) !== command.includes(k)) key(k, command.includes(k));
          prior = command;
          inputs.push(command);
        }
        g.step(dt);
        tick++;
        const last = log.at(-1);
        if (
          !last ||
          tick % 60 === 0 ||
          g.mode !== 'play' ||
          last.job !== g.objectives.next?.short ||
          last.supports !== g.arcade.supports ||
          last.armor !== g.survival.armor ||
          last.waves !== g.town.authority.waves
        ) {
          log.push({
            tick,
            t: +g.elapsed.toFixed(2),
            x: +d.x.toFixed(1),
            y: +d.y.toFixed(1),
            job: g.objectives.next?.short,
            detail: g.objectives.next?.detail,
            supports: g.arcade.supports,
            armor: g.survival.armor,
            engine: g.survival.engine,
            waves: g.town.authority.waves,
            mode: g.mode,
            heat: Math.round(d.heat),
          });
        }
      };
      window.capture = () => {
        g.draw(1 / fps);
        g.app.render();
        if (!g.audio.muted || getComputedStyle(g.hudRoot).opacity !== '0' || g.renderer.hudOverlay.visible)
          throw Error('HUD or audio active');
        return g.app.canvas.toDataURL('image/jpeg', 0.94).split(',')[1];
      };
      window.report = () => ({
        inputs,
        log,
        begin,
        tick,
        won: !!g.campaign.complete,
        mode: g.mode,
        death: g.death,
        zoom: g.renderer.zoom,
        remaining: g.timeLeft,
        objectives: g.objectives.required.map((t) => [t.short, t.done]),
      });
      return {
        query: location.search,
        begin,
        zoom: g.renderer.zoom,
        clock: g.timeLeft,
        spawn: [d.x, d.y],
        region: g.campaign.county,
        targets: g.objectives.required.map((t) => [t.short, t.target?.x, t.target?.y]),
      };
    },
    { tape, fps },
  );
  console.log(init);
  if (!record) {
    await page.evaluate(() => {
      for (let i = 0; i < 9000 && game.mode === 'play'; i++) window.drive();
    });
  } else {
    video = spawn(
      'ffmpeg',
      [
        '-loglevel',
        'error',
        '-y',
        '-framerate',
        String(fps),
        '-f',
        'image2pipe',
        '-vcodec',
        'mjpeg',
        '-i',
        '-',
        '-vf',
        'pad=ceil(iw/2)*2:ceil(ih/2)*2',
        '-an',
        '-c:v',
        'libx264',
        '-threads',
        '3',
        '-preset',
        'veryfast',
        '-crf',
        '16',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        out + '/' + name + '.mp4',
      ],
      { stdio: ['pipe', 'inherit', 'inherit'] },
    );
    const send = async (data) => {
      if (!video.stdin.write(Buffer.from(data, 'base64'))) await once(video.stdin, 'drain');
    };
    let frames = 0,
      done = false;
    while (!done) {
      const result = await page.evaluate((fps) => {
        const frames = [];
        for (let n = 0; n < 10 && game.mode === 'play'; n++) {
          frames.push(window.capture());
          for (let j = 0; j < 60 / fps && game.mode === 'play'; j++) window.drive();
        }
        return { frames, done: game.mode !== 'play' };
      }, fps);
      for (const data of result.frames) await send(data);
      if (frames % 60 === 0 || done || result.done)
        await writeFile(out + '/' + name + '-' + frames + '.jpg', Buffer.from(result.frames[0], 'base64'));
      frames += result.frames.length;
      done = result.done;
      if (frames % 50 === 0 || done) console.log('frames', frames, Date.now());
    }
    video.stdin.end();
    const [code] = await once(video, 'close');
    assert.equal(code, 0);
    await page.evaluate(() => {
      for (let i = 0; i < 250 && game.encore && !game.encore.done; i++) game.frame(0.05);
      game.draw(0);
      game.app.render();
    });
    await page.screenshot({ path: out + '/' + name + '-result.png' });
  }
  const report = await page.evaluate(() => window.report());
  console.log({
    ...report,
    inputs: report.inputs.length,
    log: report.log.filter((x, i, a) => i === 0 || x.tick % 300 === 0 || x.mode !== 'play' || x.job !== a[i - 1].job),
  });
  await writeFile(out + '/' + (record ? name : 'drive') + '.json', JSON.stringify({ ...report, init }, null, 2));
  assert.deepEqual(errors, []);
  if (record) {
    assert.equal(report.tick, tape.tick);
    assert.equal(report.won, true);
  }
} finally {
  if (video && !video.stdin.writableEnded) video.stdin.end();
  await browser.close();
  await server.close();
}
