import { campaignLevelById } from '../game/campaign';
import { DRESSING } from '../game/constants';
import { siloPose } from '../structure/silos';
import type { Building, Prop } from '../structure/types';
import { getAsset, spawnAsset } from './catalog';
import { buildingOccupy } from './dressing';
import { heightAt } from './elevation';
import { landings, parcelSurvey } from './parcelSpace';
import { pointOnRoad } from './roads';
import { intersectsWater, traversalAt } from './terrain';
import type { Town } from './town';
import { storeLoad } from './storeLoads';

type Point = { x: number; y: number };
type Box = Point & { w: number; d: number };
type Tier = 'small' | 'medium' | 'large' | 'compound';
type Host = { b: Building; crop: boolean; farm: boolean; cargo: boolean; wood: boolean; rank: number };
type Pad = Point & { dx: number; dy: number; gap: number; score: number };
type Piece = Box & { asset: string };
/** A site is a record of what fit, never a gameplay trigger. Direction points
 * out from the receiving wall. Replay and QA use world coordinates only. */
export interface ConfluenceSite extends Pad {
  tier: Tier;
  building: number;
  ids: number[];
  role: 'storage' | 'fire' | 'service' | 'roof';
}
const center = (p: Box) => ({ x: p.x + p.w / 2, y: p.y + p.d / 2 });
const dist = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
const intersects = (p: Box, q: Box, gap: number) =>
  p.x < q.x + q.w + gap && p.x + p.w + gap > q.x && p.y < q.y + q.d + gap && p.y + p.d + gap > q.y;
const square = (p: Point, r: number) => ({ x: p.x - r, y: p.y - r, w: r * 2, d: r * 2 });
const replaceable = new Set(['trash-can', 'traffic-barrel', 'shrub', 'vending', 'mailbox', 'granite-rock']);
function spare(p: Prop) {
  return (
    replaceable.has(p.assetId) &&
    !p.broken &&
    !p.residential &&
    !p.parcelAligned &&
    !p.drawSiteProp &&
    !p.ridgePanel &&
    !p.townFixture &&
    !p.mineFixture &&
    !p.waterFixture &&
    !p.laFixture &&
    !p.austinFixture &&
    !p.gate
  );
}
function roll(seed: number) {
  let v = seed | 0;
  v = Math.imul(v ^ (v >>> 16), 0x7feb352d);
  v = Math.imul(v ^ (v >>> 15), 0x846ca68b);
  return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
}
function hosts(t: Town) {
  const h: Host[] = [];
  for (const b of t.buildings) {
    if (b.retired || b.commandHq || b.elevatedTank || b.ownShell || b.exhibitDeck) continue;
    const id = b.archetypeId;
    const crop = /grain|prairie-elevator|feed-|forage|orchard|rice-mill|sugar-mill/.test(id);
    const farm = crop || /barn|farm-|^tractor|dairy|ranch-shed/.test(id);
    const cargo = !!(b.silos?.length || storeLoad(t.regionId, id));
    const trade =
      /warehouse|mill|depot|works|industrial|hardware|repair|lumber|factory|laundry|brew|garage|packing|workshop|foundry|bakery/.test(
        id,
      );
    const wood =
      !trade && !farm && !cargo
        ? b.cells.some(
            (c) =>
              c.floor === 0 &&
              c.material === 'wood' &&
              (c.exterior.south || c.exterior.north || c.exterior.east || c.exterior.west),
          )
        : false;
    if (!farm && !cargo && !trade && !wood && b.floors < 3) continue;
    // Mix by geometry, independent of generation order and global entity IDs.
    const rank = roll(t.seed ^ Math.round(b.x * 91) ^ Math.imul(Math.round(b.y * 91), 4099));
    h.push({ b, crop, farm, cargo, wood, rank: rank + (farm || cargo || trade ? 0 : 4) });
  }
  return h.sort((a, b) => a.rank - b.rank);
}
function faces(b: Building) {
  const box = buildingOccupy(b)[0]!;
  const bins = b.silos?.map((s) => siloPose(b, s));
  const points: Omit<Pad, 'score' | 'gap'>[] = [];
  for (const [dx, dy] of [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ] as const) {
    if (bins?.length) {
      for (const p of bins) {
        const x = p.x + dx * p.radius,
          y = p.y + dy * p.radius;
        // Only use the outer row. A jet behind another intact bin is trapped.
        if (
          bins.some(
            (a) =>
              a !== p &&
              (a.x - x) * dx + (a.y - y) * dy > 0 &&
              Math.abs((a.x - x) * dy - (a.y - y) * dx) < a.radius + 0.42,
          )
        )
          continue;
        points.push({ x, y, dx, dy });
      }
    } else {
      for (const offset of [0, -0.29, 0.29])
        points.push({
          x: b.x + box.w * (0.5 + 0.5 * dx + offset * dy),
          y: b.y + box.d * (0.5 + 0.5 * dy + offset * dx),
          dx,
          dy,
        });
    }
  }
  return points;
}
function piece(asset: string, p: Point): Piece {
  const { w, d } = getAsset(asset).footprint;
  return { asset, x: p.x - w / 2, y: p.y - d / 2, w, d };
}
function offset(p: Pad, inward: number, side: number) {
  return { x: p.x - p.dx * inward - p.dy * side, y: p.y - p.dy * inward + p.dx * side };
}
function z(t: Town, p: Point) {
  return t.network.grade ? heightAt(t.network.grade, p.x, p.y) : 0;
}
function usable(t: Town, p: Point) {
  return (
    p.x > t.minX + 0.25 &&
    p.y > t.minY + 0.25 &&
    p.x < t.maxX - 0.25 &&
    p.y < t.maxY - 0.25 &&
    traversalAt(t.surface, p.x, p.y) === 'open'
  );
}
function stable(t: Town, box: Box, blockers: Box[]) {
  if (blockers.some((q) => intersects(q, box, 0.34)) || intersectsWater(t.surface, box)) return false;
  const level = z(t, center(box));
  for (const u of [0, 0.5, 1])
    for (const v of [0, 0.5, 1]) {
      const p = { x: box.x + u * box.w, y: box.y + v * box.d };
      if (!usable(t, p) || Math.abs(z(t, p) - level) > 0.17 || pointOnRoad(t.network, p.x, p.y)) return false;
    }
  return true;
}
// Test the entire run to the first breach and a blade-width run-up behind
// the supply. Streets can carry runoff and provide access but cannot host props.
function grade(t: Town, p: Pad, blockers: Box[]) {
  let prev = z(t, p),
    climb = 0;
  for (let d = -5; d < p.gap - 0.25; d += 0.5) {
    const q = offset(p, d, 0);
    const blade = square(q, d < 0 ? 1.13 : 0.52);
    if (!usable(t, q) || blockers.some((b) => intersects(blade, b, 0))) return -Infinity;
    if (d <= 0) continue;
    if (pointOnRoad(t.network, q.x, q.y)) return -Infinity;
    const h = z(t, q);
    climb += Math.max(0, h - prev);
    if (climb > 0.16) return -Infinity;
    prev = h;
  }
  return Math.min(0.45, z(t, p) - prev) * 4 - climb * 9 - Math.abs(p.gap - 3.35) * 0.21;
}
const heavy = (tier: Tier) => tier === 'large' || tier === 'compound';
const buffers: Record<Tier, number> = { small: 10, medium: 17, large: 31, compound: 33 };
export function planConfluence(t: Town) {
  if (t.home || t.yard || t.confluence) return;
  const out: ConfluenceSite[] = (t.confluence = []);
  const list = hosts(t);
  // Reserve complete groups, using genuine spare capacity first. A full
  // street trades only anonymous dressing. Keep paired loads together.
  const cap =
    t.sceneryLimit ??
    (t.campaignLevel
      ? campaignLevelById(t.campaignLevel).generation.dressingBudget
      : DRESSING.districtMax[t.district]);
  const slots = t.props.map((p, i) => (spare(p) ? i : -1)).filter((i) => i >= 0);
  const reserved = [
    square({ x: t.spawnX, y: t.spawnY }, 2.5),
    square({ x: t.roadSpawnX, y: t.roadSpawnY }, 2.5),
    ...t.vehicles.map((v) => square(v, 2.7)),
  ];
  const buildings = t.buildings.flatMap(buildingOccupy);
  const thresholds = t.buildings.flatMap(landings);
  const homes = t.lots.filter((l) => l.household);
  let survey: ReturnType<typeof parcelSurvey> | undefined;
  const towers = t.buildings.filter((b) => b.elevatedTank).map((b) => center(buildingOccupy(b)[0]!));
  const hazards = t.props.filter((p) => getAsset(p.assetId).fireball).map(center);
  function free(p: Point, tier: Tier) {
    return (
      towers.every((q) => dist(p, q) > buffers[tier] + 22) &&
      out.every((q) => dist(p, q) > buffers[tier] + buffers[q.tier])
    );
  }
  function commit(h: Host, p: Pad, tier: Tier, pieces: Piece[], role: ConfluenceSite['role']) {
    if (pieces.length > slots.length + Math.max(0, cap - t.props.length)) return false;
    const lot = h.b.lotId ? t.lots.find((l) => l.id === h.b.lotId) : undefined;
    if (pieces.length) {
      // The approach may run up to the loading door. Its inventory cannot
      // occupy the landing, cross into a neighbour's yard or overfill a lot.
      if (pieces.some((q) => thresholds.some((b) => intersects(q, b, 0.04)))) return false;
      if (homes.some((l) => l !== lot && pieces.some((q) => intersects(q, l, 0)))) return false;
      if (lot) {
        const used = t.props.filter((q) => q.lotId === lot.id).length;
        if (used + pieces.length > DRESSING.perLotMax) return false;
        if (lot.household) {
          const { clear } = (survey ??= parcelSurvey(t))(lot);
          if (!pieces.every((q) => clear(q))) return false;
        }
      }
    }
    const ids: number[] = [];
    for (const q of pieces) {
      const prop = spawnAsset(
        q.asset,
        q.x,
        q.y,
        0,
        Math.floor(roll(t.seed + Math.round(q.x * 97 + q.y * 119)) * 3),
      );
      prop.elev = z(t, center(q));
      if (q.asset === 'rain-barrel') prop.residential = true;
      prop.lotId = lot && intersects(q, lot, 0) ? lot.id : null;
      if (lot?.household) prop.parcelAligned = true;
      if (t.props.length < cap) t.props.push(prop);
      else t.props[slots.pop()!] = prop;
      ids.push(prop.id);
    }
    out.push({ ...p, tier, building: h.b.id, ids, role });
    return true;
  }
  function fit(h: Host, tier: Tier, asset: string, role: ConfluenceSite['role'], partner?: string) {
    if (slots.length + Math.max(0, cap - t.props.length) < (partner ? 2 : 1)) return false;
    const host = buildingOccupy(h.b)[0]!;
    const local = (b: Box) => intersects(b, host, 14);
    const obstacles = [...buildings.filter(local), ...t.props.filter(local), ...reserved.filter(local)];
    const channel = obstacles.filter(
      (q) => q.x !== host.x || q.y !== host.y || q.w !== host.w || q.d !== host.d,
    );
    const pads: Pad[] = [];
    const gaps =
      asset === 'rain-barrel'
        ? [0.86, 1.1]
        : tier === 'small'
          ? [2.3, 1.45, 3.3]
          : heavy(tier)
            ? [3.75, 4.7, 5.7, 2.7]
            : [3.15, 2.35, 4.2, 1.8];
    for (const f of faces(h.b))
      for (const gap of gaps) {
        const p = { x: f.x + f.dx * gap, y: f.y + f.dy * gap, dx: f.dx, dy: f.dy, gap, score: 0 };
        if (!free(p, tier) || hazards.some((q) => dist(q, p) < (heavy(tier) ? 10 : 5))) continue;
        if (
          asset === 'fire-hydrant' &&
          ![1, 1.8, 2.6].some((r) => pointOnRoad(t.network, p.x + p.dx * r, p.y + p.dy * r))
        )
          continue;
        const q = piece(asset, p);
        if (!stable(t, q, obstacles)) continue;
        p.score = grade(t, p, channel);
        if (!Number.isFinite(p.score)) continue;
        if (tier === 'small' && asset !== 'propane-tank') p.score -= 0.38 * gap;
        p.score += roll(t.seed ^ Math.round(p.x * 107 + p.y * 317)) * 0.27;
        pads.push(p);
      }
    for (const p of pads.sort((a, b) => b.score - a.score)) {
      const main = piece(asset, p);
      if (!partner) {
        if (commit(h, p, tier, [main], role)) return true;
        continue;
      }
      for (const side of [1, -1]) {
        const other = piece(partner, offset(p, p.gap - 1.45, side * (tier === 'compound' ? 2.8 : 1.96)));
        if (!stable(t, other, [main, ...obstacles])) continue;
        if (commit(h, p, tier, [main, other], role)) return true;
      }
    }
    return false;
  }
  function choose(candidates: Host[], attempt: (h: Host) => boolean) {
    let n = 0;
    for (const h of candidates) {
      if (out.some((q) => q.building === h.b.id)) continue;
      if (attempt(h)) return true;
      if (++n >= 12) break;
    }
    return false;
  }
  // Prefer actual stocked bins to mills with a flat floor store. Fit the
  // rarest property first so ordinary street dressing cannot crowd it out.
  const stores = list
    .filter((h) => h.cargo)
    .sort((a, b) => Number(!a.b.silos) - Number(!b.b.silos) || Number(!a.crop) - Number(!b.crop));
  const yards = list.filter((h) => h.rank < 4 && !h.cargo).sort((a, b) => Number(!a.farm) - Number(!b.farm));
  const industrial = (h: Host) =>
    /warehouse|mill|depot|works|repair|lumber|factory|packing|workshop|foundry|plant/.test(h.b.archetypeId);
  const large = roll(t.seed ^ 0x3dab4);
  if (large < 0.16 && !towers.length) {
    const compound = large < 0.024;
    const tank = (h: Host) => (h.farm ? 'farm-standpipe' : 'process-reservoir');
    if (!compound || !choose(stores, (h) => fit(h, 'compound', tank(h), 'storage', 'propane-tank')))
      choose([...stores, ...yards.filter((h) => h.farm || industrial(h))], (h) =>
        fit(h, 'large', tank(h), h.cargo ? 'storage' : 'service', h.cargo ? undefined : 'pallet-stack'),
      );
  }
  const medium = t.buildings.length > 45 && roll(t.seed ^ 431) < 0.58 ? 2 : 1;
  for (let i = 0; i < medium; i++) {
    const yard = i === 1 || out.some((p) => p.role === 'storage');
    const found = choose(yard ? [...yards, ...stores] : [...stores, ...yards], (h) => {
      const asset = h.farm
        ? h.rank < 0.43
          ? 'irrigation-tank'
          : 'farm-cistern'
        : h.cargo || industrial(h)
          ? 'water-trailer'
          : 'fire-hydrant';
      return fit(
        h,
        'medium',
        asset,
        h.cargo ? 'storage' : 'service',
        h.cargo
          ? undefined
          : h.farm
            ? 'farm-implement'
            : industrial(h) && h.rank < 0.52
              ? 'propane-tank'
              : 'pallet-stack',
      );
    });
    if (!found) break;
  }
  const count = t.buildings.length < 16 ? 2 : 2 + Math.floor(roll(t.seed ^ 5432) * 3);
  const roofs = list.filter(({ b }) => !b.coreCollapse && !b.placeRoof && !b.silos && b.floors >= 2);
  if (roll(t.seed ^ 662) < 0.63)
    choose(roofs, (h) => {
      const b = h.b;
      const f = b.rooftop.find((r) => r.heavy && r.span === 2 && r.state === 'mounted');
      if (!f) return false;
      const p = { x: b.x + (f.gx + 0.5) * b.cellSize, y: b.y + (f.gy + 0.5) * b.cellSize };
      if (!free(p, 'small')) return false;
      f.cistern = true;
      return commit(h, { ...p, dx: 0, dy: 0, gap: 0, score: 0 }, 'small', [], 'roof');
    });
  const start = out.filter((p) => p.tier === 'small').length;
  for (let i = start; i < count; i++) {
    const dry = !out.some((p) => p.role === 'fire');
    if (
      dry &&
      choose(
        yards.filter((h) => industrial(h) || h.farm || /garage/.test(h.b.archetypeId)),
        (h) => fit(h, 'small', 'propane-tank', 'fire', h.farm ? 'hay-bale-round' : 'pallet-stack'),
      )
    )
      continue;
    if (
      !choose([...yards, ...list.filter((h) => h.wood)], (h) => {
        const rural = h.farm || /barn|dairy|stable/.test(h.b.archetypeId);
        const mobile = industrial(h) && i % 2 === 1;
        return fit(
          h,
          'small',
          rural ? 'water-trough' : mobile ? 'water-trailer' : 'fire-hydrant',
          'service',
          rural ? 'hay-bale-round' : h.rank < 4 ? 'crate-stack' : undefined,
        );
      })
    )
      break;
  }
  // Estate maps are mostly houses with private drives. Where the setback
  // is clear, collect runoff at an eave.
  if ((t.buildings.length <= 16 || !out.length) && out.filter((q) => q.tier === 'small').length < count)
    choose(
      list.filter((h) => h.wood || /garage/.test(h.b.archetypeId)),
      (h) => fit(h, 'small', 'rain-barrel', 'service'),
    );
}
