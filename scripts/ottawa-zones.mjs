// NRCan standard-time polygons on the same Albers frame as the county markers.
// Run with the WGS84 GeoJSON from the service in docs/ottawa.md.
import { readFileSync, writeFileSync } from 'node:fs';
import { albers } from './build-atlas-data.mjs';
import { PLACES } from '../src/world/places.ts';
const project = albers({ lon0: -100, lat0: 45, lat1: 40, lat2: 70 });
const control = PLACES.filter((p) => p[2].startsWith('CA-'));
const [a, b] = [control.find((p) => p[1] === 'Victoria'), control.find((p) => p[1] === "St. John's")];
const [ax, ay] = project(a.slice(4, 6));
const scale = (b[6] - a[6]) / (project(b.slice(4, 6))[0] - ax);
function fit(pt) {
  const [x, y] = project(pt);
  return [(x - ax) * scale + a[6], (y - ay) * scale + a[7]];
}
for (const p of control) {
  const [x, y] = fit(p.slice(4, 6));
  if (Math.hypot(x - p[6], y - p[7]) > 0.003) throw Error('Check the atlas projection for ' + p[1]);
}
const bands = {};
const file = JSON.parse(readFileSync(process.argv[2], 'utf8'));
for (const { geometry: g, properties: p } of file.features) {
  const rings = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).flat();
  const name = p.Legislated.split(' ')[0];
  bands[name] = rings
    .map(
      (r) =>
        'M' +
        r
          .map((pt) =>
            fit(pt)
              .map((n) => +n.toFixed(2))
              .join(' '),
          )
          .join('L') +
        'Z',
    )
    .join('');
}
if (Object.keys(bands).length !== 6) throw Error('Expected six Canadian bands');
writeFileSync('src/world/canadaBands.json', JSON.stringify(bands) + '\n');
