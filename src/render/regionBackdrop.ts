import { Graphics, type Container } from 'pixi.js';
import { Rng } from '../game/rng';
import { surfaceAt, type SurfaceGrid } from '../world/terrain';
import type { Town } from '../world/town';
import { drawFaceWindow, drawGroundPoly, drawIsoBox } from './drawIso';
import { pavement } from './streetSurface';

/** Paint once per terrain cache. No off-map entities, collisions or timers.
 * Sample the nearest shoreline and preserve openings at the street mouths. */
export function regionBackdrop(layer: Container, t: Town, grid: SurfaceGrid, dry: boolean, snow: boolean) {
  const g = layer.addChild(new Graphics());
  const rng = new Rng(t.seed ^ 0x4956);
  // The extra neighborhoods are inside the playable survey. Beyond it,
  // carry the regional landscape through with lower buildings near the exits.
  const expanded = !!t.batchOverview && !t.perimeter;
  const urban = !t.estateApproach && !expanded && t.buildings.length > 35 && !t.home;
  const outskirts = expanded && (t.campaignLevel === 'city-borough' || t.campaignLevel === 'city-downtown');
  const horizon = expanded ? 540 : 260;
  const island = t.biome.id === 'tropical-island';
  const farm = !urban && !outskirts && t.biome.id === 'agricultural-plain';
  const land = snow ? 0xd1d4cc : dry ? 0xc49d70 : urban ? 0x888679 : island ? 0x668843 : 0x718047;
  const sea = island ? 0x288e9d : 0x416f81;
  const { ox, oy, cols, rows } = grid;
  const rect = (x: number, y: number, w: number, d: number, color: number, alpha = 1) =>
    drawGroundPoly(g, x, y, w, d, color, alpha, -0.04);
  const pad = expanded ? 650 : 500;
  rect(ox - pad, oy - pad, cols + 2 * pad, rows + 2 * pad, island ? sea : land);
  const buildings: { x: number; y: number; h: number; street: boolean }[] = [];
  for (const vertical of [true, false])
    for (const side of [-1, 1]) {
      const n = vertical ? rows : cols;
      const at = vertical ? ox + (side > 0 ? cols : 0) : oy + (side > 0 ? rows : 0);
      const first = vertical ? oy : ox;
      const exits: { u: number; w: number }[] = [];
      for (const s of t.network.segments) {
        if (s.layer || s.roadClass === 'driveway') continue;
        for (const a of [s.points[0], s.points.at(-1)!]) {
          const v = vertical ? a.x : a.y;
          if ((v - at) * side < -0.25) continue;
          const u = vertical ? a.y : a.x;
          if (u < first || u > first + n || exits.some((e) => Math.abs(e.u - u) < 0.2)) continue;
          exits.push({ u, w: s.width });
        }
      }
      function band(u: number, v: number, w: number, d: number, color: number, alpha = 1) {
        const start = at + side * v - (side < 0 ? d : 0);
        if (vertical) rect(start, u, d, w, color, alpha);
        else rect(u, start, w, d, color, alpha);
      }
      for (let i = 0; i < n; i += 12) {
        const w = Math.min(n - i, 12),
          u = first + i;
        const sample = at - side * 0.55;
        const water = surfaceAt(grid, vertical ? sample : u + w / 2, vertical ? u + w / 2 : sample) === 'water';
        band(u, 0, w, horizon, water ? sea : land);
        if (water) {
          for (let k = 0; k < 8; k++) band(u + rng.range(0, w), rng.range(0, 72), 1.8, 0.09, 0xc0e1d8, 0.32);
          continue;
        }
        for (let j = 0; j < 4; j++) {
          const v = j * 18;
          band(u, v, w, 18, rng.chance(0.5) ? 0x372c20 : 0xf9e5ad, rng.range(0.02, 0.14));
          if (farm) for (let k = 1; k < 10; k++) band(u + (w * k) / 10, v + 0.5, 0.18, 17, 0x493f22, 0.21);
          if (w < 8 || exits.some((e) => Math.abs(e.u - u - 6) < 5 + e.w / 2)) continue;
          const a = at + side * (v + 9),
            b = u + 6;
          const x = vertical ? a : b,
            y = vertical ? b : a;
          const roadside = outskirts && exits.some(e => Math.abs(e.u - b) < 52) && rng.chance(.46);
          if (urban || roadside || (farm && rng.chance(0.15))) {
            const h = urban ? rng.range(3, j ? 22 : 9) : roadside ? rng.range(2.6, 7) : 3;
            if (urban) {
              band(u + 0.4, v + 0.4, w - 0.8, 17.2, 0xb8b09e);
              band(u + 0.8, v + 1.1, w - 1.6, 15.8, 0x656264);
              for (let k = 0; k < 6; k++) band(u + 1.4 + k * 1.4, v + 1.4, 0.08, 2.6, 0xdddac9);
            }
            buildings.push({ x, y, h, street: urban && j === 0 });
            rect(x - 3 + h * 0.24, y - 3 + h * 0.48, 6, 6, 0x202428, 0.32);
          } else if (!farm) {
            for (let k = 0; k < 4; k++) {
              const cx = x + rng.range(-3, 3),
                cy = y + rng.range(-6, 6);
              const r = dry ? 0.56 : rng.range(0.8, 1.65);
              rect(cx, cy, r * 1.6, r * 2, 0x242623, 0.35);
              drawIsoBox(
                g,
                cx,
                cy,
                r,
                r,
                0,
                r * 1.6,
                snow ? 0xe9edeb : dry ? 0xb38059 : 0x557544,
                dry ? 0x885842 : 0x2d4938,
                dry ? 0xa46b44 : 0x42653f,
              );
            }
          }
        }
      }
      for (const { u, w } of exits) {
        band(u - w / 2 - 0.35, 0, w + 0.7, horizon, 0xaaa495);
        band(u - w / 2, 0, w, horizon, pavement.asphalt);
        for (let j = 0; j < 90; j += 3) band(u - 0.06, j, 0.12, 1.6, pavement.yellow);
      }
    }
  for (const { x, y, h, street } of buildings.sort((a, b) => a.x + a.y - b.x - b.y)) {
    const warm = rng.chance(0.45),
      w = rng.range(4.2, 7.4);
    if (street) rect(x-w/2-.31,y-3.25,w+.66,6.68,0x201d1d,.46);
    drawIsoBox(
      g,
      x - w / 2,
      y - 3,
      w,
      6,
      0,
      h,
      snow ? 0xe2e4de : warm ? 0xb0a799 : 0x88939a,
      warm ? 0x695450 : 0x47505c,
      warm ? 0xa37461 : 0x76838c,
    );
    if (h > 6) drawIsoBox(g, x - w / 2 + 0.4, y - 2.6, w - 0.8, 5.2, h, 0.32, 0x6d6967, 0x655e5c, 0x888782);
    drawIsoBox(g, x - 1, y - 1, 2, 2, h, 0.55, 0xcac2b6, 0x686565, 0x877d73);
    // This row is visible right behind the tree belt on the wide pullback.
    // Derive all variation from position to leave the skyline seed intact.
    if (street) {
      const x0 = x - w/2, x1 = x + w/2;
      const levels = Math.max(1, Math.round(h/2.8)), step = h/levels;
      for (const south of [true,false]) {
        const face = (lo:number, hi:number, z:number, top:number, color:number) =>
          drawFaceWindow(g,south ? x0 : x1,south ? y+3 : y-3,x1,y+3,z,top,lo,hi,0,1,color,1);
        face(0,1,0,.22,0x3f3a39);
        face(0,1,h-.32,h-.12,south ? 0x978670 : 0xd5c2a3);
        for (let j=0;j<levels;j++) {
          const base = step*j;
          for (let k=0;k<4;k++) {
            const door = !j && k===1;
            const a = .055+.24*k, b = a+.166;
            const glow = Math.sin(x*3+y+7*k+2*j) > .83;
            face(a,b,door ? 0 : base+step*.26,base+step*.78,south ? 0x263239 : 0x324752);
            face(a+.014,b-.014,base+step*.48,base+step*.74,glow ? 0xc39961 : south ? 0x41555e : 0x69848b);
            face(a-.01,b+.01,base+(door ? 0 : step*.23),base+(door ? .12 : step*.28),
              south ? 0x8e8476 : 0xc2b6a7);
          }
        }
      }
      drawIsoBox(g,x-1.06,y-1.06,2.12,2.12,h+.54,.15,0x958d80,0x625a53,0xb9ab99);
      drawIsoBox(g,x-.65,y-.65,1.3,1.3,h+.69,.12,0x484848,0x343436,0x615e56);
      drawIsoBox(g,x0+.54,y+1.55,.74,.74,h,.91,0xcebfa2,0x483632,0x8a5641);
      continue;
    }
    for (let z = 1.6; z < h - 0.5; z += 2.6) {
      drawIsoBox(g, x - w / 2 + 0.35, y + 3, w - 0.7, 0.025, z, 0.76, 0x8b958f, 0x3e5059, 0x46575f);
      drawIsoBox(g, x + w / 2, y - 2.55, 0.025, 5.1, z, 0.76, 0x8b958f, 0x3e5059, 0x46575f);
    }
  }
}
