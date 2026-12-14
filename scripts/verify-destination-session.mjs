// In-process controls on a stopped game. Only the outcome is injected to avoid a full manual demolition.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { CHROMIUM_ARGS, injectConsent, reservePort } from './capture/harness.mjs';

const port = await reservePort();
const server = await createServer({ server: { port, host: '127.0.0.1', hmr: false, open: false } });
await server.listen();
const browser = await chromium.launch({ args: CHROMIUM_ARGS });
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  await injectConsent(page);
  await page.route('**/src/main.ts*', async route => {
    const response = await route.fetch();
    const body = (await response.text()).replaceAll('void boot()', 'void boot().then(g => {g.app.stop(); window.game = g})');
    await route.fulfill({ response, body });
  });
  const site = 'gn-4883817'; // Aurora, a sibling of the Chicago plan
  await page.goto('http://127.0.0.1:' + port + '/?destination=' + site + '&mode=sandbox&weather=clear&season=summer&debug=1', { timeout: 90000 });
  await page.waitForFunction(() => window.game?.town, undefined, { timeout: 90000 });
  const result = await page.evaluate(async id => {
    const game = window.game;
    const initial = game.rules.seed;
    const recent = game.overworld.recentPlaces()[0].id;
    const sandboxClear = game.countyProgress.visited(id);
    const signature = () => JSON.stringify(game.town.buildings.map(b => [b.archetypeId, b.x, b.y]));
    const layout = signature();
    const authored = !!game.placement.cityPlan;
    game.reset('new');
    const rerolled = game.rules.seed !== initial && game.rules.destinationId === id;
    const exactUrl = () => {
      const params = new URLSearchParams(location.search);
      return params.get('destination') === id && params.get('mode') === game.rules.kind &&
        params.get('weather') === 'clear' && params.get('seed') === String(game.rules.seed);
    };
    if (!exactUrl()) throw Error('Sandbox reroll URL');
    game.setSession('challenge');
    game.reset('new');
    if (!exactUrl()) throw Error('Challenge New Layout URL');
    const challenge = game.rules.destinationId === id && game.rules.seed === initial && signature() === layout;
    game.startRecording();
    game.step(1 / 60);
    const recording = game.stopPlaythrough();
    await game.startReplay(JSON.parse(JSON.stringify(recording)));
    const replay = game.campaign.county.destinationId === id && game.rules.weather === 'clear' && signature() === layout;
    const win = () => {
      game.escrow = 1000;
      game.campaign.complete = true;
      game.judgeCampaign(game.campaign);
    };
    const balance = game.career.profile.walletBalance;
    win();
    if (game.career.profile.walletBalance !== balance) throw new Error('Replay paid out');
    const replayClear = game.countyProgress.visited(id);
    game.stopPlaythrough();
    game.hud.onRetryLevel();
    const retry = exactUrl() && game.rules.destinationId === id && game.rules.weather === 'clear' && signature() === layout;
    win();
    const clear = game.countyProgress.visited(id);
    const firstPay = game.career.profile.walletBalance - balance;
    if (firstPay <= 0) throw new Error('Challenge did not pay out');
    const chicago = game.countyProgress.visited('gn-4887398');
    game.hud.onNextLevel();
    const next = game.overworld.destinationFor('US-IL', 1).id;
    const advanced = game.rules.destinationId === next && new URLSearchParams(location.search).get('destination') === next;
    await game.deployCounty({ kind: 'challenge', regionId: 'US-IL', countyIndex: 6, destinationId: 'gn-4898015',
      season: 'summer', effects: 'on', mapSeed: 123, weather: 'clear' });
    const replayRate = game.runCountyCleared;
    win();
    if (game.settlement.replayMul !== 0.5) throw new Error('Sibling received a first-clear payout');
    const both = game.countyProgress.visited('gn-4898015') && game.countyProgress.clearedCount('US-IL') === 1;
    await game.deployCounty({ kind: 'sandbox', regionId: 'CA-NU', countyIndex: 6, destinationId: 'gn-5924351',
      season: 'summer', effects: 'on', mapSeed: 123, weather: 'clear' });
    const skyline = game.rules.destinationId === 'gn-5924351' && game.town.buildings.some(b => b.campaignLandmark);
    return { recent, sandboxClear, authored, rerolled, challenge, replay, replayClear, retry, clear, chicago, advanced, replayRate, both, skyline };
  }, site);
  console.log(result);
  assert.deepEqual(result, {
    recent: site, sandboxClear: false, authored: false, rerolled: true, challenge: true, replay: true,
    replayClear: false, retry: true, clear: true, chicago: false, advanced: true, replayRate: true, both: true, skyline: true,
  });
} finally {
  await browser.close();
  await server.close();
}
