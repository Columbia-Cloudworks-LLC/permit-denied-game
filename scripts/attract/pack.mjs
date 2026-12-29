import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { movie, poster } from './encode.mjs';
import { pinned, timeline } from './plan.mjs';

// The default build uses the checked-in proof. Release builds use the
// verified pair and only expose their four cues to the client.
export function reelAssets(version, commit, folder) {
  if (!folder) return { cues: timeline(pinned()) };
  const report = JSON.parse(readFileSync(join(folder, 'report.json'), 'utf8'));
  assert.equal(report.version, version, 'Stale reel version');
  assert.equal(report.commit, commit, 'Stale reel build');
  const beats = report.shots.map(shot => shot.beat);
  const timing = ({ slot, frames, leadIn, dissolve }) => [slot, frames, leadIn, dissolve];
  assert.deepEqual(beats.map(timing), pinned().map(timing), 'Stale reel timing');
  const assets = [movie, poster].map(name => {
    const source = readFileSync(join(folder, name));
    assert.equal(createHash('sha256').update(source).digest('hex'), report.metrics.sha256[name],
      'Wrong reel asset: ' + name);
    return { name, source };
  });
  return {
    cues: timeline(beats),
    plugin: {
      name: 'release-title-reel',
      generateBundle() {
        // Vite copies public/ first. Emit before Workbox fingerprints the poster.
        for (const { name, source } of assets) this.emitFile({ type: 'asset', fileName: 'atlas/' + name, source });
      },
    },
  };
}
