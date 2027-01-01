import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

export const manifest = JSON.parse(readFileSync(new URL('../../config/attract-reel.json', import.meta.url), 'utf8'));

export function timeline(beats) {
  let end = 0;
  return beats.map(({ slot, frames, leadIn, dissolve, label }) => {
    const start = end;
    end += frames;
    // The first shot's lead-in is at the end of the cut.
    return { frame: (start || 600) - leadIn + dissolve / 2, label: slot === 'wide' ? 'HOME YARD / HEAVY SHOP' : label };
  });
}

export function pinned(config = manifest) {
  const { beats, replays, fps } = config;
  assert.equal(fps, 30);
  assert.deepEqual(beats.map(b => b.slot), ['origin', 'wide', 'gimmick', 'payoff']);
  assert.deepEqual(beats.map(b => b.frames), [135, 165, 165, 135]);
  return beats.map(beat => {
    const replay = replays[beat.fallback];
    assert.ok(replay && Number.isInteger(replay.seed) && replay.label, 'Missing pin for ' + beat.slot);
    assert.ok(Number.isInteger(beat.leadIn) && beat.dissolve > 0 && beat.dissolve % 2 === 0 &&
      beat.dissolve <= beat.leadIn && beat.leadIn < beat.frames, 'Invalid dissolve for ' + beat.slot);
    return { ...replay, ...beat, id: beat.fallback, source: 'pinned' };
  });
}

// Use the same lazy atlas and About → City Index facts as the game. No git
// history, network, or browser-side import of the plan catalog is required.
export async function atlas() {
  const { createServer } = await import('vite');
  const server = await createServer({
    configFile: false, logLevel: 'error', optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, watch: null },
  });
  try {
    const { DESTINATIONS } = await server.ssrLoadModule('/src/world/destinations.ts');
    const { cityHistory } = await server.ssrLoadModule('/src/world/cityHistory.ts');
    const { regionById } = await server.ssrLoadModule('/src/world/regions.ts');
    return DESTINATIONS.map(site => ({
      id: site.id, seed: site.seed, ...cityHistory(site),
      label: (site.name + ' / ' + regionById(site.regionId).name).toUpperCase(),
    }));
  } finally {
    await server.close();
  }
}

export function selectBeats(version, sites, config = manifest) {
  const release = config.releases[version] ?? {};
  const rank = site => site.introduced === version ? 0 : site.firstPlan === version ? 1 : 2;
  const changed = sites.filter(site => [site.introduced, site.firstPlan, site.updated].includes(version))
    .sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id, 'en', { numeric: true }))[0];
  const choices = [undefined, release.featuredCity ?? changed?.id, release.featuredGimmick, release.featuredPayoff];
  return pinned(config).map((pin, index) => {
    const id = choices[index];
    if (!id) return { pin };
    const source = index === 1 && !release.featuredCity ? 'city history' : 'release';
    if (index === 1) {
      const site = sites.find(s => s.id === id);
      if (site && id === pin.destination) return { pin: { ...pin, source } };
      if (site) return { pin, pick: { ...config.beats[index], id, source, action: 'pan',
        label: site.label, destination: site.id, seed: site.seed } };
    } else {
      const replay = Object.hasOwn(config.replays, id) && config.replays[id];
      if (replay && ['boost', 'bridge', 'tower', 'ram'].includes(replay.action) && replay.label &&
          Number.isInteger(replay.seed) && sites.some(s => s.id === replay.destination && s.seed === replay.seed)) {
        if (id === pin.id) return { pin: { ...pin, source } };
        return { pin, pick: { ...replay, ...config.beats[index], id, source } };
      }
    }
    return { pin, reason: 'Unknown or incompatible highlight ' + id };
  });
}

export async function resolveBeat({ pin, pick, reason }, capture) {
  if (pick) {
    try {
      return { beat: pick, evidence: await capture(pick) };
    } catch (error) {
      reason = pick.id + ' failed: ' + (error instanceof Error ? error.message : String(error));
    }
  }
  if (reason) console.warn(pin.slot + ': ' + reason + '. Retrying pinned ' + pin.id);
  return { beat: pin, evidence: await capture(pin), reason };
}

// CI captures the slots independently. Do not combine different versions,
// commits, timings or an unexpected replay from another slot.
export function checkShot(input, buildId, choice) {
  assert.deepEqual(input.buildId, buildId, 'Mismatched release or commit');
  const { shot } = input;
  const expected = shot.reason || !choice.pick ? choice.pin : choice.pick;
  assert.deepEqual(shot.beat, expected, 'Mismatched replay for ' + choice.pin.slot);
  return shot;
}
