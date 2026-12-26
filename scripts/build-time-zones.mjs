// Project the three shared US DOT boundaries into the same frame as the road atlas.
// node scripts/build-time-zones.mjs [cached NTAD GeoJSON] [Natural Earth cache]
import { buildAtlas, CAPITOLS } from './build-atlas-data.mjs';
import { readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { pointInRings, simplifyLine, ringsToPath } from '../src/world/atlasGeometry.ts';

const source = 'https://services.arcgis.com/xOi1kZaI0eWDREZv/ArcGIS/rest/services/NTAD_Time_Zones/FeatureServer/0/query?where=fid%20in%20%282%2C3%2C4%2C5%29&outFields=zone&outSR=4326&maxAllowableOffset=0.008&geometryPrecision=4&f=geojson';
const collection = process.argv[2] ? JSON.parse(await readFile(process.argv[2], 'utf8')) : await (await fetch(source)).json();
const names = ['Pacific', 'Mountain', 'Central', 'Eastern'];
const mainland = names.map(zone => {
  const { type, coordinates } = collection.features.find(f => f.properties.zone === zone).geometry;
  return (type === 'Polygon' ? [coordinates] : coordinates).map(p => p[0]).sort((a,b) => b.length-a.length)[0];
});
let project;
const atlas = await buildAtlas(process.argv[3] ?? 'node_modules/.cache/natural-earth', (id, transform) => {
  if (id === 'US-CO') project = transform;
});
assert.deepEqual(atlas, JSON.parse(await readFile('public/atlas/north-america-atlas.json', 'utf8')));

// Extend the seams beyond the coast. The SVG clips the bands to the game's own
// land outlines, including its simplified lakes and coastal islands.
const edges = [[[0, 0], [0, 1100]]];
for (let i = 1; i < names.length; i++) {
  const a = mainland[i - 1].slice(0, -1), b = new Set(mainland[i].map(String));
  const shared = a.filter(p => b.has(String(p))).sort((a,b) => b[1]-a[1]);
  assert.ok(shared.length > 100);
  const start = a.indexOf(shared[0]);
  const ring = [...a.slice(start), ...a.slice(0,start)];
  const end = ring.indexOf(shared.at(-1));
  const candidates = [ring.slice(0,end+1), [ring[0], ...ring.slice(end).reverse()]];
  const score = path => path.filter(p => b.has(String(p))).length;
  const line = simplifyLine(candidates.sort((x,y) => score(y)-score(x))[0].map(project), 0.095);
  assert.equal(score(candidates[0]), shared.length);
  edges.push([[line[0][0], 0], ...line, [line.at(-1)[0], 1100]]);
}
edges.push([[1100,0], [1100,1100]]);
const bands = names.map((name,i) => [...edges[i], ...edges[i+1].slice().reverse()]);
const zones = {};
for (const [id, coord] of Object.entries(CAPITOLS)) {
  if (!id.startsWith('US-') || id === 'US-AK' || id === 'US-HI') continue;
  const zone = bands.findIndex(b => pointInRings(project(coord), [b]));
  assert.notEqual(zone,-1,id);
  (zones[names[zone]] ??= []).push(id.slice(3));
}
console.log(zones);
const shapes = Object.fromEntries(names.map((name,i) => [name, ringsToPath([bands[i]])]));
await writeFile('src/world/timeZoneBands.json', JSON.stringify(shapes, null, 2) + '\n');
