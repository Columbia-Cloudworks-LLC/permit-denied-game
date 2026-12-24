import { expect, it } from 'vitest';
import { createBuildingFromArchetype } from '../structure/building';
import { interiorCmds } from './interiorDraw';
import { siloLiningPaint, siloPanelPaint } from './silos';
import { wallPaintSpans } from './wallPaint';
import './farms/install';
import './installCityArt';

it('retains an untouched elevator panel while tracking sag, cracks, power and cast shadows', () => {
  const b = createBuildingFromArchetype('grain-elevator', 'Elevator', 0, 0);
  const wall = wallPaintSpans(b).find(s => siloPanelPaint(b, s))!;
  expect(wall).toBeDefined();
  const panel = () => siloPanelPaint(b, wall);
  const before = panel();
  b.visualRevision++;
  expect(panel()).toBe(before);
  expect(siloPanelPaint(b, { ...wall, visual: 'cracked' })).not.toBe(before);
  expect(siloPanelPaint(b, { ...wall, visual: 'broken-edge' })).toBeUndefined();
  expect(siloPanelPaint(b, { ...wall, gx1: wall.gx1 + 1 })).toBeUndefined();
  expect(siloPanelPaint(b, wall, 'neighbour')).not.toBe(before);
  const cell = b.grid[wall.floor]![wall.gx0]![wall.gy0]!;
  const old = siloLiningPaint(b, cell)!;
  cell.sag += .1;
  expect(panel()).not.toBe(before);
  const sag = panel(), lining = siloLiningPaint(b, cell)!;
  expect(lining.stationaryId).toBe(old.stationaryId);
  expect(lining.interiorPaint).not.toBe(old.interiorPaint);
  b.powerOut = !b.powerOut;
  expect(panel()).not.toBe(sag);
  expect(siloLiningPaint(b, cell)!.interiorPaint).not.toBe(lining.interiorPaint);
});

it('keeps elevator lining identities stable when a falling floor changes painter slots', () => {
  const b = createBuildingFromArchetype('grain-elevator', 'Elevator', 0, 0);
  const draw = () => interiorCmds(b, 1, { reveal: true });
  const ids = () => draw().flatMap(c => c.stationaryId ? [c.stationaryId] : []);
  const first = ids();
  expect(first.some(k => k.startsWith('lining:'))).toBe(true);
  expect(first.some(k => k.startsWith('slab:'))).toBe(true);
  expect(new Set(first).size).toBe(first.length);
  const count = draw().length;
  b.floorTiles.push({ ...b.floorTiles[0]!, state: 'falling', fallT: .4 });
  expect(draw()).toHaveLength(count + 1);
  expect(ids()).toEqual(first);
});
