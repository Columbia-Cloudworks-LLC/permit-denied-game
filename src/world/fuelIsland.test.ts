import './landmarkPack';
import { describe, expect, it } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { destroyProp } from '../sim/assets';
import { createBuildingFromArchetype } from '../structure/building';
import { cellWorldBox, type WorldEvent } from '../structure/types';
import { spawnAsset } from './catalog';
import { validateTown } from './districts';
import { dressTravelPlaza, TRAVEL_PLAZA_ID } from './regionalBrands';
import { createTown } from './town';

function forecourt() {
  const town = createTown({ district: 'd10', seed: 15 });
  const b = createBuildingFromArchetype(TRAVEL_PLAZA_ID, 'CANOPY', 0, 0);
  b.campaignLandmark = true;
  town.buildings = [b];
  town.lots = [];
  town.props = [];
  dressTravelPlaza(town, 10);
  // Neither the displayed name nor the business identifier grants clearance.
  b.archetypeId = 'fixture';
  return { town, b, p: town.props[0]!, conflicts: () => validateTown(town).issues.filter(issue => issue.code === 'prop-building') };
}

describe('fuel islands in an open frame', () => {
  it('permits a covered, accessible pair of rows and keeps the ordinary destruction and fuse path', () => {
    const { town, p, conflicts } = forecourt();
    expect(town.props.length).toBeGreaterThanOrEqual(8);
    expect(conflicts()).toEqual([]);
    const events: WorldEvent[] = [];
    expect(destroyProp(town, p, new ParticlePool(), events, p.x - 1, p.y)).toBeGreaterThan(0);
    expect(events.some(event => event.kind === 'fuse')).toBe(true);
    expect(p.broken).toBe(true);
  });

  it('still rejects supports, walls and duplicate pumps', () => {
    const { b, p, town, conflicts } = forecourt();
    const box = cellWorldBox(b, b.cells[0]!);
    const { x, y } = p;
    Object.assign(p, { x: box.x, y: box.y });
    expect(conflicts().length).toBeGreaterThan(0);
    Object.assign(p, { x, y });
    b.cells[0]!.role = 'wall';
    expect(conflicts().length).toBeGreaterThan(0);
    b.cells[0]!.role = 'column';
    town.props.push(spawnAsset('fuel-pump', x, y));
    expect(conflicts().length).toBeGreaterThan(0);
  });

  it('rejects partial coverage, missing roof tiles and blocked access', () => {
    const { b, p, town, conflicts } = forecourt();
    const x = p.x;
    p.x = b.x - p.w / 2;
    expect(conflicts().length).toBeGreaterThan(0);
    p.x = x;
    const roofs = b.roofs;
    b.roofs = [];
    expect(conflicts().length).toBeGreaterThan(0);
    b.roofs = roofs;
    const blocker = spawnAsset('fuel-pump', -1, 0);
    blocker.d = b.d * b.cellSize;
    // With fewer pumps the cross aisles also admit a vehicle. Seal all four edges.
    const cross = { ...blocker, x: 0, w: b.w * b.cellSize, d: .5 };
    town.props.push(
      blocker,
      { ...blocker, x: b.w * b.cellSize + .2, id: blocker.id + 1 },
      { ...cross, y: -.7, id: blocker.id + 2 },
      { ...cross, y: b.d * b.cellSize + .2, id: blocker.id + 3 },
    );
    expect(conflicts().length).toBeGreaterThan(0);
  });
});
