import { Graphics } from 'pixi.js';
import { expect, it } from 'vitest';
import { acts, type Act } from '../game/divineRun';
import { speakers } from '../game/retribution';
import { Retribution } from '../sim/retribution';
import { createDozer } from '../vehicle/dozer';
import type { Town } from '../world/town';
import type { Building } from '../structure/types';
import { depthKey } from '../world/iso';
import { Model } from './divineModel';
import { submitDivine, type DivineCommand } from './divineDraw';
import { daylight, setSunlight } from './lighting';

function street(kind: Act, buildings: Building[] = []) {
  const d = createDozer(0, 0, buildings.length ? -Math.PI / 2 : 0);
  const town = {
    seed: 1,
    buildings,
    props: [],
    weatherDetail: 'on',
    network: {},
    minX: -60,
    minY: -60,
    maxX: 60,
    maxY: 60,
  } as unknown as Town;
  const state = new Retribution(undefined, town, 'Austin, TX', false, []);
  const speaker = speakers.find((s) => acts[s].some((a) => a === kind)) ?? 'Allah';
  state.begin(
    {
      act: kind,
      point: { speaker, wait: 1, left: 5, count: 1, joke: 0, origin: 'Austin, TX' },
      extras: { Jesus: 0, Yahweh: 0, Allah: 0 },
    },
    d,
  );
  const encounter = state.active!;
  const advance = (frames: number) => {
    for (let i = 0; i < frames; i++) state.step(d, { throttle: 0, steer: 0, blade: false }, 1 / 60, false, false);
  };
  const draw = (visible = true, overview = false) => {
    const commands: DivineCommand[] = [];
    const g = new Graphics();
    submitDivine(
      state,
      d,
      { batch: (_key, _version, run) => run(g) },
      (cmd) => commands.push(cmd),
      () => visible,
      overview,
      true,
    );
    const shadows = g.context.instructions.length;
    for (const command of commands) command.run(g);
    const paint = g.context.instructions.length - shadows;
    g.destroy();
    return { shadows, paint, commands };
  };
  return { d, encounter, advance, draw, state };
}

it('keeps all 16 forecast models visible above occluding buildings without advancing the encounter', () => {
  const kinds: Act[] = [...Object.values(acts).flat(), 'intervention'];
  for (const kind of kinds) {
    const { state, encounter, draw } = street(kind);
    state.active = undefined;
    Object.defineProperties(state.run, {
      warning: { get: () => kind },
      preview: { get: () => encounter.strike },
    });
    const before = JSON.stringify(state.run.snapshot());
    const { commands, paint } = draw();
    expect(commands.some(c => c.depth > 1e6), kind).toBe(true);
    expect(commands.some(c => c.depth < 1e6), kind).toBe(true);
    expect(paint, kind).toBeGreaterThan(3);
    expect(state.active).toBeUndefined();
    expect(JSON.stringify(state.run.snapshot())).toBe(before);
  }
});

it('submits all 16 encounters through the world painter without advancing play', () => {
  const kinds: Act[] = [...Object.values(acts).flat(), 'intervention'];
  expect(kinds).toHaveLength(16);
  for (const kind of kinds) {
    const { encounter, advance, draw } = street(kind);
    advance(70);
    const before = JSON.stringify(encounter);
    const { commands, paint, shadows } = draw();
    expect(paint, kind).toBeGreaterThan(5);
    expect(new Set(commands.map((c) => c.key)).size, kind).toBe(commands.length);
    expect(
      commands.every((c) => Number.isFinite(c.depth) && c.mobile),
      kind,
    ).toBe(true);
    if (!['rapture', 'crescent'].includes(kind)) expect(shadows, kind).toBeGreaterThan(0);
    expect(draw(false), kind).toEqual({ commands: [], paint: 0, shadows: 0 });
    expect(draw(true, true).paint, kind).toBeGreaterThan(0);
    expect(JSON.stringify(encounter), kind).toBe(before);
  }
});

it('lights the same solid differently as the sun moves and casts its shadow from its height', () => {
  const sun = daylight();
  try {
    const box = (z: number) => {
      const model = new Model({ x: 2, y: 4, z, heading: 0.22, roll: 0.15, pitch: -0.1 });
      model.box([0, 0, 1], [1, 2, 1], 0x9a754e);
      const points: number[][] = [];
      model.shadow({ shadowFaces: { polygon: (path: number[]) => points.push(path) } } as unknown as Graphics);
      expect(points[0].every(Number.isFinite)).toBe(true);
      return { path: points[0], colors: model.faces.map((f) => f.color) };
    };
    const low = box(0),
      high = box(3);
    expect(low.path).not.toEqual(high.path);
    expect(new Set(low.colors).size).toBeGreaterThan(1);
    setSunlight({ ...sun, x: -sun.x, y: -sun.y, dx: -sun.dx, dy: -sun.dy });
    const evening = box(3);
    expect(evening.path).not.toEqual(high.path);
    expect(evening.colors).not.toEqual(high.colors);
  } finally {
    setSunlight(sun);
  }
});

it('places the frog within street depth, reuses resting poses and draws a shadow per live offspring', () => {
  const { d, encounter, advance, draw } = street('frog');
  advance(72);
  const first = draw().commands.at(-1)!;
  expect(first.depth).toBeCloseTo(depthKey(encounter.spot.x, encounter.spot.y));
  expect(first.version).toBeDefined();
  advance(1);
  expect(draw().commands.at(-1)!.version).toBe(first.version);
  advance(2);
  expect(draw().commands.at(-1)!.version).not.toBe(first.version);
  Object.assign(d, encounter.spot);
  advance(12);
  expect(draw().shadows).toBe(12);
});

it('keeps the handoff to the beam anchored when the dozer backs away', () => {
  const { d, encounter, advance, draw } = street('intervention');
  advance(160);
  Object.assign(d, encounter.spot);
  advance(1);
  const handoff = { ...encounter.guided };
  expect(handoff.at).toBeCloseTo(161 / 60);
  d.x -= 7;
  advance(222);
  expect(encounter.guided).toEqual(handoff);
  expect(encounter.stage).toBe(3);
  expect(draw().shadows).toBe(2);
});

it('keeps the guardian in front of the storefront and the moving sill behind its walls', () => {
  const storefront = {
    x: -4,
    y: -10,
    w: 8,
    d: 5,
    cellSize: 1,
    elev: 0,
    floors: 1,
    cells: [{ state: 'intact' }],
  } as unknown as Building;
  const far = depthKey(storefront.x, storefront.y);
  const near = depthKey(4, -5);
  for (const kind of ['angel', 'cheek'] as const) {
    const { encounter, draw } = street(kind, [storefront]);
    expect(encounter.target).toBe(storefront);
    expect(draw().commands.at(-1)!.depth).toBeGreaterThan(near);
  }
  const { advance, draw, encounter } = street('rapture', [storefront]);
  advance(157);
  expect(encounter.lift).toBeCloseTo(3.4);
  const { commands, shadows } = draw();
  expect(shadows).toBe(1);
  const sill = commands.find((c) => c.version?.startsWith('foundation:'));
  expect(sill?.depth).toBeLessThan(far);
  expect(storefront.elev).toBe(0);
});

it('loses the rug on a miss and leaves a grounded frog casting one shadow', () => {
  const { advance, draw, encounter } = street('intervention');
  advance(380);
  expect(encounter.stage).toBe(4);
  expect(draw().shadows).toBe(2);
  advance(38);
  const landing = draw();
  expect(landing.shadows).toBe(1);
  expect(landing.commands.at(-1)!.depth).toBeCloseTo(depthKey(encounter.spot.x, encounter.spot.y, 0.075) + 12);
});
