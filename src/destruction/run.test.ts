import type { Graphics } from 'pixi.js';
import { expect, it } from 'vitest';
import { applyDamageStage } from '../designer/damage';
import { frameIsolateLot } from '../debug/isolateLot';
import { WorldRenderer } from '../render/WorldRenderer';
import { fallingShell } from '../structure/coreCollapse';
import { getBuildingSurfaces } from '../render/buildingSurfaces';
import { wallPaintDepths } from '../render/wallPaint';
import { cellPresent, type Building } from '../structure/types';
import { ARCHETYPES } from '../world/archetypes';
import { LANDMARK_ARCHETYPES } from '../world/landmarkPack';
import { bulkSites } from '../world/bulkSites';
import { Run, type Step } from './run';
import { approach, health, initialTarget, section, wallRun } from './targets';
import { assets, cases, checkShell } from './verify';

const load = (id: string) => new Run(assets.find(a => a.id === id)!);
const hit = (indices: number[], force: number | 'skin' = 25, frames = 1): Step =>
  ({ kind: 'hit', force, side: 'south', frames, indices });

it('covers eager, generated, lazy and site assets with stable unique IDs', () => {
  const ids = assets.map(a => a.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const a of [...ARCHETYPES, ...LANDMARK_ARCHETYPES, ...bulkSites]) expect(ids).toContain('building:' + a.id);
  expect(ids).toEqual(expect.arrayContaining(['site:farmstead', 'building:church-cathedral', 'vehicle:pickup']));
  const run = load('site:farmstead');
  expect(run.lot.town.buildings.length).toBeGreaterThan(1);
  const plan = cases(run.all);
  for (const b of run.lot.town.buildings) {
    const pieces = run.all.filter(t => t.kind === 'cell' && t.b === b);
    expect(pieces).toHaveLength(b.cells.filter(c => c.floor === 0 && cellPresent(c)).length);
    for (const piece of pieces) expect(plan.some(g => g.length === 1 && g[0] === piece.index)).toBe(true);
  }
  for (const indices of plan) {
    const hosts = indices.map(i => run.all[i]).map(t => t.kind === 'cell' && t.b.id);
    expect(new Set(hosts).size).toBe(1);
  }
});

it('targets both sides of a corner and never bridges an empty bay', () => {
  const { all } = load('building:bakery');
  const corner = all.find(t => t.kind === 'cell' && t.c.exterior.east && t.c.exterior.south)!;
  expect(wallRun(all, corner, 'south')).toHaveLength(5);
  expect(wallRun(all, corner, 'east')).toHaveLength(6);
  expect(section(all, corner, 'south', 'section')).toHaveLength(2);
  const garage = load('building:parking-garage');
  const post = garage.all[initialTarget(garage.all)];
  expect(wallRun(garage.all, post, approach(post))).toEqual([post.index]);
});

it('enumerates every contiguous cut, including cuts that end at the far corner', () => {
  const { all } = load('building:bakery');
  const corner = all.find(t => t.kind === 'cell' && t.c.exterior.east && t.c.exterior.south)!;
  const groups = cases(all, true).map(g => g.join(','));
  expect(new Set(groups).size).toBe(groups.length);
  for (const side of ['south', 'east'] as const) {
    const wall = wallRun(all, corner, side);
    for (let start = 0; start < wall.length; start++) for (let end = start + 1; end <= wall.length; end++) {
      expect(groups).toContain(wall.slice(start, end).join(','));
    }
  }
});

it('retains breached bays, surviving faces and the clock tower through a core drop', () => {
  const run = load('building:brewery-brickworks');
  const b = run.lot.town.buildings[0];
  const front = run.all.find(t => t.kind === 'cell' && t.c.exterior.south)!;
  run.append(hit([front.index], 100, 2));
  const before = getBuildingSurfaces(b).walls.filter(w => w.floor > 0);
  expect(before.length).toBeGreaterThan(0);
  run.append(hit(run.all.filter(t => t.kind === 'cell').map(t => t.index), 100, 85));
  const shell = fallingShell(b);
  expect(b.coreCollapse?.phase).toBe('falling');
  expect(shell).not.toBe(b);
  expect(b.cells.every(c => c.state === 'gone')).toBe(true);
  expect(getBuildingSurfaces(shell).walls).toEqual(before);
  expect(shell.roofs.some(r => r.state === 'intact')).toBe(true);
  expect(shell.cells.every(c => c === shell.grid[c.floor][c.gx][c.gy])).toBe(true);
  expect(checkShell(shell)).toEqual([]);
  run.append({ kind: 'wait', frames: 360 });
  expect(b.coreCollapse?.phase).toBe('settled');
  expect(fallingShell(b)).toBe(b);
});

it('breaks props on the fourth controlled quarter-load without rounding residue', () => {
  for (const id of ['transformer', 'trash-can', 'vending', 'water-trough', 'shrub']) {
    const run = load('prop:' + id);
    for (let i = 0; i < 4; i++) run.append(hit([0], 25, 12));
    expect(health(run.all[0]).state, id).toBe('broken');
  }
});

it('can peel glazing, then crack, breach, drop, rewind and branch without altering adjacent cells', () => {
  const run = load('building:bakery');
  const piece = run.all.find(t => t.kind === 'cell' && t.c.cladding)!;
  const i = piece.index;
  run.append(hit([i], 'skin'));
  expect(health(piece)).toMatchObject({ hp: 40, skin: 0, state: 'intact' });
  run.append(hit([i, i]), hit([i]));
  expect(health(piece)).toMatchObject({ hp: 15.5, state: 'cracked' });
  expect(run.all.filter(t => health(t).state === 'cracked')).toEqual([piece]);
  run.append(hit([i], 100), { kind: 'wait', frames: 180 });
  const after = run.snapshot();
  expect(after.targets[i].state).toBe('gone');
  run.seek(4);
  expect(health(run.all[i]).state).toBe('breached');
  run.seek(62);
  expect(health(run.all[i]).state).toBe('falling');
  run.seek(run.end);
  expect(run.snapshot()).toEqual(after);
  run.seek(1);
  const j = initialTarget(run.all);
  run.append(hit([j], 50));
  expect(run.end).toBe(2);
  expect(health(run.all[i]).state).toBe('intact');
  expect(health(run.all[j]).state).toBe('cracked');
});

it('uses the full stock blade and can reproduce a blocked or off-center pass', () => {
  const run = load('building:bakery');
  const index = initialTarget(run.all);
  const pass: Step = { kind: 'pass', side: 'south', frames: 44, blade: true, offset: 0, index };
  run.append(pass);
  const after = run.snapshot();
  expect(after.targets.filter(t => t.hp < t.max || t.skin < t.skinMax).length).toBeGreaterThan(1);
  run.seek(5);
  expect(health(run.all[index]).hp).toBe(40);
  run.seek(44);
  expect(run.snapshot()).toEqual(after);
  run.seek(0);
  run.append({ ...pass, offset: 4 });
  expect(health(run.all[index]).hp).toBe(40);
});

it('keeps the unstruck bakery wall in front of the interior when the opposite glass breaks', () => {
  const run = load('building:bakery');
  const machine = new WorldRenderer();
  const { camera, town, dozer } = run.lot;
  const b = town.buildings[0];
  frameIsolateLot(machine, camera, 1280, 960);
  machine.layout(1280, 960, 0, 0);
  machine.draw(town, dozer, run.fx, [], 10, false);
  run.append(hit(section(run.all, run.all[initialTarget(run.all)], 'south', 'section'), 25, 12));
  machine.draw(town, dozer, run.fx, [], 10, false);
  const cache = (machine as unknown as { staticBuildingCmds: WeakMap<Building, { cmds: { key?: string; depth: number }[] }> }).staticBuildingCmds;
  const cmds = cache.get(b)!.cmds.filter(c => c.key?.includes(':wall:east:'));
  const faces = wallPaintDepths(b, dozer).filter(w => w.span.dir === 'east');
  expect(cmds).toHaveLength(b.d);
  expect(cmds.map(c => c.depth).sort()).toEqual(faces.map(f => f.depth).sort());
  expect(checkShell(b)).toEqual([]);
});

it('shows a real crack on the editor preview, including glazed panels', () => {
  const run = load('building:bakery');
  applyDamageStage(run.lot, 'cracked', run.fx);
  const b = run.lot.town.buildings[0];
  expect(b.cells.filter(c => c.exterior.south || c.exterior.east).every(c => c.state === 'cracked')).toBe(true);
});

it('finds inset canopy posts and supports below roofless top decks in the designer', () => {
  for (const id of ['mega-beaver-travel-plaza', 'htx-flyover', 'nyc-bqe', 'parking-garage', 'volcano-capitol', 'service-station-canopy']) {
    for (const stage of ['breach', 'multi-breach', 'roof-sag'] as const) {
      const run = load('building:' + id);
      const before = run.snapshot().standing;
      applyDamageStage(run.lot, stage, run.fx);
      expect(before - run.snapshot().standing, id + ' ' + stage).toBeGreaterThanOrEqual(stage === 'multi-breach' ? 2 : 1);
    }
  }
}, 30000);

it('replays live hits under a canopy and clears the contact on rewind', () => {
  const run = load('building:ccgt-condenser');
  const index = initialTarget(run.all);
  run.steps = [{ kind: 'pass', index, side: 'south', frames: 80, blade: true, offset: 0 }];
  run.seek(41);
  const t = run.all[index];
  expect(t.kind === 'cell' && run.fx.wallHits.recent.some(h => h.cell === t.c)).toBe(true);
  const w = new WorldRenderer();
  const { camera, town, dozer } = run.lot;
  frameIsolateLot(w, camera, 1280, 960);
  w.layout(1280, 960, 0, 0);
  const contacts = (w as unknown as { contacts: Graphics }).contacts;
  const draw = () => {
    w.draw(town, dozer, run.fx, [], 10, true);
    return contacts.context.instructions.length;
  };
  expect(draw()).toBeGreaterThan(0);
  w.noHud = true;
  expect(draw()).toBe(0);
  w.noHud = false;
  w.debug.overview = true;
  expect(draw()).toBe(0);
  w.debug.overview = false;
  expect(draw()).toBeGreaterThan(0);
  const struck = run.snapshot();
  run.seek(0);
  expect(run.fx.wallHits.recent).toHaveLength(0);
  run.seek(41);
  expect(run.snapshot()).toEqual(struck);
  expect(run.fx.wallHits.recent.length).toBeGreaterThan(0);
});
