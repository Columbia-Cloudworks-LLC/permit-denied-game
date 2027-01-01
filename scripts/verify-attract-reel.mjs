import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { withGameCapture, injectConsent } from './capture/harness.mjs';
import { movie, poster } from './attract/encode.mjs';
import { timeline } from './attract/plan.mjs';

const out = 'artifacts/attract-reel';
const report = JSON.parse(await readFile(join(out, 'report.json'), 'utf8'));
const { version, commit } = JSON.parse(await readFile('dist/build.json', 'utf8'));
assert.equal(report.version, version);
assert.equal(report.commit, commit);
for (const file of [movie, poster]) {
  const built = await readFile(join('dist/atlas', file));
  assert.ok(built.equals(await readFile(join(out, file))), 'Release build substituted ' + file);
}
const sw = await readFile('dist/sw.js', 'utf8');
assert.ok(sw.includes(poster) && !sw.includes(movie), 'Precache only the poster');

await withGameCapture(async ({ browser, origin }) => {
  const page = await browser.newPage({
    viewport: { width: 1199, height: 630 }, reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  const errors = [], requests = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('request', request => { if (request.url().endsWith(movie)) requests.push(request.url()); });
  await injectConsent(page);
  await page.goto(origin);
  const root = page.locator('.operator-menu.title-open');
  await root.locator('img.title-backdrop').evaluate(image => image.decode());
  const play = root.locator('[data-menu-action="open-map"]');
  assert.ok(await play.isEnabled());
  assert.equal(await root.locator('video').count(), 0);
  assert.equal(requests.length, 0, 'Reduced motion fetched video');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const video = root.locator('video.playing');
  await video.waitFor({ timeout: 30_000 });
  await play.hover();
  const cues = timeline(report.shots.map(s => s.beat));
  const result = await video.evaluate(async clip => {
    const labels = [], dropped = [];
    const buffered = clip.buffered.length ? clip.buffered.end(0) : 0;
    let last = 0, loops = 0, previousDrops = 0;
    const end = performance.now() + 55_000;
    while (loops < 2) {
      if (performance.now() > end || clip.error) throw Error('Playback stalled');
      const label = clip.closest('.title-open').dataset.location;
      if (label !== labels.at(-1)) labels.push(label);
      if (clip.currentTime < last - 10) {
        const total = clip.getVideoPlaybackQuality().droppedVideoFrames;
        dropped.push(total - previousDrops);
        previousDrops = total;
        loops++;
      }
      last = clip.currentTime;
      await new Promise(resolve => setTimeout(resolve, 75));
    }
    return { labels, buffered, dropped, muted: clip.muted, inline: clip.playsInline, loop: clip.loop, duration: clip.duration };
  });
  const labels = cues.map(cue => cue.label);
  const expected = [...labels, ...labels, labels[0]].filter((label, i, all) => i === 0 || label !== all[i - 1]);
  assert.deepEqual(result.labels, expected);
  assert.ok(result.muted && result.inline && result.loop);
  assert.equal(result.duration, 20);
  assert.ok(result.buffered >= 4.5, 'Playback started without a buffered opening shot');
  assert.equal(new Set(requests).size, 1, 'Expected one reel URL');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await video.waitFor({ state: 'detached' });
  assert.equal(await root.getAttribute('data-location'), labels[0]);
  // Both sides of the short desktop breakpoint must leave room for the
  // permit, the warning stamp and the legal links without scrolling.
  for (const height of [526, 540, 580, 581]) {
    await page.setViewportSize({ width: 960, height });
    const overflow = await root.locator('.console-panel').evaluate(el => el.scrollHeight - el.clientHeight);
    assert.equal(overflow, 0, 'Title scrolls at 960 x ' + height);
  }
  assert.deepEqual(errors, []);
  console.log('Title verified at 1199 × 630:', version, 'two loops, video requests:', requests.length, result);
}, { edge: process.argv.includes('--edge') });
