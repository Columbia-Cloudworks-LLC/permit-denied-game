import { describe, expect, it, vi } from 'vitest';
import type { AudioBus } from '../audio/synth';
import { createBuildingFromArchetype } from '../structure/building';
import { fallingShell } from '../structure/coreCollapse';
import { cellPresent } from '../structure/types';
import { createTown } from '../world/town';
import { worldToScreen } from '../world/iso';
import { createDozer } from '../vehicle/dozer';
import type { Graphics } from 'pixi.js';
import { envelopeShade, panelTransform } from '../render/recoveryDraw';
import { dozerShade } from '../render/objectShade';
import { drawDozer } from '../render/vehicles';
import { onTracks } from '../render/groundProjection';
import { flightTransform } from '../render/freewayFlight';
import { Encore, shows } from './encore';
import { ParticlePool } from './particles';
import { CONTACT } from './recoveryFlight';

const audio = new Proxy({}, { get: () => vi.fn() }) as AudioBus;
const seed = () => createTown({ seed: 7, district: 'classic' });
const angles = ['west', 'north', 'east', 'south'] as const;
function rig(angle: number, id = 'rowhouse-unit') {
  const b = createBuildingFromArchetype(id, 'TARGET', 32, 32);
  const town = seed();
  town.buildings = [b];
  const d = createDozer(
    b.x + (b.w * b.cellSize) / 2 - 17 * Math.cos(angle),
    b.y + (b.d * b.cellSize) / 2 - 17 * Math.sin(angle),
    angle
  );
  const p = worldToScreen(d.x, d.y);
  const cam = { camX: p.x, camY: p.y, zoom: 1 };
  const e = new Encore('Chain Reaction', town, d, cam, new ParticlePool(), false, 1088, 612);
  return { b, d, e, cam, town };
}
it('clears a close facade and drives down across the lip without an airborne pause', () => {
  for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const { b, d, town, cam } = rig(angle);
    const dx = Math.cos(angle), dy = Math.sin(angle);
    d.x = b.x + b.w * b.cellSize / 2 - dx * (b.w * b.cellSize / 2 + 2.85);
    d.y = b.y + b.d * b.cellSize / 2 - dy * (b.d * b.cellSize / 2 + 2.85);
    const flight = new Encore('Chain Reaction', town, d, cam, new ParticlePool(), false).flight!;
    const { top, enter } = flight.strike!.hit;
    const crest = flight.sample(CONTACT - 0.32), lip = flight.sample(CONTACT);
    expect(crest.elev!).toBeGreaterThan(top + 1.7);
    expect((lip.x - crest.x) * dx + (lip.y - crest.y) * dy).toBeGreaterThan(0.85);
    expect(lip.elev!).toBeCloseTo(top + 0.08);
    expect((lip.x - d.x) * dx + (lip.y - d.y) * dy).toBeCloseTo(enter - 0.75);
  }
});
it('pivots on the spot before crossing the grid and returns to the launch heading', () => {
  const { town, cam } = rig(0);
  const r = town.network.segments.find(s=>s.roadClass!=='driveway' && s.points.length>1)!;
  town.network.segments = [r];
  const [a,b] = r.points;
  const h = Math.atan2(b!.y-a!.y,b!.x-a!.x);
  const d = createDozer((a!.x+b!.x)/2,(a!.y+b!.y)/2,h+Math.PI/2);
  const e = new Encore('Victory Lap',town,d,cam,new ParticlePool(),false,1088,612);
  const driver = e.world!.driver;
  expect(Math.abs(Math.sin(e.flight!.finishHeading-h))).toBeLessThan(.001);
  let maxOffset = 0;
  for (let i=0; i<215; i++) {
    e.step(1/60,audio);
    const x = driver.x - d.x, y = driver.y - d.y;
    if (i < 20) expect(Math.hypot(x,y)).toBeLessThan(.001);
    maxOffset = Math.max(maxOffset,Math.abs(y*Math.cos(h)-x*Math.sin(h)));
  }
  expect(maxOffset).toBeGreaterThan(.25);
  expect(maxOffset).toBeLessThan(r.width/2);
  expect(driver.heading).toBeCloseTo(d.heading);
  expect(driver.x).toBeCloseTo(d.x);
  expect(driver.y).toBeCloseTo(d.y);
});

it('casts the Fireworks launch onto the roof and leaves an open lot at grade', () => {
  const { town, d, b, cam } = rig(0);
  d.heading = Math.PI;
  const centre = worldToScreen(b.x + .5*b.w*b.cellSize,b.y + .5*b.d*b.cellSize,b.elev);
  const launch = () => new Encore('Fireworks',town,d,cam,new ParticlePool(),false,1920,1440).vista[0]!;
  expect(launch().x).toBeCloseTo(centre.x);
  expect(launch().y).toBeLessThan(centre.y - 60);
  b.cells = [];
  expect(launch()).toEqual(centre);
});

describe('Fulton extraction', () => {
  it('staggered roof sheets turn without distorting at any heading', () => {
    const c = rig(0).e.flight!.strike!;
    c.advance(0.8);
    expect(new Set(c.panels.map((p) => p.lift)).size).toBeGreaterThan(3);
    expect(new Set(c.panels.map((p) => p.yaw)).size).toBeGreaterThan(3);
    for (const h of [0, 0.8, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      for (const age of [0, 0.16, 0.42, 0.827, 1.3]) {
        const transform = panelTransform(c.panels[0]!, age, Math.cos(h), Math.sin(h));
        const v = transform(1, -2, 3);
        const n = transform(0, 0, 1);
        expect(Math.hypot(v.x, v.y, v.z)).toBeCloseTo(Math.sqrt(14), 8);
        expect(n.x * v.x + n.y * v.y + n.z * v.z).toBeCloseTo(3, 8);
      }
    }
  });
  it.each(angles)('peels the %s edge before any supports fall', (edge) => {
    const { b, e, town } = rig((angles.indexOf(edge) * Math.PI) / 2);
    const c = e.flight!.strike!;
    expect(c.edge).toBe(edge);
    const copy = c.hit.building;
    expect(copy).not.toBe(b);
    const base = copy.cells.filter((c) => c.floor === 0);
    const upper = copy.cells.filter((c) => c.floor === 2);
    for (let i = 0; i < 60 * 4.15; i++) e.step(1 / 60, audio);
    expect(copy.roofImpact).toEqual({ x: c.x, y: c.y, dx: c.dx, dy: c.dy, floor: 2 });
    expect(b.roofImpact).toBeUndefined();
    expect(upper.some((c) => c.state === 'falling')).toBe(true);
    expect(upper.some((c) => c.state === 'breached')).toBe(false);
    for (const cell of upper.filter((c) => c.state === 'falling')) {
      expect(cell.fallDx).toBeCloseTo(c.dx);
      expect(cell.fallDy).toBeCloseTo(c.dy);
    }
    expect(c.panels.length).toBeGreaterThan(0);
    expect(base.every(cellPresent)).toBe(true);
    const fade: number[] = [];
    for (let i = 0; i < 260; i++) {
      e.step(1 / 60, audio);
      if (copy.fullyDown) fade.push(e.world!.remainingFloor(copy));
    }
    expect(fade[0]).toBeGreaterThan(0.98);
    expect(fade.at(-1)).toBe(0);
    expect(fade.every((a,i) => !i || (a<=fade[i-1]! && fade[i-1]!-a<.08))).toBe(true);
    expect(copy.fullyDown).toBe(true);
    expect(e.world!.view.collapsedSites.some((s) => s.buildingId === b.id)).toBe(true);
    expect(town.collapsedSites.some((s) => s.buildingId === b.id)).toBe(false);
    expect(b.cells.every(cellPresent)).toBe(true);
    expect(b.roofs.every((p) => p.state === 'intact')).toBe(true);
    expect(e.flight!.departed).toBe(true);
  });
  it('honours per-face timing on a diagonal strike and leaves the mission untouched on skip', () => {
    const { b, d, town, cam } = rig((134 * Math.PI) / 180);
    b.roofStrikes = { north: { hold: 1.92 }, east: { hold: 1.92 } };
    const e = new Encore('Storm Front', town, d, cam, new ParticlePool(), false);
    const strike = e.flight!.strike!;
    expect(strike.style.hold).toBe(1.92);
    const initial = JSON.stringify([b, d]);
    e.step(3.9, audio);
    e.skip();
    expect(e.done && e.flight!.departed).toBe(true);
    expect(JSON.stringify([b, d])).toBe(initial);
  });
  it('holds tower supports through crown separation and finishes core collapse', () => {
    const { e, cam } = rig(-Math.PI / 2, 'apartment-tower');
    const b = e.flight!.strike!.hit.building;
    for (let i = 0; i < 690; i++) {
      e.step(1 / 60, audio);
      e.frame(cam, 1088, 612);
      if (i === 216) {
        const d = e.flight!.pose,
          p = worldToScreen(d.x, d.y, d.elev);
        expect(Math.abs(p.x * cam.zoom - cam.camX)).toBeLessThan(490);
        expect(Math.abs(p.y * cam.zoom - cam.camY)).toBeLessThan(259);
      }
      if (i === 240) expect(b.cells.filter((c) => c.floor === 0).every(cellPresent)).toBe(true);
    }
    expect(b.fullyDown).toBe(true);
  });
  it('keeps the exposed tower rooms on the descending shell until burial', () => {
    const { e } = rig(-Math.PI / 2, 'residence-tower');
    const b = e.flight!.strike!.hit.building;
    const floor = b.floors - 1;
    for (let k = 0; k < 450 && b.coreCollapse?.phase !== 'falling'; k++) e.step(1 / 60, audio);
    const shell = fallingShell(b);
    expect(b.coreCollapse?.phase).toBe('falling');
    expect(shell.coreCollapse?.phase).toBe('warning');
    expect(b.floorTiles.some((t) => t.floor === floor && t.state === 'intact')).toBe(false);
    expect(shell.floorTiles.some((t) => t.floor === floor && t.state === 'intact')).toBe(true);
    expect(shell.roofs.some((r) => r.floor === floor && r.state === 'intact')).toBe(false);
    for (let k = 0; k < 350; k++) e.step(1 / 60, audio);
    expect(fallingShell(b)).toBe(b);
    expect(e.world!.remainingFloor(b)).toBe(0);
    const age = e.world!.settledAge(b);
    expect(age).toBeGreaterThan(0);
    e.world!.step(1 / 30);
    expect(e.world!.settledAge(b) - age).toBeCloseTo(1 / 30);
  });
  it('finishes the roll on screen before the fast getaway, including the oblique approach', () => {
    for (const degree of [0, 45, 90, 134, 180, 225, 270, 315]) {
      const { e, cam } = rig((degree * Math.PI) / 180);
      const flight = e.flight!;
      expect(flight.strike, String(degree)).toBeDefined();
      let last = 0,
        maxChange = 0,
        margin = Infinity;
      for (let k = 0; k <= Math.floor((CONTACT + 0.98) * 60); k++) {
        const t = k / 60;
        e.age = t;
        e.frame(cam, 1088, 612);
        const p = flight.sample(t);
        const q = worldToScreen(p.x, p.y, p.elev);
        margin = Math.min(margin, 544 - Math.abs(q.x * cam.zoom - cam.camX), 306 - Math.abs(q.y * cam.zoom - cam.camY));
        const roll = p.fall!.roll!;
        maxChange = Math.max(maxChange, Math.abs(roll - last));
        last = roll;
      }
      expect(margin, String(degree)).toBeGreaterThan(25);
      expect(Math.abs(last)).toBeGreaterThan(2 * Math.PI - 0.18);
      expect(maxChange).toBeLessThan(0.22);
    }
  }, 30000);
  it('widens the ground shadow with the envelope and loses it with height', () => {
    const flight = rig(Math.PI * 1.5).e.flight!;
    function width(t: number) {
      flight.step(t, audio);
      const xs: number[] = [];
      envelopeShade({
        poly(coords: number[]) {
          xs.push(...coords.filter((_, i) => i % 2 === 0));
          return this;
        },
        fill() { return this; },
      } as unknown as Graphics, flight);
      return xs.length ? Math.max(...xs) - Math.min(...xs) : 0;
    }
    expect(width(0.95)).toBe(0);
    const rising = width(1.08);
    expect(rising).toBeGreaterThan(0);
    expect(width(1.75)).toBeGreaterThan(rising * 2);
    expect(width(5.5)).toBe(0);
  });

  it('casts the same four silhouettes through pickup and follows the roll until the shadow fades', () => {
    const { d, e } = rig(0);
    const cast = (recovery: boolean, height: number, roll = 0) => {
      const parts: number[][] = [];
      const g = {
        poly(points: number[]) {
          parts.push(points);
          return this;
        },
        fill() { return this; },
      } as unknown as Graphics;
      const fall = recovery ? { ...e.flight!.sample(2.17).fall!, roll } : undefined;
      dozerShade(g, { ...d, fall, elev: height }, recovery);
      return parts.map(poly => [0, 1].flatMap(axis => {
        const coords = poly.filter((_, i) => i % 2 === axis);
        return [Math.min(...coords), Math.max(...coords)].map(n => +n.toFixed(5));
      }));
    };
    for (const bearing of [0, 90, 134, 180, 270]) {
      d.heading = (bearing * Math.PI) / 180;
      expect(cast(false, 0)).toHaveLength(4);
      expect(cast(true, 0)).toEqual(cast(false, 0));
      expect(cast(true, 6, 1.2)).not.toEqual(cast(true, 6));
      expect(cast(true, 27)).toEqual([]);
    }
  });
  it('keeps the same blade, rollers and roof markings at the first airborne pose', () => {
    const { d, e } = rig(0);
    d.look = {
      livery: 'test',
      wear: 0,
      paint: { body: 0x995a12, roof: 0xffcb36, accent: 0x3a3936, blade: 0x878f91, pattern: 'Chevron' },
    };
    const airborne = e.flight!.sample(2.17).fall;
    // Compare the actual submitted silhouettes, including a raised deck.
    const paint = (lift: boolean) => {
      const shapes: string[] = [];
      const g = {
        poly(points: number[]) {
          shapes.push(points.map((v) => v.toFixed(6)).join(','));
          return this;
        },
        ellipse() {
          return this;
        },
        fill() {
          return this;
        },
      } as unknown as Graphics;
      const machine = { ...d, deckId: 'test', elev: 3, fall: lift ? airborne : undefined };
      if (lift) drawDozer(g, machine);
      else onTracks(undefined, machine, () => drawDozer(g, machine, false, 1, true));
      return shapes.sort();
    };
    for (const bearing of [0, 90, 134, 180, 270]) {
      d.heading = (bearing * Math.PI) / 180;
      const before = paint(false);
      // Each of the seven front-facing rollers has four twelve-sided rings.
      expect(before.filter((p) => p.split(',').length === 24)).toHaveLength(28);
      expect(paint(true)).toEqual(before);
    }
  });
  it('uses one continuous rigid motion for the blade and sling at every bearing', () => {
    const { d, town, cam } = rig(0);
    town.buildings = [];
    let worst = 0;
    for (let degree = 0; degree < 360; degree++) {
      d.heading = (degree * Math.PI) / 180;
      const e = new Encore('Fireworks', town, d, cam, new ParticlePool(), false);
      const flight = e.flight!;
      const p = flight.sample(CONTACT + 0.48);
      const map = flightTransform(p);
      const a = map(p.x, p.y, 1),
        b = map(p.x + 1, p.y + 1, 2);
      worst = Math.max(worst, Math.abs(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) - Math.sqrt(3)));
      expect(Math.abs(p.fall!.roll!)).toBeGreaterThan(0.4);
      expect(p.heading).not.toBe(d.heading);
    }
    expect(worst).toBeLessThan(1e-9);
  }, 30000);
});

it('keeps all 24 camera paths monotonic frame by frame, including resized HUD and a remote roof', () => {
  const { town, d } = rig(0);
  const p = worldToScreen(d.x, d.y);
  for (const name of [...shows, 'Full Clear', 'Mile Zero'] as const) {
    town.victoryFocus = name === 'Mile Zero' ? { x: 42, y: 16, z: 4 } : undefined;
    for (const [width, height] of [
      [1088, 520],
      [420, 360],
      [390, 740],
    ]) {
      const cam = { camX: p.x * 1.15, camY: p.y * 1.15, zoom: 1.15 };
      const e = new Encore(name, town, d, cam, new ParticlePool(), false, width, height);
      const hits = e.bursts.filter((b) => b.target);
      for (let j = 1; j < hits.length; j++) {
        expect(hits[j]!.at - hits[j - 1]!.at, name).toBeGreaterThan(0.31);
      }
      const y0 = height / 2;
      const spot = () => [width / 2 + p.x * cam.zoom - cam.camX, y0 + 50 + p.y * cam.zoom - cam.camY];
      let prev = [width / 2, y0],
        last = cam.zoom,
        worst = 0;
      for (let k = 0; k < e.duration * 60; k++) {
        e.age = k / 60;
        e.frame(cam, width, height + 100);
        const xy = spot();
        if (cam.zoom > last + 1e-9 || !Number.isFinite(cam.zoom)) throw Error(name + ' reversed');
        worst = Math.max(worst, Math.hypot(xy[0] - prev[0], xy[1] - prev[1]));
        prev = xy;
        last = cam.zoom;
      }
      expect(worst, name).toBeLessThan(6);
    }
  }
}, 30000);
