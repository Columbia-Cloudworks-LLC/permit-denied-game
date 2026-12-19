// Executed in the isolated game tab. Stress populations and demolition triggers
// use the real development modules. These imports never enter the game graph.
export async function setup({ scene: s, dev, diagnostic, fixed, historical, observe }) {
  const g = window.game;
  const { id } = s;
  if (!dev && (s.traffic || s.towers || s.trees || s.disturbance || s.parked || s.props || id === "damage"))
    throw Error(id + " requires --dev");
  if (s.maxCore) {
    const upgrades = g.career.profile.coreUpgrades;
    for (const track of Object.keys(upgrades)) upgrades[track] = 10;
    g.reset("same");
  }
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
  const { app, town: t, renderer: r } = g;
  // Same surveyed bounds, grade, population and input. Suppress just the
  // two render callbacks so fixed-step comparisons can check state parity.
  if (s.noPerimeterArt) {
    if (!t.perimeter) throw Error("Missing survey perimeter");
    t.perimeter = { ...t.perimeter, backdrop() {}, tape() {} };
    r.invalidate();
  }
  // Start at the controls. The arrival cinematic consumes frames without advancing simulation.
  r?.airlift?.landForRecording();
  if (s.start) {
    g.lookAtWorld(...s.start.slice(0, 2), s.start[2] * Math.PI / 2, s.zoom);
    g.applyLoadout();
  }
  const player = g.dozer;
  // A reinforcement can physically ram the parked dozer during a long take.
  // Keep the garrison and all contacts. Only the film can defer later dispatch.
  if (s.holdDispatch) {
    if (!dev || !fixed || !t.authority) throw Error('Dispatch hold needs a fixed development scene with authority');
    t.authority.waveT = t.authority.roadblockT = Infinity;
  }
  const midpoint = b => [b.x + b.w * b.cellSize / 2, b.y + b.d * b.cellSize / 2];
  const distance = b => Math.hypot(b.x - player.x, b.y - player.y);
  const near = t.buildings.slice().sort((a, b) => distance(a) - distance(b));
  const lot = t.lots.find(l => l.id === s.lot);
  let focus = lot && [lot.x + lot.w / 2, lot.y + lot.d / 2, 1.25];
  let trigger = () => {};
  let targets = [];
  if (s.ambient) {
    if (!r.ambient || !["normal", "stress", "off"].includes(s.ambient)) throw Error("Unknown ambient mode");
    r.ambient.mode = s.ambient;
  }
  // Delayed interventions use elapsed simulation time, including on slow devices.
  // In fixed films we can also pre-roll the same town and start the event later.
  let delay = s.delay ?? 0, restore, restoreAt = Infinity, affected = [];
  if (s.disturbance === "pier") {
    const { destroyProp } = await import("/src/sim/assets.ts");
    const bridge = t.roadBridges[0], pier = bridge.piers[1][0];
    affected = [bridge.bridge.name];
    delay = 5;
    trigger = () => destroyProp(t, pier, g.particles, [], pier.x - 1, pier.y);
  } else if (s.disturbance === "piles") {
    // Two simultaneous road closures, then remove just the injected mass.
    delay = 5;
    affected = [[80, 28], [48, 28]];
    trigger = () => {
      // Each drop spreads across a 3 × 3 neighborhood of half-unit cells.
      // A shallow deposit slows the tires without changing a route.
      for (const [x, y] of affected) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++)
        t.pile.addMass(x + i, y + j, 24, "concrete", "lab-closure");
    };
    restoreAt = 17;
    restore = () => {
      // Validate the controller's actual cached road samples, including when
      // a new town seed or different road geometry moves the crossing.
      const reached = affected.every(([x, y]) => t.traffic?.samples.some(p =>
        Math.hypot(p.x - x, p.y - y) < 3 && p.height > .6 && t.traffic.laneBlocked.has(p.lane)));
      t.pile.removeOwner("lab-closure");
      if (!reached) throw Error("Expected a braking obstruction at each test junction");
    };
  } else if (s.disturbance === "dozer") {
    delay = 5;
    trigger = () => g.input.setTouch({ throttle: 1, steer: 0, blade: true });
    restoreAt = 7;
    restore = () => g.input.setTouch({ throttle: 0, steer: 0, blade: false });
  } else if (s.disturbance === "yard") {
    const { destroyProp } = await import("/src/sim/assets.ts");
    const pools = t.props.filter(p => p.assetId === "yard-pool");
    if (!pools.length) throw Error("Need a residential pool on this seed");
    const reach = p => t.props.filter(f => !f.broken && /fence|mailbox|grill|patio|chair|shed|swing/.test(f.assetId)
        && Math.hypot(f.x-p.x,f.y-p.y) < 14);
    const pool = pools.sort((a,b)=>reach(b).length - reach(a).length)[0];
    const props = [pool,...reach(pool)];
    focus = [pool.x + pool.w/2, pool.y + pool.d/2, .6];
    affected = props.map(p => [p.id,p.assetId]);
    delay = 3;
    trigger = () => {
      for (const p of props) if (!p.broken) destroyProp(t,p,g.particles,[],p.x-1,p.y);
    };
  } else if (s.disturbance === "parked") {
    const cars = t.vehicles.filter(v => v.residential && v.sleeping);
    const radius = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const pair = cars.flatMap((a, i) => cars.slice(i + 1).map(b => [a, b])).sort(
      ([a, b], [c, d]) => radius(a, b) - radius(c, d))[0];
    if (!pair) throw Error("Insufficient parked cars");
    const [a, b] = pair;
    focus = [(a.x + b.x) / 2, (a.y + b.y) / 2, .8];
    affected = pair.map(v => v.id);
    delay = 2;
    trigger = () => {
      const len = radius(a, b);
      for (const v of pair) {
        v.vx = (b.x - a.x) / len * (v === a ? 12 : -3);
        v.vy = (b.y - a.y) / len * (v === a ? 12 : -3);
        v.sleeping = false;
        v.revision++;
      }
    };
  }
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
      const x = player.x + (i % side - side / 2) * (s.parked ? 5.5 : 2);
      const y = player.y + (Math.floor(i / side) - side / 2) * (s.parked ? 3 : 2);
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
  const ctl = window.lab = { trigger, targets, elapsed: 0, start, focus, delay, restoreAt, restore, affected };
  if (dev && (diagnostic || observe)) ctl.vehicleStats = (await import("/src/vehicle/world.ts")).vehicleStats;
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
    r.camY = ((x + y) * 11 - (z + (t.network.grade ? g.ground(x, y) : 0)) * 14) * zoom;
  };
  return {
    ...(s.maxCore ? { loadout: g.loadout } : {}),
    start, focus, affected, delay, zoom: s.zoom, buildings: t.buildings.length, props: t.props.length, vehicles: t.vehicles.length,
    requested: t.traffic?.config.civilians ?? 0, exits: t.traffic?.exits.length ?? 0, targets: targets.map(b => b.id),
  };
}
