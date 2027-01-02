// node scripts/perf/compare-chaos.mjs before after
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {isDeepStrictEqual as equal} from 'node:util';
import sharp from 'sharp';

const [before,after] = process.argv.slice(2);
if (![before,after].every(s => s && /^[\w-]+$/.test(s))) throw Error('Expected two result tags');
const root = 'artifacts/chaos';
const dir = (tag,mode) => join(root,tag,mode);
const json = async (path) => JSON.parse(await readFile(path,'utf8'));
const pixels = path => sharp(path).ensureAlpha().raw().toBuffer();
const results = [];
const counts = ['tick','breached','falling','shown','requested','launched','emitted','particles','ejecta',
  'issued','bodies','drawn','created','crushed','diverted','converted','pairs','bodyMass','pileMass',
  'flash','pools','fronts','police','waves','zoom'];
function validate(data) {
  if (data.errors.length || data.setup.targets.length !== 40) throw Error('Invalid run');
  for (const f of data.frames || data.samples.map(s=>s.row)) {
    if (data.mode==='strict' && (f.requested!==f.launched || f.issued!==f.particles+f.ejecta ||
        f.bodies!==f.drawn || f.diverted || f.converted || f.created!==f.bodies+f.crushed))
      throw Error('Missing effect in '+data.tag+' at '+f.tick+' '+JSON.stringify(f));
  }
}
for (const mode of ['standard','strict']) {
  const load = async (tag,name) => json(join(dir(tag,mode),name+'.json'));
  const [a,b] = await Promise.all([load(before,'check'),load(after,'check')]);
  const runs = [a,b,await load(before,'live'),await load(after,'live')];
  for (const run of runs) {
    if (!equal(run.setup,a.setup) || a.harness!==run.harness ||
        ['query','gpu','browser','width','height','seed'].some(k=>a.meta[k]!==run.meta[k]))
      throw Error('Workload or environment changed');
    validate(run);
  }
  if (a.samples.length!==b.samples.length) throw Error('Incomplete comparison');
  for (const [index,old] of a.samples.entries()) {
    const next=b.samples[index], tick=old.row.tick;
    const mismatch=counts.filter(k=>old.row[k]!==next.row[k]);
    for (const k of Object.keys(old.fingerprints)) if (!equal(old.fingerprints[k],next.fingerprints[k])) mismatch.push(k);
    const [left,right]=await Promise.all([before,after].map(tag=>pixels(join(dir(tag,mode),tick+'.png'))));
    if (left.length!==right.length || left.length!==a.meta.width*a.meta.height*4) throw Error('Size mismatch');
    let changed=0, over8=0, total=0, max=0;
    for (let i=0;i<left.length;i+=4) {
      let d=0;
      for (let k=i;k<i+4;k++) {
        const delta=Math.abs(left[k]-right[k]);
        d=Math.max(d,delta);
        total+=delta;
      }
      if (d) changed++;
      if (d>8) over8++;
      max=Math.max(max,d);
    }
    results.push({mode,tick,changed,over8,max,mae:total/left.length,mismatch:mismatch.join(',')});
  }
}
console.table(results);
await writeFile(join(root,after,'comparison.json'),JSON.stringify({before,after,results},null,2));
if (results.some(r=>r.mismatch || r.changed)) process.exitCode=1;
