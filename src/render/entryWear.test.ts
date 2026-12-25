import { Graphics } from 'pixi.js';
import { expect, it } from 'vitest';
import '../world/communityBuildings';
import '../world/landmarkPack';
import '../libraries/install';
import './installCityArt';
import { ParticlePool } from '../fx/particles';
import { applyContactDamage, createBuildingFromArchetype } from '../structure/building';
import { facadeDetailSupports } from '../structure/facadeDetails';
import { civicEntry } from './civicFacade';
import { civic } from './civicStyle';
import { facadeDetailCommand } from './facadeDetails';

function count(g: Graphics, color: number) {
  return g.context.instructions.filter(i => i.action === 'fill' && i.data.style.color === color).length;
}

it.each(['branch-library', 'city-hall', 'police-headquarters'])(
  'chips the struck %s step before its portico drops and leaves other steps alone', id => {
    const b = createBuildingFromArchetype(id, 'TEST', 0, 0);
    const style = civic(b)!, fx = new ParticlePool(), g = new Graphics();
    const column = style.start + Math.floor(style.width / 2);
    const c = b.grid[0][column][b.d - 1];
    const paint = () => {
      g.clear();
      civicEntry(b, 99)?.draw(g, 1);
      return count(g, 0x49382e);
    };
    const clean = paint();
    applyContactDamage(b, b.grid[0][0][b.d - 1], 5, 0, -1, fx, []);
    expect(paint()).toBe(clean);
    applyContactDamage(b, c, c.maxHp * .25, 0, -1, fx, []);
    expect(c.state).toBe('intact');
    expect(paint()).toBe(clean + 1);
    applyContactDamage(b, c, c.maxHp * .35, 0, -1, fx, []);
    expect(civicEntry(b, 99)).toBeUndefined();
    expect(paint()).toBe(0);
    g.destroy(true);
  },
);

it.each(['boarding-house', 'farmhouse-rear-wing', 'neighborhood-theater', 'river-mart'])(
  'marks the %s porch or marquee once per struck support and drops it with the mount', id => {
    const b = createBuildingFromArchetype(id, 'TEST', 0, 0);
    const d = b.facadeDetails.find(d => d.kind === 'porch' || d.kind === 'marquee')!;
    const [c] = facadeDetailSupports(b, d);
    const fx = new ParticlePool(), g = new Graphics();
    const paint = () => {
      g.clear();
      facadeDetailCommand(b, d)?.run(g);
      return count(g, 0x242526);
    };
    expect(paint()).toBe(0);
    applyContactDamage(b, c, c.maxHp * .25, 0, -1, fx, []);
    expect(paint()).toBe(1);
    applyContactDamage(b, c, c.maxHp * .35, 0, -1, fx, []);
    expect(paint()).toBe(1);
    c.state = 'gone';
    expect(paint()).toBe(0);
    g.destroy(true);
  },
);
