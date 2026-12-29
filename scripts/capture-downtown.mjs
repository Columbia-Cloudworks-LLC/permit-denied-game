// From the game root, run DOWNTOWN_AUDIO=/path/to/Demolition.wav node scripts/capture-downtown.mjs
// --proof samples three frames per shot. --encode assembles an existing full capture.
import { build, preview } from 'vite';
import { launch } from './perf/launch.mjs';
import { privacyTestSetup } from './privacy-test-setup.mjs';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import archive from '../marketing/social/archive.json' with { type: 'json' };
import { execFileSync } from 'node:child_process';

const out = 'artifacts/downtown-v3';
const dist = out + '/game';
mkdirSync(out, { recursive: true });

// 30 fps edit. Hit entries mark contact. Drive entries mark cuts. Impact times use nearest frames.
const shots = [
  { at: 0, city: 4883817, drive: [224, 221.3, Math.PI], zoom: [2.1, 1.42] },
  { at: 64, city: 5284905, drive: [143, 79, Math.PI], zoom: [0.98, 0.455] },
  { at: 126, city: 5847411, drive: [100, 94, -Math.PI / 2], zoom: [1.7, 1.28] },
  { at: 187, city: 4887398, drive: [112, 70, Math.PI / 2], zoom: [1.12, 0.42] },
  { at: Math.round(8.52 * 30), city: 4883817, entry: 'left', hit: 'brick-brewpub', zoom: [1.15, 1.52] },
  { at: 295, city: 5368361, drive: [172, 140, Math.PI], zoom: [0.42, 0.97] },
  {
    at: Math.round(11.08 * 30),
    city: 5368361,
    entry: 'right',
    hit: 'hollywood-movie-palace',
    zoom: [0.94, 1.32],
  },
  { at: 372, city: 4883817, drive: [123.3, 37, -Math.PI / 2], zoom: [1.8, 1.5] },
  {
    at: Math.round(13.65 * 30),
    city: 4887398,
    entry: 'bottom',
    hit: 'hancock-taper-tower',
    zoom: [0.61, 1.5],
  },
];
// Lead into each wall for eight frames, leaving the first fracture on the audio cue.
const start = (shot) => shot.at - (shot.hit ? 8 : 0);
const proof = process.argv.includes('--proof');

if (proof) mkdirSync(out + '/proof', { recursive: true });
else if (!process.env.DOWNTOWN_AUDIO) throw Error('Set DOWNTOWN_AUDIO to the approved 15-second WAV');

// Resolve the card before the long capture. Proof frames never need video assets.
const closingCard = proof ? undefined : resolveClosingCard();
if (!process.argv.includes('--encode')) await shoot();
if (!proof) exportFilm(process.env.DOWNTOWN_AUDIO);

async function shoot() {
  // Instrument an isolated build only. No debug hooks or soundtrack in the shipped game.
  await build({
    configFile: false,
    logLevel: 'error',
    build: { outDir: dist, target: 'es2022', minify: false },
    plugins: [
      {
        name: 'downtown-camera',
        enforce: 'pre',
        transform(source, id) {
          if (id.endsWith('/src/pwa/register.ts')) return 'export function registerGamePwa() {}';
          if (!id.endsWith('/src/main.ts')) return;
          return (
            "import { createVehicle, hitVehicle } from './vehicle/runtime'; import {vehicleDefinition} from './vehicle/definitions'; window.stunts={createVehicle,hitVehicle,vehicleDefinition}; import { applyCellDamage } from './structure/building'; window.damage = applyCellDamage;\n" +
            source.replaceAll('void boot();', 'void boot().then(g=>{g.app.stop();window.game=g});')
          );
        },
      },
    ],
  });
  const server = await preview({
    configFile: false,
    build: { outDir: dist },
    preview: { host: '127.0.0.1', port: 5487 },
  });
  const browser = await launch(false);
  try {
    for (let i = 0; i < shots.length; i += 3)
      await Promise.all(shots.slice(i, i + 3).map((s, j) => capture(s, i + j)));
  } finally {
    await browser.close();
    await server.close();
  }

  async function capture(shot, index) {
    const count = (shots[index + 1] ? start(shots[index + 1]) : 450) - start(shot);
    const page = await browser.newPage({ viewport: { width: 720, height: 1280 }, serviceWorkers: 'block' });
    await privacyTestSetup(page);
    page.on('pageerror', (e) => console.error(e.message));
    await page.goto(
      server.resolvedUrls.local[0] +
        '?destination=gn-' +
        shot.city +
        '&mode=sandbox&traffic=gridlock&weather=clear&season=summer',
    );
    await page.waitForFunction(() => window.game?.town, null, { timeout: 90000 });
    // The desktop instrument deck otherwise takes 122px from the portrait canvas.
    await page.addStyleTag({ content: '#game-root { inset: 0 !important; }' });
    await page.evaluate(
      ({ shot, count }) => {
        const g = window.game,
          t = g.town,
          r = g.renderer;
        if (g.mode !== 'play' || g.rules.destinationId !== 'gn-' + shot.city) throw Error('Wrong location');
        g.app.resize();
        const { width, height } = g.app.canvas;
        if (width !== 720 || height !== 1280) throw Error(`Unexpected capture size ${width}x${height}`);
        const b = shot.hit && t.buildings.find((v) => v.archetypeId === shot.hit);
        if (shot.hit && !b) throw Error(shot.hit);
        if (b?.coreCollapse)
          b.coreCollapse.definition = { ...b.coreCollapse.definition, warningDuration: 0.08, duration: 1.91 };
        const left = shot.entry === 'left',
          right = shot.entry === 'right';
        const heading = left ? -Math.PI / 4 : right ? Math.PI * 0.75 : -Math.PI * 0.75;
        const angle = b ? heading : shot.drive[2];
        const dx = Math.cos(angle),
          dy = Math.sin(angle);
        const pos = b
          ? [
              b.x + b.w * b.cellSize * (left ? 0.25 : 1) - dx * 1.65,
              b.y + b.d * b.cellSize * (right ? 0.25 : 1) - dy * 1.65,
              angle,
            ]
          : shot.drive;
        g.lookAtWorld(...pos, shot.zoom[0]);
        g.applyLoadout();
        r.cashPopups.root.visible = r.hqPin.visible = r.landmarkPin.visible = false;
        g.input.axis = () => ({ throttle: 1, steer: 0 });
        g.input.blade = () => !!b;
        const d = g.dozer;
        const { createVehicle, hitVehicle, vehicleDefinition } = window.stunts;
        const cars = b
          ? []
          : ['car', 'pickup', 'hatchback', 'panel-van', 'car'].map((id, j) => {
              const side = j % 2 ? 0.88 : -0.88;
              const v = createVehicle(id, 0, 0, angle + (j % 2 ? 0 : Math.PI), j % 2);
              t.vehicles.push(v);
              return {
                v,
                side,
                half: vehicleDefinition(id).length / 2,
                speed: j % 2 ? 3.6 : -4.35,
                along: [6, 8, 17, 15, 27][j],
                struck: false,
              };
            });
        // The overlook bends between the three junctions on Bisbee's Main Street.
        // Use the same centerline for the dozer and both traffic lanes.
        const overlook = shot.city === 5284905;
        function roadY(x) {
          const offsets = [0, -3, -2.5, 1, 2, -1, 0];
          const station = x < 135 ? (x - 102) / 33 : (x - 135) / 41;
          const t = Math.max(0, Math.min(6, station * 6));
          const k = Math.min(5, Math.floor(t)),
            f = t - k;
          return 82 + offsets[k] + (offsets[k + 1] - offsets[k]) * f * f * (3 - 2 * f);
        }
        function tangent(x) {
          return Math.PI + Math.atan((roadY(x + 1) - roadY(x - 1)) / 2);
        }
        function driveTraffic(time, distance) {
          for (const car of cars) {
            if (car.struck) continue;
            const { v, side, half, speed } = car;
            const along = car.along + speed * time;
            v.x = pos[0] + dx * along - dy * side;
            v.y = pos[1] + dy * along + dx * side;
            if (overlook) {
              v.y = roadY(v.x) - side;
              v.heading = tangent(v.x) + (speed < 0 ? Math.PI : 0);
            }
            v.elev = g.ground(v.x, v.y);
            v.odo = time * Math.abs(speed);
            if (along - distance > 1.7 + half) continue;
            // An off-centre blade strike. Release the steering permanently on contact.
            const sign = Math.sign(side);
            hitVehicle(v, [
              {
                source: 'blade',
                x: v.x - dx * half,
                y: v.y - dy * half,
                z: v.elev + 0.48,
                nx: 0.6 * dx - 0.8 * dy * sign,
                ny: 0.6 * dy + 0.8 * dx * sign,
                nz: 0,
                impulse: 74,
              },
            ]);
            v.omega -= sign * 4;
            car.struck = true;
          }
        }
        window.frame = (i, draw) => {
          const f = b ? i - 8 : i;
          const u = Math.max(0, f) / (count - 1 - (b ? 8 : 0));
          if (b && f >= 0) {
            // Propagate from the actual contact corner toward the far walls.
            for (const cell of b.cells) {
              if (cell.floor !== 0) continue;
              const x = cell.gx / Math.max(1, b.w - 1),
                y = cell.gy / Math.max(1, b.d - 1);
              const delay = Math.floor(
                6 * (Math.abs(x - (left ? 0.25 : 1)) + Math.abs(y - (right ? 0.25 : 1))),
              );
              if (delay === f) window.damage(b, cell, 10000, dx, dy, g.particles, []);
            }
          }
          for (let n = 0; n < (b ? 4 : 2); n++) {
            if (!b || f < 0) {
              const distance = b ? (f + n / 4) * (left ? 0.77 : right ? 0.63 : 2.75) : (i * 2 + n) * 0.205;
              d.x = pos[0] + distance * dx;
              d.y = pos[1] + distance * dy;
              d.heading = overlook ? tangent(d.x) : angle;
              if (overlook) d.y = roadY(d.x);
              if (!b) driveTraffic((i * 2 + n) / 60, distance);
            }
            g.step(1 / 60);
          }
          if (i === count - 1 && cars.length && !cars.some((c) => c.struck && c.v.compact.amount > 0.5))
            throw Error('No crushed traffic at ' + shot.at);
          if (!draw) return;
          const tower = !!b && b.floors > 10;
          const push = tower ? u ** 3 : u;
          const z = shot.zoom[0] + (shot.zoom[1] - shot.zoom[0]) * push;
          g.frameDozer(z);
          if (b) {
            r.camX = (b.x + (b.w * b.cellSize) / 2 - (b.y + (b.d * b.cellSize) / 2)) * 22 * z;
            r.camY =
              ((b.x + (b.w * b.cellSize) / 2 + b.y + (b.d * b.cellSize) / 2) * 11 - g.ground(b.x, b.y) * 14) *
                z -
              Math.min(408, b.floors * 21 * z) * (1 - u * u * 0.84);
            // Leave a visible run-up inside the portrait crop, then follow the debris.
            r.camX += (left ? -70 : right ? 70 : 0) * (1 - u);
            r.camY += tower ? 155 * (1 - u) : 60;
          } else if (shot.city === 5284905) {
            // Reveal the terraced Lavender Pit below the overlook.
            r.camX -= 225 * u * (2 - u);
            r.camY -= 65 + 36 * u;
          } else r.camY -= 95;
          r.layout(720, 1280, 0, 0);
          r.draw(t, d, g.particles, g.birds, 1 / 30);
          g.app.render();

          return g.app.canvas.toDataURL('image/jpeg', 0.97);
        };
      },
      { shot, count },
    );
    for (let i = 0; i < count; i++) {
      const draw = !proof || i === 0 || i === Math.floor(count / 2) || i === count - 1;
      const data = await page.evaluate(([i, draw]) => window.frame(i, draw), [i, draw]);
      if (draw)
        writeFileSync(
          out + (proof ? '/proof/' : '/') + (start(shot) + i) + '.jpg',
          Buffer.from(data.split(',')[1], 'base64'),
        );
    }
    console.log('Shot', index, 'complete');
    await page.close();
  }
}

function resolveClosingCard() {
  const file = 'marketing/social/cards/close.mp4';
  if (existsSync(file)) return file;
  let bytes;
  try {
    bytes = execFileSync('git', ['show', archive.revision + ':' + file], { stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (cause) {
    throw new Error('Restore the closing card to ' + file + ' from the gallery in marketing/social/README.md.', { cause });
  }
  const restored = out + '/close.mp4';
  writeFileSync(restored, bytes);
  return restored;
}

function exportFilm(audio) {
  // Encode the source once, then append the complete card, including its audio.
  const filter = [
    '[0:v]crop=ih*9/16:ih,scale=1080:1920:flags=lanczos,setsar=1,format=yuv420p[film]',
    '[1:a]aresample=48000,apad,atrim=end_sample=720000,aformat=channel_layouts=stereo[mix]',
    '[2:a]aresample=48000,apad,atrim=end_sample=225600,pan=stereo|c0=c0|c1=c0[card]',
    '[film][mix][2:v][card]concat=n=2:v=1:a=1[v][a]',
  ].join(';');
  execFileSync(
    'ffmpeg',
    [
      '-loglevel',
      'error',
      '-y',
      '-framerate',
      '30',
      '-t',
      '15',
      '-i',
      out + '/%d.jpg',
      '-i',
      audio,
      '-i',
      closingCard,
      '-filter_complex',
      filter,
      '-map',
      '[v]',
      '-map',
      '[a]',
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '16',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '256k',
      '-movflags',
      '+faststart',
      out + '/Downtown-v3.mp4',
    ],
    { stdio: 'inherit' },
  );
}
