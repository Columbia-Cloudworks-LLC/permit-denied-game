import type { Graphics } from 'pixi.js';
import type { Prop, Rubble } from '../../structure/types';
import { drawOrientedGround } from '../../render/drawIso';
import { bar } from './scrap';
import { paint, steel, silver, cream, supply, hot } from './art';

const soot = 0x273336,
  rust = 0xa46038;
type Finish = [string, number];
const salvage: Record<string, Finish> = {};
function group(form: string, color: number, assets: string) {
  for (const id of assets.split(' ')) salvage[id] = [form, color];
}
group('gate', steel, 'chain-link-gate propane-exchange-cage clothesline swing-set');
group('stripe', hot, 'barricade stop-sign traffic-barrel');
group('sign', 0x166573, 'billboard');
group('sign', paint, 'parked-school-bus play-tower');
group('pipe', 0x6c7850, 'fuel-bowser propane-tank farm-cistern');
group('pipe', 0xb3402b, 'fire-hydrant');
group('pipe', 0x52718a, 'water-trailer rain-barrel');
group('pole', silver, 'light camera mailbox');
group('branch', 0x87603e, 'power-pole');
group('box', 0x7a928a, 'switchyard-bay utility-cabinet');
group('box', 0xc2c9c4, 'backup-generator hvac ice-merchandiser');
group('box', 0x3d6973, 'vending grease-trap recycling-bin');
group('plate', 0x455458, 'trash-can dumpster-corral');
group('plate', 0xd48645, 'farm-implement');
group('plate', 0x292f32, 'tires');
group('slab', 0xb5b4a9, 'jersey-barrier birdbath');
group('slab', 0xafa280, 'sandbag-wall');
group('slab', 0x9d9688, 'bridge-pier');
group('slab', 0xae6140, 'fire-pit');
group('board', 0xb47743, 'crate-stack woodpile lumber shed fence raised-bed picnic-table');
group('board', 0x9d7f5e, 'pallet-stack weathered-fence garden-shed');
group('board', 0xd3b773, 'sawhorse hay-bale-round');
group('board', 0xc5bca2, 'picket-fence patio-chair');
group('board', 0xc7593d, 'kayak-rack sofa');
group('leaf', 0x75833d, 'foundation-bed shrub hedge oak-shrub topiary');
group('branch', 0x916739, 'sapling oak oak-sapling mature-tree');
group('glass', 0x8fbcb8, 'greenhouse');

export function identifySalvage(r: Rubble, p: Prop) {
  const type = salvage[p.assetId];
  if (!type || r.skin !== 'default') return;
  const manifold = p.w === 3 && p.d === 1.2;
  r.origin = manifold ? 'pipe' : p.assetId === 'chain-link-gate' && p.w > 4 ? 'stripe' : type[0];
  r.tint = manifold ? (r.seed % 2 ? supply : hot) : (p.fragmentColor ?? (r.origin === 'stripe' ? hot : type[1]));
}

/** The catalog still paints the main object, its seasonal changes and moving parts.
 * Work in the same pose for the fasteners, feet, enamel and worn edges. */
export function finishProp(g: Graphics, p: Prop) {
  if (p.broken || p.tree || p.crown) return;
  const { w, d, assetId: id } = p;
  const a = p.heading + p.pose.roll,
    co = Math.cos(a),
    si = Math.sin(a);
  const lean = p.drawSiteProp ? 0 : p.pose.lean * 0.35;
  const x = p.x + w / 2 + p.pose.leanX * lean,
    y = p.y + d / 2 + p.pose.leanY * lean;
  const z = p.elev - Math.min(0.12, p.pose.crush * 0.18);
  const part = (u: number, v: number, h: number, l: number, b: number, k: number, c: number, angle = 0) =>
    bar(g, x + u * co - v * si, y + u * si + v * co, z + h, a + angle, l, b, k, c);
  const pad = (l: number, b: number, c: number, alpha: number) =>
    drawOrientedGround(g, x, y, a, l, b, c, alpha, p.elev + 0.007);
  if (id === 'chain-link-gate' && p.drawSiteProp && Math.min(w, d) < 0.24) {
    const cross = w < d,
      turn = cross ? Math.PI / 2 : 0;
    const u = 0.08 - w / 2,
      v = 0.08 - d / 2;
    part(u, v, 0, 0.27, 0.27, 0.17, steel);
    part(u, v, 1.74, 0.18, 0.18, 0.085, silver);
    part(u, v, 0.83, 0.18, 0.18, 0.12, p.id % 7 === 0 ? paint : steel, turn);
  } else if (id === 'camera' || id === 'power-pole') {
    const m = id === 'camera';
    part(0, 0, m ? 0.32 : 0.035, m ? 0.41 : 0.36, m ? 0.41 : 0.36, 0.105, soot);
    part(0, 0, m ? 0.49 : 0.41, m ? 0.35 : 0.26, m ? 0.35 : 0.26, 0.09, m ? paint : silver);
    if (m) for (const v of [-0.26, 0.26]) part(0.263, v, 0.334, 0.078, 0.078, 0.061, silver);
  } else if (id === 'switchyard-bay') {
    for (const u of [-0.66, 0, 0.66]) {
      part(u, 0, 2.38, 0.22, 0.22, 0.115, rust);
      part(u, -0.35, 2.53, 0.8, 0.055, 0.07, 0xcf8347, Math.PI / 2);
    }
    part(-0.69, 1.04, 0.47, 0.46, 0.04, 0.35, paint);
    part(-0.69, 1.07, 0.54, 0.09, 0.036, 0.19, soot);
  } else if (w === 3 && d === 1.2) {
    for (const v of [-0.35, 0.25]) {
      for (const u of [-0.38, 0.92]) part(u, v, 0.398, 0.12, 0.592, 0.615, silver);
      part(0.23, v, 0.925, 0.134, 0.125, 0.21, steel);
      part(0.23, v, 1.11, 0.35, 0.092, 0.081, cream);
    }
  } else if (id === 'backup-generator') {
    part(0.83, 0.706, 0.67, 0.74, 0.036, 0.69, steel);
    part(0.83, 0.735, 0.81, 0.54, 0.027, 0.396, soot);
    part(0.68, 0.76, 1.04, 0.18, 0.031, 0.075, paint);
    for (const x of [-1.3, 1.31]) part(x, 0.69, 0.06, 0.21, 0.1, 0.09, silver);
  } else if (id === 'utility-cabinet' && !p.drawSiteProp) {
    part(-0.05, 0.218, 0.62, 0.43, 0.034, 0.195, paint);
    part(-0.05, 0.24, 0.68, 0.26, 0.024, 0.062, soot);
    for (let k = 0; k < 3; k++) part(0.07, 0.226, 0.22 + k * 0.094, 0.39, 0.039, 0.035, steel);
  } else if (id === 'fuel-bowser') {
    for (const u of [-0.79, 0.58]) {
      part(u, 0, 1.28, 0.091, 0.934, 0.045, steel);
      part(u, 0.47, 0.46, 0.088, 0.057, 0.85, steel);
    }
    part(-0.08, 0.472, 0.7, 0.4, 0.046, 0.37, hot);
    part(-0.08, 0.502, 0.78, 0.17, 0.038, 0.17, cream);
  } else if (id === 'billboard' && p.d === 0.4 && p.drawSiteProp) {
    for (const u of [0.625 - w / 2, w / 2 - 0.625]) {
      part(u, -0.1, 0, 0.39, 0.43, 0.16, steel);
      part(u, 0.15, 1.3, 0.088, 0.034, 0.095, silver);
      part(u, 0.15, 2.9, 0.088, 0.034, 0.095, silver);
    }
  } else if (id === 'bridge-pier') {
    const c = w === 0.58 ? rust : steel;
    part(0, 0, 0.42, w + 0.045, d + 0.045, 0.11, c);
    part(0, 0, 0.55, w + 0.02, d + 0.02, 0.063, silver);
  } else if (id === 'jersey-barrier') {
    // Patrol crews can turn these through 90 degrees. The collision footprint
    // swaps width and depth, while the local axes turn with the barrier.
    const length = Math.max(w, d),
      depth = Math.min(w, d);
    for (const u of [-length * 0.33, length * 0.33]) {
      part(u, 0, 0.83, 0.17, depth * 0.42, 0.045, paint);
      part(u, depth * 0.505, 0.47, 0.17, 0.042, 0.19, hot);
    }
  } else if (id === 'pallet-stack') {
    for (const z of [0.14, 0.32, 0.5])
      for (const x of [-0.235, 0.235]) part(x, d * 0.502, z, 0.276, 0.022, 0.071, soot);
    for (let j = -2; j <= 2; j++) part(j * 0.181, 0, 0.64, 0.15, 0.85, 0.036, j % 2 ? 0xb67d4e : 0xd09659);
  } else if (id === 'mailbox') {
    part(0, 0, 0.065, 0.187, 0.187, 0.052, steel);
    part(0, 0, 0.117, 0.165, 0.165, 0.033, silver);
  } else if (id === 'parked-school-bus') {
    for (let j = 0; j < 6; j++) part(-1.28 + j * 0.411, 0.596, 0.772, 0.32, 0.032, 0.31, 0x29434d);
    part(-0.236, 0.595, 0.637, 2.72, 0.031, 0.055, soot);
    for (const u of [-1.71, 1.67]) part(u, 0.6, 0.43, 0.12, 0.056, 0.101, hot);
  } else if (id === 'fence' && p.drawSiteProp) {
    // Site-specific awnings, paintings, docks and benches share this collision fixture.
    if (p.w < 1.5 && p.d < 1.5) pad(w * 0.86, d * 0.9, soot, 0.17);
  } else {
    const group = salvage[id]?.[0];
    if (group === 'leaf' || id === 'raised-bed') {
      pad(w + 0.14, d + 0.12, 0x49361a, 0.29);
    } else if (group === 'box' || group === 'plate' || id === 'pallet-stack' || id === 'crate-stack') {
      pad(w + 0.08, d + 0.09, 0x272a24, 0.28);
    } else if (w > 0.19 && d > 0.19 && p.elev <= 0.05) {
      pad(w * 0.94, d * 0.93, 0x382e21, 0.2);
    }
  }
}
