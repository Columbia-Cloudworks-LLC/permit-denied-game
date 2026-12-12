// Single browser-side loop. No Playwright round trips, capture or logging in live runs.
export async function sample({ scene: s, fixed, historical, diagnostic, plain, warmup, seconds, film }) {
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
    wrap(r.shadows, "submit", "shadowPrep");
  }
  function populationSample() {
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
      if (magnitude > .5) moving++;
      if (magnitude < .1) slow++;
      if (v.traffic.waitT > 0) { waiting++; waitSeconds += v.traffic.waitT; }
      if (v.traffic.jamT >= 1) jam++;
      if (Math.abs((v.x - v.y) * 22 * r.zoom - r.camX) < 800 &&
          Math.abs(((v.x + v.y) * 11 - v.elev * 14) * r.zoom - r.camY) < 450) visible++;
    }
    population.push({
      at: ctl.elapsed, vehicles: t.vehicles.length, active, sleeping: t.vehicles.length - active, parked,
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
    if (!s.idle && (measure || historical)) {
      const throttle = ctl.elapsed % 10 < 4 ? 1 : -1;
      g.input.setTouch({ throttle, steer: 0, blade: !!s.blade });
    }
    const q = measure && gpuStart();
    const start = now();
    g.frame(dt);
    const submit = now();
    app.render();
    const end = now();
    gpuFinish(q);
    if (!measure) return;
    if (g.mode !== "play" || gl.isContextLost()) throw Error("Interrupted run " + g.mode);
    const cpu = end - start;
    if (plain) row = { cpu };
    else {
      row.cpu = cpu;
      row.submit = end - submit;
      row.other = cpu - row.submit - row.sim - row.prep - row.camera - row.hud;
      const { commands, cached, rebuilt, visible, total, groundRebuilds } = r.stats;
      Object.assign(row, { commands, cached, rebuilt, visible, total, groundRebuilds,
        casters: r.shadows.direct.size, shadowRebuilt: r.shadows.direct.rebuilt + r.shadows.ao.rebuilt });
    }
    if (!fixed) row.interval = interval;
    frames.push(row);
  }
  let last, warmMs = 0;
  for (let i = 0; i < warmup; i++) {
    const stamp = await raf();
    const interval = i ? stamp - last : 1000 / 60;
    last = stamp;
    warmMs += interval;
    paint(historical ? interval / 1000 : 1 / 60, interval, false);
  }
  ticks = 0;
  const startOdo = d.odo, startElapsed = g.elapsed, startDropped = g.droppedSimSec;
  let next = 0, clipped = 0, i = 0;
  function finish() {
    for (const [q] of pending) gl.deleteQuery(q);
    const damage = t.buildings.map(b => [b.id, b.coreCollapse?.phase, b.cells.filter(c => c.state !== "intact").length]);
    const state = {
      mode: g.mode, elapsed: g.elapsed, cash: g.cash, runCells: g.runCells, dozer: [d.x, d.y, d.heading, d.odo, d.track, d.heat],
      vehicles: t.vehicles.map(v => [v.id, v.definitionId, v.x, v.y, v.heading, v.vx, v.vy, v.status, v.revision, v.traffic?.mode]),
      broken: t.props.filter(p => p.broken).map(p => [p.id, p.assetId, p.lotId]), damage,
      rubble: t.rubble.map(b => [b.x, b.y, b.z, b.sleeping]), objectives: [g.campaign?.levelEarned, g.job?.target?.id],
    };
    return {
      frames, population, warmMs, ticks: plain ? null : ticks, simulatedSeconds: g.elapsed - startElapsed,
      droppedSeconds: g.droppedSimSec - startDropped, clippedSeconds: clipped, distance: d.odo - startOdo,
      beforeHeap, finalHeap: heap(), seen: seen.size, damaged: damage.filter(b => b[2]).length,
      vehicleDamage: t.vehicles.filter(v => v.parts.some(p => p.damage > 0)).length,
      targets: ctl.targets.map(b => [b.id, b.coreCollapse?.phase]), state,
      camera: [r.camX, r.camY, r.zoom], elapsedMs: fixed ? null : ctl.elapsed * 1000,
    };
  }
  function step(interval) {
    if (!i) ctl.trigger();
    ctl.elapsed = fixed ? (i + 1) / 60 : ctl.elapsed + interval / 1000;
    const dt = fixed ? 1 / 60 : historical ? interval / 1000 : Math.min(.05, interval / 1000);
    if (!fixed) clipped += Math.max(0, interval / 1000 - dt);
    paint(dt, interval, true);
    if (ctl.elapsed >= next) { populationSample(); next += diagnostic || fixed ? .1 : .5; }
    i++;
  }
  if (film) { window.film = { step, finish }; return; }
  while (fixed ? i < fixed : ctl.elapsed < seconds) {
    const stamp = await raf();
    step(stamp - last);
    last = stamp;
  }
  return finish();
}
