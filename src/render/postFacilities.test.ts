import { Graphics } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { CountyWorks } from '../game/countyWorks';
import { operations, canadianPosts } from '../game/raidPlan';
import { Wildlife } from '../sim/wildlife';
import { Command } from '../sim/command';
import { createVehicle } from '../vehicle/runtime';
import { createDozer } from '../vehicle/dozer';
import { depthKey } from '../world/iso';
import { postLife } from './postLife';
import { closingWeather } from './closingWeather';
import { civicTree } from '../world/cityPlans/civicTree';
import { Masonry } from '../world/cityPlans/districtStone';
import type { Strip } from '../sim/countyStrips';
import { buildPost } from '../world/raidPost';
import { createTown } from '../world/town';
import { flatRoofDecks, getBuildingSurfaces } from './buildingSurfaces';
import { stationLights } from './postFacilities';
import { drawWildlife } from './wildlifeDraw';
import { gateSection } from './siegeGate';
import { films, gloss } from './roadFilm';

const posts = [...operations, ...canadianPosts];
const town = (id: number) => createTown({ seed: 0xace201 + id, populate: (t) => buildPost(t, posts[id]) });
describe('Regional post artwork', () => {
  it.each(posts)('paints the $name facilities on their destructible footprints', (op) => {
    const t = town(op.id - 1),
      g = new Graphics();
    t.streetPaint!(g, t);
    const b = g.getLocalBounds();
    expect(Number.isFinite(b.width + b.height) && b.height > 0).toBe(true);
    for (const [index, lot] of t.buildings.entries()) {
      const site = op.sites[index];
      if (site) {
        expect(lot.name).toBe(site.label);
        expect(lot.x + lot.w / 2).toBe(site.x);
        expect(lot.y + lot.d / 2).toBe(site.y);
      }
      g.clear();
      lot.placeModel!.run(g);
      if (site) stationLights(g, site, 0.27, true, false);
      const { width, height } = g.getLocalBounds();
      expect(width).toBeGreaterThan((lot.w + lot.d) * 20);
      expect(width).toBeLessThan((lot.w + lot.d) * 27);
      expect(height > 0 && Number.isFinite(height)).toBe(true);
      g.clear();
      for (const span of getBuildingSurfaces(lot).walls) lot.placeWall!(g, lot, span, 1, true);
      for (const deck of flatRoofDecks(lot).decks) lot.placeRoof!(g, deck, 1, t.look === 'winter');
      expect(g.getLocalBounds().width).toBeLessThan((lot.w + lot.d) * 27);
    }
    for (const prop of t.props) {
      if (!prop.drawSiteProp) continue;
      g.clear();
      prop.drawSiteProp(g, prop);
      expect(g.getLocalBounds().height).toBeGreaterThan(0);
    }
    g.destroy(true);
  });
  it('cuts approach lights and steam during a blackout and never floats flags over broken towers', () => {
    const w = new CountyWorks(town(0), 7);
    const c = new Command(w, undefined, 5, posts[0]);
    const g = new Graphics();
    const count = () => {
      let pieces = 0;
      postLife(c, (_p, _shift, paint) => {
        g.clear();
        paint(g);
        if (g.getLocalBounds().height > 0) pieces++;
      });
      return pieces;
    };
    expect(count()).toBeGreaterThan(c.towers.length);
    w.blackout = 2;
    expect(count()).toBe(1);
    for (const p of c.towers) p.broken = true;
    expect(count()).toBe(0);
    g.destroy(true);
  });
  it('runs the extraction wake only during a successful lift without moving the cargo', () => {
    const w = new CountyWorks(town(0), 7),
      g = new Graphics(),
      d = createDozer(28, 61, 0);
    const end = { x: d.x, y: d.y, z: 0, time: 6.7, won: true, duration: 8.6 };
    const paint = () => {
      g.clear();
      closingWeather({ w, end, dc: true, ottawa: false }, d, (_p, _shift, draw) => draw(g));
      return g.getLocalBounds().width;
    };
    expect(paint()).toBeGreaterThan(200);
    expect(d.x).toBe(end.x);
    expect(d.y).toBe(end.y);
    end.won = false;
    expect(paint()).toBe(0);
    g.destroy(true);
  });
  it('retains stable tree silhouettes at every revisit in both seasons', () => {
    const g = new Graphics();
    const size = (frozen: boolean) => {
      g.clear();
      civicTree(new Masonry(g, 400, 262), 2.33, 7, 0x37673e, frozen);
      const { width, height } = g.getLocalBounds();
      return [width, height];
    };
    const summer = size(false),
      winter = size(true);
    expect(summer[0]).toBeGreaterThan(50);
    expect(winter[1]).toBeGreaterThan(65);
    expect(winter).not.toEqual(summer);
    expect(size(false)).toEqual(summer);
    g.destroy(true);
  });
  it('keeps the impact anchored to the bumper and the animal behind the chassis', () => {
    const w = new CountyWorks(town(7), 7),
      wild = new Wildlife(w, 'CA-NU', false),
      herd = wild.herds[0];
    const p = herd.leader;
    const v = createVehicle('police-cruiser', p.x, p.y);
    v.elev = p.z;
    const blow = { x: p.x, y: p.y, z: p.z, id: p.id, heading: 0, time: 1, push: 7, wreck: false };
    const run = (herd.drive = {
      cause: 'engine',
      origin: p,
      target: p,
      source: p,
      angle: 0,
      warning: 1,
      age: 1.08,
      duration: 5,
      driver: false,
      hit: new Map([[v, 1]]),
      blows: [blow],
    });
    const g = new Graphics();
    const snapshot = () => {
      g.clear();
      let body = 0;
      drawWildlife(
        wild,
        (q) => {
          if (q.key === 'herd:0:strike:0') q.run(g);
          if (q.key === 'herd:0:' + p.id) body = q.depth;
        },
        () => true
      );
      const { width, minX } = g.getLocalBounds();
      return { width, minX, body };
    };
    const frame = snapshot();
    expect(frame.body).toBeLessThan(depthKey(v.x, v.y, v.elev));
    expect(frame.width).toBeGreaterThan(8);
    v.x += 11;
    expect(snapshot().minX).toEqual(frame.minX);
    run.age = 2.5;
    expect(snapshot().width).toBe(0);
    g.destroy(true);
  });
  it('leaves broken gate sections at road level', () => {
    const g = new Graphics();
    for (const canada of [true, false]) {
      const height = (broken: boolean) => {
        g.clear();
        gateSection(g, { x: 3, y: 5 }, -Math.PI / 4, 0, 0, 0.17, canada, broken);
        return g.getLocalBounds().height;
      };
      expect(height(true)).toBeLessThan(height(false));
    }
    g.destroy(true);
  });
  it('merges continuous ice, respecting holes, bridges, gaps and the thaw timer', () => {
    const pass: Strip = {
      x: 0,
      y: 0,
      z: 0,
      angle: 0,
      move: 'ice',
      width: 7,
      depth: 6,
      mask: 127,
      left: 17,
      driver: false,
      cars: new Set(),
    };
    const pair = [pass, { ...pass, x: 4 }];
    expect(films(pair)).toMatchObject([{ x: 2, y: 0, width: 7, depth: 10 }]);
    expect(films(pair.map((p) => ({ ...p, mask: 119 })))).toMatchObject([
      { x: 2, y: -2, width: 3, depth: 10 },
      { x: 2, y: 2, width: 3, depth: 10 },
    ]);
    expect(
      films([pass, { ...pass, x: 7 }, { ...pass, z: 2 }, { ...pass, left: 0 }, { ...pass, mask: 0 }])
    ).toHaveLength(3);
    const g = new Graphics();
    for (const p of films(pair)) gloss(g, p, 3.22);
    expect(g.getLocalBounds().width).toBeGreaterThan(220);
    g.destroy(true);
  });
  it('keeps the display spacing independent of herd movement and targeting', () => {
    const t = town(7),
      w = new CountyWorks(t, 7),
      g = new Graphics();
    const wild = new Wildlife(w, 'CA-NU', false);
    expect(wild.herds.length).toBeGreaterThan(0);
    const herd = wild.herds[0];
    herd.animals[1].x = herd.leader.x;
    herd.animals[1].y = herd.leader.y;
    herd.animals[1].speed = 9;
    const before = JSON.stringify(herd.animals);
    const poses: number[] = [];
    drawWildlife(
      wild,
      (q) => {
        q.run(g);
        if (/^herd:0:\d+$/.test(q.key ?? '') && q.offsetX !== undefined) poses.push(q.offsetX);
      },
      () => true
    );
    expect(poses[0]).not.toEqual(poses[1]);
    expect(JSON.stringify(herd.animals)).toBe(before);
    expect(g.getLocalBounds().height).toBeGreaterThan(0);
    g.destroy(true);
  });
});
