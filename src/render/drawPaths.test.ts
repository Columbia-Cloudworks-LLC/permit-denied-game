import { glazing } from "./glazing";
import { illuminate, sideLight } from "./lighting";
import { Graphics } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { defaultDebugView } from '../debug/view';
import { ParticlePool } from '../fx/particles';
import { applyCellDamage, createBuildingFromArchetype } from '../structure/building';
import type { GroundKind, GroundMark } from '../structure/types';
import { SOILS } from '../world/climate';
import { trackColor } from '../world/groundCondition';
import { getBuildingSurfaces } from './buildingSurfaces';
import { PAL } from './drawIso';
import { drawFaceCracks, drawWallSpan } from './facadeDraw';
import { facadeDetailCommand } from './facadeDetails';
import { facadeDetailSupports } from '../structure/facadeDetails';
import { interiorCmds } from './interiorDraw';
import { drawForestMass } from './forestCanopy';
import { drawCover, drawRoadFinish, drawGroundMark } from './groundDraw';
import { shade } from './palette';
import { drawRoofBay } from './roofDraw';
import { siloCommands } from './silos';

/** Fill colours a Graphics recorded, in draw order. */
function fills(g: Graphics): number[] {
  return g.context.instructions
    .filter(i => i.action !== "stroke").map(i => i.action === "texture" ? i.data.style : i.data.style.color);
}

function draw(run: (g: Graphics) => void): number[] {
  const g = new Graphics();
  run(g);
  return fills(g);
}

describe('glass buildings', () => {
  const greenhouse = createBuildingFromArchetype('greenhouse', 'GREENHOUSE', 0, 0);

  it('draws curtain walls as tinted glass split by metal mullions at every cell', () => {
    const span = getBuildingSurfaces(greenhouse).walls.find((s) => s.dir === 'south')!;
    const colors = draw((g) => drawWallSpan(g, greenhouse, span, 1));
    const cells = span.gx1 - span.gx0 + 1;
    expect(colors).toContain(glazing(greenhouse, "south", span.floor, span.gx0).base);
    // One mullion per cell edge plus three transoms.
    expect(colors.filter((c) => c === PAL.metal).length).toBeGreaterThanOrEqual(cells + 1 + 3);
  });

  it('shows the roof frame through a glass roof', () => {
    const roof = greenhouse.roofs[0]!;
    expect(roof.material).toBe('glass');
    const colors = draw((g) => drawRoofBay(g, greenhouse, roof, 1));
    expect(colors).toContain(PAL.glassLit);
    expect(colors).toContain(PAL.roofMetal);
  });
});

describe('storefront glazing', () => {
  const bakery = createBuildingFromArchetype('bakery', 'BAKERY', 0, 0);
  const detail = bakery.facadeDetails.find((d) => d.kind === 'display-glazing')!;
  const panes = () => bakery.cells.filter((c) => c.cladding && c.floor === detail.floor);

  it('glints on intact panes, cracks damaged ones and clears the backing behind broken panes', () => {
    const intact = draw((g) => facadeDetailCommand(bakery, detail)!.run(g));
    expect(intact).toContain(0x759da1);
    expect(intact).toContain(0x9bb7b8);
    expect(intact).not.toContain(0x36464a);
    for (const cell of panes()) cell.cladding!.hp = cell.cladding!.maxHp / 2;
    expect(draw((g) => facadeDetailCommand(bakery, detail)!.run(g))).toContain(0x36464a);
    for (const cell of panes()) cell.cladding!.hp = 0;
    const broken = draw((g) => facadeDetailCommand(bakery, detail)!.run(g));
    expect(broken).toContain(0x293435);
    expect(broken).not.toContain(0x759da1);
    expect(intact).toContain(0x333f40);
    expect(broken).not.toContain(0x333f40);
  });
});

it.each(['north', 'west'] as const)('shows an early hit on the inner face of the %s wall', side => {
  const b = createBuildingFromArchetype('elementary-school-coral', 'CORAL', 0, 0);
  const cell = b.cells.find(c => !c.floor && c.exterior[side] && !c.exterior.south && !c.exterior.east && !c.cladding)!;
  const stubs = () => draw(g => {
    for (const cmd of interiorCmds(b, 1, { reveal: true })) if (cmd.kind === 'stub') cmd.run(g);
  });
  const clean = stubs();
  applyCellDamage(b, cell, cell.maxHp * .25, 0, 1, new ParticlePool(), []);
  expect(cell.state).toBe('intact');
  expect(stubs().length).toBeGreaterThan(clean.length);
});

it('shows the first hit on recessed steps before the entrance fails', () => {
  const b = createBuildingFromArchetype('elementary-school-coral', 'CORAL', 0, 0);
  const steps = b.facadeDetails.find(d => d.kind === 'entry-steps')!;
  const door = facadeDetailSupports(b, steps).find(c => c.doorS)!;
  const paint = () => draw(g => facadeDetailCommand(b, steps)!.run(g));
  const clean = paint();
  applyCellDamage(b, door, door.maxHp * .25, 0, -1, new ParticlePool(), []);
  expect(door.state).toBe('intact');
  expect(paint().length).toBeGreaterThan(clean.length);
});

it('shows hits on a shutter before the whole door cracks', () => {
  const b = createBuildingFromArchetype('warehouse', 'WAREHOUSE', 0, 0);
  const door = b.facadeDetails.find(d => d.kind === 'roll-up-door')!;
  const c = facadeDetailSupports(b, door)[0]!;
  const colors = () => draw(g => facadeDetailCommand(b, door)!.run(g));
  expect(colors()).not.toContain(0xcab490);
  applyCellDamage(b, c, (c.cladding?.hp ?? 0) + c.maxHp * .25, 0, -1, new ParticlePool(), []);
  expect(c.state).toBe('intact');
  expect(colors()).toContain(0xcab490);
});

it('keeps a second hit visible after the glass has already broken', () => {
  const b = createBuildingFromArchetype('bakery', 'BAKERY', 0, 0);
  const c = b.cells.find(c => !c.floor && c.cladding?.material === 'glass' && c.role !== 'column')!;
  const colors = () => draw(g => {
    for (const cmd of interiorCmds(b, 1)) if (cmd.kind === 'stub') cmd.run(g);
  });
  const fx = new ParticlePool();
  applyCellDamage(b, c, c.cladding!.hp, 0, -1, fx, []);
  const stripped = colors();
  applyCellDamage(b, c, c.maxHp * .5, 0, -1, fx, []);
  expect(c.state).toBe('cracked');
  const bent = colors();
  expect(bent.length).toBeGreaterThan(stripped.length);
  expect(bent).toContain(illuminate(PAL.crack, sideLight(0, 1), .68));
});

it('repaints blade scrapes and deeper fractures while the same wall still stands', () => {
  const b = createBuildingFromArchetype('ranch', 'RANCH', 0, 0);
  const c = b.cells.find(c => !c.floor && !c.cladding && c.exterior.south)!;
  const particles = new ParticlePool();
  const marks = () => {
    const span = getBuildingSurfaces(b).walls.find(s => !s.floor && s.dir === 'south' &&
      s.gy0 === c.gy && s.gx0 <= c.gx && c.gx <= s.gx1)!;
    return draw(g => drawWallSpan(g, b, span, 1)).filter(color => color === PAL.crack).length;
  };
  const hit = (fraction: number) => applyCellDamage(b, c, fraction * c.maxHp, 0, -1, particles, []);
  const clean = marks(), first = b.visualRevision;
  hit(.2);
  expect(c.state).toBe('intact');
  expect(b.visualRevision).toBeGreaterThan(first);
  expect(marks()).toBeGreaterThan(clean);
  const scuffed = b.visualRevision;
  hit(.05);
  expect(b.visualRevision).toBe(scuffed);
  hit(.35);
  expect(c.state).toBe('cracked');
  const cracked = marks(), second = b.visualRevision;
  hit(.21);
  expect(c.state).toBe('cracked');
  expect(b.visualRevision).toBeGreaterThan(second);
  expect(marks()).toBeGreaterThan(cracked);
});

describe('silos', () => {
  const elevator = createBuildingFromArchetype('grain-elevator', 'ELEVATOR', 0, 0);

  it('draws each standing silo as one sorted assembly with its feed chute', () => {
    const silos = elevator.silos!.length;
    expect(silos).toBeGreaterThan(0);
    const view = defaultDebugView();
    expect(siloCommands(elevator, view)).toHaveLength(silos * 2);
    view.details = false;
    expect(siloCommands(elevator, view)).toHaveLength(silos);
    view.walls = false;
    view.roofs = false;
    expect(siloCommands(elevator, view)).toHaveLength(0);
  });

  it('cuts a silo off at the inspected floor and drops it once gone', () => {
    const view = defaultDebugView();
    const full = draw((g) => siloCommands(elevator, view)[0]!.run(g)).length;
    view.maxFloor = 0;
    expect(draw((g) => siloCommands(elevator, view)[0]!.run(g)).length).toBeLessThan(full);
    elevator.silos![0]!.phase = 'gone';
    expect(siloCommands(elevator, defaultDebugView())).toHaveLength((elevator.silos!.length - 1) * 2);
  });
});

describe('forest masses', () => {
  const mass = { x: 0, y: 0, w: 6, d: 2 };

  it('thins broadleaf woods to bare thickets in winter and snows on pines', () => {
    const winterOak = draw((g) => drawForestMass(g, { ...mass, species: 'oak' }, 'winter'));
    expect(winterOak).toContain(illuminate(0x736757, .58));
    expect(winterOak.length).toBeGreaterThan(draw((g) => drawForestMass(g, { ...mass, species: 'oak' }, 'summer')).length);
    expect(draw((g) => drawForestMass(g, { ...mass, species: 'pine' }, 'winter'))).toContain(illuminate(0xb9c8c7, .58));
    expect(draw((g) => drawForestMass(g, { ...mass, species: 'pine' }, 'summer'))).toContain(illuminate(0x347850, .58));
    expect(draw((g) => drawForestMass(g, { ...mass, species: 'oak' }, 'autumn'))).toContain(illuminate(0xa85a28, .58));
    expect(draw((g) => drawForestMass(g, { ...mass, species: 'oak' }, 'spring'))).toContain(illuminate(0x6a9a44, .58));
  });
});

describe('ground marks', () => {
  const mark = (kind: GroundKind, material: GroundMark['material'] = 'concrete'): GroundMark =>
    ({ x: 0, y: 0, w: 1, d: 0.4, heading: 0.3, kind, material, seed: 1, alpha: 0.5 });

  it('colours chips by material and season tracks by season', () => {
    expect(draw((g) => drawGroundMark(g, mark('chip', 'wood')))).toEqual([PAL.woodDark]);
    expect(draw((g) => drawGroundMark(g, mark('splinter', 'brick')))).toEqual([PAL.brickDark]);
    expect(draw((g) => drawGroundMark(g, mark('chip', 'metal')))).toEqual([PAL.metalDark]);
    expect(draw((g) => drawGroundMark(g, mark('chip', 'glass')))).toEqual([PAL.concreteDark]);
    const packed = trackColor('snow', SOILS['dark-loam']);
    expect(draw((g) => drawGroundMark(g, mark('season-track'), 'winter'))).toEqual([packed, shade(packed, 0.62)]);
    expect(draw((g) => drawGroundMark(g, mark('season-track'), 'summer'))[0]).toBe(SOILS['dark-loam'].track);
    expect(draw(g => drawGroundMark(g, mark('dust', 'brick')))).toEqual([0xb88f7c, 0xb88f7c]);
    expect(draw(g=>drawGroundMark(g,mark('oil')))).toEqual([0x1a1814,0x1a1814]);
    for (const kind of ['scrape', 'crack', 'glass'] as const) {
      expect(draw((g) => drawGroundMark(g, mark(kind)))).toHaveLength(1);
    }
  });

  it('draws a large blast fracture as branching cuts without painting a black square',()=>{
    const slab = {...mark('crack'),w:3.4,d:3.4};
    const cuts = draw(g=>drawGroundMark(g,slab));
    expect(cuts.length).toBeGreaterThan(12);
    expect(cuts).toEqual(draw(g=>drawGroundMark(g,slab)));
    expect(draw(g=>drawGroundMark(g,slab,'winter'))).not.toEqual(cuts);
  });

  it('presses grouser grooves into a tread in its surface tint', () => {
    const mud = 0x2a1f12;
    expect(draw((g) => drawGroundMark(g, { ...mark('tire'), tint: mud }))).toEqual([mud, shade(mud, 0.62)]);
  });
});

describe('facade fractures', () => {
  const strokes = (g: Graphics) => g.context.instructions.filter((i) => i.action === 'stroke').length;

  it('draws one stable spalled fracture per cracked cell on either face', () => {
    const ranch = createBuildingFromArchetype('ranch', 'CRACK', 0, 0);
    for (const dir of ['south', 'east'] as const) {
      const span = { ...getBuildingSurfaces(ranch).walls.find((s) => s.dir === dir)!, visual: 'cracked' as const };
      const cells = dir === 'south' ? span.gx1 - span.gx0 + 1 : span.gy1 - span.gy0 + 1;
      const g = new Graphics();
      drawWallSpan(g, ranch, span, 1);
      expect(strokes(g)).toBe(cells);
      expect(fills(g).filter((c) => c === PAL.crack)).toHaveLength(cells);
    }
    const once = new Graphics(), twice = new Graphics();
    drawFaceCracks(once, 2, 7, 0, 0, 2, 0, 0, 2, 1);
    drawFaceCracks(twice, 2, 7, 0, 0, 2, 0, 0, 2, 1);
    expect({ ...once.bounds }).toEqual({ ...twice.bounds });
  });
});

describe('environment paint', () => {
  it('wears short street samples but leaves junctions, deck and lane paint alone', () => {
    const ribbon = { x: 5, y: 4, w: 2.2, d: 4, z: 0, heading: 0.3, color: 0, kind: 'pavement' } as const;
    expect(draw(g => drawRoadFinish(g, ribbon)).length).toBeGreaterThanOrEqual(2);
    for (const kind of ['mark', 'deck'] as const) {
      expect(draw(g => drawRoadFinish(g, { ...ribbon, kind }))).toEqual([]);
    }
    const poly = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }];
    expect(draw(g => drawRoadFinish(g, { ...ribbon, poly }))).toEqual([]);
    expect(draw(g => drawRoadFinish(g, { ...ribbon, kind: 'shoulder', poly }))).toEqual([]);
  });

  it('keeps family chalk and formal plantings distinct, repeatable and buried under snow', () => {
    const patch = { x: 0, y: 0, w: 14, d: 12, z: 0, heading: 0, seed: 3, cover: 'grass' } as const;
    const yard = (family: boolean, snow = false) => draw(g => drawCover(g,
      { ...patch, parcel: { heading: Math.PI / 2, family } }, snow ? 'snow' : 'clear'));
    expect(yard(true)).toEqual(yard(true));
    expect(yard(true)).toContain(0xcd7971);
    expect(yard(false)).toContain(0xeb8990);
    expect(yard(false)).not.toContain(0xcd7971);
    expect(yard(true, true)).toEqual(yard(false, true));
  });
});
