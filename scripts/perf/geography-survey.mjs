// Compare the undeveloped survey with actual occupied parcels, before and after stamping.
import { createServer } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';
const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
try {
  const { createTown } = await server.ssrLoadModule('/src/world/town.ts');
  const { estimateRuralSurfaceBounds, generateSurfaceGrid, SURFACE_ID, surfaceAt, lotFootprintContains } =
    await server.ssrLoadModule('/src/world/terrain.ts');
  const { terrainHeightAt } = await server.ssrLoadModule('/src/world/roads.ts');
  const { selectBiome } = await server.ssrLoadModule('/src/world/biomes.ts');
  const { climateForBiome } = await server.ssrLoadModule('/src/world/climate.ts');
  const results = [];
  const median = values => {
    const a = values.sort((a, b) => a-b);
    return (a[Math.floor(a.length/2)] + a[Math.floor((a.length-1)/2)]) / 2;
  };
  const topology = 'county', district = 'd10';
  for (let seed = -2; seed <= 40; seed++) {
    const start = performance.now();
    const t = createTown({ district, seed, topology });
    const ms = performance.now() - start;
    if (seed < 1) continue;
    const biome = selectBiome(district, seed, topology);
    const original = generateSurfaceGrid({ seed, biome, climate: climateForBiome(biome),
      ...estimateRuralSurfaceBounds(t.surface.geography ? Math.ceil(10 * 1.45) : 10, 4, 4), spawnBand: { x: 6, y: 12, w: 18, d: 18 } });
    if (t.surface.cols !== original.cols || t.surface.rows !== original.rows) throw Error("Survey extent changed");
    if (t.surface.geography && t.surface.surface.some((id, i) =>
         (id === SURFACE_ID.water) !== (original.surface[i] === SURFACE_ID.water))) throw Error("Water moved " + seed);
    const boxes = t.buildings.map(b => ({ x: b.x, y: b.y, w: b.w * b.cellSize, d: b.d * b.cellSize }));
    const hits = grid => {
      const lots = new Set(), buildings = new Set();
      let wet = 0;
      for (let i = 0; i < grid.surface.length; i++) {
        if (grid.surface[i] !== SURFACE_ID.water) continue;
        wet++;
        const x = grid.ox + i % grid.cols, y = grid.oy + Math.floor(i / grid.cols);
        for (const lot of t.lots) if (lotFootprintContains(lot, x + .5, y + .5)) lots.add(lot.id);
        for (const b of boxes) if (x < b.x + b.w && y < b.y + b.d && x+1 > b.x && y+1 > b.y) buildings.add(b);
      }
      return { wet, lots: lots.size, buildings: buildings.size };
    };
    const raw = hits(original), final = hits(t.surface);
    const bytes = new Set();
    for (const field of [t.surface, t.terrain, t.surface.geography]) {
      for (const a of Object.values(field ?? {})) if (ArrayBuffer.isView(a)) bytes.add(a.buffer);
    }
    results.push({ seed, ms, raw, final, lots: t.lots.length, bytes: [...bytes].reduce((n,b) => n+b.byteLength,0),
      spawn: surfaceAt(t.surface,t.spawnX,t.spawnY), spawnHeight: terrainHeightAt(t.terrain,t.spawnX,t.spawnY) });
  }
  await mkdir(process.env.OUT ?? 'artifacts/geography/current', { recursive: true });
  await writeFile((process.env.OUT ?? 'artifacts/geography/current') + '/survey.json', JSON.stringify(results, null, 2));
  console.log('median ms', median(results.map(x => x.ms)), 'bytes', results[0].bytes);
  for (const key of ['raw','final']) console.log(key, ['wet','lots','buildings'].map(k => results.reduce((n,r) => n+r[key][k], 0)),
    'first overlap',results.find(t => t[key].lots));
} finally { await server.close(); }
