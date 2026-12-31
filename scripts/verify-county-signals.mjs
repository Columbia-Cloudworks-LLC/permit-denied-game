import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { CHROMIUM_ARGS, injectConsent, reservePort } from './capture/harness.mjs';

const port = await reservePort();
const server = await createServer({ server: { port, host: '127.0.0.1', hmr: false, open: false } });
await server.listen();
const browser = await chromium.launch({ args: [...CHROMIUM_ARGS, '--mute-audio'] });
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 660 }, hasTouch: true });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await injectConsent(page);
  await page.route('**/src/main.ts*', async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replaceAll(
      'void boot()',
      'void boot().then(g => {g.app.stop(); window.game = g})',
    );
    await route.fulfill({ response, body });
  });

  async function visit(id, mode = 'challenge') {
    await page.goto(
      'http://127.0.0.1:' +
        port +
        '/?' +
        (id.includes('=') ? id : 'destination=' + id) +
        '&mode=' +
        mode +
        '&weather=clear&season=summer&noHud=1',
      { timeout: 90000 },
    );
    await page.waitForFunction(() => window.game?.town, undefined, { timeout: 90000 });
    await page.evaluate(() => {
      const g = window.game;
      window.land = () => {
        g.renderer.airlift?.landForRecording();
        g.mode = 'play';
        g.audio.setMuted(true);
        g.step(1 / 60);
      };
      window.down = (prefix, flush = true) => {
        const b = g.town.buildings.find((b) => b.archetypeId.startsWith(prefix) && !g.arcade.isDown(b));
        if (!b) throw Error('Missing ' + prefix + ' in ' + g.divine.origin);
        b.cells.forEach((c) => {
          c.state = 'gone';
        });
        g.arcade.changed.add(b);
        if (flush) g.arcade.flushDamage();
      };
      window.focusSite = (b) => {
        g.dozer.x = b.x + b.w * b.cellSize + 2;
        g.dozer.y = b.y + b.d * b.cellSize + 2;
        const zoom = g.renderer.zoom;
        g.renderer.camX = (g.dozer.x - g.dozer.y) * 22 * zoom;
        g.renderer.camY = (g.dozer.x + g.dozer.y) * 11 * zoom;
      };
      window.land();
    });
  }
  const shot = async (name, change) => {
    if (change) await page.evaluate(change);
    const state = await page.evaluate(() => {
      const g = window.game;
      if (!g.audio.muted) throw Error('Unmuted');
      g.syncLook();
      g.draw(1 / 60);
      g.app.render();
      return [
        g.mode,
        getComputedStyle(g.hudRoot).opacity,
        g.renderer.hudOverlay.visible,
        g.renderer.cashPopups.root.visible,
        g.renderer.bowlingStrikes.root.visible,
      ];
    });
    const surface = await page.evaluate(() => {
      const root = document.querySelector('#hud-root');
      return { inert: root.inert, height: document.querySelector('#game-root').clientHeight, windowHeight: innerHeight };
    });
    assert.equal(surface.inert, name !== 'hud', name);
    if (surface.inert) assert.equal(surface.height, surface.windowHeight, name);
    console.log(name, state);
    assert.deepEqual(state, ['play', name === 'hud' ? '1' : '0', name === 'hud', name === 'hud', name === 'hud']);
    if (process.env.SHOTS && (!process.env.FILTER || new RegExp(process.env.FILTER).test(name)))
      await page.screenshot({ path: process.env.SHOTS + '/' + name + '.png' });
  };
  if (!process.env.EXHIBITS_ONLY) {
    await visit('gn-4560349');
    await shot('start', () => {
      const g = window.game;
      for (let i = 0; i < 40; i++) g.step(1 / 60);
    });
    await page.keyboard.press('F8');
    assert.equal(await page.evaluate(() => window.game.noHud), true, 'A county ignores the test-map hotkey');
    await shot('hud', () => { window.game.noHud = false; });
    await page.evaluate(() => { window.game.noHud = true; });
    await page.keyboard.down('ArrowUp');
    const moved = await page.evaluate(() => {
      const g = window.game,
        { x, y } = g.dozer;
      for (let i = 0; i < 70; i++) g.step(1 / 60);
      return Math.hypot(g.dozer.x - x, g.dozer.y - y);
    });
    await page.keyboard.up('ArrowUp');
    assert.ok(moved > 0.05, 'Drive with HUD off');
    await shot('salvage', () => {
      const g = window.game;
      if (!g.objectives.salvageGoal) throw Error('No salvage goal');
      g.objectives.salvage = g.objectives.salvageGoal;
      g.survival.armor = 75;
      g.survival.engine = 75;
    });
    await shot('damage', () => {
      const g = window.game;
      g.survival.armor = 0;
      g.survival.engine = 9;
      for (let i = 0; i < 10; i++) g.step(1 / 60);
    });
    await shot('site', () => {
      const g = window.game,
        b = g.objectives.required.find((t) => t.target).target;
      window.focusSite(b);
    });
    await shot('settling', () => {
      const g = window.game;
      g.objectives.required.find((t) => t.target).settling = true;
      g.survival.armor = 50;
      g.survival.repair = 0.6;
    });
    await shot('down', () => {
      const g = window.game;
      g.objectives.required.find((t) => t.target).done = true;
      g.survival.engine = 50;
      g.survival.repair = 0;
    });
    await shot('fallen', () => {
      const g = window.game;
      g.dozer.motorTime += 0.6;
      g.survival.time += 0.6;
    });
    await page.evaluate(async () => {
      const g = window.game;
      const kit = await g.ensureKit();
      g.survival.engine = g.survival.maxEngine;
      window.fit = (id) => {
        g.rig = kit.createRig({ ...g.loadout, blade: { id: 'explosive_blade', tier: 1 }, aux: { id, tier: 1 } });
      };
    });
    for (const id of ['jato_thrusters', 'wrecking_harpoon', 'seismic_ripper']) {
      await page.evaluate((id) => window.fit(id), id);
      await shot(id + '-ready', () => {
        window.game.rig.blade.state = 'ready';
      });
      await shot(id + '-active', () => {
        const { blade, aux } = window.game.rig;
        blade.state = 'armed';
        blade.window = 2;
        if (aux.id === 'seismic_ripper') aux.deployed = true;
        if (aux.id === 'jato_thrusters') aux.burn = 1;
        if (aux.id === 'wrecking_harpoon')
          aux.tether = { x: window.game.dozer.x + 4, y: window.game.dozer.y, z: 1, t: 0 };
      });
      if (id !== 'seismic_ripper')
        await shot(id + '-reload', () => {
          const { blade, aux } = window.game.rig;
          blade.state = 'charging';
          blade.cooldown = 11;
          aux.tether = null;
          aux.burn = 0;
          aux.cooldown = 8;
        });
    }
    await visit('gn-4560349');
    await shot('warning', () => {
      const g = window.game;
      for (const prefix of ['synagogue-', 'church-', 'mosque-']) window.down(prefix);
      for (let i = 0; i < 1100 && !g.divine.warning; i++) g.step(1 / 60);
      if (!g.divine.warning) throw Error('No warning');
    });
    await shot('encounter', () => {
      const g = window.game;
      for (let i = 0; i < 260 && !g.divine.active; i++) g.step(1 / 60);
      if (!g.divine.active) throw Error('No encounter');
    });
    // Unlock only the isolated browser profile, using ordinary county progress.
    await page.evaluate(() => {
      for (const region of ['US-WI', 'US-IL'])
        for (let i = 1; i <= 6; i++) window.game.countyProgress.markCleared(region, i);
    });
    await visit('region=US-WI&county=7');
    await shot('capitol', () => {
      const g = window.game;
      if (!g.objectives.ceremonial) throw Error('Missing Capitol');
      window.focusSite(
        g.objectives.required.find((t) => t.target?.campaignLandmark)?.target ??
          g.objectives.required.find((t) => t.target).target,
      );
    });
    await shot('guard', () => {
      const g = window.game,
        a = g.town.authority;
      a.reliefT = 2;
      a.waveT = 1;
      window.focusSite(a.hq);
    });
    await shot('relief', () => {
      const g = window.game;
      g.town.authority.relief = 'arrived';
      g.town.authority.level = 'degraded';
    });
    await shot('offline', () => {
      const a = window.game.town.authority;
      a.level = 'offline';
      a.relief = 'beaten';
    });
    await shot('approach', async () => {
      const g = window.game;
      const { forecastEntrance, lanePoints } = await import('/src/vehicle/traffic.ts');
      const { worldToScreen } = await import('/src/world/iso.ts');
      const traffic = g.town.traffic;
      g.town.authority.level = 'full-alert';
      traffic.policeQueued = 1;
      const gate = forecastEntrance(g.town, traffic, g.dozer);
      if (!gate) throw Error('Missing entry road');
      const p = lanePoints(g.town.network, gate.inbound)[2];
      const q = worldToScreen(p.x, p.y, g.ground(p.x, p.y));
      g.aimCamera = () => {
        g.renderer.camX = q.x * g.renderer.zoom;
        g.renderer.camY = q.y * g.renderer.zoom;
      };
    });
    await visit('region=US-IL&county=7&contract=finale');
    await shot('springfield', () => {
      const g = window.game;
      if (g.arcade.job !== 'finale' || g.objectives.required.length !== 4)
        throw Error('Expected four departments, got ' + g.arcade.job);
      window.focusSite(g.objectives.required.find((t) => t.target).target);
    });
    await shot('attack', () => {
      const g = window.game;
      const source = { x: g.dozer.x - 6, y: g.dozer.y + 3, elev: g.dozer.elev };
      g.survival.attacks.push({ source, x: g.dozer.x + 1, y: g.dozer.y + 1, delay: 0.25, damage: 5 });
    });
  }
  for (const [id, kind] of [
    ['gn-4243951', 'cow'],
    ['gn-4235980', 'grain'],
  ]) {
    await visit('destination=' + id + '&contract=big');
    await page.evaluate((expected) => {
      const g = window.game;
      if (g.town.exhibit?.kind !== expected) throw Error('Missing exhibit ' + expected);
      window.focusSite(g.arcade.targets[0]);
    }, kind);
    await shot(kind);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.close();
}
