// Run with node scripts/verify-divine-retribution.mjs. Exercise the real session,
// renderer, career store and replay controls in an isolated browser context.
// Inject settled building damage and completed checklists only in this page.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { CHROMIUM_ARGS, injectConsent, reservePort } from './capture/harness.mjs';

const port = await reservePort();
const server = await createServer({ server: { port, host: '127.0.0.1', hmr: false, open: false } });
await server.listen();
const browser = await chromium.launch({ args: CHROMIUM_ARGS });
try {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true });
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
      'http://127.0.0.1:' + port + '/?destination=' + id + '&mode=' + mode + '&weather=clear&season=summer&debug=1',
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
      window.playToStrike = () => {
        for (let i = 0; i < 1100 && !g.divine.active; i++) g.step(1 / 60);
        g.draw(1 / 60);
        g.app.render();
        return [g.divine.active?.kind, g.elapsed, g.divine.line?.origin];
      };
      window.land();
    });
  }
  const balance = () => page.evaluate(() => window.game.career.profile.retribution);
  await visit('gn-4560349'); // Philadelphia
  await page.evaluate(() => {
    // With the summer Philadelphia seed the first point is eligible here.
    for (const prefix of ['synagogue-', 'church-', 'mosque-']) window.down(prefix);
  });
  const original = await balance();
  assert.equal(original.groups.length, 3);
  assert.equal(original.groups[0].wait, 0);
  const bail = await page.evaluate(() => {
    const g = window.game;
    const [kind] = window.playToStrike();
    const panel = document.querySelector('.divine');
    const avatar = panel.querySelector('img');
    if (avatar.alt !== 'Yahweh' || !avatar.src.endsWith('/messenger/yahweh.webp') ||
        panel.innerText.includes('Yahweh') || !panel.innerText.includes('One frog.')) throw Error('Unexpected dialogue');
    for (let i = 0; i < 225; i++) g.step(1 / 60);
    g.draw(1 / 60);
    if (!panel.querySelector('.divine-message').hidden || panel.innerText.trim() !== 'Drive around the frog')
      throw Error('Expected the driving hint to survive the dialogue');
    g.settleOpenRun('bailout');
    return [kind, g.divine.run.used, document.querySelector('.divine-exit').hidden];
  });
  assert.deepEqual(bail, ['frog', 1, false]);
  assert.deepEqual(await balance(), original);

  await visit('gn-5150529'); // Cleveland
  assert.deepEqual(await balance(), original);
  const live = await page.evaluate(() => {
    const g = window.game;
    g.startRecording();
    const first = window.playToStrike();
    window.recording = JSON.parse(JSON.stringify(g.stopPlaythrough()));
    return first;
  });
  assert.equal(live[2], 'Philadelphia, PA');
  const replay = await page.evaluate(async () => {
    const g = window.game;
    await g.startReplay(window.recording);
    const first = window.playToStrike();
    window.down('church-');
    g.stopPlaythrough();
    return first;
  });
  assert.deepEqual(replay, live);
  assert.deepEqual(await balance(), original);
  const lost = await page.evaluate(() => {
    const g = window.game;
    g.hud.onRetryLevel();
    window.land();
    window.playToStrike();
    g.escrow = 100;
    g.timeLeft = 0;
    g.judgeCampaign(g.campaign);
    return [g.mode, g.divine.run.used];
  });
  assert.deepEqual(lost, ['results', 1]);
  assert.deepEqual(await balance(), original);
  const won = await page.evaluate(() => {
    const g = window.game;
    g.hud.onRetryLevel();
    window.land();
    window.playToStrike();
    window.down('church-', false);
    for (const t of g.objectives.required) t.done = true;
    g.judgeCampaign(g.campaign);
    return [g.mode, g.divine.run.cleared];
  });
  assert.deepEqual(won, ['results', 1]);
  const victory = await balance();
  assert.equal(victory.groups.filter((p) => p.left === 4).length, 2);
  assert.equal(victory.groups.filter((p) => p.left === 5 && p.origin === 'Cleveland, OH').length, 1);
  // A legacy replay action must never reopen a live contract or add points.
  const afterWin = await page.evaluate(() => {
    const g = window.game;
    g.startOvertime();
    return [g.mode, !!g.rampage, !!document.querySelector('[data-act=rampage], #cash-out')];
  });
  assert.deepEqual(afterWin, ['results', false, false]);
  assert.deepEqual(await balance(), victory);
  await visit('gn-4560349', 'sandbox');
  assert.deepEqual(
    await page.evaluate(() => {
      window.down('church-');
      return window.game.divine.run.counts();
    }),
    { Jesus: 1, Yahweh: 0, Allah: 0 },
  );
  assert.deepEqual(await balance(), victory);
  await visit('gn-5847768');
  assert.equal(await page.evaluate(() => window.game.divine.notice?.speaker), 'Jesus');
  assert.deepEqual(errors, []);
  console.log('Passed retribution checks for bailout, replay, loss, win, closed contracts, sandbox and mandatory sites.');
} finally {
  await browser.close();
  await server.close();
}
