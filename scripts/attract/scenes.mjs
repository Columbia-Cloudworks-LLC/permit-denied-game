// Runs only inside the capture page instrumented by scripts/perf/launch.mjs.
// A frame number maps to a simulation tick, including holds at impact. Wall
// time, browser frame rate and encoding speed never advance the simulation.
export async function prepareScene(beat) {
  const game = window.game;
  const renderer = game.renderer;
  const { action, seed, destination, start, frames } = beat;
  const wide = action === 'pan';
  const upgrades = game.career.profile.coreUpgrades;
  for (const key of Object.keys(upgrades)) upgrades[key] = wide ? 0 : 10;
  if (action === 'boost') {
    const gear = game.career.profile.attachments;
    gear.unlockedTiers = { explosive_blade: 3, jato_thrusters: 3 };
    gear.equippedBladeSlot = 'explosive_blade';
    gear.equippedAuxSlot = 'jato_thrusters';
    await game.ensureKit();
  }
  game.reset('same');
  renderer.airlift?.landForRecording();
  await game.ensureResponse();
  const town = game.town;
  if (town.seed !== seed || (destination ? game.rules.destinationId !== destination : !town.home)) {
    throw Error('Unexpected destination or seed: ' + game.rules.destinationId + ' / ' + town.seed);
  }

  if (action === 'yard') {
    // Stage the approved proving lane in this isolated page.
    for (const pad of town.home.pads) pad.label = '';
    const barrel = town.props.find(prop => prop.assetId === 'traffic-barrel');
    if (!barrel) throw Error('No barrel for the proving lane');
    let id = Math.max(...town.props.map(prop => prop.id)) + 1;
    for (const x of [32.35, 39.75]) for (const y of [61.1, 64.4, 67.7, 71]) {
      town.props.push({ ...structuredClone(barrel), x, y, id: id++ });
    }
    town.visualRevision++;
  }
  const bridge = town.roadBridges?.[beat.bridgeIndex ?? 0];
  const tower = town.buildings.find(b => b.archetypeId === beat.target);
  if (action === 'bridge' && !bridge?.spans.length) throw Error('Missing bridge');
  if (action === 'tower' && !tower?.coreCollapse) throw Error('Missing tower ' + beat.target);

  function position([x, y, degrees]) {
    game.lookAtWorld(x, y, degrees * Math.PI / 180);
    game.applyLoadout();
    game.dozer.elev = game.ground(x, y);
  }
  if (start) position(start);
  if (action === 'boost') {
    // Roll in with a full charge. The actual ignition, hits and blasts
    // below use the same ability queue and collision path as a player.
    game.kit.stepRig(game.rig, game.rig.blade.cooldown, { cellsDestroyed: 0, vehiclesWrecked: 0 });
  }
  const anchor = action === 'pan' && town.buildings.reduce((best, building) =>
    !best || building.floors > best.floors ? building : best, null);
  if (action === 'pan' && !anchor) throw Error('No skyline to frame');
  const mix = (a, b, t) => a + (b - a) * t;
  const curve = (a, b, t) => a * (b / a) ** t;
  function ease(x) {
    const t = Math.max(0, Math.min(1, x));
    return t * t * (3 - 2 * t);
  }
  function at(i, knots) {
    for (let j = 1; j < knots.length; j++) {
      const [a, from] = knots[j - 1], [b, to] = knots[j];
      if (i <= b) return Math.round(mix(from, to, (i - a) / (b - a)));
    }
    return knots.at(-1)[1];
  }
  function nextTick(i) {
    switch (action) {
      case 'yard': return at(i, [[-18,0],[0,9],[35,54],[38,54],[74,143],[111,256],[135,338]]);
      case 'boost': return at(i, [[-10,22],[0,27],[18,35],[31,39],[44,45],[68,82],[76,87],[106,121],[134,151],[165,202]]);
      case 'bridge': return at(i, [[-10,0],[0,8],[43,53],[46,53],[99,106],[143,183],[165,230]]);
      case 'tower': return at(i, [[-10,769],[0,782],[21,826],[23,826],[46,897],[103,1257],[135,1320]]);
      case 'ram': return (beat.skipTicks ?? 0) + (i + beat.leadIn) * 2;
      default: return 21 + (i + beat.leadIn) * 2;
    }
  }
  let tick = 0, boosted = false;
  const dropped = () => bridge.spans.some(span => span.phase !== 'up');
  function advance() {
    if (action === 'tower' && tick === 768) {
      position(beat.secondPass);
      renderer.cashPopups.clear();
    }
    let throttle = 1;
    if (action === 'pan') throttle = 0;
    if (action === 'boost') {
      if (tick === 5) game.queueAbility('arm');
      if (tick === 27) game.queueAbility('aux');
      if (tick >= 191) throttle = 0;
    }
    if (action === 'yard' && tick > 185) throttle = -1;
    if (action === 'ram' && tick >= beat.reverseTick) throttle = -1;
    if (action === 'bridge' && dropped()) throttle = tick < 100 ? -1 : 0;
    if (action === 'tower' && tower.coreCollapse.phase !== 'standing') {
      throttle = tower.coreCollapse.phase === 'warning' ? -1 : 0;
    }
    game.input.setTouch({ throttle, steer: 0, blade: !wide && throttle === 1 });
    game.step(1 / 60);
    if (action === 'boost' && game.rig.aux.burn > 0) boosted = true;
    tick++;
  }

  // Screen coordinates keep the subject on the open ground beside PLAY.
  function aim(x, y, z, zoom, u, v) {
    renderer.zoom = zoom;
    renderer.camX = (x - y) * 22 * zoom - (u - 800);
    renderer.camY = ((x + y) * 11 - z * 14) * zoom - (v - 450);
  }
  function camera(i) {
    const d = game.dozer;
    if (action === 'yard') {
      const a = ease((i + 5) / 43), b = ease((i - 38) / 91);
      aim(36.3, mix(d.y, 57.645, .043 + a * .19 + b * .39) + .68 * b, .7 + .55 * a,
        3.96 - 1.31 * a - .55 * b, 1148 - 38 * b, 440 + 96 * a - 23 * b);
    } else if (action === 'pan') {
      // Start on the tallest building, ease toward the game's own overview.
      game.frameNhood(0);
      const a = ease((i + 14) / 187);
      const zoom = curve(1.12, Math.min(.55, renderer.zoom * 1.7), a);
      const x = anchor.x + anchor.w * anchor.cellSize / 2;
      const y = anchor.y + anchor.d * anchor.cellSize / 2;
      const z = (anchor.elev ?? 0) + Math.min(22, anchor.floors * .7);
      renderer.camX = mix((x - y) * 22, renderer.camX / renderer.zoom, a * .72) * zoom - 325;
      renderer.camY = mix((x + y) * 11 - z * 14, renderer.camY / renderer.zoom, a * .72) * zoom - 25;
      renderer.zoom = zoom;
    } else if (action === 'boost') {
      const launch = ease((i - 4) / 47), clear = ease((i - 105) / 55);
      aim(d.x, d.y - .45 - 2.35 * launch + 4 * clear, d.elev + 1.4,
        curve(3.98, 1.86, launch) - .48 * clear, 1180, 456 + 55 * launch);
    } else if (action === 'bridge') {
      const a = ease((i + 10) / 56), b = ease((i - 38) / 131);
      aim(start[0] - .75 * a, d.y + 1.7 + 5 * b + Math.max(0, start[1] + 9.5 - d.y) * .55 * b,
        .6 + 1.8 * b, 3.42 - 1.06 * a - 1.19 * b, 1146 - 50 * b, 457 + 44 * a + 12 * b);
    } else if (action === 'tower') {
      const enter = ease((i + 7) / 33), a = ease((i - 9) / 36), c = ease((i - 66) / 44), out = ease((i - 91) / 38);
      aim(start[0] - 2.95 - 3.65 * enter - 3.9 * a + 3.4 * c + 6.6 * out, start[1] - .1, 1.7,
        curve(2.92, 2.12, enter) * curve(1, .455 / 2.12, a) * curve(1, 1.15 / .455, c) * curve(1, 1.67, out),
        1140 - 24 * out, 500 + 216 * a - 145 * c - 74 * out);
    } else if (action === 'ram') {
      const a = ease((i + beat.leadIn) / frames);
      aim(d.x + 3 * Math.cos(d.heading), d.y + 3 * Math.sin(d.heading), d.elev + 1.6,
        curve(3.05, 1.35, a), 1130, 500);
    } else throw Error('Unknown action ' + action);
  }

  window.reelFrame = (frame, capture = true) => {
    // A named replay can be featured in either of the last two slots.
    const duration = action === 'tower' ? 135 : action === 'bridge' || action === 'boost' ? 165 : frames;
    const i = frame < 0 ? frame : frame * duration / frames;
    const next = nextTick(i);
    while (tick < next) advance();
    camera(i);
    renderer.noHud = true;
    renderer.layout(1600, 900, 0, 0);
    for (let n = frame === -beat.leadIn ? 4 : 1; n; n--) {
      if (action === 'tower' || wide) renderer.facadeDetail = .67;
      renderer.draw(town, game.dozer, game.particles, game.birds, n > 1 ? 1 / 60 : 1 / 30, true);
      renderer.hudOverlay.visible = false;
      renderer.cashPopups.root.visible = action === 'tower' || action === 'ram';
      if (action === 'tower') {
        // Keep the stacked scrap and cash rewards together as the camera
        // pushes in. Reserve headroom for the title's 1199 × 630 cover crop.
        const popups = renderer.cashPopups.root;
        popups.y = 0;
        const top = Math.min(...popups.children.filter(node => node.visible).map(node => node.getBounds().minY));
        if (top < 80) popups.y = (80 - top) / renderer.zoom;
      }
      if (capture) game.app.render();
    }
    if (!capture) return;
    const evidence = { tick, cells: game.runCells };
    if (action === 'boost') Object.assign(evidence, { boosted, blasts: game.rig.blade.blasts });
    if (action === 'bridge') evidence.dropped = dropped();
    if (action === 'tower') {
      evidence.phase = tower.coreCollapse.phase;
      for (const node of renderer.cashPopups.root.children) {
        if (node.visible && node.getBounds().minY < 79) throw Error('Clipped tower reward at frame ' + frame);
      }
    }
    return { evidence, image: game.app.canvas.toDataURL('image/jpeg', .978).split(',')[1] };
  };
}
