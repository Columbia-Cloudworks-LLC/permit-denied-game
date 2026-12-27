import { expect, it, describe } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { SIM_DT } from '../game/constants';
import { compileMap } from '../maps/compile';
import { blank, readMap, writeMap } from '../maps/document';
import { catalogFor } from '../maps/layout';
import { stepWorld } from '../sim/worldSim';
import { applyCellDamage } from '../structure/building';
import { monumentPose } from '../structure/monument';
import { defaultAim, emptyPlan, parsePlan, sides, warnings, type Cue, type Plan } from '../wreck/plan';
import { changeBlocks, editSource, newAsset, newProp, readAsset, readSubject, source, writeAsset } from './documents';
import { primitive } from './parts';
import { defaultViewState } from './preview';
import { createSubjectLot } from './smash';
import { Replay, autoInput } from './wreckReplay';

const id = 'part-1';
const wall = { ...primitive('wall', 1, 3, 0, id, 'table', 'rtu'), w: 6, material: 'brick' as const };
const original = changeBlocks(newAsset('Building', 'glass-shop'), [wall]);
const cue = (action: Cue['action'], delay: number, extra: Partial<Cue> = {}): Cue => ({
  id: action,
  action,
  target: id,
  source: id,
  when: 'start',
  delay,
  ...extra,
});
const example = (plan: Plan) =>
  editSource(original, (s) => {
    s.destruction = plan;
  });
const emptyDrive = { aim: defaultAim, inputs: [] };
const trial = (plan: Plan) => new Replay(readSubject(example(plan)), defaultViewState(), emptyDrive);

describe('Wreck authoring', () => {
  it('keeps a custom tower standing until its installed supports fail', () => {
    const walls = Array.from({ length: 4 }, (_, floor) => ({ ...wall, floor, id: 'part-' + (floor + 1) }));
    const tower = changeBlocks(newAsset('Building', 'test-tower'), walls);
    const draft = editSource(tower, (s) => {
      s.destruction = { rules: [], cues: [cue('drop', 100)] };
    });
    const replay = new Replay(readSubject(draft), defaultViewState(), { aim: defaultAim, parked: true });
    const core = replay.lot.bay.building!.coreCollapse!;
    replay.until(99);
    expect(core.phase).toBe('standing');
    expect(core.capacity).toBe(1);
    expect(core.definition.supports).toHaveLength(wall.w);
    replay.until(102);
    expect(core.phase).toBe('warning');
    replay.until(180);
    expect(core.phase).toBe('falling');
  });
  it('advances a released roof and upper slab while the rest of a custom tower stays up', () => {
    const walls = Array.from({ length: 4 }, (_, floor) => ({ ...wall, floor, id: 'part-' + (floor + 1) }));
    const roof = primitive('roof', 1, 3, 3, 'part-5', 'table', 'rtu');
    const slab = primitive('slab', 1, 3, 3, 'part-6', 'table', 'rtu');
    const tower = changeBlocks(newAsset('Building', 'panel-tower'), [...walls, roof, slab]);
    const draft = editSource(tower, (s) => {
      s.destruction = {
        rules: [],
        cues: [cue('drop', 4, { target: roof.id }), cue('drop', 8, { id: 'slab', target: slab.id })],
      };
    });
    const replay = new Replay(readSubject(draft), defaultViewState(), { aim: defaultAim, parked: true });
    const b = replay.lot.bay.building!;
    const panel = b.roofs.find((r) => r.block?.id === roof.id)!;
    const deck = b.floorTiles.find((t) => t.block?.id === slab.id)!;
    replay.until(8);
    expect(panel.state).toBe('falling');
    expect(deck.state).toBe('falling');
    replay.until(100);
    expect(b.coreCollapse?.phase).toBe('standing');
    expect(panel.state).toBe('gone');
    expect(deck.state).toBe('gone');
  });
  it('preserves unknown fields and keeps the original package unchanged', () => {
    const plan = {
      rules: [{ target: id, seam: 'weak' as const, extra: 'fork' }],
      cues: [cue('dust', 4)],
      preview: defaultAim,
    };
    const saved = example(plan);
    expect(source(readAsset(writeAsset(saved))).destruction).toEqual(plan);
    expect(readSubject(saved).wreck).toEqual(plan);
    expect(source(original).destruction).toBeUndefined();
    const base = createSubjectLot(readSubject(original)).bay.building!;
    const copy = createSubjectLot(readSubject(saved)).bay.building!;
    expect(copy.cells[0].hp).toBeLessThan(base.cells[0].hp);
    expect(copy.cells[0].material).toBe('brick');
  });
  it('rejects malformed or unbounded input and reports missing targets and dependency cycles', () => {
    for (const invalid of [
      { cues: [cue('drop', -1)] },
      { rules: [{ target: id, scatter: Infinity }] },
      { cues: [cue('spill', 0, { offset: [1, 2, 900] })] },
      { preview: { ...defaultAim, offset: 4 } },
      { cues: [cue('dust', 1), cue('dust', 2)] },
      { cues: [{ ...cue('dust', 1), action: 'script' }] },
    ])
      expect(() => parsePlan({ ...emptyPlan(), ...invalid })).toThrow();
    const cyclic = {
      rules: [{ target: 'lost' }],
      cues: [cue('smoke', 0, { when: 'after', after: 'dust' }), cue('dust', 0, { when: 'after', after: 'smoke' })],
    };
    expect(warnings(cyclic, new Set([id])).join(' ')).toMatch(/Missing part.*Loop/);
    const r = trial(cyclic);
    r.until(10);
    expect(r.run.fired.size).toBe(0);
  });
  it('runs an out-of-order chain once, at exact frames, even across multiple cells', () => {
    const p = {
      rules: [
        { target: id, debris: 'glass' as const, finish: 'scorch' as const, tint: '#46acee', size: 0.6, scatter: 0 },
      ],
      cues: [
        cue('sparks', 0, { when: 'after', after: 'dust' }),
        cue('dust', 3, { when: 'break' }),
        cue('drop', 8, { direction: 'east' }),
      ],
    };
    const r = trial(p);
    r.until(7);
    expect(r.run.fired.size).toBe(0);
    r.step();
    expect(r.run.fired.get('drop')).toBe(8);
    expect(r.lot.bay.building!.cells.every((c) => c.state === 'falling' && c.fallDx === 1)).toBe(true);
    r.until(11);
    expect([...r.run.fired]).toEqual([
      ['drop', 8],
      ['dust', 11],
      ['sparks', 11],
    ]);
    expect(r.lot.town.marks.some((m) => m.kind === 'scorch')).toBe(true);
    r.until(90);
    expect(r.lot.town.rubble.some((b) => b.material === 'glass' && b.tint === 0x46acee)).toBe(true);
    expect(r.run.moments.filter((m) => m.kind === 'cue')).toHaveLength(3);
  });
  it('uses repeatable inputs for comparison and seeking without changing source geometry', () => {
    const subject = readSubject(
      example({ rules: [{ target: id, seam: 'weak' }], cues: [cue('sparks', 2, { when: 'impact' })] }),
    );
    const run = (manual: boolean, baseline = false) => {
      const r = new Replay(subject, defaultViewState(), {
        aim: defaultAim,
        baseline,
        inputs: manual ? Array.from({ length: 160 }, (_, i) => autoInput(defaultAim, i)) : undefined,
      });
      r.until(160);
      return {
        moments: r.run.moments,
        hp: r.lot.bay.building!.cells.map((c) => c.hp),
        x: r.lot.dozer.x,
        y: r.lot.dozer.y,
        bodies: r.lot.town.rubble.map((b) => [b.id, b.x, b.y, b.material]),
        particles: r.fx.items.filter((p) => p.alive).map((p) => [p.kind, p.x, p.y, p.z]),
      };
    };
    const a = run(false);
    const hit = a.moments.find((m) => m.kind === 'hit')!;
    expect(a.moments.find((m) => m.cue === 'sparks')?.frame).toBe(hit.frame + 2);
    expect(run(true)).toEqual(a);
    expect(run(false, true).moments.some((m) => m.cue)).toBe(false);
    expect(createSubjectLot(subject).bay.building!.cells.every((c) => c.state === 'intact')).toBe(true);
    expect(
      new Set(
        sides.map((side) => new Replay(subject, defaultViewState(), { aim: { ...defaultAim, side } }).start.heading),
      ).size,
    ).toBe(8);
  });
  it('carries local seam addresses into rotated maps and ignores the preview hit in gameplay', () => {
    const target = id + '/cell-0-1-3';
    const plan: Plan = {
      rules: [{ target, seam: 'hinge', direction: 'east' }],
      cues: [cue('drop', 2, { target })],
      preview: { ...defaultAim, speed: 'boost' },
    };
    const map = blank(32),
      key = 'building:' + original.id;
    map.assets = { [key]: example(plan) };
    const def = catalogFor(map.assets).get(key)!;
    map.objects.shop = { assetId: key, x: 14, y: 10, w: def.d, d: def.w, turn: 1 };
    const { town, dozer } = compileMap(readMap(writeMap(map)));
    const x = dozer.x,
      y = dozer.y;
    const fx = new ParticlePool();
    for (let i = 0; i < 2; i++) stepWorld(town, dozer, fx, SIM_DT);
    const c = town.buildings[0].cells.filter((c) => c.state === 'falling');
    expect(c).toHaveLength(1);
    expect(c[0].fallDy).toBe(1);
    expect([dozer.x, dozer.y]).toEqual([x, y]);
  });
  it('supports a directed landmark lean followed by a timed fall', () => {
    const d = editSource(newAsset('Landmark', 'test-landmark'), (s) => {
      s.destruction = {
        rules: [],
        cues: [
          cue('lean', 1, { target: '@monument', direction: 'west' }),
          cue('drop', 35, { target: '@monument', direction: 'west' }),
        ],
      };
    });
    const r = new Replay(readSubject(d), defaultViewState(), emptyDrive);
    r.until(26);
    const b = r.lot.bay.building!;
    expect(monumentPose(b).theta).toBeGreaterThan(0);
    expect(monumentPose(b).dx).toBe(-1);
    r.until(36);
    expect(b.monument!.phase).toBe('falling');
  });
  it('routes prop cues to the stock destruction, water and fuel systems', () => {
    const d = editSource(newProp('crate-stack', 'wreck-prop'), (s) => {
      s.destruction = {
        rules: [],
        cues: [
          cue('break', 2, { target: '@asset' }),
          cue('spill', 3, { target: '@asset' }),
          cue('blast', 4, { target: '@asset' }),
        ],
      };
    });
    const r = new Replay(readSubject(d), defaultViewState(), emptyDrive);
    r.until(4);
    expect(r.lot.bay.prop!.broken).toBe(true);
    expect(r.lot.town.hazards?.fuses.length).toBe(1);
    expect(r.lot.town.water).toBeDefined();
    r.until(45);
    expect(r.run.fired.size).toBe(3);
  });
  it('parks for timed choreography and can trace live effect particles to a cue', () => {
    const plan: Plan = {
      rules: [],
      cues: [cue('dust', 12, { scale: 2, tint: '#72bade', linger: 2 }), cue('drop', 0, { when: 'impact' })],
    };
    const r = new Replay(readSubject(example(plan)), defaultViewState(), { aim: defaultAim, parked: true });
    r.until(12);
    const plume = r.fx.items.find((p) => p.alive && p.wreckSource?.cue === 'dust');
    expect(plume?.wreckSource?.target).toBe(id);
    expect(plume?.tint).toBe(0x72bade);
    r.until(190);
    expect(r.lot.dozer.x).toBeCloseTo(r.start.x);
    expect(r.lot.dozer.y).toBeCloseTo(r.start.y);
    expect([...r.run.fired]).toEqual([['dust', 12]]);
  });
  it('keeps per-cell, part and floor overrides independent across layers', () => {
    const cell = id + '/cell-0-1-3';
    const r = trial({
      rules: [
        { target: '@floor-0', debris: 'brick' },
        { target: id, seam: 'weak' },
        { target: cell, finish: 'pile' },
      ],
      cues: [],
    });
    expect(r.run.parts.get(cell)?.[0].rule).toMatchObject({ seam: 'weak', debris: 'brick', finish: 'pile' });
    expect(r.run.parts.get(id)?.[1].rule?.finish).toBeUndefined();
  });
  it('applies vehicle cues to one named joint, and a real hit only fires a rule once', () => {
    const subject = readSubject(newAsset('Vehicle', 'wreck-van'));
    if (subject.kind !== 'vehicle') throw Error();
    const part = subject.definition.parts.findIndex((p) => !!p.parent && p.role !== 'engine');
    const target = 'part:' + subject.definition.parts[part].id;
    subject.wreck = { rules: [{ target, seam: 'weak' }], cues: [cue('drop', 2, { target })] };
    const v = new Replay(subject, defaultViewState(), emptyDrive);
    v.until(3);
    expect(v.lot.bay.vehicle!.parts[part].damage).toBeGreaterThan(0);
    const r = trial({ rules: [], cues: [cue('smoke', 0, { when: 'hit' })] });
    const b = r.lot.bay.building!;
    for (let i = 0; i < 8; i++) {
      applyCellDamage(b, b.cells[0], 1, 1, 0, r.fx, []);
      r.step();
    }
    expect(r.run.moments.filter((m) => m.cue === 'smoke').map((m) => m.frame)).toEqual([1]);
  });
});
