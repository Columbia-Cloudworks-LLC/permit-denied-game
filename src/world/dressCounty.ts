import { campaignLevelById } from '../game/campaign';
import { roofScreens } from '../render/cityRoofs';
import { sidewalkProp } from './cityPlans/sidewalkProp';
import { gradeTown } from './grading';
import { samplePolyline } from './roads';
import type { Town } from './town';

/** Final survey, after lot allocation. Never consume the parcel random stream. */
export function dressCounty(t: Town) {
  const { landscape } = t.climate;
  const grid = t.surface;
  if (!grid) return;
  const rugged = landscape === 'alpine' || landscape === 'canyonlands';
  // Keep shoreline, crop, and specialist terrain simulations on their datums.
  if (
    rugged &&
    !t.network.grade &&
    !t.network.hasDecks &&
    !t.cityDecor &&
    !t.features.some((f) => f.kind === 'field' || f.kind === 'wash' || f.kind === 'mesa') &&
    grid.cols <= 512 &&
    grid.rows <= 512
  ) {
    const phase = (t.seed % 197) / 31;
    const slope = (x: number, y: number) =>
      1.5 + 0.76 * Math.sin(x / 23 + phase) + 0.65 * Math.cos(y / 19 - phase);
    gradeTown(t, (x, y) => slope(x, y) + 0.36 * Math.sin((x + y) / 8 + phase), slope);
  }
  roofScreens(t, 'county');
  const gate = t.estateApproach?.gate;
  const native = t.biome.trees[0] ?? 'oak';
  const assets = ['light', 'trash-can', native, 'fire-hydrant', 'mailbox'];
  const budget = t.sceneryLimit ?? (t.campaignLevel ? campaignLevelById(t.campaignLevel).generation.dressingBudget : 0);
  const limit = Math.min(14, budget - t.props.length);
  let count = 0;
  for (const s of t.network.segments) {
    if (count >= limit) break;
    if (s.layer || s.roadClass === 'driveway' || s.roadClass === 'highway' || s.roadClass === 'ramp') continue;
    const a = s.points[0],
      b = s.points.at(-1)!;
    if (Math.hypot(a.x - b.x, a.y - b.y) < 12) continue;
    const p = samplePolyline(s.points, 0.35);
    const key = Math.abs(Math.floor(p.x * 5 + p.y * 7 + t.seed));
    const offset = (s.width / 2 + s.shoulder + 0.72) * (key % 2 ? 1 : -1);
    const x = p.x - Math.sin(p.heading) * offset,
      y = p.y + Math.cos(p.heading) * offset;
    if (
      // The county road passes through the inspection yard. Its parking
      // bays, helipad and gate gardens already have their own lighting.
      (gate && Math.abs(x - gate.x) < 17 && y > gate.y - 16 && y < gate.y + 21) ||
      Math.hypot(x - t.spawnX, y - t.spawnY) < 5 ||
      x < t.minX + 2 ||
      y < t.minY + 2 ||
      x > t.maxX - 2 ||
      y > t.maxY - 2 ||
      t.lots.some((l) => x > l.x && y > l.y && x < l.x + l.w && y < l.y + l.d)
    )
      continue;
    const asset = s.roadClass === 'rural' ? (key % 3 ? native : 'power-pole') : assets[key % assets.length];
    if (sidewalkProp(t, asset, x, y)) count++;
  }
}
