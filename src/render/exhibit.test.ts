import { Graphics } from 'pixi.js';
import { expect, it, vi } from 'vitest';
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
  expect(pad).toBeGreaterThan(1);
  function check(base: number, standing: boolean) {
    const [cmd] = render(e);
    const g = new Graphics();
    const pivot = vi.spyOn(g, 'translateTransform'), rim = vi.spyOn(g, 'circle'), shadow = vi.spyOn(g, 'ellipse');
    cmd.paint(g);
    const at = worldToScreen(p.x, p.y, base);
    if (kind === 'cow') expect(pivot).toHaveBeenCalledWith(at.x, at.y - 76 * 1.12);
    else expect(rim).toHaveBeenCalledWith(at.x, at.y - 116, 92);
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
      corner(x, 4 - 1.1, z + 1.62);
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
  corner(4, 4 - 1.1, 3.2 + 1.62);

  // The prize is revealed only when all departments are down.
  e.ages.fill(6);
  for (const link of e.links) link.fall = 1;
  const b = e.targets[3];
  b.elev = 1.75;
  const [prize] = render(e);
  vertices(prize.paint)(b.x + b.w*b.cellSize/2 + 1.15, b.y + b.d*b.cellSize/2 + .9, b.elev);
}, 30000);
