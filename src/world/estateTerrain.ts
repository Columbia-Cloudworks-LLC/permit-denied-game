import { gradeTown, smooth } from './grading';
import { groundMixAt, paintSurfaceGrid, surfaceAt, type TerrainBounds, type TerrainSurface } from './terrain';
import type { RoadPoint } from './roads';
import { distanceToGround } from './estateGround';
import type { EstatePlan } from './estatePlans';
import type { Village } from './estateVillages';
import type { EstateSurvey } from './estateRegions';
import type { Town } from './town';

const { abs, cos, sin, min, max, hypot } = Math;

// Signed distance from a clearing with rounded corners.
function clearing(x: number, y: number, w: number, d: number, radius: number) {
  const u = abs(x) - w + radius, v = abs(y) - d + radius;
  return hypot(max(0, u), max(0, v)) + min(0, max(u, v)) - radius;
}

export function estateSurface(s: EstateSurvey, drive: RoadPoint[], bounds: TerrainBounds, seed: number, plan: EstatePlan, towns: Village[]) {
  const { land, gate, portal, width, depth } = s;
  const phase = (seed >>> 0) % 97;
  // Roads and waterfront lots share a narrow shelf. Let inlets and rock
  // outcrops reach the inside bends wherever the houses leave room.
  const edge = new Float32Array(width * depth).fill(60);
  function shelf(p: { x: number; y: number }, radius: number) {
    const reach = radius + 18;
    const right = min(width, p.x + reach), bottom = min(depth, p.y + reach);
    for (let j = max(0, Math.floor(p.y - reach)); j < bottom; j++) {
      for (let i = max(0, Math.floor(p.x - reach)); i < right; i++) {
        const k = i + j * width;
        edge[k] = min(edge[k], hypot(i + .5 - p.x, j + .5 - p.y) - radius);
      }
    }
  }
  for (const p of drive) shelf(p, s.coast ? 6 : s.summit ? 8 : 10);
  for (const town of towns) {
    for (const lane of town.streets) {
      for (const p of lane.points) shelf(p, lane.local ? 6.4 : 9.5);
    }
    // Level the terrace between the main street and the two rim roads.
    // Otherwise single-cell pillars of sandstone can rise between lawns.
    if (land === 'mesa') {
      for (const lane of town.ribbons.slice(1)) {
        for (const p of lane) {
          const dx = p.x - town.x;
          shelf({ x: town.x + dx * .5, y: p.y }, Math.abs(dx) * .46);
        }
      }
    }
    for (const p of town.plots) {
      if (p.garden) shelf(p, hypot(p.garden.w, p.garden.d) / 2 + 1.3);
    }
    shelf(town.court, 10.8);
    for (const p of town.bulbs) shelf(p, 8.8);
  }
  const mix: TerrainSurface[] = land === 'mesa' ? ['scrub', 'dirt', 'dirt', 'gravel']
    : land === 'prairie' ? ['grass', 'prairie', 'prairie', 'dirt']
    : land === 'pass' ? ['grass', 'duff', 'grass', 'scrub'] : ['grass', 'grass', 'grass', 'leaf-litter'];
  const shore = (x: number, y: number): TerrainSurface => {
    const noise = sin(x * .16 + y * .09 + phase) + .63 * cos(x * .31 - y * .22) + .35 * sin(x * .51 + y * .34);
    const d = min(
      y < portal.y + 17 ? distanceToGround(plan, x, y) - 1.75 : Infinity,
      edge[Math.floor(y) * width + Math.floor(x)],
      clearing(x - gate.x - 5, y - gate.y - 3, 24, 18, 8),
      clearing(x - gate.x, y - gate.y - 4, 7, 29, 3),
    );
    // Pinch the uphill end of the inspection plaza between the two banks.
    const throat = abs(y - (gate.y - 17));
    let rim = d - max(0, noise * 1.75 + 1);
    if (throat < 6) rim = max(rim, min(4.5, abs(x - gate.x) - 5.4 - max(0, throat - 1) * 4));
    if (rim <= 0) {
      if (land === 'keys' && rim > -3.5) return 'sand';
      if (d > -4 && land === 'mesa') return 'talus';
      if (d <= -8 && land !== 'mesa') return 'grass';
      return groundMixAt(x, y, seed, mix);
    }
    // A continuous bank keeps the resort road the only way through even when
    // the water beyond it freezes. Leave a view across the water at each bend.
    if (land === 'mesa') {
      const canyon = sin(.052 * x + .026 * y + phase) + .7 * cos(.051 * y - .024 * x) + .19 * noise;
      return rim < 6 || canyon > -.36 ? 'rock' : canyon < -1 ? 'wash' : 'talus';
    }
    if (land === 'cape') return rim < 5 ? 'rock' : 'water';
    if (land === 'keys') return rim < 5 ? 'rock' : 'water';
    if (rim < 6) return 'forest-core';
    const stream = x - width / 2 - 32 * sin(.046 * y + phase) - 9 * cos(y * .1);
    const waves = sin(x * .065 + phase) + cos(y * .073) + .55 * noise;
    if (land === 'marsh') return waves > 1.26 ? 'forest-floor' : waves > .72 ? 'scrub' : 'water';
    if (land === 'lakes') return waves < .62 ? 'water' : 'forest-core';
    if (land === 'river' || land === 'prairie') {
      if (abs(stream) < (land === 'river' ? 19 : 9) + noise * 3 || (rim < 16 && land === 'river')) return 'water';
      if (land === 'prairie') return waves > 1.7 ? 'forest-floor' : 'prairie';
    }
    if (land === 'pass' && (abs(stream) < 5 || (rim < 12 && x < 90))) return 'water';
    if (land === 'pass' && waves > .76) return 'rock';
    return waves > 1.1 ? 'grass' : waves < -.9 ? 'forest-floor' : 'forest-core';
  };
  return paintSurfaceGrid(bounds, seed, shore, (x, y) =>
    y > gate.y + 18 && y < towns.at(-1)!.south + 13 && edge[Math.floor(y) * width + Math.floor(x)] < -1.5);
}

/** The private road climbs to the flat ceremonial grounds. Keep the motor
 * court and all public blocks level. Only undeveloped land carries ridges. */
export function fitEstate(t: Town, s: EstateSurvey) {
  const { land, gate, portal } = s;
  const rise = s.summit ? 13 : land === 'cape' || land === 'hills' ? 8 : land === 'marsh' || land === 'keys' ? 1.1 : 4;
  // Keep the landscaped keys above the wet-sand band at the waterline.
  const base = t.biome.id === 'subtropical-coast' ? 1.28 : .56;
  const grade = (_x: number, y: number) => base + rise * smooth((gate.y - 17 - y) / (gate.y - 17 - portal.y));
  const plan = t.estatePlan;
  const relief = (x: number, y: number) => {
    const z = grade(x, y);
    const surface = surfaceAt(t.surface, x, y);
    const wave = sin(x * .13) + .65 * cos(y * .22) + .48 * sin(x * .27 + y * .29);
    // The summit is a promontory. Leave a saddle at the entrance and
    // step the rock down past the wall, with taller ridges farther out.
    if (plan && y < portal.y + 24 && (land === 'mesa' || land === 'pass' || land === 'cape')) {
      const setback = distanceToGround(plan, x, y);
      const flank = smooth((Math.abs(x - portal.x) - 5) / 10);
      const lip = smooth((setback - 2.5 + wave * .65) / 4.8);
      const saddle = y < portal.y - 12 ? 1 : Math.max(flank, smooth((portal.y-y)/12));
      if (land === 'mesa') {
        const step = Math.floor((setback + 1.35 * wave) / 5);
        const drop = 6.8 + 1.1 * min(4, step) + .48 * wave;
        const far = smooth((setback - 19) / 14);
        return max(.75, z - lip * saddle * (drop - far * (9.6 + wave * 2)));
      }
      if (land === 'cape') return max(.36, z - saddle * lip * (5.2 - .7 * wave));
      if (setback < 21 && surface !== 'water') {
        const shoulder = smooth((setback - 11) / 10);
        return max(.45, z - saddle * lip * (6.2 - wave - shoulder * 11));
      }
    }
    if (surface === 'rock') {
      if (land === 'mesa') {
        const ridge = sin(x * .051 + y * .022) + .73 * cos(y * .056 - x * .02) + .11 * wave;
        return z + 3 + 2.3 * Math.floor(2.1 + ridge);
      }
      if (land === 'pass') return z + 8 + wave * 3;
      return z * .74 + .62 + wave * .27;
    }
    if (surface === 'forest-core' || surface === 'forest-floor') {
      return z + (s.summit ? 4 : land === 'hills' ? 3 : .55) * (1.1 + wave * .46);
    }
    if (surface === 'prairie' || surface === 'scrub') return z + .4 + .24 * wave;
    return z;
  };
  const field = gradeTown(t, relief, grade);
  if (land === 'mesa') field.stone = 'sandstone';
}
