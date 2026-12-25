import { getBuildingSurfaces } from '../render/buildingSurfaces';
import { facadeDetailPose, facadeDetailSupports, onRoof } from '../structure/facadeDetails';
import { cellPresent, type Building, type Cell } from '../structure/types';
import { Run, original, type Step } from './run';
import { approach, auditCatalog, section, sides, type Target } from './targets';

/** Check the renderer's actual cached spans, including the cells next to a cut and the floors above. */
export function checkShell(b: Building): string[] {
  const issues: string[] = [];
  const seen = new Map<Cell, number>();
  for (const w of getBuildingSurfaces(b).walls) {
    const bit = w.dir === 'south' ? 1 : 2;
    for (let x = w.gx0; x <= w.gx1; x++) for (let y = w.gy0; y <= w.gy1; y++) {
      const c = b.grid[w.floor][x][y];
      const mask = seen.get(c) ?? 0;
      if ((mask & bit) || c.state !== w.visual) issues.push(`${w.dir} ${x},${y},${w.floor} duplicate or stale finish`);
      seen.set(c, mask | bit);
    }
  }
  for (const c of b.cells) {
    const mask = cellPresent(c) && c.cladding?.hp !== 0 ? Number(c.exterior.south) + 2 * Number(c.exterior.east) : 0;
    if (mask !== (seen.get(c) ?? 0)) issues.push(`${c.gx},${c.gy},${c.floor} missing or stale face`);
    if (![c.hp, c.sag, c.fallT].every(Number.isFinite)) issues.push('Non-finite cell');
  }
  for (const d of b.facadeDetails) {
    const pose = facadeDetailPose(b, d);
    if (!pose) continue;
    if (![pose.x, pose.y, pose.z, pose.scaleZ].every(Number.isFinite)) issues.push(`${d.id} invalid pose`);
    if (!onRoof(d) && facadeDetailSupports(b, d).some(c => c.state === 'gone')) issues.push(`${d.id} lost mount`);
  }
  return issues;
}

export function cases(all: Target[], everySpan = false) {
  const groups = new Map<string, number[]>();
  for (const t of all) if (t.kind === 'cell') {
    groups.set(String(t.index), [t.index]);
    for (const side of sides) if (t.c.exterior[side]) {
      for (const scope of ['section', 'wall'] as const) {
        const indices = section(all, t, side, scope);
        groups.set(indices.join(','), indices);
        if (everySpan && scope === 'wall' && indices[0] === t.index) {
          for (let start = 0; start < indices.length; start++) {
            for (let end = start + 2; end <= indices.length; end++) {
              const span = indices.slice(start, end);
              groups.set(span.join(','), span);
            }
          }
        }
      }
    }
  }
  return Array.from(groups.values());
}

export const assets = auditCatalog();

export function verify(index: number) {
  const asset = assets[index], base = new Run(asset);
  const issues: string[] = [];
  const groups = cases(base.all);
  const cells = base.all.filter(t => t.kind === 'cell').length;
  let samples = 0;
  function inspect(run: Run, name: string) {
    samples++;
    for (const b of run.lot.town.buildings) for (const error of checkShell(b)) {
      if (issues.length < 25) issues.push(`${name} @ ${run.time} · ${b.name} · ${error}`);
    }
  }
  for (let variant = 0; variant < asset.variants; variant++) {
    const run = new Run(asset, { ...original, variant });
    inspect(run, `variant ${variant}`);
    if (!run.all.length) issues.push('No targets');
    for (const t of run.all) {
      if (t.kind === 'cell') continue;
      const test = new Run(asset, { ...original, variant });
      const hit: Step = { kind: 'hit', indices: [t.index], side: 'south', force: 25, frames: 12 };
      for (let i = 0; i < 4; i++) {
        test.append(hit);
        inspect(test, t.label);
      }
      const target = test.all[t.index];
      if (target.kind === 'prop' && !asset.prop?.immovable && target.p.hp > 0 && target.p.hp < 1e-8)
        issues.push(t.label + ' survived on fractional residue');
      test.append({ kind: 'wait', frames: 120 });
      inspect(test, t.label);
    }
  }
  // A first crack wakes sleeping structures. An unbroken bearing line must still carry its setbacks.
  const probe = base.all.find(t => t.kind === 'cell' && !t.c.cladding && t.b.floors > 1);
  if (probe && probe.kind === 'cell') {
    base.append({ kind: 'hit', indices: [probe.index], force: 50, side: approach(probe), frames: 90 });
    inspect(base, 'first crack');
    if (probe.b.cells.some(c => c.floor > 0 && !cellPresent(c))) issues.push('Upper wall lost before first breach');
  }
  for (const indices of groups) {
    const run = new Run(asset);
    const side = approach(run.all[indices[0]]);
    const label = indices.join(',');
    const hit = (force: number | 'skin'): Step => ({ kind: 'hit', indices, force, side, frames: 1 });
    const one = run.all[indices[0]];
    if (one.kind === 'cell') getBuildingSurfaces(one.b); // prime intact geometry
    if (one.kind === 'cell' && one.c.cladding && indices.length === 1) {
      run.append(hit('skin'));
      inspect(run, label);
    }
    // Exercise weak, cracked and near-failure states, the open gap, falling debris and the remaining shell.
    for (const force of [25, 25, 25, 25]) {
      run.append(hit(force));
      inspect(run, label);
    }
    for (const i of indices) {
      const t = run.all[i];
      if (t.kind === 'cell' && cellPresent(t.c)) issues.push(`${label} · still solid ${t.label} (${t.c.hp})`);
    }
    run.append({ kind: 'wait', frames: 59 });
    inspect(run, label);
    run.append({ kind: 'wait', frames: 96 });
    inspect(run, label);
  }
  return { id: asset.id, variants: asset.variants, cells, targets: base.all.length, groups: groups.length - cells, samples, issues };
}
