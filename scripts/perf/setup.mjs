// Executed in the isolated game tab. Stress populations and demolition triggers
// use the real development modules. These imports never enter the game graph.
export async function setup({ scene: s, dev, diagnostic, fixed, historical }) {
  const g = window.game;
  const { id } = s;
  if (!dev && (s.traffic || s.towers || s.trees || s.parked || s.props || id === "damage"))
    throw Error(id + " requires --dev");
  if (s.traffic) {
    // Override only the requested civilian cap at the normal pre-garrison
    // attachment point. This keeps vehicle IDs, clearance, and dispatch intact.
    const { createTraffic, trafficConfigFor } = await import("/src/vehicle/traffic.ts");
    const { createAuthority } = await import("/src/sim/authority.ts");
    const profile = g.town.authority?.profile, attach = g.attachTraffic;
    g.attachTraffic = () => {
      const town = g.town, config = trafficConfigFor(town);
      town.traffic = createTraffic(town, { ...config, civilians: Math.round(config.civilians * s.traffic) });
      if (!town.traffic) throw Error("No edge exits on this map");
      if (profile) town.authority = createAuthority(town, profile);
    };
    try { g.reset("same"); } finally { g.attachTraffic = attach; }
  }
  const { app, town: t, dozer: d, renderer: r } = g;
  if (s.start) g.lookAtWorld(...s.start.slice(0, 2), s.start[2] * Math.PI / 2, s.zoom);
  const player = g.dozer;
  const midpoint = b => [b.x + b.w * b.cellSize / 2, b.y + b.d * b.cellSize / 2];
  const distance = b => Math.hypot(b.x - d.x, b.y - d.y);
  const near = t.buildings.slice().sort((a, b) => distance(a) - distance(b));
  const lot = t.lots.find(l => l.id === s.lot);
  let focus = lot && [lot.x + lot.w / 2, lot.y + lot.d / 2, 1.25];
  let trigger = () => {};
  let targets = [];
  if (s.towers || s.focus === "damage") {
    const { applyCellDamage } = await import("/src/structure/building.ts");
    const tall = near.filter(b => b.coreCollapse);
    targets = s.towers ? tall.slice(0, s.towers) : [near.find(b => b.floors <= 3)];
    if (targets.length !== (s.towers ?? 1) || !targets[0]) throw Error("Insufficient structures");
    const center = i => targets.reduce((a, b) => a + midpoint(b)[i], 0) / targets.length;
    focus = [center(0), center(1), s.towers ? targets[0].floors * .86 : 2.2];
    trigger = () => {
      for (const b of targets) {
        const base = b.cells.filter(c => c.floor === 0);
        for (const c of s.towers ? base : base.slice(-5)) applyCellDamage(b, c, 999, 0, -1, g.particles, []);
      }
    };
  } else if (s.focus === "interior") {
    const b = near.find(b => b.floors <= 3 && b.fixtures.length) ?? near[0];
    focus = [...midpoint(b), 1];
    [player.x, player.y] = focus;
    Object.assign(r.debug, { roofs: false, reveal: true, maxFloor: 0 });
  } else if (s.focus === "industrial") {
    const b = near.find(b => b.kind === "industrial") ?? near.find(b => /warehouse|factory|industrial/.test(b.archetypeId));
    if (!b) throw Error("No industrial building");
    focus = [...midpoint(b), b.floors * 1.1];
  } else if (s.focus === "field") {
    const f = t.features.find(f => f.kind === "field");
    if (!f) throw Error("No field");
    focus = [f.x + f.w / 2, f.y + f.d / 2, .4];
  } else if (s.focus === "water") {
    const f = t.features.find(f => ["lake", "pond", "water", "coast"].includes(f.kind));
    const pt = f?.poly?.[0];
    focus = pt ? [pt.x, pt.y, .5] : [t.minX + .15 * (t.maxX - t.minX), (t.minY + t.maxY) / 2, .4];
  }
  if (s.trees) {
    const { getAsset, treeOf } = await import("/src/world/catalog.ts");
    const { destroyProp } = await import("/src/sim/assets.ts");
    const trees = t.props.filter(p => !p.broken && treeOf(getAsset(p.assetId)));
    if (!trees.length) throw Error("No physical trees");
    const count = a => trees.filter(b => Math.hypot(a.x - b.x, a.y - b.y) < 10).length;
    const center = trees.slice().sort((a, b) => count(b) - count(a))[0];
    const dist = p => Math.hypot(center.x - p.x, center.y - p.y);
    const grove = trees.sort((a, b) => dist(a) - dist(b)).slice(0, s.trees);
    focus = [center.x, center.y, 1.5];
    trigger = () => { for (const p of grove) destroyProp(t, p, g.particles, [], p.x + p.w / 2 - .8, p.y + p.d / 2 - .6); };
  }

  // A synthetic rack for visibility, part indexing and submission costs. It can
  // intersect lots, so it is deliberately separate from driving/traffic tests.
  if (s.parked || s.props) {
    const { createVehicle } = await import("/src/vehicle/runtime.ts");
    const prop = t.props.find(p => /fence|mailbox/.test(p.assetId) && !p.broken);
    if (s.props && !prop) throw Error("No static prop to replicate");
    const n = s.parked || s.props, side = Math.ceil(Math.sqrt(n));
    const first = Math.max(0, ...t.props.map(p => p.id)) + 1;
    for (let i = 0; i < n; i++) {
      const x = d.x + (i % side - side / 2) * (s.parked ? 5.5 : 2);
      const y = d.y + (Math.floor(i / side) - side / 2) * (s.parked ? 3 : 2);
      if (s.parked) t.vehicles.push(createVehicle("car", x, y, 0, i % 2, { paint: 0x6383a5, snow: false, project: false }));
      else t.props.push({ ...structuredClone(prop), id: first + i, x, y });
    }
  }
  if (s.camera) focus = s.camera;
  if (focus && !focus.every(Number.isFinite)) throw Error("Invalid camera for " + id);
  if (fixed || historical) {
    await document.fonts.ready;
    const style = document.createElement("style");
    style.textContent = "#game-root{inset:0!important}body > *:not(#game-root),#game-root > *:not(canvas){display:none!important}";
    document.head.append(style);
    app.resize();
  }
  if (fixed) {
    // Only the cosmetic shake uses unseeded noise. Leave authoritative RNGs alone.
    let seed = 714;
    const shake = g.shake.step.bind(g.shake);
    g.shake.step = dt => {
      const previous = Math.random;
      Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
      try { return shake(dt); } finally { Math.random = previous; }
    };
  }

  const start = [player.x, player.y];
  const ctl = window.lab = { trigger, targets, elapsed: 0, start, focus };
  if (dev && diagnostic) ctl.vehicleStats = (await import("/src/vehicle/world.ts")).vehicleStats;
  g.aimCamera = () => {
    const a = ctl.elapsed;
    let [x, y, z] = focus ?? [player.x, player.y, .4];
    let zoom = s.zoom;
    if (id === "block") { x = 60 + 18 * Math.sin(a * .36); y = 48; z = 1; }
    if (id === "overview") x = start[0] + 14 * Math.sin(a * .32);
    if (id === "pan") {
      x += 30 * Math.sin(a * 1.7);
      y += 26 * Math.cos(a * 1.2);
      zoom = s.zoom * (1.3 + .82 * Math.sin(4 * a));
    }
    r.zoom = zoom;
    r.camX = (x - y) * 22 * zoom;
    r.camY = ((x + y) * 11 - z * 14) * zoom;
  };
  return {
    start, focus, zoom: s.zoom, buildings: t.buildings.length, props: t.props.length, vehicles: t.vehicles.length,
    requested: t.traffic?.config.civilians ?? 0, exits: t.traffic?.exits.length ?? 0, targets: targets.map(b => b.id),
  };
}
