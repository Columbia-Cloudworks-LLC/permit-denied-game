// Production compilation with a private probe. Never installed by vite.config.ts.
import { build } from 'vite';
import { existsSync } from 'node:fs';
const tag = process.argv[2];
if (!tag || !/^[\w-]+$/.test(tag)) throw Error('Specify a fresh build tag');
const outDir = 'artifacts/chaos/build-' + tag;
if (existsSync(outDir)) throw Error('Choose a fresh build tag');
const plugin = {
  name: 'maximum-chaos-local-only',
  enforce: 'pre',
  transform(code, id) {
    const replace = (marker, injection) => {
      if (code.split(marker).length !== 2) throw Error('Probe drift in ' + id + ' at ' + marker);
      code = code.replace(marker, marker + injection);
    };
    if (id.endsWith('/src/game/responseKit.ts')) {
      return code + `
import { applyCellDamage } from '../structure/building';
import { armFuse, lightGroundFire } from '../sim/fuse';
window.chaosTools = { applyCellDamage, armFuse, lightGroundFire };`;
    }
    if (id.endsWith('/src/sim/debris.ts')) {
      replace('town.rubble.push(r);', 'town.created = (town.created ?? 0) + 1;');
      replace('const idx = town.rubble.indexOf(r);', 'if (idx >= 0) town.crushed = (town.crushed ?? 0) + 1;');
      replace('town.pile.addMass(spawn.x, spawn.y, budget, spawn.material);', 'town.diverted = (town.diverted ?? 0) + 1;');
      return code;
    }
    if (id.endsWith('/src/sim/worldSim.ts')) {
      replace('town.pile.addMass(frag.x, frag.y, frag.mass, frag.material);', 'town.diverted = (town.diverted ?? 0) + 1;');
      return code;
    }
    if (id.endsWith('/src/render/WorldRenderer.ts')) {
      replace('const frame = this.beginDraw(town, dozer, particles, birds, dt, showPlayer);', 'this.issuedParticles = this.fallingShells = 0;');
      replace('private pushCoreCollapse(frame: RenderFrame, b: Building, bw: number, bd: number): void {', 'this.fallingShells++;');
      replace('const pad = p.plume || p.shape === \'sheet\' ? 2 : .3;', '');
      replace('base, base + p.z + pad)) return;', 'this.issuedParticles++;');
      return code;
    }
  },
};
await build({ plugins: [plugin], build: { outDir }, logLevel:'warn' });
