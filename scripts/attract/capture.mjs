import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ottawaSave } from '../ottawa-save.mjs';
import { districtSave } from '../district-save.mjs';
import { openGame } from '../perf/launch.mjs';
import { prepareScene } from './scenes.mjs';
import { openShop } from './shop.mjs';
import { frameName } from './parts.mjs';

export async function captureBeat({ browser, origin }, dir, beat, [from, to]) {
  const { slot, id, action, destination, seed, leadIn, source } = beat;
  const query = new URLSearchParams({
    ...(destination ? { mode: 'sandbox', destination } : { home: '1', seed: String(seed) }),
    season: 'summer', weather: 'clear', traffic: 'normal', daylight: beat.light ?? 'late-afternoon', noHud: '1',
  }).toString();
  console.log(slot, source, id, 'seed', seed, query);
  await mkdir(dir, { recursive: true });
  const { page, errors } = await openGame(browser, {
    origin, dev: false, prepare: async page => {
      // Both national capitals consult the save even in sandbox.
      if (destination === 'gn-6094817') await ottawaSave(page);
      if (destination === 'gn-4140963') await districtSave(page);
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.addInitScript(() => {
        let state = 19;
        Math.random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
      });
    },
  }, query);
  let shop;
  try {
    await page.evaluate(prepareScene, beat);
    if (slot === 'wide') shop = await openShop(browser, origin);
    const start = performance.now();
    let first, last;
    // Simulate the prefix in order, including renderer-side animation,
    // without submitting those frames to WebGL or reading back pixels.
    if (from) await page.evaluate(([count, lead]) => {
      for (let i = 0; i < count; i++) window.reelFrame(i - lead, false);
    }, [from, leadIn]);
    for (let index = from; index < to; index++) {
      const frame = index - leadIn;
      const { image, evidence } = await page.evaluate(i => window.reelFrame(i), frame);
      if (errors.length) throw errors[0];
      const pixels = shop ? await shop.frame(index, image, evidence) : Buffer.from(image, 'base64');
      first ??= evidence;
      last = evidence;
      if (index === from || frame % 30 === 0 || index === to - 1) console.log(slot, frame, evidence);
      await writeFile(join(dir, frameName(index)), pixels);
    }
    if (action === 'boost' && (!last.boosted || last.blasts < 3 || last.cells <= first.cells)) {
      throw Error('Missed JATO run or charge-blade impacts');
    }
    if (action === 'bridge' && (first.dropped || !last.dropped)) throw Error('Bridge drop missed');
    if (action === 'tower' && (first.phase !== 'standing' || !['falling', 'settled'].includes(last.phase))) throw Error('Tower fall missed');
    if (['yard', 'ram'].includes(action) && !(last.cells > first.cells)) throw Error('No impact in view');
    return { first, last, renderMs: Math.round(performance.now() - start), from, sourceFrames: to - from };
  } finally {
    await Promise.all([page.close(), shop?.close()]);
  }
}
