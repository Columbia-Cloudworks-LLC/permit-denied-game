import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { writeFile } from 'node:fs/promises';

// Build the portable file first. Each thumbnail links back to its own replay, even when both files move.
const dir = process.env.PD_DESTRUCTION_DIR ?? 'artifacts/destruction';
const args = process.argv.slice(2);
const passes = args.includes('--dozer');
const mode = args.includes('--spans') ? 'spans' : args.includes('--groups') ? 'groups' : args.includes('--pieces') ? 'pieces' : 'sample';
if (passes && (mode === 'groups' || mode === 'spans')) throw Error('A dozer has a single aim point. Use --pieces for every approach.');
const variants = args.includes('--variants');
const outer = args.includes('--outer');
const ticks = Number(args.find(a => a.startsWith('--frames='))?.split('=')[1] ?? 44);
if (!Number.isInteger(ticks) || ticks < 1 || ticks > 600) throw Error('Drive frames must be between 1 and 600.');
if (outer && (!passes || mode !== 'sample')) throw Error('--outer requires --dozer in sample mode.');
const ids = args.filter(id => !id.startsWith('--'));
const base = mode === 'sample' ? (outer ? 'Outer' : passes ? 'Passes' : 'Gallery') : mode + (passes ? '-passes' : '');
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const errors = [];
let count = 0, frames = 0, unchanged = 0;

async function open() {
  const page = await browser.newPage({ viewport: { width: 1090, height: 750 } });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(pathToFileURL(dir + '/Inspector.html').href + '?capture');
  await page.waitForFunction(() => window.__destruction);
  return page;
}

async function capture(page, asset) {
  return page.evaluate(({ asset, passes, mode, variants, outer, ticks }) => {
    const { studio: s, cases } = window.__destruction;
    const rows = [];
    for (let variant = 0; variant < (variants ? asset.variants : 1); variant++) {
      s.load(asset.id, { variant, climate: '', season: 'summer' });
      if (outer) {
        const cells = s.run.all.filter(t => t.kind === 'cell');
        const edge = t => t.b.y + (t.c.gy + 1) * t.b.cellSize;
        const center = t => Math.abs(t.b.x + (t.c.gx + .5) * t.b.cellSize - s.run.lot.town.maxX / 2);
        cells.sort((a, b) => edge(b) - edge(a) || center(a) - center(b));
        if (cells.length) s.select(cells[0].index, 'piece', 'south');
      }
      if (mode === 'sample' && !passes) s.select(s.index, 'section');
      const groups = mode === 'sample' ? [s.selection] :
        [...s.run.all.map(t => [t.index]), ...(mode !== 'pieces' ? cases(mode === 'spans').filter(g => g.length > 1) : [])];
      for (const indices of groups) {
        if (mode !== 'sample') s.selectCut(indices);
        s.series(passes ? { kind: 'pass', frames: ticks, index: s.index, side: s.side, offset: 0, blade: true } : s.hit(25), 0);
        const strip = s.strip;
        const same = strip.every(m => m.image === strip[0].image);
        const target = s.run.snapshot().targets[s.index];
        const replay = s.replay();
        let first = 0;
        if (passes) for (const [i, mark] of strip.entries()) {
          s.run.seek(mark.frame);
          const piece = s.run.snapshot().targets[s.index];
          if (i > 0 && i <= 4 && !first && ['breached', 'falling', 'gone', 'broken', 'detached'].includes(piece.state)) first = i;
          mark.hp = Math.round((piece.hp + piece.skin) * 10) / 10;
        }
        rows.push({ name: asset.name, replay, strip, same, first, target: target.label, state: target.state });
      }
    }
    return rows;
  }, { asset, passes, mode, variants, outer, ticks });
}

async function gallery(name, rows) {
  count += rows.length;
  frames += rows.reduce((n, row) => n + row.strip.length, 0);
  unchanged += rows.filter(r => r.same).length;
  const action = passes ? `stock dozer passes of ${ticks} frames each${outer ? ' aimed at the outer edge' : ''} from the same starting position` : 'controlled hits at 25% load';
  const page = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Permit Denied · Damage review</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f5f5ef;color:#1b302b;font:14px/1.45 system-ui}
header{background:#1b302b;color:white;padding:20px 3%}h1{font-size:23px;margin:0 0 5px}strong{color:#ffc65a}
nav{background:#fff;position:sticky;top:0;display:flex;align-items:center;flex-wrap:wrap;gap:10px;padding:12px 3%;border-bottom:1px solid #cad0c8}
input,button,select{padding:7px;border:1px solid #a5afa7;background:white;color:#1b302b;border-radius:4px}
button,a{cursor:pointer}article{margin:24px 3%}h2{margin:0 0 6px;font-size:16px}small{font:12px monospace;color:#53645e}
section{display:flex;gap:5px;overflow:auto}a{flex:1 0 122px;color:#1b302b;background:white;text-decoration:none;border:2px solid transparent}
a:hover,a:focus{border-color:#d88816}img{width:100%;display:block}b{display:block;padding:5px;font-size:12px}
</style><header><h1><strong>PERMIT DENIED</strong> &nbsp; / &nbsp; Damage review</h1>
Four ${action}, followed by 52 and 120 more frames. Select a frame to open its replay in Inspector.html.</header>
<nav><input type="search" placeholder="Filter by name or ID" aria-label="Filter">
<select aria-label="Filter by image change"><option>All sequences</option><option>Identical frames</option>${passes ? '<option>Breached on pass 3 or 4</option><option>No breach in four passes</option>' : ''}</select>
<button id="back">Previous</button><button id="next">Next</button><output></output></nav><main></main>
<script>
const rows = ${JSON.stringify(rows).replaceAll('<', '\\u003c')};
const find=tag=>document.querySelector(tag), per=12;
let start=0;
function paint(at) {
 const mode=find('select').selectedIndex;
 const visible=rows.filter(r=>[true,r.same,r.first>=3,!r.first][mode]&&
   (r.name+' '+r.replay.id+' '+r.target).toLowerCase().includes(find('input').value.toLowerCase()));
 start=Math.max(0,at);
 find('output').textContent=(visible.length?start+1:0)+' – '+Math.min(start+per,visible.length)+' of '+visible.length;
 find('#back').disabled=!start;
 find('#next').disabled=start+per>=visible.length;
 find('main').replaceChildren(...visible.slice(start,start+per).map(r=>{
  const row=document.createElement('article'), title=document.createElement('h2'), label=document.createElement('small'), strip=document.createElement('section');
  title.textContent=r.name+'  ';
  label.textContent=r.replay.id+' · variant '+(r.replay.setting.variant+1)+' · '+r.target+' · '+r.replay.selection.length+' selected · '+r.state+(r.same?' · identical frames':'');
  title.append(label);row.append(title,strip);
  for(const m of r.strip){
   const a=document.createElement('a'), img=new Image(), text=document.createElement('b');
   img.src=m.image;img.alt=m.title;text.textContent=m.title+' · '+(m.hp==null?'f'+m.frame:m.hp+' HP');
   a.href='Inspector.html#'+encodeURIComponent(JSON.stringify({...r.replay,time:m.frame}));
   a.target='_blank';a.rel='noopener';a.append(img,text);strip.append(a);
  }
  return row;
 }));
 window.scrollTo(0,0);
}
find('input').oninput=find('select').onchange=()=>paint(0);
find('#back').onclick=()=>paint(start-per);find('#next').onclick=()=>paint(start+per);paint(0);
</script></html>`;
  await writeFile(dir + '/' + name + '.html', page);
  if (passes) await writeFile(dir + '/' + name + '.json', JSON.stringify(rows.map(({ replay, target, first, strip }) =>
    ({ id: replay.id, target, side: replay.side, first, hp: strip.map(m => m.hp) })), null, 2));
}

try {
  const page = await open();
  const catalog = await page.evaluate(() => window.__destruction.catalog);
  for (const id of ids) if (!catalog.some(a => a.id === id)) throw Error('Unknown asset ' + id);
  const jobs = catalog.filter(a => (!ids.length || ids.includes(a.id)) &&
    (!args.includes('--buildings') || /^(building|site):/.test(a.id)));
  let done = 0;
  const rows = new Map();
  async function work(tab) {
    while (jobs.length) {
      const asset = jobs.shift();
      const result = await capture(tab, asset);
      if (mode === 'sample') rows.set(asset.id, result);
      else await gallery(base + '-' + asset.id.replace(':', '-'), result);
      if (++done % 25 === 0) console.log(done, asset.id);
    }
  }
  await Promise.all([work(page), ...(jobs.length > 1 ? [open().then(work)] : [])]);
  if (mode === 'sample') await gallery(base, catalog.flatMap(a => rows.get(a.id) ?? []));
  console.log({ count, frames, unchanged, errors });
  if (errors.length) process.exitCode = 1;
} finally {
  await browser.close();
}
