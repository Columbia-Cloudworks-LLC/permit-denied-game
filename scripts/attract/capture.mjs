import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ottawaSave } from '../ottawa-save.mjs';
import { districtSave } from '../district-save.mjs';
import { openGame } from '../perf/launch.mjs';
import { prepareScene } from './scenes.mjs';

export async function captureBeat({ browser, origin }, dir, beat) {
  const { slot, id, action, destination, seed, frames, leadIn, source } = beat;
  const query = new URLSearchParams({
    ...(destination ? { mode: 'sandbox', destination } : { home: '1', seed: String(seed) }),
    season: 'summer', weather: 'clear', traffic: 'normal', daylight: beat.light ?? 'late-afternoon', noHud: '1',
  }).toString();
  console.log(slot, source, id, 'seed', seed, query);
  await mkdir(join(dir, 'reel-' + slot), { recursive: true });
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
  try {
    await page.evaluate(prepareScene, beat);
    const start = performance.now();
    let first, last;
    for (let frame = -leadIn; frame < frames; frame++) {
      const { image, evidence } = await page.evaluate(i => window.reelFrame(i), frame);
      if (errors.length) throw errors[0];
      first ??= evidence;
      last = evidence;
      if (frame % 30 === 0 || frame === frames - 1) console.log(slot, frame, evidence);
      const name = String(frame + leadIn).padStart(3, '0') + '.jpg';
      await writeFile(join(dir, 'reel-' + slot, name), Buffer.from(image, 'base64'));
    }
    if (action === 'bridge' && (first.dropped || !last.dropped)) throw Error('Bridge drop missed');
    if (action === 'tower' && (first.phase !== 'standing' || !['falling', 'settled'].includes(last.phase))) throw Error('Tower fall missed');
    if (['yard', 'ram'].includes(action) && !(last.cells > first.cells)) throw Error('No impact in view');
    return { first, last, renderMs: Math.round(performance.now() - start), sourceFrames: frames + leadIn };
  } finally {
    await page.close();
  }
}
