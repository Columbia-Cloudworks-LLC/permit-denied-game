import { describe, expect, it } from 'vitest';
import { authorityProfile } from '../game/authority';
import { CAMPAIGN_LEVELS } from '../game/campaign';
import { BLACKOUT, FIRE, FIREBALL, SIM_DT } from '../game/constants';
import { blastFlash } from '../render/lighting';
import { ParticlePool } from '../fx/particles';
import { applyCellDamage, createBuildingFromArchetype } from '../structure/building';
import { cellCenter, cellPresent, type Building, type WorldEvent } from '../structure/types';
import { createDozer, type Dozer } from '../vehicle/dozer';
import { resetPropIds, spawnAsset } from '../world/catalog';
import { createTown, type Town } from '../world/town';
import { createAuthority } from './authority';
import { destroyProp } from './assets';
import { armFuse, hazardsOf } from './fuse';
import { blazeSeconds, douse, igniteCell, stepHazards, wetness } from './hazards';
import { stepWorld } from './worldSim';

interface Rig { town: Town; dozer: Dozer; particles: ParticlePool; events: WorldEvent[]; cash: number }

/** An empty lot under a clear sky, the dozer parked far from everything. */
function lot(): Rig {
  resetPropIds();
  const town = createTown();
  town.buildings = [];
  town.props = [];
  town.vehicles = [];
  town.rubble = [];
  town.weather = { ...town.weather, kind: 'clear', condition: 'clear', intensity: 1 };
  return { town, dozer: createDozer(-200, -200, 0), particles: new ParticlePool(), events: [], cash: 0 };
}

function run(rig: Rig, seconds: number): void {
  for (let i = 0; i < Math.round(seconds / SIM_DT); i++) rig.cash += stepHazards(rig.town, rig.dozer, rig.particles, rig.events, SIM_DT);
}

function pump(rig: Rig, x: number, y: number) {
  const prop = spawnAsset('fuel-pump', x, y);
  rig.town.props.push(prop);
  return prop;
}

function building(rig: Rig, archetype: Parameters<typeof createBuildingFromArchetype>[0], x: number, y: number): Building {
  const b = createBuildingFromArchetype(archetype, 'TEST', x, y);
  rig.town.buildings.push(b);
  return b;
}

const fireballs = (rig: Rig) => rig.events.filter(e => e.kind === 'fireball');
const timber = (b: Building) => b.cells.filter(cell => cell.material === 'wood' && cellPresent(cell));

describe('fuel fireballs', () => {
  it('uses the current wall, direction and cladding even when a fuse prepared an earlier footprint', () => {
    const detonate = (cold: boolean) => {
      const r = lot(), b = building(r, 'warehouse', 12, 8);
      const fuse = armFuse(r.town, 11, 11, 'pump', -1, 0, false);
      run(r, .2);
      expect(fireballs(r)).toHaveLength(0);
      expect(r.cash).toBe(0);
      b.x -= 1;
      fuse.dirX = 1;
      const skin = b.cells.find(c => c.cladding)?.cladding;
      if (skin) skin.hp *= .5;
      // A copied fuse has no prepared state. Make its very next tick impact.
      fuse.t = SIM_DT * .5;
      if (cold) r.town.hazards!.fuses[0] = { ...fuse };
      run(r, SIM_DT);
      expect(fireballs(r)).toHaveLength(1);
      return [r.cash, b.cells.map(c => [c.hp, c.state, c.burning, c.cladding?.hp]), r.events.map(e => e.kind)];
    };
    expect(detonate(false)).toEqual(detonate(true));
  });

  it('hisses on a fuse before it goes up', () => {
    const rig = lot(), p = pump(rig, 10, 10);
    destroyProp(rig.town, p, rig.particles, rig.events, 9, 10.2);
    expect(rig.events.some(e => e.kind === 'fuse')).toBe(true);
    expect(rig.events.some(e => e.kind === 'blast')).toBe(false);
    run(rig, FIREBALL.fuse - 0.1);
    expect(fireballs(rig)).toHaveLength(0);
    run(rig, 0.2);
    expect(fireballs(rig)).toHaveLength(1);
    expect(rig.town.marks.some(mark => mark.kind === 'scorch')).toBe(true);
    expect(rig.town.hazards!.flash).toBeGreaterThan(0);
  });

  it('vents the way the prop was pushed', () => {
    const rig = lot(), p = pump(rig, 10, 10);
    const cx = p.x + p.w / 2, cy = p.y + p.d / 2;
    const ahead = spawnAsset('mailbox', cx + 2.6, cy), behind = spawnAsset('mailbox', cx - 2.6, cy);
    for (const box of [ahead, behind]) { box.x -= box.w / 2; box.y -= box.d / 2; box.hp = box.maxHp = 1000; rig.town.props.push(box); }
    // Struck from the west: pushed east.
    destroyProp(rig.town, p, rig.particles, rig.events, cx - 1, cy);
    run(rig, FIREBALL.fuse + 0.1);
    expect(1000 - ahead.hp).toBeGreaterThan((1000 - behind.hp) * 1.5);
  });

  it('cooks off the next pump along, and the one after', () => {
    const rig = lot();
    const pumps = [10, 12.4, 14.8].map(x => pump(rig, x, 10));
    destroyProp(rig.town, pumps[0]!, rig.particles, rig.events, 9, 10.2);
    run(rig, FIREBALL.fuse + 2);
    expect(pumps.every(p => p.broken)).toBe(true);
    expect(fireballs(rig)).toHaveLength(3);
    expect(rig.town.hazards!.fuses).toHaveLength(0);
  });

  it('blows out the wall beside it and pays for the cells', () => {
    const rig = lot(), b = building(rig, 'warehouse', 12, 8);
    const before = b.cells.filter(cellPresent).length;
    // A trailer hard against the west wall, shoved into it.
    const bowser = spawnAsset('fuel-bowser', 9.2, 9);
    rig.town.props.push(bowser);
    destroyProp(rig.town, bowser, rig.particles, rig.events, 8, 9.5);
    run(rig, FIREBALL.fuse + 0.1);
    expect(b.cells.filter(cellPresent).length).toBeLessThan(before - 3);
    expect(rig.cash).toBeGreaterThan(0);
  });

  it('breaches the tank under a canopy once, however many pumps go', () => {
    const rig = lot(), canopy = building(rig, 'service-station-canopy', 10, 10);
    expect(canopy.canopy).toBe(true);
    const mid = { x: canopy.x + canopy.w * canopy.cellSize / 2, y: canopy.y + canopy.d * canopy.cellSize / 2 };
    const a = pump(rig, mid.x - 1.2, mid.y), b = pump(rig, mid.x + 1.2, mid.y);
    destroyProp(rig.town, a, rig.particles, rig.events, mid.x - 3, mid.y);
    run(rig, FIREBALL.fuse + 3);
    expect(b.broken).toBe(true);
    // Two pumps and one tank.
    expect(fireballs(rig)).toHaveLength(3);
    expect(fireballs(rig).filter(e => e.mag > 1.8 + FIREBALL.kinds.pump.power + 0.01)).toHaveLength(1);
  });

  it('heats the dozer and leaves it where it stands', () => {
    const rig = lot(), p = pump(rig, 10, 10);
    rig.dozer.x = 11.5; rig.dozer.y = 10.2;
    destroyProp(rig.town, p, rig.particles, rig.events, 9, 10.2);
    run(rig, FIREBALL.fuse + 0.1);
    expect(rig.dozer.heat).toBeGreaterThan(5);
    expect([rig.dozer.x, rig.dozer.y, rig.dozer.vx, rig.dozer.vy, rig.dozer.track]).toEqual([11.5, 10.2, 0, 0, 0]);
    // Standing in the burning fuel keeps cooking the engine.
    const after = rig.dozer.heat;
    run(rig, 1);
    expect(rig.dozer.heat).toBeGreaterThan(after + FIRE.dozerHeat * 0.8);
  });
});

describe('fire', () => {
  it('burns timber and nothing else', () => {
    const rig = lot(), house = building(rig, 'cottage', 10, 10), shed = building(rig, 'warehouse', 30, 10);
    expect(timber(house).length).toBeGreaterThan(0);
    for (const b of [house, shed]) for (const cell of b.cells) igniteCell(rig.town, b, cell, 10);
    expect(house.cells.some(cell => cell.burning)).toBe(true);
    expect([...house.cells, ...shed.cells].some(cell => cell.burning && cell.material !== 'wood')).toBe(false);
  });

  it('halves a burning cell\'s resistance', () => {
    const rig = lot(), house = building(rig, 'cottage', 10, 10);
    const [a, b] = timber(house).filter(cell => !cell.cladding?.hp);
    expect(b).toBeDefined();
    igniteCell(rig.town, house, a!, 10);
    applyCellDamage(house, a!, 4, 1, 0, rig.particles, []);
    applyCellDamage(house, b!, 4, 1, 0, rig.particles, []);
    expect(a!.maxHp - a!.hp).toBeCloseTo((b!.maxHp - b!.hp) * FIRE.weakness);
  });

  it('spreads inside its building, stops beyond radiant range, and is out in fifteen seconds', () => {
    const rig = lot(), house = building(rig, 'cottage', 10, 10);
    const next = building(rig, 'cottage', 10 + house.w * house.cellSize + 1.6, 10);
    const seconds = blazeSeconds(rig.town, hazardsOf(rig.town));
    expect(seconds).toBeGreaterThanOrEqual(FIRE.minSeconds);
    expect(seconds).toBeLessThanOrEqual(FIRE.maxSeconds);
    igniteCell(rig.town, house, timber(house)[0]!, seconds);
    let most = 0;
    for (let t = 0; t < FIRE.maxSeconds + 0.5; t += 0.5) {
      run(rig, 0.5);
      most = Math.max(most, rig.town.hazards!.fires.length);
      expect(next.cells.some(cell => cell.burning)).toBe(false);
    }
    expect(most).toBeGreaterThan(1);
    expect(rig.town.hazards!.fires).toHaveLength(0);
    expect(house.cells.some(cell => cell.burning)).toBe(false);
    expect(rig.cash).toBeGreaterThan(0);
  });

  it('is cut short by rain and snow', () => {
    expect(wetness({ kind: 'clear', intensity: 1 })).toBe(0);
    expect(wetness({ kind: 'downpour', intensity: 1.6 })).toBeGreaterThan(wetness({ kind: 'rain', intensity: 1 }));
    expect(wetness({ kind: 'flurries', intensity: 1.5 })).toBeGreaterThan(wetness({ kind: 'flurries', intensity: 1 }));
    const rig = lot();
    rig.town.weather = { ...rig.town.weather, kind: 'rain' };
    for (let i = 0; i < 20; i++) expect(blazeSeconds(rig.town, hazardsOf(rig.town))).toBeLessThan(FIRE.maxSeconds * 0.65);
  });

  it('is lit by burning fuel on the ground', () => {
    const rig = lot(), house = building(rig, 'cottage', 10, 10);
    const cell = timber(house).find(c => c.floor === 0)!, at = cellCenter(house, cell);
    armFuse(rig.town, at.x, at.y - 0.6, 'pump', 0, 0, true);
    run(rig, 1.5);
    expect(house.cells.some(c => c.burning) || !cellPresent(cell)).toBe(true);
  });
});

describe('command HQ fuel', () => {
  it('parks a fuel trailer within reach of the HQ wall', () => {
    let checked = 0;
    for (const index of [1, 4, 7]) {
      const town = createTown({ district: 'd30', seed: 19, campaign: CAMPAIGN_LEVELS[index - 1]! });
      const authority = createAuthority(town, authorityProfile(index, { challenge: true }));
      const hq = authority.hq;
      if (!hq) continue;
      checked++;
      const bowser = town.props.find(p => p.assetId === 'fuel-bowser');
      expect(bowser, `county ${index}`).toBeDefined();
      const cx = bowser!.x + bowser!.w / 2, cy = bowser!.y + bowser!.d / 2;
      const gap = Math.hypot(
        Math.max(hq.x - cx, 0, cx - (hq.x + hq.w * hq.cellSize)),
        Math.max(hq.y - cy, 0, cy - (hq.y + hq.d * hq.cellSize)),
      );
      expect(gap).toBeLessThan(FIREBALL.kinds.bowser.radius * 0.6);
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe('regional hazards', () => {
  /** Step the whole world, so structures hand their ruptures to the hazards. */
  function world(rig: Rig, seconds: number): void {
    for (let i = 0; i < Math.round(seconds / SIM_DT); i++) {
      const out = stepWorld(rig.town, rig.dozer, rig.particles, SIM_DT);
      rig.cash += out.cash;
      rig.events.push(...out.events);
    }
  }

  it('flashes a grain bin\'s dust over when it loses its footing, and throws the roof', () => {
    const rig = lot(), elevator = building(rig, 'grain-elevator', 10, 10);
    const silo = elevator.silos![0]!;
    for (const cell of elevator.cells) if (cell.silo?.id === silo.definition.id) applyCellDamage(elevator, cell, 9999, 1, 0, rig.particles, []);
    world(rig, FIREBALL.siloDelay + 0.2);
    expect(silo.phase).not.toBe('standing');
    expect(fireballs(rig)).toHaveLength(1);
    // Roof sheets in the air and on the ground, and no burning fuel left behind.
    expect(rig.particles.items.some(p => p.alive && p.kind === 'metal' && p.size >= 2 && p.z > 4.5)).toBe(true);
    expect(rig.town.rubble.some(r => r.skin === 'roofing')).toBe(true);
    expect(rig.town.hazards!.pools).toHaveLength(0);
  });

  it('leaves a propane tank burning for the full fifteen seconds', () => {
    const rig = lot(), tank = spawnAsset('propane-tank', 10, 10);
    rig.town.props.push(tank);
    destroyProp(rig.town, tank, rig.particles, rig.events, 9, 10.2);
    run(rig, FIREBALL.fuse + 0.1);
    expect(fireballs(rig)).toHaveLength(1);
    expect(rig.town.hazards!.pools[0]!.t).toBeGreaterThan(FIRE.maxSeconds - 0.5);
    run(rig, FIRE.maxSeconds);
    expect(rig.town.hazards!.pools).toHaveLength(0);
  });

  it('puts fires out where a water tower comes down', () => {
    const rig = lot(), tower = building(rig, 'elevated-water-tower', 10, 10);
    const mid = { x: tower.x + tower.w * tower.cellSize / 2, y: tower.y + tower.d * tower.cellSize / 2 };
    const house = building(rig, 'cottage', mid.x + 2, mid.y - 1);
    for (const cell of tower.cells) applyCellDamage(tower, cell, 9999, 1, 0, rig.particles, []);
    let lit = false;
    for (let t = 0; t < 12 && tower.elevatedTank!.phase !== 'gone'; t += 0.25) {
      // Keep the cottage alight until the tank lands.
      for (const cell of timber(house)) lit = igniteCell(rig.town, house, cell, 30) || lit;
      world(rig, 0.25);
    }
    expect(lit).toBe(true);
    expect(tower.elevatedTank!.phase).toBe('gone');
    expect(rig.town.hazards!.fires.filter(f => Math.hypot(cellCenter(house, f.cell).x - mid.x, cellCenter(house, f.cell).y - mid.y) < 3)).toHaveLength(0);
  });

  it('douses fires and burning fuel inside its radius only', () => {
    const rig = lot(), near = building(rig, 'cottage', 10, 10), far = building(rig, 'cottage', 40, 10);
    for (const b of [near, far]) igniteCell(rig.town, b, timber(b)[0]!, 10);
    expect(douse(rig.town, 11, 11, 6, rig.particles)).toBe(1);
    expect(near.cells.some(cell => cell.burning)).toBe(false);
    expect(far.cells.some(cell => cell.burning)).toBe(true);
  });

  it('blacks out streetlights and buildings round a blown transformer', () => {
    const rig = lot(), transformer = spawnAsset('transformer', 20, 20);
    const nearLight = spawnAsset('light', 26, 20), farLight = spawnAsset('light', 20 + BLACKOUT.radius + 6, 20);
    rig.town.props.push(transformer, nearLight, farLight);
    const near = building(rig, 'cottage', 24, 24), far = building(rig, 'cottage', 20 + BLACKOUT.radius + 10, 24);
    const revision = near.visualRevision;
    destroyProp(rig.town, transformer, rig.particles, rig.events, 19, 20);
    expect(rig.events.some(e => e.kind === 'blackout')).toBe(true);
    expect([nearLight.dark, farLight.dark]).toEqual([true, undefined]);
    expect([near.powerOut, far.powerOut]).toEqual([true, undefined]);
    expect(near.visualRevision).toBeGreaterThan(revision);
    expect(rig.town.hazards!.flashTint).toBe('arc');
    expect(blastFlash(1, 'on', 'arc')!.color).not.toBe(blastFlash(1, 'on')!.color);
    expect(blastFlash(1, 'off')).toBeNull();
  });
});
