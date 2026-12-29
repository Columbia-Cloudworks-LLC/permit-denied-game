// Read real game registrations, independent of the proposal register and the review gallery.
import { createServer } from 'vite';
import assert from 'node:assert/strict';

const vite = await createServer({ server: { middlewareMode: true, watch: null, hmr: false }, logLevel: 'error' });
try {
  const { DESTINATIONS } = await vite.ssrLoadModule('/src/world/destinations.ts');
  const { destinationPlan } = await vite.ssrLoadModule('/src/world/destinationPlans.ts');
  const { REGIONS, DISTRICT } = await vite.ssrLoadModule('/src/world/regions.ts');
  const regions = [...REGIONS, DISTRICT].map(({ id, name, kind }) => {
    const sites = DESTINATIONS.filter(site => site.regionId === id);
    const authored = [], generated = [];
    for (const site of sites) {
      const plan = destinationPlan(site);
      assert.equal(site.planId, plan?.id);
      assert.equal(site.status, plan ? 'authored' : 'generated');
      (plan ? authored : generated).push(site.id);
    }
    return { id, name, kind, authored: authored.length, remaining: generated.length,
      authoredIds: authored, generatedIds: generated };
  });
  function tally(rows) {
    const covered = rows.filter(row => row.authored).length;
    const authored = rows.reduce((sum, row) => sum + row.authored, 0);
    const generated = rows.reduce((sum, row) => sum + row.remaining, 0);
    return { covered, uncovered: rows.length - covered, authored, generated, destinations: authored + generated };
  }
  const total = tally(regions);
  assert.equal(new Set(DESTINATIONS.map(site => site.id)).size, total.destinations);
  assert.equal(total.destinations, DESTINATIONS.length);
  const byKind = Object.fromEntries(['state', 'province', 'territory', 'district'].map(kind =>
    [kind, tally(regions.filter(row => row.kind === kind))]));
  console.log(JSON.stringify({ total, byKind, regions }, null, 2));
} finally {
  await vite.close();
}
