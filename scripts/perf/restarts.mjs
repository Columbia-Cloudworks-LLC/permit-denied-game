import { writeFile } from "node:fs/promises";

// Historically this route used 720 fixed ticks with 41 draws. Short cycles
// isolate town replacement. Do not retain a reference to a previous town.
async function cycle({ variant, ticks, index }) {
  const g = window.game;
  const { app, renderer: r } = g;
  const start = performance.now();
  if (variant === "home") {
    if (index % 2) await g.goHome();
    else { g.rules = { ...window.originalRules }; g.setSession("sandbox"); }
  } else if (variant === "campaign") {
    if (index === 1) g.setSession("challenge");
    g.jumpCampaignLevel(["county", "village", "township", "suburb", "city-borough", "city-downtown"][(index - 1) % 6]);
  } else if (variant === "menu") {
    g.escape();
  } else g.reset(variant === "new" ? "new" : "same");
  const resetMs = performance.now() - start;
  const { town: t, dozer: d, particles: p } = g;
  const raf = () => new Promise(requestAnimationFrame);
  let firstPrepMs, firstSubmitMs;
  if (variant === "ticker") {
    app.start();
    const deadline = performance.now() + ticks * 1000 / 60;
    do { await raf(); } while (performance.now() < deadline);
    app.stop();
  } else if (variant === "menu" || variant === "home" || variant === "campaign") {
    g.frame(1 / 60);
    app.render();
    await raf();
  } else {
    const { stepWorld, stepDozer, createDozer, worldToScreen } = window.replay;
    if (variant !== "new") Object.assign(d, createDozer(44.4, 35.7, Math.PI / 2));
    const pt = worldToScreen(d.x, d.y + 5.8, .7);
    r.zoom = 3;
    r.camX = pt.x * 3;
    r.camY = pt.y * 3;
    r.layout(1600, 900, 0, 0);
    for (let k = 0; k < ticks; k++) {
      stepDozer(d, { throttle: k < 132 ? 1 : 0, steer: 0, blade: true }, 1 / 60);
      stepWorld(t, d, p, 1 / 60);
      if (variant === "sim" || (k % 18 && k !== ticks - 1)) continue;
      const begin = performance.now();
      r.draw(t, d, p, [], 0);
      firstPrepMs ??= performance.now() - begin;
      const submit = performance.now();
      if (variant === "full" || variant === "new") {
        app.render();
        firstSubmitMs ??= performance.now() - submit;
      }
      await raf();
    }
  }
  const renderer = app.renderer;
  const live = collection => collection?.items ? Object.values(collection.items).filter(Boolean).length : null;
  return {
    index, seed: t.seed, mode: g.mode, home: !!g.rules.home, level: t.campaignLevel,
    elapsed: g.elapsed, resetMs, firstPrepMs, firstSubmitMs, wallMs: performance.now() - start,
    props: t.props.length, vehicles: t.vehicles.length, broken: t.props.filter(p => p.broken).map(p => p.assetId),
    effects: t.yardBreaks?.length ?? 0, cached: r.drawing.size,
    contexts: live(renderer.graphicsContext?._managedContexts),
    buffers: live(renderer.buffer?._managedBuffers), geometry: live(renderer.geometry?._managedGeometries),
    textures: live(renderer.texture?._managedTextures),
  };
}

export async function restarts({ page, meta, errors }, { variant, cycles, ticks, gc }, path) {
  if (!["full", "sim", "prepare", "new", "ticker", "home", "menu", "campaign"].includes(variant))
    throw Error("Unknown restart variant " + variant);
  const cdp = await page.context().newCDPSession(page);
  await page.evaluate(async () => {
    window.originalRules = { ...window.game.rules };
    const { createDozer, stepDozer } = await import("/src/vehicle/dozer.ts");
    const { stepWorld } = await import("/src/sim/worldSim.ts");
    const { worldToScreen } = await import("/src/world/iso.ts");
    window.replay = { createDozer, stepDozer, stepWorld, worldToScreen };
  });
  const rows = [];
  for (let index = 1; index <= cycles; index++) {
    const row = await page.evaluate(cycle, { variant, index, ticks });
    const before = await cdp.send("Runtime.getHeapUsage");
    if (gc) await cdp.send("HeapProfiler.collectGarbage");
    const after = gc ? await cdp.send("Runtime.getHeapUsage") : before;
    const dom = await cdp.send("Memory.getDOMCounters");
    rows.push({ ...row, before: before.usedSize, heap: after.usedSize, buffersBytes: after.backingStorageSize, ...dom });
    if (index === 1 || index % 5 === 0 || index === cycles)
      console.log(variant, index, (after.usedSize / 1048576).toFixed(2), "MiB", row.contexts, "contexts");
    await writeFile(path, JSON.stringify({ meta, variant, ticks, gc, rows, errors }));
    if (errors.length) throw Error(errors.join("\n"));
  }
}
