// node scripts/perf/chaos.mjs before --edge [--live-only | --check-only]
// The preview binds only to loopback. No debugging bridge in the shipped build.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, join, extname, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { launch, openGame } from './launch.mjs';
import { scenario } from './scenes.mjs';

const [, , tag, ...flags] = process.argv;
if (!tag || !/^[\w-]+$/.test(tag)) throw Error('Expected a build tag');
const dist = resolve('artifacts/chaos/build-' + tag);
const out = resolve('artifacts/chaos', tag);
const harness = createHash('sha256').update(await readFile(new URL(import.meta.url))).digest('hex');
const types = {
  '.js': 'text/javascript',
  '.html': 'text/html',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.json': 'application/json',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.ico': 'image/x-icon',
};
const server = createServer(async (req, res) => {
  try {
    const name = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    const file = resolve(dist, name === '/' ? 'index.html' : '.' + name);
    if (!file.startsWith(dist + sep) || !['GET', 'HEAD'].includes(req.method)) throw Error();
    const bytes = await readFile(file);
    res.writeHead(200, {
      'Content-Type': types[extname(file)] || 'application/octet-stream',
      'Content-Length': bytes.length,
    });
    res.end(bytes);
  } catch {
    res.writeHead(404);
    res.end();
  }
});


async function prepare(strict) {
  const g = window.game, t = g.town, r = g.renderer, p = g.particles;
  r.airlift?.landForRecording();
  await g.ensureResponse();
  g.lookAtTown();
  if (!window.chaosTools || p.preserve !== strict) throw Error('Run build-chaos first');
  const { applyCellDamage, armFuse, lightGroundFire } = window.chaosTools;
  const x = (t.minX + t.maxX) / 2, y = (t.minY + t.maxY) / 2;
  const distance = b => Math.hypot(b.x + b.w*b.cellSize/2-x, b.y + b.d*b.cellSize/2-y);
  const targets = t.buildings.filter(b => b.coreCollapse?.definition.warningDuration === 1.2 &&
    !b.commandHq && !b.monument && !b.elevatedTank && !b.silos && b.cells.length)
    .sort((a,b) => distance(a) - distance(b)).slice(0,40);
  if (targets.length !== 40) throw Error('Map changed');
  let seed = 173;
  const shake = g.shake.step.bind(g.shake);
  g.shake.step = dt => {
    const random = Math.random;
    try {
      Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
      return shake(dt);
    } finally { Math.random = random; }
  };
  t.authority.waveT = 0;
  for (let i = 0; i < 24; i++) g.step(1/60);
  for (let i = 0; i < 16; i++) {
    await new Promise(requestAnimationFrame);
    g.frame(0);
    g.app.render();
  }
  let tick = 0, breached = 0, sim = 0, scene = 0;
  const step = g.step.bind(g), draw = r.draw.bind(r);
  g.step = dt => { const s = performance.now(); step(dt); sim += performance.now()-s; tick++; };
  r.draw = (...args) => { const s = performance.now(); draw(...args); scene += performance.now()-s; };
  const release = () => {
    for (const b of targets) {
      // Synchronize release and explosion on tick one. Keep fall duration and every pulse.
      b.coreCollapse.definition = { ...b.coreCollapse.definition, warningDuration: 1/60 };
      for (const c of b.cells) if (!c.floor && c.state !== 'gone') {
        applyCellDamage(b,c,999,0,-1,p,[]);
        breached++;
      }
    }
    for (let i = 0; i < 40; i += 5) {
      const b = targets[i], cx = b.x+b.w*b.cellSize/2, cy = b.y+b.d*b.cellSize/2;
      lightGroundFire(t,cx,cy,1.8,12);
      armFuse(t,cx,cy,'propane',1,0,false).t = 1/60;
    }
  };
  function count(list, test) {
    let n = 0;
    for (let i = 0; i < list.length; i++) if (test(list[i])) n++;
    return n;
  }
  const alive = a => a.alive;
  window.chaosFrame = (dt, ext) => {
    const s = performance.now(), prev = tick;
    if (!breached) release();
    const hit = performance.now();
    sim = scene = 0;
    g.frame(dt);
    const submit = performance.now(), gl = g.app.renderer.gl;
    const q = ext && gl.createQuery();
    if (q) gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
    g.app.render();
    if (q) gl.endQuery(ext.TIME_ELAPSED_EXT);
    const end = performance.now(), h = t.hazards, m = g.perf.last;
    if (g.mode !== 'play' || gl.isContextLost()) throw Error('Simulation interrupted');
    const row = {
      tick, steps: tick-prev, dt, cpu: end-s, hit: hit-s, sim, scene, submit: end-submit,
      dropped: g.droppedSimSec, rebuilt: r.stats.rebuilt, commands: r.stats.commands, zoom: r.zoom,
      breached, falling: count(targets,b => b.coreCollapse.phase === 'falling'), shown: r.fallingShells,
      requested: p.requested, launched: p.launched, emitted: p.emitted,
      particles: count(p.items,alive), ejecta: count(p.ejecta,alive), issued: r.issuedParticles,
      bodies: t.rubble.length, drawn: r.debrisPoses.size, created: t.created || 0,
      crushed: t.crushed || 0, diverted: t.diverted || 0, converted: m.budgetConversions,
      pairs: m.contactPairs, bodyMass: m.bodyMass, pileMass: m.pileMass,
      flash: h.flash, pools: h.pools.length, fronts: h.burn.fronts.length,
      police: count(t.vehicles,v => v.traffic?.role === 'police' && v.alive), waves: t.authority.waves,
    };
    return { row, q };
  };
  return { targets: targets.map(b=>b.id), floors: targets.reduce((n,b)=>n+b.floors,0),
    seed:t.seed, mesh:!!r.overviewMesh, strict, waves:t.authority.waves };
}

async function live() {
  const gl = window.game.app.renderer.gl, ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const raf = () => new Promise(requestAnimationFrame), frames = [], queries = [];
  let disjoint = false;
  const collect = () => {
    if (!ext) return;
    if (gl.getParameter(ext.GPU_DISJOINT_EXT)) disjoint = true;
    while (queries.length && gl.getQueryParameter(queries[0].q,gl.QUERY_RESULT_AVAILABLE)) {
      const {q,row} = queries.shift();
      row.gpu = gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6;
      gl.deleteQuery(q);
    }
  };
  await raf();
  const start = performance.now();
  performance.mark('chaosBegin');
  let now = start, dt = 1/60;
  do {
    collect();
    const {row,q} = window.chaosFrame(dt,ext);
    if (q) queries.push({q,row});
    await raf();
    const end = performance.now();
    row.stamp = now-start;
    row.interval = end-now;
    frames.push(row);
    dt = Math.min(.05, row.interval/1000);
    now = end;
  } while (now-start < 30000);
  performance.mark('chaosEnd');
  for (let i=0; i<30 && queries.length; i++) { await raf(); collect(); }
  if (disjoint) for (const row of frames) delete row.gpu;
  return { frames, elapsed:now-start, disjoint, glError:gl.getError() };
}

function stats(rows) {
  const res = {frames:rows.length, over:rows.filter(f=>f.interval >= 16.6).length};
  for (const key of ['interval','cpu','sim','scene','submit','gpu','rebuilt']) {
    const a = rows.map(f=>f[key]).filter(Number.isFinite).sort((a,b)=>a-b);
    const q = p => a[Math.ceil(a.length*p)-1];
    if (a.length) res[key] = {n:a.length, p50:q(.5), p95:q(.95), p99:q(.99), max:q(1)};
  }
  return res;
}
async function timed(page) {
  const cdp = await page.context().newCDPSession(page), events = [];
  cdp.on('Tracing.dataCollected', ({value}) => {
    for (const a of value) if (['chaosBegin','chaosEnd','MinorGC','MajorGC'].includes(a.name)) events.push(a);
  });
  const done = new Promise(ok=>cdp.once('Tracing.tracingComplete',ok));
  await cdp.send('Tracing.start',{categories:'-*,devtools.timeline,blink.user_timing,v8',transferMode:'ReportEvents'});
  const before = await cdp.send('Runtime.getHeapUsage');
  const result = await page.evaluate(live);
  const after = await cdp.send('Runtime.getHeapUsage');
  await cdp.send('Tracing.end');
  const trace = await done;
  const start = events.find(e=>e.name==='chaosBegin'), end = events.find(e=>e.name==='chaosEnd');
  if (!start || !end || trace.dataLossOccurred || result.glError) throw Error('Invalid trace');
  const gc = events.filter(a=>a.pid===start.pid && a.tid===start.tid && a.ts>=start.ts && a.ts<end.ts &&
      a.ph==='X' && a.name.endsWith('GC')).map(a=>({stamp:(a.ts-start.ts)/1000,ms:a.dur/1000,
      type:a.name, before:a.args.usedHeapSizeBefore, after:a.args.usedHeapSizeAfter})).sort((a,b)=>a.stamp-b.stamp);
  // Collection-to-collection V8 allocation estimate. Net heap growth alone misses reclaimed bytes.
  const growth = gc.slice(1).reduce((n,e,i)=>n+Math.max(0,e.before-gc[i].after),0);
  const span = gc.length>1 ? gc.at(-1).stamp-gc[0].stamp : 0;
  const rows = result.frames, peak = rows.filter(r=>r.falling===40 && r.shown===40);
  if (!peak.length || !peak.some(f=>f.pools && f.flash && f.waves && f.bodies)) throw Error('No overlap '+JSON.stringify(rows[0]));
  const summary = { all:stats(rows), overlap:stats(peak), fps:rows.length*1000/result.elapsed,
    allocationMiBs:span ? growth*1000/span/1048576 : null, allocationSpanMs:span,
    collections:gc.length, major:gc.filter(e=>e.type==='MajorGC').length,
    gcMs:gc.reduce((n,e)=>n+e.ms,0), maxGC:Math.max(0,...gc.map(e=>e.ms)),
    overBudgetGC:gc.filter(e=>e.ms>=16.6).length, ticks:rows.at(-1).tick,
    dropped:rows.at(-1).dropped, clamped:rows.slice(0,-1).reduce((n,r)=>n+Math.max(0,r.interval-50),0)/1000 };
  return { summary, before, after, gc, ...result };
}

// Separate fixed-step replay. Read pixels and fingerprint state outside the timing run.
function checkpoint(tick) {
  const g = window.game, t = g.town, p = g.particles;
  const scalar = o => Object.keys(o).sort().filter(k=>['string','number','boolean'].includes(typeof o[k])).map(k=>[k,o[k]]);
  const hash = a => {
    let h=2166136261;
    for (let i=0;i<a.length;i++) h=Math.imul(h^(typeof a==='string'?a.charCodeAt(i):a[i]),16777619);
    return (h>>>0).toString(16);
  };
  const objects = list => {
    let h=2166136261;
    for (const o of list) h=Math.imul(h^parseInt(hash(JSON.stringify(scalar(o))),16),16777619);
    return (h>>>0).toString(16);
  };
  let row;
  for (let i=(window.checkTick || 0); i<tick; i++) {
    if (i<120 || i===tick-1) ({row}=window.chaosFrame(1/60));
    else g.step(1/60);
  }
  window.checkTick=tick;
  if (row.tick!==tick) throw Error('Fixed step drift');
  const png=g.app.canvas.toDataURL().split(',')[1];
  const fingerprints={
    particles:objects(p.items.filter(a=>a.alive)), ejecta:objects(p.ejecta.filter(a=>a.alive)),
    debris:objects(t.rubble), debrisIDs:hash(JSON.stringify(t.rubble.map(r=>r.id))),
    vehicles:objects(t.vehicles), cores:objects(t.buildings.map(b=>b.coreCollapse).filter(Boolean)),
    fires:objects([...t.hazards.pools,...t.hazards.burn.fronts]),
    mass:[t.pile.mass,...t.pile.mats].map(a=>hash(new Uint8Array(a.buffer,a.byteOffset,a.byteLength))),
  };
  return {row,fingerprints,png};
}

async function check(page,dir) {
  const samples=[];
  for (const tick of [1,2,12,36,72,119,180,360]) {
    const {row,fingerprints,png}=await page.evaluate(checkpoint,tick);
    await writeFile(join(dir,tick+'.png'),Buffer.from(png,'base64'));
    samples.push({row,fingerprints});
    console.log('check',tick,row.falling,row.issued,row.drawn);
  }
  return {samples};
}
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
let browser;
try {
  const origin='http://127.0.0.1:'+server.address().port;
  browser=await launch(flags.includes('--edge'));
  for (const job of ['live','check']) {
    if (flags.includes(job==='live'?'--check-only':'--live-only')) continue;
    for (const mode of ['standard','strict']) {
      if (flags.includes(mode==='standard'?'--strict-only':'--standard-only')) continue;
      const strict=mode==='strict';
      const dir=join(out,mode);
      await mkdir(dir,{recursive:true});
      const query=scenario('midtown').query+'&preserveEffects='+Number(strict);
      const {page,errors,meta}=await openGame(browser,{origin,dev:false},query);
      const setup=await page.evaluate(prepare,strict);
      console.log(tag,mode,job,meta.gpu,setup.seed,setup.waves);
      const data=job==='live'?await timed(page):await check(page,dir);
      await writeFile(join(dir,job+'.json'),JSON.stringify({tag,mode,meta,harness,setup,errors,...data},null,2));
      if (errors.length) throw Error(errors.join('\n'));
      if (data.summary) console.log(JSON.stringify(data.summary),data.frames[0]);
      await page.close();
    }
  }
} finally {
  await browser?.close();
  server.close();
}
