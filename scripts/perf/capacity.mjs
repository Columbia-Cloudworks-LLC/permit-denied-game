// Playwright serializes this function into one stopped, development-only game tab.
// Keep imports inside it so that no fixture assets or hooks enter a player build.
export async function capacity(scene) {
  const g = window.game, lab = window.lab;
  const { kind, count, wake = 0, delay = 2, impact = false } = scene.capacity;
  const limits = { parked: 200, props: 1000, fences: 500, trees: 100 };
  const zoom = scene.zoom;
  if (!g || !lab || scene.id !== 'minimal' || !scene.idle || scene.cameraMode || !(zoom >= .55))
    throw Error('Capacity requires the idle minimal development scene with a fixed zoom of at least .55');
  if (!Object.hasOwn(limits, kind) || !Number.isInteger(count) || count < 0 || count > limits[kind] ||
      (kind === 'fences' && count % 10)) throw Error('Invalid capacity population');
  if (!Number.isInteger(wake) || wake < 0 || wake > count || (wake && kind !== 'parked') ||
      !Number.isFinite(delay) || delay < 0 || (impact && (!wake || wake % 2)))
    throw Error('Invalid wake, delay or impact pair count');

  const [
    { createTown }, { createSurfaceGrid, traversalAt }, { emptyTerrain }, { PileField }, { weatherPresetFor },
    { getAsset, spawnAsset, treeOf }, { createVehicle }, { vehicleBoxes, boxBounds }, { centered, parcelSurvey },
    { aabbCorners }, { fenceRun }, { dressCanopy }, { worldToScreen },
  ] = await Promise.all([
    import('/src/world/town.ts'), import('/src/world/terrain.ts'), import('/src/world/roads.ts'),
    import('/src/sim/pile.ts'), import('/src/world/season.ts'), import('/src/world/catalog.ts'),
    import('/src/vehicle/runtime.ts'), import('/src/vehicle/world.ts'), import('/src/world/parcelSpace.ts'),
    import('/src/world/parcels.ts'), import('/src/world/boundaries.ts'), import('/src/world/residentialTrees.ts'),
    import('/src/world/iso.ts'),
  ]);

  const heap = () => performance.memory?.usedJSHeapSize ?? null;
  const size = 136, center = size / 2, seed = g.town.seed;
  const heapBefore = heap(), startMs = performance.now();
  // A fresh Town gives every spatial index fresh ownership. The original ranch, roads,
  // traffic and props never share the pad, including at zero added objects.
  const t = createTown({ seed, populate: town => town });
  Object.assign(t, {
    maxX: size, maxY: size, spawnX: 5, spawnY: 5, spawnHeading: 0,
    surface: createSurfaceGrid(0, 0, size, size, kind === 'trees' ? 'grass' : 'developed'),
    terrain: emptyTerrain(0, 0, size, size), pile: new PileField(0, 0, size, size),
    weather: weatherPresetFor('summer', 'clear', t.climate),
  });
  if (kind !== 'trees') t.ground.push({
    x: 2, y: 2, w: size - 4, d: size - 4, heading: 0,
    cover: kind === 'parked' ? 'parking' : 'concrete', seed, z: 0,
  });

  // Keep the same camera and the same sequence of sites for every prefix of a series.
  const nearFirst = (a, b) => (a.x - center) ** 2 + (a.y - center) ** 2 -
    (b.x - center) ** 2 - (b.y - center) ** 2 || a.y - b.y || a.x - b.x;
  const sites = [];
  const stallWidth = 2.1, stallDepth = 3.2, aisle = 4.8;
  if (kind === 'parked') {
    // Five through-aisles with a row on each side, space for turning at both ends,
    // and a gap between the backs of adjacent rows. Marks have no collision body.
    const mark = (x, y, w, d) => t.network.mesh.push({
      kind: 'mark', heading: 0, x, y, w, d, z: .02, color: 0xffefc7,
    });
    for (let band = -2; band <= 2; band++) {
      const y = center + band * (2 * stallDepth + aisle + .6);
      for (const side of [-1, 1]) {
        const row = y + side * (aisle + stallDepth) / 2;
        mark(center, row + side * stallDepth / 2, 20 * stallWidth, .07);
        for (let j = -10; j <= 10; j++) mark(center + j * stallWidth, row, .07, stallDepth);
      }
      for (let j = -10; j < 10; j++) sites.push({ x: center + (j + .5) * stallWidth, y });
    }
  } else {
    const [cols, rows, dx, dy] = {
      fences: [13, 15, 12.5, 9.9], trees: [10, 10, 6, 6], props: [40, 25, 1.6, 1.6],
    }[kind];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = (i - (cols - 1) / 2) * dx, y = (j - (rows - 1) / 2) * dy;
      // Pack the larger fenced parcels inside the isometric viewport.
      if (kind === 'fences' && (Math.abs(x - y) > 53 || Math.abs(x + y) > 60)) continue;
      sites.push({ x: center + x, y: center + y });
    }
  }
  sites.sort(nearFirst);
  const padMs = performance.now() - startMs;
  const generated = performance.now();
  const panels = [], survey = parcelSurvey(t);
  const paint = [0xa13c34, 0xd9dbd1, 0x47799b, 0x4c6354, 0x4a4d57, 0xd3ac56];
  const items = ['bollard', 'trash-can', 'planter', 'recycling-bin', 'condenser', 'light'];
  const group = kind === 'parked' ? 2 : kind === 'fences' ? 10 : 1;
  if (sites.length * group < count) throw Error('Insufficient dry sites');
  for (let i = 0; i * group < count; i++) {
    const { x, y } = sites[i];
    if (kind === 'parked') {
      for (const side of [-1, 1]) {
        const n = t.vehicles.length;
        if (n >= count) break;
        const v = createVehicle(n % 3 ? 'car' : 'hatchback', x, y + side * (aisle + stallDepth) / 2,
          -side * Math.PI / 2, n % 2, { paint: paint[n % paint.length], snow: false, project: false });
        t.vehicles.push(v);
      }
    } else if (kind === 'fences') {
      const width = 10.6, depth = 9.35, box = centered(x, y, width, depth);
      const space = survey({ ...box, boundary: aabbCorners(box) });
      const frame = { width, depth, axis: 0, world: (u, v) => ({ x: x + u, y: box.y + v }) };
      const run = [];
      fenceRun({ fence: i % 2 ? 'chain-fence' : 'privacy-fence', seed: seed + i, maintenance: 'ordinary' },
        frame, space, i % 2 ? -1 : 1, 10, ({ id, box, heading, variant, gate }) => {
          const p = spawnAsset(id, box.x, box.y, heading, variant, box);
          p.parcelAligned = p.residential = true;
          if (gate) p.gate = gate;
          space.occupied.push(p);
          t.props.push(p);
          run.push(p);
        });
      panels.push(run);
    } else {
      const id = kind === 'trees' ? 'mature-tree' : items[i % items.length];
      const { w, d } = kind === 'trees' ? { w: .62, d: .62 } : getAsset(id).footprint;
      const p = spawnAsset(id, x - w / 2, y - d / 2, 0, i, { w, d });
      if (kind === 'trees') {
        p.parcelAligned = p.residential = true;
        dressCanopy(p, t, { seed: seed + i, age: 'mature', community: 'historic', maintenance: 'ordinary' }, false);
      }
      t.props.push(p);
    }
  }
  const populationMs = performance.now() - generated, heapGenerated = heap();

  // Verify only after timing generation. Joining the actual collision boxes per vehicle
  // is conservative and permits overlapping parts within a single rigid assembly.
  const checkStart = performance.now();
  const gap = (a, b) => Math.max(a.x - b.x - b.w, b.x - a.x - a.w, a.y - b.y - b.d, b.y - a.y - a.d);
  const bodies = [...t.props];
  let parts = 0;
  for (const v of t.vehicles) {
    const boxes = vehicleBoxes(v).map(boxBounds);
    parts += boxes.length;
    const x = Math.min(...boxes.map(b => b.x)), y = Math.min(...boxes.map(b => b.y));
    const w = Math.max(...boxes.map(b => b.x + b.w)) - x, d = Math.max(...boxes.map(b => b.y + b.d)) - y;
    if (!v.sleeping || v.revision || x < v.x - stallWidth / 2 + .04 || x + w > v.x + stallWidth / 2 - .04 ||
        y < v.y - stallDepth / 2 + .04 || y + d > v.y + stallDepth / 2 - .04) throw Error('Invalid stall ' + v.id);
    bodies.push({ x, y, w, d });
  }
  if (bodies.length !== count || t.terrain.height.some(h => h !== 0) ||
      t.surface.surface.some((_, i) => traversalAt(t.surface, i % size + .5, Math.floor(i / size) + .5) !== 'open'))
    throw Error('Invalid population, elevation or surface');
  for (const run of panels) {
    if (run.length !== 10 || run.some((p, i) => i && gap(p, run[i - 1]) > .03)) throw Error('Disconnected fence run');
  }
  const keepClear = centered(t.spawnX, t.spawnY, 6, 6);
  const focus = [center, center, .5], origin = worldToScreen(...focus);
  let minGap = Infinity, visibleCenters = 0;
  const mix = {};
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    if (!(a.w > 0 && a.d > 0 && a.x >= 2 && a.y >= 2 && a.x + a.w <= size - 2 && a.y + a.d <= size - 2 &&
        gap(a, keepClear) > 0)) throw Error('Body outside pad or in dozer reserve ' + i);
    if (kind === 'trees' && (a.crown?.stage !== 'mature' || !treeOf(getAsset(a.assetId))))
      throw Error('Missing physical tree or mature canopy');
    const p = worldToScreen(a.x + a.w / 2, a.y + a.d / 2);
    if (Math.abs(p.x - origin.x) * zoom < g.app.screen.width / 2 &&
        Math.abs(p.y - origin.y) * zoom < g.app.screen.height / 2) visibleCenters++;
    const id = a.assetId ?? t.vehicles[i].definitionId;
    mix[id] = (mix[id] ?? 0) + 1;
    for (let j = 0; j < i; j++) {
      const b = bodies[j], clearance = gap(a, b);
      if (!(clearance > 0)) throw Error('Overlapping bodies ' + i + ' and ' + j);
      minGap = Math.min(minGap, clearance);
      if (a.crown && b.crown && Math.hypot(a.x - b.x, a.y - b.y) < a.crown.radius + b.crown.radius)
        throw Error('Overlapping tree crowns');
    }
  }
  const validationMs = performance.now() - checkStart;
  g.town = t;
  g.input.reset();
  g.birds = [];
  g.particles.ownerAt = undefined;
  g.particles.reseed(seed ^ 0x51f00d);
  g.renderer.invalidate();
  g.lookAtWorld(t.spawnX, t.spawnY, 0, zoom);
  g.aimCamera = () => {
    g.renderer.zoom = zoom;
    g.renderer.camX = origin.x * zoom;
    g.renderer.camY = origin.y * zoom;
  };
  g.aimCamera();
  const waking = t.vehicles.slice(0, wake);
  lab.start = [t.spawnX, t.spawnY];
  lab.focus = focus;
  lab.affected = waking.map(v => v.id);
  lab.delay = wake ? delay : Infinity;
  lab.trigger = () => {
    // Launch once, immediately before a normal game frame. Never pin positions or
    // bypass the solver. Only the explicitly requested impact case closes the aisle.
    for (const v of waking) {
      if (!v.sleeping || v.revision) throw Error('Vehicle moved before its scheduled wake');
      v.sleeping = false;
      v.rest = 0;
      v.vy = Math.sign(v.heading) * (impact ? 12 : 3.5);
      v.revision++;
    }
  };
  return {
    kind, count, seed, zoom, focus, start: lab.start, size, visibleCenters, mix,
    buildings: 0, props: t.props.length, vehicles: t.vehicles.length, parts,
    minGap: count > 1 ? minGap : null, fenceRuns: panels.length, matureTrees: t.props.filter(p => p.crown).length,
    stalls: kind === 'parked' ? { total: 200, stallWidth, stallDepth, aisle } : undefined,
    wake, impact, affected: lab.affected, delay: wake ? delay : null,
    padMs, populationMs, generationMs: padMs + populationMs, validationMs, heapBefore, heapGenerated,
  };
}
