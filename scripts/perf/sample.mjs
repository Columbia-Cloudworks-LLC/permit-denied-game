// Single browser-side loop. No Playwright round trips, capture or logging in live runs.
export async function sample({ scene: s, fixed, historical, diagnostic, plain, warmup, seconds, film, observe, prepareOnly, stride = 1 }) {
  const g = window.game, ctl = window.lab;
  const { app, renderer: r, town: t, dozer: d } = g;
  const gl = app.renderer.gl;
  const ext = !plain && !fixed && gl.getExtension("EXT_disjoint_timer_query_webgl2");
  const pending = [], frames = [], population = [], seen = new Set();
  const now = () => performance.now();
  const raf = () => new Promise(requestAnimationFrame);
  const heap = () => performance.memory?.usedJSHeapSize ?? null;
  const beforeHeap = heap();
  let row, ticks = 0;
  function wrap(obj, name, key) {
    if (!obj?.[name]) return;
    const original = obj[name].bind(obj);
    obj[name] = (...args) => {
      const start = now();
      const result = original(...args);
      row[key] = (row[key] ?? 0) + now() - start;
      return result;
    };
  }
  if (!plain) {
    wrap(g, "advance", "sim");
    wrap(g, "aimCamera", "camera");
    wrap(r, "draw", "prep");
    wrap(g, "hudState", "hud");
    wrap(g.hud, "render", "hud");
    wrap(g.careerStrip, "update", "hud");
    wrap(g.playthroughPanel, "render", "hud");
    const step = g.step.bind(g);
    g.step = dt => {
      step(dt);
      ticks++;
      row.steps++;
      if (observe) {
        row.contacts = (row.contacts || 0) + (ctl.vehicleStats?.contacts || 0);
        row.checks = (row.checks || 0) + (ctl.vehicleStats?.checks || 0);
      }
      row.structures += g.lastMetrics.buildingsStepped;
      row.reindexes += g.lastMetrics.collisionRebuilds;
    };
  }
  if (diagnostic) {
    for (const name of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced"]) {
      const draw = gl[name].bind(gl);
      gl[name] = (...args) => { row.calls++; return draw(...args); };
    }
    wrap(r, "submitDraw", "orderingAndPaint");
    wrap(r, "passAmbient", "ambientPrep");
    wrap(r.shadows, "submit", "shadowPrep");
  }
  // Sample only on the dedicated endurance fixture. Counts track Pixi-managed
  // resources and can fall in steps as the renderer runs its own GC.
  function resources() {
    const live = collection => collection?.items ? Object.values(collection.items).filter(Boolean).length : null;
    const renderer = app.renderer;
    return {
      activeGraphics: r.drawing.size, shadowEntries: r.shadows.direct.size + r.shadows.ao.size,
      held: r.drawing.retained, paint: r.drawing.retainedPaint, heldShadows: r.shadows.direct.retained + r.shadows.ao.retained,
      splitRuns: r.chunkSplits.lastSplit.size, flocks: r.ambient?.flocks?.length,
      routePoints: t.vehicles.reduce((n,v) => n + (v.traffic?.path?.length || 0), 0),
      barriers: t.traffic?.barriers?.length, cuts: t.traffic?.cuts?.size, examples: t.traffic?.stats?.examples?.length,
      locks: t.traffic?.junctions?.size, claims: t.traffic && Array.from(t.traffic.junctions.values()).reduce((v,a)=>v+a.length,0),
      contexts: live(renderer.graphicsContext?._managedContexts), buffers: live(renderer.buffer?._managedBuffers),
      geometry: live(renderer.geometry?._managedGeometries), textures: live(renderer.texture?._managedTextures),
    };
  }
  function populationSample() {
    let inMotion = 0;
    const flow = {};
    let waiting = 0, waitSeconds = 0, active = 0, parked = 0, agents = 0, civilian = 0, moving = 0, slow = 0, speed = 0, jam = 0, visible = 0;
    for (const v of t.vehicles) {
      if (!v.sleeping) active++;
      if (v.residential && v.sleeping && !v.revision) parked++;
      if (!v.traffic || v.status !== "operational") continue;
      agents++;
      if (v.traffic.role !== "civilian") continue;
      civilian++;
      seen.add(v.id);
      const magnitude = Math.hypot(v.vx, v.vy);
      speed += magnitude;
      if (magnitude > .5) {
        moving++;
        if (s.disturbance || s.towers) {
          const a = v.traffic, lane = a.lanes[a.path[a.pathIndex]?.lane ?? 0];
          if (lane) flow[lane] = (flow[lane] ?? 0) + 1;
        }
      }
      if (magnitude < .1) slow++;
      if (v.traffic.waitT > 0) { waiting++; waitSeconds += v.traffic.waitT; }
      if (v.traffic.jamT >= 1) jam++;
      if (Math.abs((v.x - v.y) * 22 * r.zoom - r.camX) < 800 &&
          Math.abs(((v.x + v.y) * 11 - v.elev * 14) * r.zoom - r.camY) < 450) {
        visible++;
        if (magnitude > .5) inMotion++;
      }
    }
    population.push({
      at: ctl.elapsed, sim: g.elapsed - startElapsed, visibleMoving: inMotion,
      ...(t.traffic?.stats ? { junctionWaiters: t.traffic.stats.waiting, exits: t.traffic.stats.exits,
        reroutes: t.traffic.stats.reroutes, queued: t.traffic.queues.size } : {}),
      ...(s.disturbance || s.towers ? { flow, blocked: [...t.traffic.laneBlocked], closed: [...t.traffic.closed] } : {}),
      ...(s.id === "active" || observe ? { resources: resources() } : {}),
      ...(s.disturbance === "piles" ? {
        pileLanes: [...new Set(t.traffic.samples.filter(p => p.height > .6).map(p => p.lane))],
      } : {}),
      activity: { ...r.ambient?.counts },
      vehicles: t.vehicles.length, active, sleeping: t.vehicles.length - active, parked,
      agents, civilian, moving, slow, jam, waiting, waitSeconds, visibleCenters: visible, speed: civilian ? speed / civilian : null,
      rubble: t.rubble.length, activeRubble: t.rubble.filter(x => !x.sleeping).length,
      particles: g.particles.items.filter(p => p.alive).length, effects: t.yardBreaks?.length ?? 0,
      heap: heap(), odo: d.odo, x: d.x, y: d.y,
      ...(diagnostic ? { physics: { ...ctl.vehicleStats } } : {}),
    });
  }
  function gpuStart() {
    if (!ext) return;
    const q = gl.createQuery();
    if (q) gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
    return q;
  }
  function gpuFinish(q) {
    if (!q) return;
    gl.endQuery(ext.TIME_ELAPSED_EXT);
    pending.push([q, row]);
    const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
    while (pending.length && (disjoint || gl.getQueryParameter(pending[0][0], gl.QUERY_RESULT_AVAILABLE))) {
      const [old, frame] = pending.shift();
      if (!disjoint) frame.gpu = gl.getQueryParameter(old, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(old);
    }
  }
  function paint(dt, interval, measure) {
    row = { steps: 0, structures: 0, reindexes: 0 };
    if (diagnostic) row.calls = 0;
    if (ctl.timings) for (const k in ctl.timings) ctl.timings[k] = 0;
    if (!s.idle && (measure || historical)) {
      const throttle = ctl.elapsed % 10 < 4 ? 1 : -1;
      g.input.setTouch({ throttle, steer: 0, blade: !!s.blade });
    }
    const q = measure && gpuStart();
    const start = now();
    g.frame(dt);
    const submit = now();
    if (!prepareOnly) app.render();
    const end = now();
    gpuFinish(q);
    if (!measure) return;
    if (g.mode !== "play" || gl.isContextLost()) throw Error("Interrupted run " + g.mode);
    const cpu = end - start;
    if (plain) row = { cpu };
    else {
      row.cpu = cpu;
      row.submit = prepareOnly ? 0 : end - submit;
      row.other = cpu - row.submit - row.sim - row.prep - row.camera - row.hud;
      const { commands, cached, rebuilt, visible, total, groundRebuilds } = r.stats;
      Object.assign(row, { commands, cached, rebuilt, visible, total, groundRebuilds,
        casters: r.shadows.direct.size, shadowRebuilt: r.shadows.direct.rebuilt + r.shadows.ao.rebuilt });
    }
    if (observe) {
      const { terrainChunksRebuilt, terrainUploadBytes, roadQuadsRebuilt, fieldsRebuilt } = r.stats;
      Object.assign(row, ctl.timings, { terrainChunksRebuilt, terrainUploadBytes, roadQuadsRebuilt, fieldsRebuilt,
        x: d.x, y: d.y, camX: r.camX, camY: r.camY, zoom: r.zoom,
        restored: r.drawing.restored, retained: r.drawing.retained, paint: r.drawing.retainedPaint,
        phase: s.disturbance === "pier" ? t.roadBridges[0].spans.map(x => x.phase).join(",") : undefined });
    }
    if (!fixed) row.interval = interval;
    frames.push(row);
  }
  // Only the offline film driver requests this. Two separate advances keep
  // the real-time catch-up budget from discarding a tick on a slow host.
  // The renderer and cosmetic clock still see the full display interval.
  if (film && fixed && stride === 2) {
    const advance = g.advance.bind(g);
    g.advance = dt => dt === 1 / 30 ? advance(1 / 60) + advance(1 / 60) : advance(dt);
  }
  // Keep a bounded frame working set during long live runs. Store every
  // interval in a flat vector plus per-window CPU and GPU aggregates.
  const intervals = [], windows = [];
  let until = 10;
  function flush() {
    if (!frames.length) return;
    const totals = {};
    for (const f of frames) {
      intervals.push(f.interval);
      for (const k of ["sim","cpu","prep","submit","gpu","steps","checks","contacts","commands","rebuilt","shadowRebuilt"])
        totals[k] = (totals[k] || 0) + (f[k] ?? 0);
    }
    windows.push({ end: ctl.elapsed, frames: frames.length, gpuSamples: frames.filter(f=>f.gpu != null).length, totals });
    frames.length = 0;
    until += 10;
  }
  let last, warmMs = 0;
  for (let i = 0; i < warmup; i++) {
    const stamp = prepareOnly ? now() : await raf();
    const interval = i ? stamp - last : 1000 / 60;
    last = stamp;
    warmMs += interval;
    paint(historical ? interval / 1000 : 1 / 60, interval, false);
  }
  ticks = 0;
  const startOdo = d.odo, startElapsed = g.elapsed, startDropped = g.droppedSimSec;
  let next = 0, clipped = 0, i = 0;
  function finish() {
    if (s.endurance) flush();
    for (const [q] of pending) gl.deleteQuery(q);
    const damage = t.buildings.map(b => [b.id, b.coreCollapse?.phase, b.cells.filter(c => c.state !== "intact").length]);
    const state = {
      mode: g.mode, elapsed: g.elapsed, cash: g.cash, runCells: g.runCells, dozer: [d.x, d.y, d.heading, d.odo, d.track, d.heat],
      vehicles: t.vehicles.map(v => [v.id, v.definitionId, v.x, v.y, v.heading, v.vx, v.vy, v.status, v.revision, v.traffic?.mode]),
      broken: t.props.filter(p => p.broken).map(p => [p.id, p.assetId, p.lotId]), damage,
      rubble: t.rubble.map(b => [b.x, b.y, b.z, b.sleeping]), objectives: [g.campaign?.levelEarned, g.job?.target?.id],
    };
    return {
      traffic: t.traffic?.stats, bridges: t.roadBridges?.map(b => b.spans.map(s => s.phase)),
      ...(s.endurance ? { intervals, windows } : {}), frames, population, warmMs, ticks: plain ? null : ticks, simulatedSeconds: g.elapsed - startElapsed,
      droppedSeconds: g.droppedSimSec - startDropped, clippedSeconds: clipped, distance: d.odo - startOdo,
      beforeHeap, finalHeap: heap(), seen: seen.size, damaged: damage.filter(b => b[2]).length,
      vehicleDamage: t.vehicles.filter(v => v.parts.some(p => p.damage > 0)).length,
      targets: ctl.targets.map(b => [b.id, b.coreCollapse?.phase]), state,
      camera: [r.camX, r.camY, r.zoom], elapsedMs: fixed ? null : ctl.elapsed * 1000,
    };
  }
  function step(interval) {
    if (g.elapsed - startElapsed + 1e-8 >= ctl.delay) {
      ctl.trigger();
      ctl.delay = Infinity;
    }
    if (g.elapsed - startElapsed + 1e-8 >= ctl.restoreAt) {
      ctl.restore();
      ctl.restoreAt = Infinity;
    }
    ctl.elapsed = fixed ? (i + 1) * stride / 60 : ctl.elapsed + interval / 1000;
    const dt = fixed ? stride / 60 : historical ? interval / 1000 : Math.min(.05, interval / 1000);
    if (!fixed) clipped += Math.max(0, interval / 1000 - dt);
    paint(dt, interval, true);
    if (ctl.elapsed >= next) { populationSample(); next += diagnostic || fixed ? .1 : .5; }
    if (s.endurance && ctl.elapsed >= until) flush();
    i++;
  }
  if (film) { window.film = { step, finish }; return; }
  while (fixed ? i < fixed : ctl.elapsed < seconds) {
    const stamp = prepareOnly ? now() : await raf();
    step(stamp - last);
    last = stamp;
  }
  return finish();
}
