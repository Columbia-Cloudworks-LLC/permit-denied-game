import { Graphics } from 'pixi.js';
import { expect, it, vi } from 'vitest';
import { distToSegment } from '../game/math';
import { AXLE } from './fairWheel';
import { FLOOR_Z } from '../game/constants';
import { biomeById } from '../world/biomes';
import { climateById } from '../world/climate';
import { countyAt, countyEnvironment } from '../world/counties';
import { destinationById } from '../world/destinations';
import { createRelief, heightAt } from '../world/elevation';
import { installExhibit, type Exhibit } from '../world/exhibit';
import { depthKey, worldToScreen } from '../world/iso';
import { applyProfile } from '../world/placeProfiles';
import { regionalPlacement } from '../world/regionalCatalog';
import { regionById } from '../world/regions';
import { createTown } from '../world/town';

// Exercise the installed draw callback and run its deferred Pixi commands.
function visit(id: string, job: Exhibit['job']) {
  const site = destinationById(id)!, region = regionById(site.regionId)!;
  const env = countyEnvironment(region, site.index);
  const town = createTown({
    seed: site.seed, district: 'd30', campaign: countyAt(region.id, site.index, id)!.level,
    regional: applyProfile(regionalPlacement(region, site.index), site),
    season: 'summer', weather: 'clear', biome: biomeById(env.biomeId), climate: climateById(env.climateId),
  });
  installExhibit(town, id, job);
  return { town, e: town.exhibit! };
}

function render(e: Exhibit) {
  const commands: { depth: number; key?: string; paint: (g: Graphics) => void }[] = [];
  e.draw((_, _y, _r, depth, paint, key) => commands.push({ depth, paint, key }));
  return commands.filter(c => !c.key?.startsWith('exhibit:') || c.key === 'exhibit:cow:figure');
}

it.each([
  ['gn-4243951', 'big', 'cow'],
  ['gn-4915703', 'sweep', 'fair'],
] as const)('seats %s on its canopy, then follows the ground under the moving figure', (id, job, kind) => {
  const { town, e } = visit(id, job);
  const p = e.statue, pad = e.targets[0].elev;
  town.network.grade = createRelief(0,0,6,8,() => 1);
  if (kind === 'fair') {
    // The parked dozer should read beside the rim, even when the game
    // draws it above all other sprites for player visibility.
    const spawn = worldToScreen(town.spawnX,town.spawnY);
    expect(Math.abs(spawn.x-worldToScreen(p.x,p.y).x)).toBeGreaterThan(155);
  }
  if (kind === 'fair') {
    function positions() {
      const cars = new Map<string,number[]>();
      e.draw((_x,_y,_r,_d,_paint,key,x,y) => {
        if (key?.startsWith('exhibit:fair:car:')) cars.set(key,[x!,y!]);
      });
      return cars;
    }
    const first = positions();
    expect(first.size).toBe(12);
    e.time = 1.5;
    const later = positions();
    expect(later).not.toEqual(first);
    expect([...later.keys()]).toEqual([...first.keys()]);
    // At the same height and no added spin, breaking the axle cannot
    // teleport any car to a different point on the rim.
    e.ages[0] = 0;
    p.z = FLOOR_Z + pad - heightAt(town.network.grade!,p.x,p.y);
    expect(positions()).toEqual(later);
    e.ages[0] = -1;
    p.z = 0;
  }
  function check(base: number, standing: boolean) {
    const keys: string[] = [];
    const shaded: string[] = [];
    e.draw((_x,_y,_r,_depth,_paint,key) => { if (key) keys.push(key); },
      { batch(key) { shaded.push(key); } });
    expect(keys.some(k => k.startsWith('exhibit:deck:'))).toBe(standing);
    expect(shaded.includes('exhibit:' + kind)).toBe(standing);
    const [cmd] = render(e);
    const g = new Graphics();
    const pivot = vi.spyOn(g, 'translateTransform'), shadow = vi.spyOn(g, 'ellipse');
    cmd.paint(g);
    const at = worldToScreen(p.x, p.y, base);
    if (kind === 'cow') expect(pivot).toHaveBeenCalledWith(at.x, at.y - 76 * 1.12);
    else expect(pivot).toHaveBeenCalledWith(at.x, at.y - AXLE);
    expect(cmd.depth).toBeCloseTo(depthKey(p.x, p.y, base) + (standing ? 7800 : 1200), 7);
    if (!standing) {
      const q = worldToScreen(p.x, p.y, heightAt(town.network.grade!, p.x, p.y));
      expect(shadow).toHaveBeenCalledWith(q.x, q.y, 87, 25);
      expect(cmd.key).toBeUndefined();
    }
    g.destroy();
  }
  check(pad + FLOOR_Z, true);
  e.ages[0] = 1;
  p.x = town.spawnX;
  p.y = town.spawnY;
  const ground = heightAt(town.network.grade!, p.x, p.y);
  expect(ground).not.toBeCloseTo(pad);
  p.z = 1.75;
  check(ground + p.z, false);
  p.z = 0;
  check(ground, false);
}, 30000);

it('projects settled and airborne grain at their own locations with shadows on the mesh', () => {
  const { town, e } = visit('gn-4235980', 'big');
  e.ages[0] = 1;
  town.network.grade = createRelief(0,0,6,8,() => 1);
  e.heaps.push({ ...e.statue, size: 1 }, { ...e.statue, x: town.spawnX, y: town.spawnY, size: 1, z: 2 });
  const commands = render(e);
  expect(commands).toHaveLength(2);
  for (const [i, h] of e.heaps.entries()) {
    const g = new Graphics(), edge = vi.spyOn(g, 'moveTo'), shadow = vi.spyOn(g, 'ellipse');
    const ground = heightAt(town.network.grade!, h.x, h.y);
    const at = worldToScreen(h.x, h.y, ground + h.z), q = worldToScreen(h.x, h.y, ground);
    commands[i].paint(g);
    expect(edge).toHaveBeenCalledWith(at.x - 32, at.y);
    expect(shadow).toHaveBeenCalledWith(q.x + 2, q.y + 2, 32, 32 * .36);
    expect(commands[i].depth).toBeCloseTo(depthKey(h.x, h.y, ground + h.z), 7);
    g.destroy();
  }
  expect(e.heaps.map(h => h.z)).toEqual([0, 2]);
}, 30000);

// Read actual projected face corners, including the far end of each sloping panel.
function vertices(paint: (g: Graphics) => void) {
  const g = new Graphics();
  paint(g);
  const points = g.context.instructions.flatMap(i => {
    if (i.action !== 'texture') return [];
    const { tx, ty, a, b, c, d } = i.data.transform;
    return [[tx, ty], [tx+a, ty+b], [tx+c, ty+d], [tx+a+c, ty+b+d]];
  });
  g.destroy();
  return (x: number, y: number, z: number) => {
    const p = worldToScreen(x, y, z);
    expect(points.some(([sx, sy]) => Math.hypot(sx-p.x, sy-p.y) < .0001),
      'missing world corner ' + [x, y, z].join(', ')).toBe(true);
  };
}

it('joins unequal pads continuously and drops the walkway to local terrain', () => {
  const { town, e } = visit('gn-4233813', 'sweep');
  // Three panels running along +X. Different pad and ground heights expose
  // both a double offset and a walkway that hugs the ground while intact.
  const link = e.links[0];
  e.links = [link];
  Object.assign(link, { x: 0, y: 4, dx: 4, dy: 0 });
  link.a.elev = 2;
  link.b.elev = 4;
  town.network.grade = createRelief(0, 0, 6, 8, x => 1 + x / 4);
  for (const fall of [0, .75]) {
    link.fall = fall;
    const [cmd] = render(e);
    expect(!!cmd.key).toBe(!fall);
    const corner = vertices(cmd.paint);
    for (const x of [0, 4/3, 8/3, 4]) {
      const z = (4.5 + x/2) * (1-fall*fall) + (1 + x/4) * fall*fall;
      corner(x, 4 + 1.05, z + .22);
      corner(x, 4 - 1.1, z + 2.05);
    }
    for (const x of [2/3, 10/3]) corner(x + .12, 5, 1 + x/4);
  }
  link.fall = 1;
  expect(render(e)).toHaveLength(0);
}, 30000);

it('preserves the ungraded estate walkway and seats the prize on its host', () => {
  const { town, e } = visit('gn-4250542', 'finale');
  town.network.grade = undefined;
  Object.assign(e.links[0], { x: 4, y: 4, dx: -4, dy: 0 });
  const corner = vertices(render(e)[0].paint);
  corner(0, 4 + 1.05, 3.2 + .22);
  corner(4, 4 - 1.1, 3.2 + 2.05);

  // The prize is revealed only when all departments are down.
  e.ages.fill(6);
  for (const link of e.links) link.fall = 1;
  const b = e.targets[3];
  b.elev = 1.75;
  const [prize] = render(e);
  vertices(prize.paint)(b.x + b.w*b.cellSize/2 + 1.15, b.y + b.d*b.cellSize/2 + .9, b.elev);
}, 30000);

it('gives Clearance two distinct bridge doors and removes the crossing with the first broken span', () => {
  const { town, e } = visit('gn-4233813', 'sweep');
  for (const l of e.links) {
    const clipped = town.props.some(p => p.crown &&
      distToSegment(p.x+p.w/2,p.y+p.d/2,l.x,l.y,l.x+l.dx,l.y+l.dy) < p.crown.radius+1.1);
    expect(clipped).toBe(false);
  }
  const [incoming,outgoing,crossing] = e.links;
  const shop = e.targets[1];
  expect(incoming.b).toBe(shop);
  expect(outgoing.a).toBe(shop);
  expect(Math.hypot(incoming.x+incoming.dx-outgoing.x,incoming.y+incoming.dy-outgoing.y)).toBeGreaterThan(2.2);
  // Exercise the cached geometry as well as the uncached, falling version.
  function draw() {
    const keys: (string | undefined)[] = [];
    const shade: (string | number | undefined)[] = [];
    const g = new Graphics();
    e.draw((_x,_y,_r,depth,paint,key) => {
      expect(Number.isFinite(depth)).toBe(true);
      keys.push(key);
      paint(g);
    }, { batch(_key,version,paint) { shade.push(version); paint(g); } });
    expect(Number.isFinite(g.getLocalBounds().width)).toBe(true);
    g.destroy();
    return { lantern:keys.some(key => key?.startsWith('exhibit:lantern:')), shade };
  }
  // Also exercise a crossing layout with a shared landing.
  draw();
  Object.assign(incoming, { x: 0, y: 5, dx: 10, dy: 0 });
  Object.assign(crossing, { x: 5, y: 0, dx: 0, dy: 10 });
  const standing = draw();
  expect(standing.lantern).toBe(true);
  expect(standing.shade).toHaveLength(4);
  expect(standing.shade).not.toContain(undefined);
  for (const l of [incoming,crossing]) {
    l.fall = .5;
    const falling = draw();
    expect(falling.lantern).toBe(false);
    expect(falling.shade).toContain(undefined);
    l.fall = 1;
    expect(draw().shade).toHaveLength(3);
    l.fall = 0;
  }
}, 30000);
