import { Container, Graphics, Text } from 'pixi.js';
import { expect, it, vi } from 'vitest';
import { frameIsolateLot, instantiateIsolateDefinition } from '../debug/isolateLot';
import { ParticlePool } from '../fx/particles';
import { archetypeById } from '../world/archetypes';
import { ISO_Z } from '../game/constants';
import type { Building } from '../structure/types';
import { worldToScreen } from '../world/iso';
import { createDozer } from '../vehicle/dozer';
import { populateHomeYard } from '../world/homeYard';
import { createTown } from '../world/town';
import { WorldRenderer } from './WorldRenderer';
// Boot normally installs the lazy gameplay art through responseKit.
import './installCityArt';
import type { DrawCache } from './drawCache';
import { CLIMATES } from '../world/climate';
import { townSeasonState } from '../world/groundCondition';
import { weatherPresetFor } from '../world/season';
import { NEUTRAL_SUN, setSunlight, sunlightFor } from './lighting';

function spyPixiAddChildWarnings(): { messages: () => string[]; restore: () => void } {
  const messages: string[] = [];
  const capture = (...args: unknown[]) => {
    messages.push(args.map(String).join(" "));
  };
  const warn = vi.spyOn(console, "warn").mockImplementation(capture);
  const group = vi.spyOn(console, "groupCollapsed").mockImplementation(capture);
  return {
    messages: () => messages.filter((message) => /addChild: Only Containers will be allowed to add children/i.test(message)),
    restore: () => {
      warn.mockRestore();
      group.mockRestore();
    },
  };
}

function cacheEntries(renderer: WorldRenderer): Map<string, { graphic: Graphics }> {
  return (renderer as unknown as { drawing: { entries: Map<string, { graphic: Graphics }> } }).drawing.entries;
}

function staticBuildingKey(renderer: WorldRenderer, building: Building): string | undefined {
  return (renderer as unknown as { staticBuildingCmds: WeakMap<Building, { key: string }> }).staticBuildingCmds.get(building)?.key;
}

function dropStaticBuildingCache(renderer: WorldRenderer): void {
  Object.assign(renderer, { staticBuildingCmds: new WeakMap() });
}

/** Camera positions stepping out from a point along each axis, each paired with a short pan back. */
function panProbes(originX: number, originY: number, pan: number) {
  const offsets = [90, 130, 170, 210, 250, 290, 330, 370, 420, 480, 560, 640];
  const directions = [{ dx: 1, dy: 0 }, { dx: -1, dy: 0 }, { dx: 0, dy: 1 }, { dx: 0, dy: -1 }];
  return directions.flatMap(({ dx, dy }) => offsets.map((offset) => {
    const x = originX + dx * offset, y = originY + dy * offset;
    return { x, y, panX: x - dx * pan, panY: y - dy * pan };
  }));
}

function framePartialBuilding(
  renderer: WorldRenderer,
  town: ReturnType<typeof createTown>,
  dozer: ReturnType<typeof createDozer>,
  particles: ParticlePool,
  viewW: number,
  viewH: number,
): { edgeKeys: string[]; pannedKeys: string[] } {
  const building = town.buildings[0]!;
  expect(building).toBeTruthy();
  renderer.debug.effects = false;
  renderer.debug.debris = false;
  renderer.debug.terrain = false;
  renderer.zoom = 1.15;
  const mid = worldToScreen(
    building.x + building.w * building.cellSize / 2,
    building.y + building.d * building.cellSize / 2,
  );
  const keysAt = (camX: number, camY: number) => {
    renderer.camX = camX;
    renderer.camY = camY;
    renderer.layout(viewW, viewH, 0, 0);
    renderer.draw(town, dozer, particles, [], 1, false);
    return renderer.submittedKeys();
  };
  for (const probe of panProbes(mid.x * renderer.zoom, mid.y * renderer.zoom, 28)) {
    const edgeKeys = keysAt(probe.x, probe.y);
    if (edgeKeys.length === 0) continue;
    const pannedKeys = keysAt(probe.panX, probe.panY);
    if (pannedKeys.join("\0") !== edgeKeys.join("\0")) return { edgeKeys, pannedKeys };
  }
  throw new Error("no camera offset revealed additional static building commands");
}

it('reuses visible building geometry when panning and zooming, and rebuilds after damage', () => {
  const town = createTown(), renderer = new WorldRenderer();
  town.props = []; town.ground = []; town.lots = []; town.network.mesh = [];
  const dozer = createDozer(-100, -100, 0), particles = new ParticlePool();
  renderer.debug.effects = false; renderer.debug.debris = false;
  renderer.layout(10000, 10000, 0, 0);
  renderer.draw(town, dozer, particles, []);
  const first = renderer.stats.rebuilt;
  renderer.draw(town, dozer, particles, []);
  const stationary = renderer.stats.rebuilt;
  expect(stationary).toBeLessThan(first);
  renderer.camX += 10; renderer.camY += 5; renderer.zoom += .05;
  renderer.layout(10001, 10001, 0, 0);
  renderer.draw(town, dozer, particles, []);
  expect(renderer.stats.rebuilt).toBe(stationary);
  town.buildings[0]!.visualRevision++;
  renderer.draw(town, dozer, particles, []);
  expect(renderer.stats.rebuilt).toBeGreaterThan(stationary);
  renderer.invalidate(); renderer.root.destroy({ children: true });
});

it('submits newly visible static pieces after a sub-bucket pan, matching a fresh rebuild', () => {
  for (const id of ['office-slab-eight', 'parking-garage'] as const) {
    const lot = instantiateIsolateDefinition(archetypeById(id));
    const renderer = new WorldRenderer();
    const particles = new ParticlePool();
    lot.town.props = [];
    const { edgeKeys, pannedKeys } = framePartialBuilding(renderer, lot.town, lot.dozer, particles, 280, 200);
    expect(pannedKeys).not.toEqual(edgeKeys);
    expect(pannedKeys.length).toBeGreaterThan(0);
    dropStaticBuildingCache(renderer);
    renderer.draw(lot.town, lot.dozer, particles, [], 1, false);
    expect(renderer.submittedKeys()).toEqual(pannedKeys);
    renderer.invalidate();
    renderer.root.destroy({ children: true });
  }
});

it('keeps isolated intact stats after a static cache hit and DrawCache invalidate', () => {
  const lot = instantiateIsolateDefinition(archetypeById('farmhouse-rear-wing'));
  const renderer = new WorldRenderer();
  const particles = new ParticlePool();
  renderer.debug.effects = false;
  renderer.debug.debris = false;
  frameIsolateLot(renderer, lot.camera, 1280, 960);
  renderer.layout(1280, 960, 0, 0);
  renderer.draw(lot.town, lot.dozer, particles, [], 10, false);
  const first = { visible: renderer.stats.visible, commands: renderer.stats.commands };
  expect(first.visible).toBeGreaterThan(first.commands);
  renderer.invalidate();
  renderer.draw(lot.town, lot.dozer, particles, [], 10, false);
  expect(renderer.stats.visible).toBe(first.visible);
  expect(renderer.stats.commands).toBe(first.commands);
  renderer.invalidate();
  renderer.root.destroy({ children: true });
});

it('draws the neighborhood overlay without parenting labels onto Graphics', () => {
  const warnings = spyPixiAddChildWarnings();
  const town = createTown({ district: 'd10', seed: 19 });
  const renderer = new WorldRenderer();
  const dozer = createDozer(town.spawnX, town.spawnY, town.spawnHeading);
  const particles = new ParticlePool();
  renderer.debug.graph = true;
  renderer.layout(1280, 720, 0, 0);
  renderer.draw(town, dozer, particles, []);
  expect(warnings.messages()).toEqual([]);
  const labels: Text[] = [];
  const walk = (node: Container): void => {
    if (node instanceof Graphics) expect(node.children, 'Graphics must not hold children').toHaveLength(0);
    for (const child of node.children) {
      if (child instanceof Text) labels.push(child);
      if ('children' in child) walk(child as Container);
    }
  };
  walk(renderer.root);
  expect(labels.some((label) => label.parent !== renderer.root)).toBe(true);
  for (const label of labels) {
    expect(label.parent).toBeInstanceOf(Container);
    expect(label.parent instanceof Graphics).toBe(false);
  }
  warnings.restore();
  renderer.invalidate();
  renderer.root.destroy({ children: true });
});

it('rebuilds cached ground when the map ground condition changes', () => {
  const town = createTown();
  expect(town.groundCondition).toBe('clear');
  const renderer = new WorldRenderer();
  const dozer = createDozer(town.spawnX, town.spawnY, town.spawnHeading);
  const particles = new ParticlePool();
  renderer.debug.effects = false;
  renderer.debug.debris = false;
  renderer.layout(640, 360, 0, 0);
  renderer.draw(town, dozer, particles, []);
  expect(renderer.stats.groundRebuilds).toBeGreaterThan(0);
  renderer.draw(town, dozer, particles, []);
  expect(renderer.stats.groundRebuilds).toBe(0);
  town.groundCondition = 'snow';
  renderer.draw(town, dozer, particles, []);
  expect(renderer.stats.groundRebuilds).toBeGreaterThan(0);
  renderer.invalidate();
  renderer.root.destroy({ children: true });
});

it('does not repaint a parked dozer or a settled chip, and reuses airborne effect Graphics', () => {
  const lot = instantiateIsolateDefinition(archetypeById('farmhouse-rear-wing'));
  const renderer = new WorldRenderer(), particles = new ParticlePool();
  renderer.debug.effects = true;
  frameIsolateLot(renderer, lot.camera, 1280, 960);
  renderer.layout(1280, 960, 0, 0);
  const front = lot.town.buildings[0]!;
  const x = front.x + front.w * front.cellSize / 2, y = front.y + front.d * front.cellSize + 3;
  Object.assign(lot.dozer, { x, y });
  const chip = particles.items[0]!, dust = particles.items[1]!;
  Object.assign(chip, { alive: true, settled: true, kind: 'concrete', x: x + 1, y: y + 1, z: 0, life: 5, maxLife: 5, size: .5, rot: 0 });
  Object.assign(dust, { alive: true, settled: false, kind: 'dust', x: x - 1, y: y + 1, z: 1, life: 1, maxLife: 1, size: .5, rot: 0 });
  renderer.draw(lot.town, lot.dozer, particles, [], 1 / 60);
  const entries = cacheEntries(renderer);
  const parked = vi.spyOn(entries.get('dozer')!.graphic, 'clear');
  const settled = vi.spyOn(entries.get('particle:0')!.graphic, 'clear');
  const airborne = entries.get('fx:0')!.graphic;
  dust.z = .8;
  renderer.draw(lot.town, lot.dozer, particles, [], 1 / 60);
  expect(parked).not.toHaveBeenCalled();
  expect(settled).not.toHaveBeenCalled();
  expect(entries.get('fx:0')!.graphic).toBe(airborne);
  lot.dozer.x += .5;
  renderer.draw(lot.town, lot.dozer, particles, [], 1 / 60);
  expect(parked).toHaveBeenCalledTimes(1);
  renderer.invalidate();
  renderer.root.destroy({ children: true });
});

it('keeps a still wreck on the static cache and slides clear core floors without repainting', () => {
  const lot = instantiateIsolateDefinition(archetypeById('office-slab-eight'));
  const renderer = new WorldRenderer(), particles = new ParticlePool();
  renderer.debug.effects = false;
  renderer.debug.debris = false;
  frameIsolateLot(renderer, lot.camera, 1280, 960);
  renderer.layout(1280, 960, 0, 0);
  const b = lot.town.buildings.find((building) => building.coreCollapse)!;
  lot.dozer.x = b.x - 40; lot.dozer.y = b.y - 40;
  const draw = () => renderer.draw(lot.town, lot.dozer, particles, [], 1 / 60, false);
  // A tower in its warning phase is damaged but holds still: no per-frame live rebuild.
  b.cells.find((cell) => cell.floor === 0)!.state = 'gone';
  b.coreCollapse!.phase = 'warning';
  b.visualRevision++;
  draw();
  expect(staticBuildingKey(renderer, b)).toMatch(new RegExp(`^${b.visualRevision}:`));
  draw();
  expect(renderer.stats.rebuilt).toBe(0);
  // A falling cell moves without a revision bump, so the building goes live.
  b.cells.find((cell) => cell.state === 'intact')!.state = 'falling';
  b.visualRevision++;
  draw();
  expect(staticBuildingKey(renderer, b)).not.toMatch(new RegExp(`^${b.visualRevision}:`));
  // Floors above the pile keep their standing geometry and only shift down the screen.
  b.coreCollapse!.phase = 'falling';
  b.coreCollapse!.drop = .5;
  b.visualRevision++;
  draw();
  const entries = cacheEntries(renderer);
  const shell = entries.get([...entries.keys()].find((key) => key.startsWith(`core:${b.id}:3:`))!)!.graphic;
  const repaint = vi.spyOn(shell, 'clear');
  b.coreCollapse!.drop = 1.5;
  b.visualRevision++;
  draw();
  expect(repaint).not.toHaveBeenCalled();
  expect(shell.y).toBeCloseTo(1.5 * ISO_Z);
  renderer.invalidate();
  renderer.root.destroy({ children: true });
});

it('reuses a near building build while the dozer is parked and its fades have landed', () => {
  const lot = instantiateIsolateDefinition(archetypeById('office-slab-eight'));
  const renderer = new WorldRenderer(), particles = new ParticlePool();
  renderer.debug.effects = false;
  frameIsolateLot(renderer, lot.camera, 1280, 960);
  renderer.layout(1280, 960, 0, 0);
  const b = lot.town.buildings.find((building) => building.coreCollapse)!;
  Object.assign(lot.dozer, { x: b.x + b.w * b.cellSize / 2, y: b.y - 1.5, heading: Math.PI / 2 });
  const internals = renderer as unknown as {
    nearBuildingCmds: WeakMap<Building, { cmds: unknown[]; fades: string[] }>;
    fades: { values: Map<string, number> };
  };
  const draw = () => renderer.draw(lot.town, lot.dozer, particles, [], 1 / 60);
  for (let i = 0; i < 90; i++) draw();
  const parked = internals.nearBuildingCmds.get(b)!;
  expect(parked.fades.length).toBeGreaterThan(0);
  const hidden = renderer.dozerHidden, commands = renderer.stats.commands;
  for (let i = 0; i < 5; i++) draw();
  expect(internals.nearBuildingCmds.get(b)).toBe(parked);
  expect(renderer.stats.rebuilt).toBe(0);
  expect(renderer.stats.commands).toBe(commands);
  expect(renderer.dozerHidden).toBe(hidden);
  // Reuse keeps the sampled fades alive instead of letting the frame end drop them.
  for (const key of parked.fades) expect(internals.fades.values.has(key)).toBe(true);
  lot.dozer.x += .5;
  draw();
  expect(internals.nearBuildingCmds.get(b)).not.toBe(parked);
  renderer.invalidate();
  renderer.root.destroy({ children: true });
});

/** Compare geometry in paint order, including alpha applied to individual fills. */
function paintSignature(graphic: Graphics): string {
  return JSON.stringify(graphic.context.instructions.map(instruction => {
    if (instruction.action === "texture") {
      const { style, alpha, transform, dx, dy, dw, dh } = instruction.data;
      return [instruction.action, style, alpha, transform.a, transform.b, transform.c, transform.d, transform.tx, transform.ty, dx, dy, dw, dh];
    }
    const { style, path, hole } = instruction.data;
    return [instruction.action, style.color, style.alpha, "width" in style && style.width, path.instructions, hole?.instructions];
  }));
}

it('keeps unchanged near geometry while moving and repaints every altered cutaway piece', () => {
  const { town, dozer, camera } = instantiateIsolateDefinition(archetypeById('office-slab-eight'));
  const renderer = new WorldRenderer(), particles = new ParticlePool();
  const cache = (renderer as unknown as { drawing: DrawCache }).drawing;
  const submitted = vi.spyOn(cache, 'draw');
  const b = town.buildings[0]!;
  frameIsolateLot(renderer, camera, 1280, 960);
  Object.assign(dozer, { x: b.x + b.w * b.cellSize / 2, y: b.y + b.d * b.cellSize + 4, heading: -Math.PI / 2 });
  const draw = () => {
    submitted.mockClear();
    renderer.layout(1280, 960, 0, 0);
    renderer.draw(town, dozer, particles, [], 1 / 60, false);
  };
  draw();
  const initial = cache.rebuilt;
  expect(initial).toBeGreaterThan(1);
  dozer.x += .1;
  draw();
  expect(cache.rebuilt).toBe(0);
  const fresh = new Graphics();
  let changed = 0;
  for (let step = 0; step < 8; step++) {
    dozer.y -= 1;
    dozer.heading += .1;
    if (step === 4) renderer.camX += 250;
    if (step === 5) renderer.debug.reveal = true;
    if (step === 6) {
      b.cells.find(cell => cell.exterior.south)!.state = 'gone';
      b.visualRevision++;
    }
    draw();
    if (step < 4) changed += cache.rebuilt;
    const commands = submitted.mock.calls[0]![0];
    expect(commands.length).toBeGreaterThan(0);
    expect(cache.root.children).toHaveLength(commands.length);
    for (let i = 0; i < commands.length; i++) {
      const cmd = commands[i]!;
      cmd.run(fresh.clear());
      expect(paintSignature(cache.root.children[i] as Graphics) === paintSignature(fresh), `step ${step} ${cmd.key}`).toBe(true);
    }
  }
  expect(changed).toBeGreaterThan(0);
  submitted.mockRestore();
  fresh.destroy({ context: true });
  renderer.invalidate();
  renderer.root.destroy({ children: true });
});

it('forgets split runs and debris poses on invalidate, so a reloaded scene paints as it did fresh', () => {
  const renderer = new WorldRenderer();
  const internals = renderer as unknown as { chunkSplits: { lastSplit: Map<string, number> }; debrisPoses: Map<number, string> };
  internals.chunkSplits.lastSplit.set('chunk:b1:a:b:3', 1);
  internals.debrisPoses.set(7, '0:0:0:0');
  renderer.invalidate();
  expect(internals.chunkSplits.lastSplit.size).toBe(0);
  expect(internals.debrisPoses.size).toBe(0);
  renderer.root.destroy({ children: true });
});

it('draws a haboob as a distance veil under the desert sun, and repaints the world when the sun changes', () => {
  const renderer = new WorldRenderer(), particles = new ParticlePool();
  const veil = () => (renderer as unknown as { hazeVeil: Graphics }).hazeVeil;
  const fills = () => veil().context.instructions.filter((instruction) => instruction.action === 'fill')
    .map((instruction) => (instruction.data as { style: { color: number; alpha: number } }).style);
  // Pixi records a cut as a hole on the fill it pierces.
  const cuts = () => veil().context.instructions.filter((instruction) => instruction.action === 'fill' && !!(instruction.data as { hole?: unknown }).hole).length;
  const sonoran = CLIMATES['sonoran-desert'];
  const make = (weather: 'clear' | 'dust' | 'fog', climate = sonoran) => {
    const town = createTown();
    Object.assign(town, { climate, ...townSeasonState('summer', climate), weather: weatherPresetFor('summer', weather, climate) });
    return town;
  };
  renderer.layout(640, 360, 0, 0);
  const clear = make('clear'), dozer = createDozer(clear.spawnX, clear.spawnY, 0);
  renderer.draw(clear, dozer, particles, []);
  expect(fills()).toEqual([]);
  // Warm desert light tints the whole world.
  expect(renderer.root.tint).toBe(sunlightFor(sonoran, clear.weather, 'summer').tint);
  expect(renderer.root.tint).not.toBe(sunlightFor(CLIMATES.temperate, weatherPresetFor('summer', 'clear'), 'summer').tint);

  const haboob = make('dust');
  renderer.draw(haboob, dozer, particles, []);
  // A new sun (dust-diffused) repaints the cached ground.
  expect(renderer.stats.groundRebuilds).toBeGreaterThan(0);
  const rings = fills();
  expect(rings.length).toBeGreaterThan(3);
  expect(rings.every((style) => style.color === haboob.weather.hazeTint)).toBe(true);
  // Rings past the uniform veil each cut a clear ellipse around the dozer.
  expect(cuts()).toBe(rings.length - 1);
  // The veil rides the dozer's screen position.
  const at = worldToScreen(dozer.x, dozer.y);
  expect(veil().position.x).toBeCloseTo(at.x * renderer.zoom + renderer.root.x);
  renderer.draw(haboob, dozer, particles, []);
  expect(renderer.stats.groundRebuilds).toBe(0);

  const fog = make('fog', CLIMATES.temperate);
  renderer.draw(fog, dozer, particles, []);
  expect(fills()).toHaveLength(1);
  expect(cuts()).toBe(0);
  fog.weatherDetail = 'off';
  renderer.draw(fog, dozer, particles, []);
  expect(fills()).toEqual([]);
  setSunlight(NEUTRAL_SUN);
  renderer.root.destroy({ children: true });
});

it('keeps Home Yard pad paint under shadows and placement overlays above them', () => {
  const town = createTown({ seed: 7, populate: t => populateHomeYard(t, {
    yardTier: 0, countiesCleared: 0, lifetimeEarned: 0,
  }) });
  const { apron, pads } = town.home!;
  const renderer = new WorldRenderer();
  const dozer = createDozer(apron.x + apron.w / 2, apron.y + apron.d / 2, 0);
  renderer.layout(1600, 900, 0, 0);
  renderer.draw(town, dozer, new ParticlePool(), []);
  const paint = renderer['padSurfaces'];
  const shade = renderer['shadows'].root;
  const overlay = renderer['groundOverlays'];
  expect(paint.context.instructions).toHaveLength(2 * pads.length);
  expect(renderer.root.getChildIndex(paint)).toBeLessThan(renderer.root.getChildIndex(shade));
  expect(renderer.root.getChildIndex(shade)).toBeLessThan(renderer.root.getChildIndex(overlay));
  town.home = undefined;
  renderer.draw(town, dozer, new ParticlePool(), []);
  expect(paint.context.instructions).toHaveLength(0);
  renderer.invalidate();
  renderer.root.destroy({ children: true });
});

it('draws the full machine over a flat-map tower and restores the street facade after driving clear', () => {
  const lot = instantiateIsolateDefinition(archetypeById('office-slab-eight'));
  const renderer = new WorldRenderer(), particles = new ParticlePool();
  renderer.debug.effects = false;
  frameIsolateLot(renderer, lot.camera, 1280, 960);
  renderer.layout(1280, 960, 0, 0);
  const b = lot.town.buildings.find(building => building.coreCollapse)!;
  const d = lot.dozer;
  Object.assign(d, { x: b.x - 1, y: b.y - 1, heading: Math.PI / 4, bladeWidthMul: 1.45 });
  const settle = () => {
    for (let i = 0; i < 12; i++) renderer.draw(lot.town, d, particles, [], .1);
  };
  settle();
  const machine = cacheEntries(renderer).get('dozer')!.graphic;
  expect(machine.context.instructions.length).toBeGreaterThan(10);
  expect(machine.alpha).toBe(1);
  const walls = () => [...cacheEntries(renderer)].filter(([k]) =>
    k.startsWith('chunk:b' + b.id + ':') || k.startsWith('building:' + b.id + ':'));
  expect(walls().some(([, entry]) => entry.graphic.alpha < .1)).toBe(true);
  expect(walls().every(([, entry]) => machine.parent!.getChildIndex(machine) >
    machine.parent!.getChildIndex(entry.graphic))).toBe(true);
  d.x = b.x + b.w * b.cellSize + 6;
  d.y = b.y + b.d * b.cellSize + 6;
  settle();
  expect(walls().some(([, entry]) => entry.graphic.alpha === 1)).toBe(true);
  renderer.invalidate();
  renderer.root.destroy({ children: true });
});

it("keeps rooftop activity bounds and opacity on raised street pieces", () => {
  const renderer = new WorldRenderer();
  const activity = { b: createTown().buildings[0]!, z: 8 };
  const cull = { x: 1, y: 2, w: 3, d: 4, z0: 8, z1: 9 };
  const piece = { depth: 40, offsetY: 3, activity, cull, paintAlpha: .35, retain: true, run: () => {} };
  const raised = renderer["raisePiece"](piece, 2);
  expect(raised.activity).toBe(activity);
  expect(raised.cull).toBe(cull);
  expect(raised.paintAlpha).toBe(.35);
  expect(raised.depth).toBe(44);
  expect(raised.offsetY).toBe(3 - 2 * ISO_Z);
  expect(renderer["raisePiece"](piece, 2)).toBe(raised);
});
