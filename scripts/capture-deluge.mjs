// Replay a short approach with the live sandbox controls. The only scene
// triggers are the six loading-yard fires. The tower and water use stepWorld.
export async function stageDeluge() {
  const { createBuildingFromArchetype: make } = await import('/src/structure/building.ts');
  const { createVehicle } = await import('/src/vehicle/runtime.ts');
  const { hazardsOf } = await import('/src/sim/fuse.ts');
  const X = 40,
    Y = 3;
  t.buildings = t.buildings.filter(
    (b) => b.x > X + 25 || b.x + b.w * b.cellSize < X - 32 || b.y > Y + 26 || b.y + b.d * b.cellSize < Y - 26,
  );
  t.props = t.props.filter((p) => p.x > X + 25 || p.x < X - 32 || p.y > Y + 26 || p.y < Y - 26);
  const prop = (id, x, y, a = 0, v = 0, size = undefined) => {
    const p = spawnAsset(id, X + x, Y + y, a, v, size);
    p.elev = xy(p.x + p.w / 2, p.y + p.d / 2);
    t.props.push(p);
    return p;
  };
  const build = (id, x, y, label) => {
    const b = make(id, label, X + x, Y + y);
    b.elev = xy(...center(b));
    t.buildings.push(b);
    return b;
  };
  const b = build('elevated-water-tower', 0, 0, 'SWIFT CURRENT');
  const store = build('steel-warehouse', -9.55, -0.45, 'PRAIRIE FREIGHT');
  const doors = store.x + store.w * store.cellSize - X,
    front = store.y + store.d * store.cellSize - Y;
  const fuel = [
    [doors + 0.53, 1.28],
    [doors + 0.48, 3.23],
    [doors + 0.49, front - 0.28],
    [doors - 0.54, front + 1.02],
    [doors - 1.92, front + 1.35],
    [doors - 3.38, front + 1.58],
  ];
  for (const [x, y] of fuel) prop('pallet-stack', x - 0.475, y - 0.425);
  for (let i = 0; i < 11; i++) {
    prop(i % 3 ? 'pine' : 'oak', -17 + i * 3.2, -10 - Math.sin(i) * 1.8, 0, i % 4);
    if (i < 7) prop('pine', -16 + 1.2 * Math.cos(i), -7 + i * 3, 0, i % 4);
  }
  prop('crate-stack', 7.33, 2.5);
  prop('pallet-stack', 7.37, 4.2);
  prop('crate-stack', 8.7, 3.08);
  prop('crate-stack', -10.5, 5.78);
  prop('crate-stack', -10.6, 7.31);
  t.ground.push({ x: X - 12.5, y: Y - 3.8, w: 23.5, d: 15.2, z: 0, heading: 0, cover: 'lot', seed: 234 });
  t.ground.push({ x: X - 12.5, y: Y + 5.42, w: 23.5, d: 4.38, z: 0, heading: 0, cover: 'concrete', seed: 37 });
  const parkTruck = (name, x, y, a, v) => {
    const truck = createVehicle(name, X + x, Y + y, a, v);
    truck.elev = xy(truck.x, truck.y);
    t.vehicles.push(truck);
  };
  parkTruck('panel-van', -8.72, 9.32, -0.12, 1);
  parkTruck('pickup', 9.12, -0.92, Math.PI * 0.92, 2);
  prop('dumpster', -6.66, -2.61);
  prop('dumpster', -4.18, -2.77);
  for (let i = 0; i < 12; i++) prop('fence', -11.6 + 1.24 * i, -4.88, 0, i % 2);
  for (let i = 0; i < 5; i++) prop('crate-stack', 1.18 * i + 4.25, -3.15, 0, i % 2);
  const go = (throttle, steer = 0, blade = true) => (
    game.input.setTouch({ throttle, steer, blade }),
    (game.input.blade = () => blade)
  );
  park(X + 0.575, Y + 11.42, -Math.PI / 2);
  locate(X - 1.26, Y + 3.57, b.elev + 2.43, 2.57);
  t.siteRevision++;
  t.visualRevision++;
  r.invalidate();
  const h = hazardsOf(t);
  let tick = 0,
    impact = -1;
  window.advance = (n) => {
    while (tick < n) {
      if (tick === 1) {
        for (const [x, y] of fuel) {
          lightGroundFire(t, X + x, Y + y, 1.05, 15);
        }
      }
      if (tick === 34) go(1);
      if (tick === 209) go(-1, 0, false);
      if (tick === 321) go(0, 0, false);
      if (tick === 408) go(1, 0, true);
      if (tick === 476) go(-1, 0, false);
      if (tick === 548) go(0, 0, false);
      game.step(1 / 60);
      tick++;

      if (impact < 0 && b.elevatedTank.phase === 'gone') impact = tick;
    }
    const ease = (a, b) => {
      const u = Math.max(0, Math.min(1, (n - a) / (b - a)));
      return u * u * (3 - 2 * u);
    };
    const push = ease(0, 193),
      back = ease(182, 302),
      follow = ease(292, 358),
      broad = ease(355, 438),
      drive = ease(419, 535),
      after = ease(527, 694);
    locate(
      X - 0.95 + 0.56 * push - 0.48 * back - 0.62 * follow + 0.41 * broad + 0.37 * drive - 0.91 * after,
      Y + 4.85 - 2.48 * push + 1.36 * back + 0.31 * follow + 0.72 * broad - 2.42 * drive + 1.13 * after,
      b.elev + 2.44 + 0.65 * push - 0.84 * follow - 0.6 * broad + 0.23 * drive + 0.15 * after,
      2.08 + 0.62 * push - 0.35 * back + 0.27 * follow - 0.54 * broad + 0.41 * drive - 0.67 * after,
    );
  };
  window.metrics = () => [
    tick,
    +(d.x - X).toFixed(2),
    +(d.y - Y).toFixed(2),
    b.elevatedTank.phase,
    b.elevatedTank.legs,
    impact,
    h.pools.length,
    h.burn.hot.length,
    h.fires.length,
    t.water?.cells.size,
    t.water?.putOut,
    app.renderer.gl?.getError(),
    t.water && [+t.water.injected.toFixed(2), +t.water.drained.toFixed(2), +t.water.wake.toFixed(2)],
  ];
}
