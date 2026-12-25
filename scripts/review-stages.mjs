// Bundle real captures in small local scripts. file:// browsers block fetch of adjacent JSON.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.env.PD_DESTRUCTION_DIR ?? 'artifacts/destruction';
const [output = dir, baseline] = process.argv.slice(2);
const read = (...path) => JSON.parse(readFileSync(join(...path), 'utf8'));
const encode = data => JSON.stringify(data).replaceAll('<', '\\u003c');
const paths = read(dir, 'stages', 'index.json');
const entrances = new Set(read(dir, 'entrances', 'index.json'));
const presets = new Set(read(dir, 'presets', 'index.json'));
if (presets.size !== paths.length || new Set(paths).size !== paths.length ||
  [...entrances].some(name => !presets.has(name))) throw Error('Capture catalogs disagree');
const catalog = [], mismatches = [], batch = [];
let pairs = 0, count = 0, chunk = 0;
mkdirSync(join(output, 'frames'), { recursive: true });
if (dir !== output) copyFileSync(join(dir, 'Inspector.html'), join(output, 'Inspector.html'));
for (const name of paths) {
  if (!presets.has(name)) throw Error('Missing presets ' + name);
  const entry = {};
  for (const set of ['stages', 'presets', ...(entrances.has(name) ? ['entrances'] : [])]) {
    const r = read(dir, set, name);
    if (r.id.replace(':', '-') + '.json' !== name) throw Error('Invalid asset ' + name);
    const before = baseline && set !== 'presets' ? read(baseline, set, name) : null;
    const length = { stages: 13, presets: 6, entrances: 7 }[set];
    if (r.strip.length !== length || (set === 'stages' && r.strip.at(-1).standing)) throw Error('Incomplete ' + name);
    for (const [i, m] of r.strip.entries()) {
      if (!m.image?.startsWith('data:image/') || (set === 'stages' && i < 8 && !m.close)) throw Error('Missing image ' + name);
      count += 1 + Number(!!m.close) + Number(!!m.wide);
      const old = before?.strip.find(s => s.frame === m.frame && s.title === m.title);
      if (old) {
        if (before.id !== r.id) throw Error('Mismatched baseline ' + name);
        if (old.standing !== m.standing || old.rubble !== m.rubble || JSON.stringify(old.shape) !== JSON.stringify(m.shape)) {
          mismatches.push([r.id, set, m.title]);
        }
        pairs++;
        m.before = old.image;
      }
      delete m.shape;
    }
    entry[set] = r;
  }
  const { id, name: label } = entry.stages;
  const test = entry.entrances?.strip;
  const pass = test?.slice(0, 5).findIndex(m => ['breached', 'falling', 'gone'].includes(m.target.state));
  catalog.push({ id, label, pass, chunk });
  batch.push(entry);
  if (batch.length === 10 || catalog.length === paths.length) {
    writeFileSync(join(output, 'frames', chunk + '.js'), `window.receive(${chunk},${encode(batch)});\n`);
    batch.length = 0;
    chunk++;
  }
}
catalog.sort((a, b) => Number(b.pass >= 3) - Number(a.pass >= 3) || a.id.localeCompare(b.id));
const template = readFileSync('destruction/review.html', 'utf8');
writeFileSync(join(output, 'Review.html'), template.replace('/*CATALOG*/', () => encode(catalog)));
const summary = { entries: catalog.length, stockTests: entrances.size, frames: count, matchedFrames: pairs, stateDifferences: mismatches, catalog };
writeFileSync(join(output, 'Review.json'), JSON.stringify(summary, null, 2));
console.log({ entries: catalog.length, frames: count, pairs, differentStates: mismatches.length, priority: catalog.filter(a => a.pass >= 3).length });
