import { expect, it } from 'vitest';
import { makeCurveCrossFixture, makeRaisedRoadFixture, pointOnRoad, projectPointToPolyline, type RoadNetwork } from './roads';
import { edgeDistance, terrainIndex, roadCoverage, terrainEdge } from './terrainIndex';

function compareCoverage(network: RoadNetwork) {
  const covered = roadCoverage(network);
  const differences = [];
  for (let y = -4; y <= 24; y += .5) for (let x = -4; x <= 32; x += .5) {
    if (covered(x, y) !== pointOnRoad(network, x, y)) differences.push({ x, y });
  }
  expect(differences).toEqual([]);
}

it('matches live road queries on curved roads, ramps, cuts and lost decks', () => {
  compareCoverage(makeCurveCrossFixture());
  const { network } = makeRaisedRoadFixture();
  const deck = network.segments.find(s => s.layer === 1 && s.width === 4)!;
  compareCoverage(network);
  deck.cuts = [{ first: 1, end: 2 }];
  compareCoverage(network);
  deck.cuts = [];
  deck.supportLost = true;
  compareCoverage(network);
});

it('keeps exact shoulder contacts and handles duplicate control points', () => {
  const { network } = makeRaisedRoadFixture();
  const s = network.segments[0]!;
  s.points.splice(1, 0, s.points[0]!);
  const covered = roadCoverage(network);
  const radius = s.width / 2 + s.shoulder;
  for (const y of [radius - 1e-9, radius, radius + 1e-9]) {
    expect(covered(0, y)).toBe(pointOnRoad(network, 0, y));
  }
  for (const b of s.points) {
    const a = s.points[0]!;
    expect(edgeDistance(terrainEdge(a, b), 3.1, -1.5)).toBe(projectPointToPolyline([a, b], 3.1, -1.5).dist);
  }
});

it('preserves closed lot edges, building scale and sample-dependent setbacks', () => {
  const boxes = [{ x: -16, y: 6, w: 8, d: 2, cellSize: .5 }, { x: 8, y: -8, w: 2, d: 4, cellSize: 2 }];
  const { onBuilding: inside, onLot } = terrainIndex(makeCurveCrossFixture(), boxes, boxes);
  expect(onLot(-8, 8, 0)).toBe(true);
  expect(onLot(-7.99, 8, 0)).toBe(false);
  expect(inside(-12, 7, 0)).toBe(true);
  expect(inside(-11.9, 7, 0)).toBe(false);
  expect(inside(12, 0, 0)).toBe(true);
  expect(inside(13.2, 0, 1.2)).toBe(true);
  expect(inside(13.2, 0, .35)).toBe(false);
  expect(inside(8 - 1.2, -8, 1.2)).toBe(true);
});
