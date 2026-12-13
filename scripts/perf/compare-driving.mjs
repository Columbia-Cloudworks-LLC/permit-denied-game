// A compact queue for alternating checkout pairs. All hooks live exclusively in
// the instrumented lab page. No benchmark or camera state enters a recording.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { launch, openGame } from './launch.mjs';
import { scenario } from './scenes.mjs';
import { setup } from './setup.mjs';
import { sample } from './sample.mjs';
import { summary } from './metrics.mjs';

function controls(s) {
  const g = window.game, lab = window.lab, { town: t, renderer: r } = g;
  const [x, y] = lab.focus && s.focusCamera ? lab.focus : lab.start;
  if (s.flattenStudy) {
    if (!s.terrain || !t.network.grade) throw Error("Flat counterpart needs a graded study");
    // Lab-only A/B. Same plan, art, seed, traffic, simulation and controls. Discard
    // the survey before warmup and clear the first render's caches.
    t.terrain.height.fill(0);
    delete t.terrain.relief;
    delete t.network.grade;
    for (const segment of t.network.segments) for (const p of segment.points) p.elev = 0;
    for (const p of [...t.props, ...t.buildings, ...t.network.nodes]) p.elev = 0;
    for (const v of t.vehicles) {
      v.elev = v.pitch = v.roll = 0;
      delete v.grade;
    }
    delete g.dozer.elev;
    delete g.dozer.gradePitch;
    r.invalidate();
  }
  if (s.noPolice) {
    t.vehicles = t.vehicles.filter(v => v.traffic?.role !== 'police');
    t.authority = null;
  }
  if (s.noShadows) {
    r.shadows.root.visible = false;
    for (const k of ['structure','vehicle','dozer','prop','forest','player','batch','submit']) r.shadows[k] = () => {};
  }
  if (s.hideTraffic) {
    const dynamics = r.passDynamics.bind(r);
    r.passDynamics = frame => {
      const fleet = frame.town.vehicles;
      frame.town.vehicles = fleet.filter(v => !v.traffic);
      try { dynamics(frame); } finally { frame.town.vehicles = fleet; }
    };
  }
  if (s.cameraMode === 'follow') {
    g.followZoom = s.zoom;
    g.aimCamera = Object.getPrototypeOf(g).aimCamera.bind(g);
  } else if (s.cameraMode) {
    g.aimCamera = () => {
      const u = lab.elapsed, z = s.zoom;
      let focusX = x, focusY = y, zoom = z;
      if (s.cameraMode === 'track') {
        focusX += 14 * Math.sin(u * .78);
        focusY += 11 * Math.sin(u * .47);
      }
      if (s.cameraMode === 'overview') {
        focusX += 26 * Math.sin(u * .88);
        focusY += 17 * Math.sin(u * .65);
      }
      if (s.cameraMode === 'zoom') {
        focusX += 6 * Math.sin(u);
        zoom = .86 + .44 * Math.sin(u * 2.2);
      }
      if (s.cameraMode === 'wideThreshold') zoom = .55 + .085 * Math.sin(u * 4.3);
      if (s.cameraMode === 'threshold') zoom = .55 + .025 * Math.sin(u * 5.5);
      r.zoom = zoom;
      r.camX = (focusX - focusY) * 22 * zoom;
      r.camY = ((focusX + focusY) * 11 - .4 * 14) * zoom;
    };
  }
  if (s.paintLimit != null) {
    r.drawing.paintLimit = s.paintLimit;
    if (!s.paintLimit) r.drawing.limit = 0;
  }
  if (s.batchLimit != null) {
    const draw = r.drawing.draw.bind(r.drawing);
    r.drawing.draw = commands => {
      draw(commands);
      for (const [index,child] of r.drawing.root.children.entries()) {
        if (s.onlyStatic && !commands[index]?.retain) continue;
        const c = child.context;
        c.batchMode = c.instructions.length > s.batchLimit ? 'no-batch' : 'batch';
      }
    };
  }
  if (s.trace) {
    const timings = {};
    lab.timings = timings;
    const gl = g.app.renderer.gl;
    for (const name of ['bufferData','bufferSubData']) {
      const raw = gl[name].bind(gl);
      gl[name] = (...args) => {
        const data = args[name === 'bufferData' ? 1 : 2];
        const offset = name === 'bufferData' ? 3 : 4;
        const bytes = args[offset+1] ? args[offset+1] * data.BYTES_PER_ELEMENT :
          data?.byteLength - (args[offset] || 0) * (data?.BYTES_PER_ELEMENT || 1);
        if (bytes) timings.bufferBytes = (timings.bufferBytes || 0) + bytes;
        return raw(...args);
      };
    }
    function wrap(target, k, name) {
      if (!target || !target[k]) return;
      const f = target[k].bind(target);
      target[k] = (...args) => {
        const start = performance.now();
        const result = f(...args);
        timings[name] = (timings[name] || 0) + performance.now() - start;
        return result;
      };
    }
    for (const k of ['passBuildings', 'passGround','passTerrain','passProps','passDynamics','passEffects','passCityDecor',
      'passGarnish','passSites','passLandforms','passMarks','submitDraw']) wrap(r,k,k);
    wrap(r.shadows,'vehicle','carShade');
    wrap(r.shadows,'structure','structureShade');
    wrap(r,'takeStaticBuildingCmds','staticVisibility');
    wrap(r,'pushBuildingPieces','buildingDiscovery');
    wrap(r.drawing, 'draw','drawCache');
    wrap(r.drawing, 'reparent','reparent');
    const draw = r.drawing.draw.bind(r.drawing);
    r.drawing.draw = commands => {
      const working = commands.map(cmd => {
        const key = cmd.key || '';
        const kind = key.startsWith('vehicle:') ? 'car' : (cmd.chunk && cmd.chunk !== "fx") || key.startsWith('building:') ? 'building' : 'other';
        return {...cmd,run: target => {
          const now = performance.now();
          cmd.run(target);
          timings[kind+'Paint'] = (timings[kind+'Paint'] || 0) + performance.now() - now;
          timings[kind+'Redrawn'] = (timings[kind+'Redrawn'] || 0)+1;
        }};
      });
      draw(working);
    };
  }
}

const browser = await launch(process.argv.includes('--edge'));
const out = process.env.OUT ?? 'artifacts/driving';
const queue = JSON.parse(process.env.RUNS ?? '[{"id":"chicago","cameraMode":"follow","seconds":30}]');
try {
  for (const options of queue) {
    const { id, name = id, seconds = 12, fixed = 0, warmup = 40, capture, port = process.env.PORT || 5173,
      revision = process.env.REVISION, ...overrides } = options;
    const scene = scenario(id, overrides);
    const config = { scene, origin:'http://127.0.0.1:' + port, revision, dev:!scene.production, fixed, warmup,
      seconds, diagnostic: !!scene.trace, observe: true };
    const prefix = join(out,name);
    await mkdir(out,{ recursive:true });
    const { page, meta, errors } = await openGame(browser, config, scene.query);
    try {
      let workload = await page.evaluate(setup,config);
      if (scene.capacity) workload = await page.evaluate((await import('./capacity.mjs')).capacity, scene);
      const session = scene.endurance && await page.context().newCDPSession(page);
      const garbage = async () => {
        await session.send('HeapProfiler.collectGarbage');
        return session.send('Runtime.getHeapUsage');
      };
      const initialGC = session ? await garbage() : null;
      await page.evaluate(controls,scene);
      const profiler = scene.profile && await page.context().newCDPSession(page);
      if (profiler) {
        await profiler.send('Profiler.enable');
        await profiler.send('Profiler.start');
      }
      const result = await page.evaluate(sample,config);
      if (profiler) {
        const { profile } = await profiler.send('Profiler.stop');
        await writeFile(prefix+'.cpuprofile',JSON.stringify(profile));
        await profiler.detach();
      }
      if(capture) await page.screenshot({path:prefix+'.png'});
      if (session) {
        result.initialGC = initialGC;
        result.finalGC = await garbage();
        await session.detach();
        result.frames = result.intervals.map(interval => ({ interval }));
      }
      const stats=summary(result);
      if (session) delete result.frames;
      const digest=createHash('sha256').update(JSON.stringify(result.state)).digest('hex');
      const data={config,meta,workload,stats,digest,...result,errors};
      await writeFile(prefix+'.json',JSON.stringify(data));
      console.log(name, stats.fps?.toFixed(2),stats.p95?.toFixed(1),stats.worst?.toFixed(1),
        stats.frame.cpu?.toFixed(2),result.ticks,result.traffic?.exits);
      if (errors.length) throw Error(errors.join('\n'));
    } finally { await page.close(); }
  }
} finally { await browser.close(); }
