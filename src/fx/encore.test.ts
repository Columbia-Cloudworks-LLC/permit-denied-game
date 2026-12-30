import { it, expect, vi } from 'vitest';
import { Encore, pickShow, type Show } from './encore';
import { DOZER } from '../game/constants';
import { ParticlePool } from './particles';
import { screenToWorld } from '../world/iso';
import { createTown } from '../world/town';
import { createDozer } from '../vehicle/dozer';
import { cellPresent } from '../structure/types';
import type { AudioBus } from '../audio/synth';

const audio = new Proxy({}, { get: () => vi.fn() }) as AudioBus;
function scene(name: Show, reduced = false) {
  const town = createTown();
  const b = town.buildings.slice().sort((a, b) => b.floors - a.floors)[0]!;
  b.placeRoof = () => {};
  b.placeWall = () => {};
  const driver = createDozer(b.x, b.y, 0);
  const show = new Encore(name, town, driver, { camX: 0, camY: 0, zoom: 1 }, new ParticlePool(), reduced);
  return { show, town, driver };
}

it('frames the loose E, both feet and the barrel all the way through the marquee drop', () => {
  const { town, driver } = scene('Chain Reaction');
  for (const [w, h] of [[1088,612], [390,844]] as const) {
    const cam = { camX: 0, camY: 0, zoom: 1 };
    const show = new Encore('Aftermath', town, driver, cam, new ParticlePool(), false, w, h);
    const hit = show.bursts[0]!;
    expect(hit.target).toBeDefined();
    for (let i = -209; i <= 35; i++) {
      show.age = hit.at + i/60;
      show.frame(cam, w, h);
      expect((hit.x-188)*cam.zoom-cam.camX).toBeGreaterThan(-w*.47);
      expect((hit.x+Math.max(90, i*345/60+21))*cam.zoom-cam.camX).toBeLessThan(w*.47);
      expect((hit.y-164)*cam.zoom-cam.camY).toBeGreaterThan(-h*.46);
      expect((hit.y+34)*cam.zoom-cam.camY).toBeLessThan(h*.46);
    }
  }
});

it('angles a Full Clear launch past the crowd without moving the burst', () => {
  const { town, driver, show } = scene('Full Clear');
  const first = show.bursts[0]!;
  const { x, y } = screenToWorld(first.x, first.y);
  town.pedestrians = { people: [{ x, y, z: 0, inside: 0 }] } as typeof town.pedestrians;
  const again = new Encore('Full Clear', town, driver, show.start, new ParticlePool(), false);
  const shot = again.bursts[0]!;
  expect([shot.x, shot.y, shot.at]).toEqual([first.x, first.y, first.at]);
  expect(Math.abs(shot.mortar!.x - first.x)).toBeGreaterThan(30);
});

it('keeps all three salutes in the frame, with separate launch points below the bursts', () => {
  const { town, driver } = scene('Chain Reaction');
  for (const [w, h] of [[1088,612], [390,844], [1366, 540]] as const) {
    const cam = {camX: 0, camY: 0, zoom: 1};
    const show = new Encore('American Dream', town, driver, cam, new ParticlePool(), false, w, h);
    expect(show.bursts).toHaveLength(15);
    for (const b of show.bursts) {
      show.age = b.at - 1;
      show.frame(cam, w, h);
      expect(Math.abs(b.mortar!.x*cam.zoom-cam.camX)).toBeLessThan(.34*w);
      expect(b.mortar!.y).toBeGreaterThan(b.y-162*b.size);
      show.age = b.at;
      show.frame(cam, w, h);
      const r = 162*b.size*cam.zoom;
      expect(Math.abs(b.x*cam.zoom-cam.camX) + 1.12*r).toBeLessThan(.49*w);
      expect(b.y*cam.zoom-cam.camY-2*r).toBeGreaterThan(-.48*h);
    }
  }
});

it('opens the lap finish into a five-shell chevron after the roof run', () => {
  const { town, driver } = scene('Chain Reaction');
  for (const [w, h] of [[1088,612], [390,844]] as const) {
    const cam = { camX: 0, camY: 0, zoom: 1 };
    const show = new Encore('Victory Lap', town, driver, cam, new ParticlePool(), false, w, h);
    const lap = show.bursts.filter(b => b.target);
    expect(lap.length).toBeGreaterThan(0);
    expect(lap.every(b => b.contact && b.ascent && b.at > b.ascent)).toBe(true);
    const fan = show.bursts.filter(b => !b.target && b.kind === 'star');
    expect(fan).toHaveLength(5);
    const peaks = fan.map(b => {
      show.age = b.at;
      show.frame(cam, w, h);
      const dx = b.x * cam.zoom - cam.camX;
      const r = 162*b.size*cam.zoom;
      const y = b.y*cam.zoom - cam.camY - r;
      expect(Math.abs(dx) + 1.05*r).toBeLessThan(w*.48);
      expect(y - .76*r).toBeGreaterThan(-h*.46);
      return {dx, y};
    });
    expect(peaks[0]!.y).toBeLessThan(peaks[2]!.y);
    expect(peaks[2]!.y).toBeLessThan(peaks[4]!.y);
    expect(peaks[4]!.dx - peaks[3]!.dx).toBeGreaterThan(.6*w);
  }
});

it('brings each convoy blade squarely to the kerbside wall and holds its heading through collapse', () => {
  const {show,town} = scene('Hostile Takeover');
  const hits = show.bursts.filter(b=>b.target);
  expect(hits.length).toBeGreaterThan(0);
  for (const hit of hits) {
    const road = town.network.segments.find(s=>s.points===hit.road!.points)!;
    expect(road.roadClass).not.toBe('driveway');
    expect(road.layer).toBe(0);
    const pose = hit.convoy!, wall = hit.entry!, d = pose(0);
    expect(d.x + Math.cos(d.heading)*DOZER.bladeReach).toBeCloseTo(wall.x);
    expect(d.y + Math.sin(d.heading)*DOZER.bladeReach).toBeCloseTo(wall.y);
    expect(pose(1).heading).toBe(d.heading);
    for (let f=-209; f<=30; f++) {
      const a=pose((f-1)/60), b=pose(f/60);
      expect(Math.hypot(b.x-a.x,b.y-a.y)).toBeLessThan(.52);
      expect(Math.cos(b.heading-a.heading), JSON.stringify({ wall, frame: f, a, b, road: hit.road })).toBeGreaterThan(.8);
    }
  }
});

it('connects the rooftop strikes in Permit Denied to the fires below', () => {
  const { show } = scene('Permit Denied');
  const arcs = show.bursts.filter(b => b.kind === 'arc' && b.target);
  expect(arcs.length).toBeGreaterThan(0);
  for (const b of arcs) {
    expect(b.landing?.x).toBeCloseTo(b.x);
    expect(b.landing?.y).toBeGreaterThan(b.y);
  }
  expect(show.bursts.find(b => b.kind === 'dust')?.landing).toBeUndefined();
});

it('feeds each grid strike from a curb and carries the discharge to the ground', () => {
  const { show, town } = scene('Grid Down');
  const strikes = show.bursts.filter(b => b.kind === 'arc' && b.target);
  expect(strikes.length).toBeGreaterThan(0);
  for (const hit of strikes) {
    const r = hit.road!, foot = hit.lamp!.foot;
    const road = town.network.segments.find(s => s.points === r.points);
    expect(road?.roadClass).toBeDefined();
    expect(road!.roadClass).not.toBe('driveway');
    const offset = -(foot.x - r.x) * Math.sin(r.heading) + (foot.y - r.y) * Math.cos(r.heading);
    expect(Math.abs(offset)).toBeGreaterThan(r.width / 2);
    expect(hit.landing!.y).toBeGreaterThan(hit.y);
  }
});

it('strikes the highest remaining floor and ignites a fire without changing the run', () => {
  const { show, town } = scene('Storm Front');
  const tower = show.world!.sim.buildings[0]!;
  const original = town.buildings.find((b) => b.id === tower.id)!;
  const top = Math.max(...tower.cells.map((c) => c.floor));
  expect(top).toBeGreaterThan(0);
  const first = show.bursts[0]!;
  expect(first.target).toBe(tower);
  expect(first.landing?.x).toBeCloseTo(first.x);
  expect(first.landing?.y).toBeGreaterThan(first.y);
  const footprint = { ...first.landing };
  show.step(first.at + .01, audio);
  expect(tower.cells.some((c) => c.floor === top && !cellPresent(c))).toBe(true);
  expect(tower.cells.filter((c) => c.floor < top).every(cellPresent)).toBe(true);
  expect(show.world!.view.hazards?.pools.length).toBeGreaterThan(0);
  for (let i = 0; i < 300; i++) show.step(1 / 60, audio);
  expect(tower.cells.some((c) => c.floor < top && !cellPresent(c))).toBe(true);
  expect(first.landing).toEqual(footprint);
  expect(original.cells.every((c) => cellPresent(c) && !c.burning)).toBe(true);
  expect(town.hazards?.pools.length ?? 0).toBe(0);
});

it('carries a meteor fracture down through the floors of the replay alone', () => {
  const { show, town } = scene('Meteor Shower');
  const beat = show.bursts.find(b => b.target && b.target.floors > 1)!;
  const b = beat.target!;
  const original = town.buildings.find(x => x.id === b.id)!;
  show.step(beat.at + .001, audio);
  expect(b.cells.some(c => c.floor === b.floors - 1 && !cellPresent(c))).toBe(true);
  expect(b.cells.filter(c => !c.floor).every(cellPresent)).toBe(true);
  for (let i = 0; i < 105; i++) show.step(1/60, audio);
  expect(b.cells.some(c => !c.floor && !cellPresent(c))).toBe(true);
  expect(original.cells.every(c => cellPresent(c) && !c.burning)).toBe(true);
});

it('blasts supports and settles the copy without moving the original or paying damage', () => {
  const { show, town, driver } = scene('Controlled Demolition');
  const before = JSON.stringify(town.buildings.map((b) => b.cells));
  for (let i = 0; i < 380; i++) show.step(1 / 60, audio);
  expect(show.world!.sim.buildings.some((b) => b.cells.every((c) => c.floor > 0 || !cellPresent(c)))).toBe(true);
  expect(show.world!.view.marks.length).toBeGreaterThan(town.marks.length);
  show.skip();
  expect(show.done).toBe(true);
  expect(JSON.stringify(town.buildings.map((b) => b.cells))).toBe(before);
  expect(driver.heat).toBe(0);
});

it('saves adjacent targets for their own charge and starts new flames at zero age', () => {
  const { show } = scene('Chain Reaction');
  const [first, second] = show.bursts.filter((beat) => beat.target && beat.kind === 'blast');
  const a = first!.target!, b = second!.target!;
  // Put the neighbor inside the radius even if the default layout changes.
  b.x = a.x;
  b.y = a.y;
  for (const c of a.cells) c.material = 'wood';
  const before = b.cells.map((c) => c.hp);
  show.step(first!.at + 0.001, audio);
  expect(a.cells.some(c => c.state === 'falling')).toBe(true);
  expect(a.cells.some(c => c.state === 'breached')).toBe(false);
  const fires = show.world!.view.hazards!.fires;
  expect(fires.length).toBeGreaterThan(0);
  expect(fires.every((f) => f.age === 0)).toBe(true);
  show.step(1 / 60, audio);
  expect(b.cells.map((c) => c.hp)).toEqual(before);
  show.step(second!.at - show.age + 0.001, audio);
  expect(b.cells.some((c) => !cellPresent(c))).toBe(true);
});

it('fits the last salvo to the open view without moving the first launch off its charge', () => {
  const { town, driver } = scene('Chain Reaction');
  for (const [w, h] of [[1088,612], [390,844]] as const) {
    const cam = { camX: 0, camY: 0, zoom: 1 };
    const show = new Encore('Grand Finale', town, driver, cam, new ParticlePool(), false, w, h);
    const last = show.bursts.filter(b => b.kind === 'blast').at(-1)!;
    const [launch, ...salvo] = show.bursts.filter(b => b.kind === 'star');
    expect([launch!.x,launch!.y]).toEqual([last.x,last.y]);
    expect(launch!.at - launch!.ascent!).toBeCloseTo(last.at);
    expect(salvo).toHaveLength(11);
    let extent = 0;
    for (const b of salvo) {
      show.age = b.at;
      show.frame(cam, w, h);
      const dx = Math.abs(b.x * cam.zoom - cam.camX);
      extent = Math.max(extent, dx);
      expect(dx + 163*b.size*cam.zoom).toBeLessThan(w*.495);
      expect(b.y*cam.zoom - cam.camY - 325*b.size*cam.zoom).toBeGreaterThan(-h*.47);
    }
    expect(extent).toBeGreaterThan(w*.33);
  }
});

it('paces the funnel by the distance between consecutive contacts', () => {
  const { show } = scene('Act of God');
  const beats = show.bursts;
  expect(beats.length).toBeGreaterThan(2);
  expect(beats[0]!.at).toBeCloseTo(4.13);
  expect(beats.at(-1)!.at).toBeCloseTo(9.26);
  const legs = beats.slice(1).map((b, i) => {
    const a = beats[i]!;
    return { length: Math.hypot(a.x - b.x, a.y - b.y), duration: b.at - a.at };
  });
  const distance = legs.reduce((sum, leg) => sum + leg.length, 0);
  for (const leg of legs) {
    expect(leg.duration).toBeGreaterThanOrEqual(0.4 - 1e-6);
    expect((leg.duration - 0.4) / (5.13 - 0.4 * legs.length)).toBeCloseTo(leg.length / distance);
  }
});

it('avoids repeat selections and honors reduced motion', () => {
  const { show } = scene('Storm Front', true);
  expect(show.world).toBeUndefined();
  for (let i = 0; i < 100; i++) expect(pickShow('Storm Front', i / 100)).not.toBe('Storm Front');
});

it('plays every victory sequence through its stamp without changing the original town', () => {
  const names = new Set(Array.from({ length: 500 }, (_, i) => pickShow(undefined, i / 500)));
  expect(names.size).toBe(22);
  for (const name of names) {
    const { show, town, driver } = scene(name);
    const sceneBefore = JSON.stringify([town.vehicles, town.props, town.trees, town.yardBreaks, town.hazards]);
    const original = [driver.x, driver.y, town.pile.revision, town.rubble.length, town.marks.length];
    for (let i = 0; i < 120; i++) show.step(0.1, audio);
    expect(show.stamp).toBe(true);
    expect(show.done).toBe(true);
    expect([driver.x, driver.y, town.pile.revision, town.rubble.length, town.marks.length]).toEqual(original);
    expect(JSON.stringify([town.vehicles, town.props, town.trees, town.yardBreaks, town.hazards])).toBe(sceneBefore);
    expect(town.buildings.every((b) => b.cells.every(cellPresent))).toBe(true);
  }
}, 30000);
