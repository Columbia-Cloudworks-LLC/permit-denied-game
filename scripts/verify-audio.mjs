// Run with node scripts/verify-audio.mjs. Keep the inspection bridge in this
// isolated browser page, using the same entry instrumentation as perf captures.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launch, openGame } from './perf/launch.mjs';

const server = await createServer({ server: { host: '127.0.0.1', port: 5383, hmr: false } });
await server.listen();
let browser;
try {
  browser = await launch(false);
  const { page, errors } = await openGame(
    browser,
    { origin: server.resolvedUrls.local[0], dev: true },
    'mode=sandbox&ranch=1&weather=clear&season=summer',
  );
  const voice = page.locator('[data-bus="voice"]');
  const radio = page.getByRole('combobox', { name: 'Dispatch radio' });
  async function openMixer() {
    await page.waitForFunction(() => window.game?.town);
    await page.evaluate(() => {
      game.renderer.airlift?.landForRecording();
      game.mode = 'pause';
      game.audio.hush();
      game.draw(0);
    });
    await page.locator('[data-nav="settings"]').first().click();
    await page.locator('.sound-desk summary').click();
    await radio.waitFor();
  }
  await openMixer();
  assert.equal(await radio.inputValue(), 'on');
  assert.equal(await voice.inputValue(), '86');
  await page.waitForFunction(() => game.audio.live?.ready('call0'));
  await page.locator('[data-speaker]').selectOption('small');
  await page.locator('[data-bus="voice"]').fill('66');
  await page.locator('[data-sample]').selectOption({ label: 'Dispatch voice' });
  await page.locator('[data-test-sound]').click();
  await page.waitForFunction(() => game.audio.live?.preview);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('permit_denied_audio_v1')));
  assert.equal(saved.voice, 66);
  assert.equal(saved.small, true);
  await radio.selectOption('off');
  assert.ok(await voice.isDisabled());
  await page.waitForFunction(() => !game.audio.live?.preview);
  await page.reload();
  await openMixer();
  assert.equal(await radio.inputValue(), 'off');
  assert.equal(await voice.inputValue(), '66');
  assert.ok(await voice.isDisabled());
  assert.equal(await page.locator('[data-speaker]').inputValue(), 'small');
  const off = await page.evaluate(async () => {
    const bus = game.audio,
      s = bus.live;
    await s.warm();
    bus.hush();
    bus.radio('dispatch', 'wave');
    bus.radio('alert', 'spotter-up');
    bus.radio('clear', 'offline');
    const silent = !s.shots.size && !s.ready('call0');
    return { silent, siren: s.play('siren', 'traffic', 0.5) };
  });
  assert.deepEqual(off, { silent: true, siren: true });
  await page.evaluate(() => game.audio.hush());
  await radio.selectOption('on');
  assert.ok(await voice.isEnabled());
  assert.equal(await voice.inputValue(), '66');
  await page.waitForFunction(() => game.audio.live?.ready('call0'));
  await page.setViewportSize({ width: 844, height: 390 });
  const rows = page.locator('.sound-desk label');
  assert.equal(
    await rows.evaluateAll((els) => els.every((el) => el.scrollWidth <= el.clientWidth + 2)),
    true,
  );
  await page.setViewportSize({ width: 375, height: 725 });
  await page.locator('[data-sample]').selectOption({ label: 'Dispatch voice' });
  const fullWidth = await radio.evaluate((el) => el.offsetWidth === el.parentElement.clientWidth);
  assert.ok(fullWidth, 'Use the full mixer width for portrait dropdowns');
  await radio.selectOption('off');
  await page.locator('[data-reset-sound]').click();
  assert.equal(await radio.inputValue(), 'on');
  assert.equal(await voice.inputValue(), '86');
  assert.ok(await voice.isEnabled());
  const result = await page.evaluate(async () => {
    const bus = game.audio,
      s = bus.live;
    const { cues } = await import('/src/audio/cues.ts');
    await s.warm();
    const failed = [];
    for (const id of Object.keys(cues)) {
      const clip = s.buffers.get(id);
      if (!clip || !clip.getChannelData(0).some((x) => Math.abs(x) > 0.05)) failed.push(id);
    }
    game.mode = 'play';
    game.input.down.add('w');
    for (let i = 0; i < 15; i++) game.step(1 / 60);
    const started = s.beds.has('idle');
    const e = { kind: 'collapse', material: 'wood', x: game.dozer.x, y: game.dozer.y, z: 2, mag: 1.75 };
    bus.events(Array(200).fill(e), game.dozer, game.renderer, 1.5);
    const impacts = [...s.shots].filter((v) => v.channel === 'wreck').length;
    // A slight shock at the dozer can still be the start of a whole tower falling.
    const core = { ...e, material: 'concrete', mag: 0.3 };
    const fall = { ...core, coreCue: 'release' };
    bus.events([{ ...core, kind: 'snap', coreCue: 'warning' }, e, fall], game.dozer, game.renderer, 1.5);
    bus.events([{ ...core, coreCue: 'debris' }], game.dozer, game.renderer, 1.5);
    const count = (id) => [...s.shots].filter((v) => v.source.buffer === s.buffers.get(id)).length;
    const tower = [count('girder'), count('tower'), count('rocks')];
    bus.radio('dispatch', 'wave');
    const voice = [...s.shots].find((v) => v.channel === 'voice');
    const release = [...s.shots].find(
      (v) => v.channel === 'traffic' && v.source.buffer === s.buffers.get('click'),
    );
    const spoke = voice?.source.buffer === s.buffers.get('call0');
    const releaseGap =
      voice && release
        ? release.end - release.source.buffer.duration / release.source.playbackRate.value - voice.end
        : null;
    bus.setMuted(true);
    const muted = [s.beds.size, s.shots.size, bus.master.gain.value];
    bus.setMuted(false);
    game.step(1 / 60);
    const resumed = s.beds.has('idle');
    bus.hush();
    return {
      failed,
      started,
      impacts,
      tower,
      spoke,
      releaseGap,
      muted,
      resumed,
      paused: s.beds.size,
      total: Object.keys(cues).length,
    };
  });
  assert.deepEqual(result.failed, []);
  assert.ok(result.started && result.resumed && result.spoke);
  assert.ok(
    result.releaseGap != null && Math.abs(result.releaseGap) < 0.05,
    'Radio release follows the call',
  );
  assert.ok(result.impacts >= 1 && result.impacts <= 4);
  assert.deepEqual(result.tower, [1, 1, 1]);
  assert.deepEqual(result.muted, [0, 0, 0]);
  assert.equal(result.paused, 0);
  assert.deepEqual(errors, []);
  console.log(
    result.total +
      ' cues decoded. Dispatcher defaults, saved mute, volume restore, mobile layout, cascade and pause verified.',
  );
} finally {
  await browser?.close();
  await server.close();
}
