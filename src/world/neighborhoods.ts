import { DRESSING } from "../game/constants";
import { campaignLevelById } from "../game/campaign";
import { Rng } from "../game/rng";
import type { Building, GroundPatch, Lot, Prop } from "../structure/types";
import { campaignEligible } from "./campaignPlacement";
import { getAsset, spawnAsset } from "./catalog";
import { aridLandscape } from "./climate";
import { chooseHousehold, type Household, type PropertyStudy } from "./household";
import { centered, overlaps, parcelSurvey, type Point, type Rect } from "./parcelSpace";
import { parkHousehold } from "./residentialParking";
import { aabbContainedInPoly } from "./parcels";
import { indexNetwork, terrainHeightAt } from "./roads";
import type { Town } from "./town";

const quarter = Math.PI / 2;
type Space = ReturnType<ReturnType<typeof parcelSurvey>>;
type Piece = [id: string, across?: number, inward?: number, turns?: number, variant?: number];
type Zone = "yard" | "side" | "front" | "drive" | "door" | "curb" | "back";
interface Plan { id: string; box: Rect; heading: number; variant?: number }

/** Local X runs across the frontage, Y away from the street. Like the house, keep
 * rigid assets square to the world grid. The actual parcel and drive clip every trial. */
function frame(lot: Lot, b: Building, town: Town) {
  const axis = Math.round(lot.heading / quarter) - 1;
  const c = Math.round(Math.cos(axis * quarter)), s = Math.round(Math.sin(axis * quarter));
  const width = c ? lot.w : lot.d, depth = c ? lot.d : lot.w;
  const x = lot.x + lot.w / 2 + s * depth / 2, y = lot.y + lot.d / 2 - c * depth / 2;
  const local = (a: number, b: number) => ({ x: c * (a - x) + s * (b - y), y: c * (b - y) - s * (a - x) });
  const world = (u: number, v: number) => ({ x: x + c * u - s * v, y: y + s * u + c * v });
  const house = local(b.x + b.w * b.cellSize / 2, b.y + b.d * b.cellSize / 2);
  const front = house.y - (c ? b.d : b.w) * b.cellSize / 2;
  const along = (c ? b.w : b.d) * b.cellSize;
  const arrival = local(lot.arrivalX, lot.arrivalY);
  const join = indexNetwork(town.network).segmentById.get(lot.drivewayId)?.points[0];
  const curb = join ? local(join.x, join.y) : arrival;
  const drive = (v: number) => arrival.x + (curb.x - arrival.x) * Math.min(1, Math.max(0,
    (arrival.y - v) / Math.max(.1, arrival.y - curb.y)));
  const door = b.cells.find(cell => !cell.floor && cell.doorS);
  const step = door && local(b.x + (door.gx + .5) * b.cellSize, b.y + (door.gy + 1) * b.cellSize + .48);
  return { axis, width, depth, world, local, house, front, along, drive, step, arrival };
}
type Frame = ReturnType<typeof frame>;

/** Ordered sockets, not a rain of random coordinates. Try the two handed
 * arrangements, then slide the group inward or along the house to fit. */
function sockets(f: Frame, zone: Zone, hand: number): Point[] {
  const { width: w, depth: d, front, house, drive } = f;
  const out: Point[] = [];
  const push = (x: number, y: number) => out.push({ x, y });
  if (zone === "door" && f.step) for (const sign of [hand, -hand]) {
    push(f.step.x + sign * Math.cos(f.axis * quarter) * 1.12, f.step.y - sign * Math.sin(f.axis * quarter) * 1.12);
  }
  const depths = zone === "curb" ? [.66, 1.1, 1.55] :
    zone === "front" ? [front * .52, 1.35, 2.15, front - .8] :
    zone === "drive" ? [front - 1.6, front - 2.2, front - .83, front * .5, 1.6] :
    zone === "door" ? [front - .49, front - 1.04] :
    zone === "back" ? [d - 1.56, d - 2.25, d - 1.12, house.y, d - 3.1] :
    zone === "side" ? [house.y, front + .42, front - .7, d - 1.8] :
    [d - 2.65, house.y, d - 1.95, front + .65, d - 3.42, front - .6, d * .54];
  for (const v of depths) {
    if (v < .3 || v >= d) continue;
    for (const sign of [hand, -hand]) {
      if (zone === "curb" || zone === "drive") {
        for (const offset of [1.68, 2.14, 2.58, 3.05]) push(drive(v) + sign * offset, v);
      } else if (zone === "door") {
        push(house.x + sign * (f.along / 2 - .48), v);
        push(house.x + sign * (f.along / 2 + .36), v);
      } else {
        for (const inset of [1.77, 2.32, 1.25, 2.94, .83, 3.56]) push(sign * (w / 2 - inset), v);
      }
    }
    if (zone === "yard" || zone === "back") push(house.x, v);
  }
  return out;
}

function plan(f: Frame, anchor: Point, [id, u = 0, v = 0, turns = 0, variant]: Piece): Plan {
  const p = f.world(anchor.x + u, anchor.y + v);
  const { w, d } = getAsset(id).footprint;
  const angle = f.axis + turns;
  const box = angle % 2 ? centered(p.x, p.y, d, w) : centered(p.x, p.y, w, d);
  return { id, box, heading: angle * quarter, variant };
}

function place(town: Town, lot: Lot, b: Building, space: Space, budget: number, old: Prop[], region: string) {
  const profile = lot.household!;
  const { interest: kind, care, age, seed, discovery } = profile;
  const rng = new Rng(seed ^ 0x7e24);
  const f = frame(lot, b, town);
  const hand = rng.chance(.5) ? 1 : -1;
  const dry = aridLandscape(town.climate) && town.biome.id === "arid-scrub", winter = town.look === "winter";
  const shrub = () => rng.pick(town.biome.shrubs);
  const vehicleBoxes = parkHousehold(town, lot, kind, region, new Rng(seed ^ 0x53aa), box => space.clear(box, true));
  space.occupied.push(...vehicleBoxes);
  const paint = town.ground.find(p => p.parcel && p.x === lot.x && p.y === lot.y);
  if (paint?.parcel) paint.parcel.care = care;
  const slab = (area: Rect, finish: GroundPatch["finish"]) => {
    town.ground.push({ ...area, finish, seed, cover: "concrete", heading: 0, z: .025 });
  };
  if (f.step) {
    const door = f.world(f.step.x, f.step.y);
    const landing = centered(door.x, door.y - .21, .98, .49);
    if (aabbContainedInPoly(landing, lot.boundary)) {
      slab(landing, "mat");
      // The authored south door may be on the back of a north-fronting house.
      // Only extend a walk toward the street if it is actually on the south side.
      if (Math.sin(lot.heading) < -.92 && Math.abs(f.step.x - f.arrival.x) > 1.2) {
        const path = [];
        for (let v = f.step.y - .93; v > .6; v -= .79) {
          const pt = f.world(f.step.x, v);
          const pad = centered(pt.x, pt.y, .69, .63);
          if (!space.clear(pad, false, .03)) break;
          path.push(pad);
        }
        if (path.length > 1) for (const pad of path) {
          slab(pad, "patio");
          space.occupied.push(pad);
        }
      }
    }
  }
  // Preserve the original id and salvage of reused template slots. New pieces have no payout.
  const put = ({ id, box, heading, variant }: Plan) => {
    const at = old.findIndex(p => p.assetId === id);
    const p = at < 0 ? spawnAsset(id, box.x, box.y, heading, variant ?? rng.int(0, getAsset(id).variants - 1), box)
      : Object.assign(old.splice(at, 1)[0]!, box, { heading });
    if (at < 0) p.residential = true;
    p.parcelAligned = true;
    p.lotId = lot.id;
    p.elev = terrainHeightAt(town.terrain, p.x + p.w / 2, p.y + p.d / 2);
    space.occupied.push(p);
    town.props.push(p);
    budget--;
  };
  const group = (zone: Zone, pieces: Piece[], surface?: GroundPatch["finish"], clearance = .12) => {
    if (pieces.length > budget || (town.campaignLevel && pieces.some(([id]) =>
      !campaignEligible(getAsset(id).campaign, town.campaignLevel!)))) return false;
    for (const anchor of sockets(f, zone, hand)) {
      const items: Plan[] = [];
      for (const piece of pieces) {
        const item = plan(f, anchor, piece);
        if (!space.clear(item.box, false, clearance) || items.some(p => overlaps(p.box, item.box, .045))) break;
        items.push(item);
      }
      if (items.length !== pieces.length) continue;
      if (surface) {
        const x = Math.min(...items.map(p => p.box.x)) - .12, y = Math.min(...items.map(p => p.box.y)) - .12;
        const w = Math.max(...items.map(p => p.box.x + p.box.w)) - x + .12;
        const d = Math.max(...items.map(p => p.box.y + p.box.d)) - y + .12;
        const area = { x, y, w, d };
        if (!space.clear(area)) continue;
        slab(area, surface);
        space.occupied.push(area);
      }
      items.forEach(put);
      return true;
    }
    return false;
  };
  const one = (zone: Zone, id: string, turn = 0) => group(zone, [[id, 0, 0, turn]]);
  const notice = (variant: number) => group("curb", [["yard-sign", 0, 0, -f.axis, variant]]);
  const collection = (id: string, count: number) => group("front", Array.from({ length: count }, (_, i): Piece =>
    [id, (i % 3 - 1) * .63, Math.floor(i / 3) * .62, -f.axis, i % 3]));
  const patio = () => {
    const seat = rng.int(0, 2);
    return (!winter && (group("side", [["patio-table", 0, 0, 0, seat], ["patio-chair", 0, -1.19, 0, seat],
      ["patio-chair", 0, 1.19, 2, seat], ["grill", hand * 1.38, .44, 1]], "deck") ||
      group("yard", [["patio-table", 0, 0, 0, seat], ["patio-chair", 0, -1.19, 0, seat],
        ["patio-chair", 0, 1.19, 2, seat]], "patio"))) ||
      group("side", [["grill"], ["cooler", 1, 0]], "patio") || one("side", "grill");
  };
  const garden = () => group("back", [["greenhouse", 0, 0, 2], ["raised-bed", 0, -1.47]]) ||
    group("side", [["raised-bed"], ["raised-bed", 0, 1.14], ["wheelbarrow", 0, -1]]) ||
    one("side", "raised-bed") || one("door", "planter");
  const pool = () => group("yard", [["yard-pool"], ["lounger", 0, -2.31]], "patio", .24) ||
    group("yard", [["yard-pool"]], undefined, .34) ||
    group("yard", [["hot-tub"], ["planter", 1.38, 0]], "deck") || one("side", "hot-tub");
  const hoop = () => {
    for (const a of sockets(f, "drive", hand)) {
      const item = plan(f, a, ["hoop", 0, 0, a.x > f.drive(a.y) ? 1 : -1]);
      if (budget > 0 && Math.abs(a.x - f.drive(a.y)) < 2.2 && space.clear(item.box)) { put(item); return true; }
    }
    return false;
  };
  const fire = () => group("yard", [["fire-pit"], ["patio-chair", 0, -1.17], ["patio-chair", 0, 1.17, 2]], "patio") ||
    one("back", "fire-pit");

  if (discovery) {
    const found = (() => {
      switch (discovery) {
        case "flock": return collection("flamingo", 9) || collection("flamingo", 6);
        case "gnome-council": return collection("gnome", 8);
        case "historic-lawn": return notice(2);
        case "paperwork": return notice(0) && notice(1);
        case "future-shed": return notice(3) && one("side", "lumber");
        case "stop-work": return notice(4) && one("drive", "ladder");
        case "spare-wheels": return group("drive", [["tires"], ["tires", 0, .85], ["tires", 0, 1.7], ["tires", 0, -.85]]);
        case "cook-off": return group("side", [["grill"], ["grill", 0, 1], ["smoker", 0, -1], ["cooler", 0, -1.9]], "patio");
        case "temporary": return notice(7) && one("back", "garden-shed", 2);
        case "mercy": return notice(6);
      }
    })();
    if (!found) delete profile.discovery;
  }
  if (budget && !profile.discovery) switch (kind) {
    case "family":
      if (winter) one("yard", "goal", 2);
      else if (rng.chance(.26)) pool();
      else if (rng.chance(.54) && one("yard", "trampoline")) one("side", "sandbox");
      else group("yard", [["playhouse", 0, 0, 2], ["sandbox", 0, -1.55]]) || one("side", "paddling-pool");
      if (rng.chance(.46)) hoop();
      if (!winter && rng.chance(.6)) one("door", "bicycle");
      break;
    case "sports":
      hoop();
      one("back", "goal", 2);
      if (!winter) { one("side", "trampoline"); one("drive", "bicycle", 1); }
      break;
    case "gardener":
      garden();
      one("door", dry ? shrub() : "flower-border");
      one("front", "birdbath");
      one("back", "garden-shed", 2);
      break;
    case "mechanic":
      group("drive", [["workbench"], ["tool-chest", 0, .8], ["tires", 0, -.82]], "oil") ||
        group("drive", [["tool-chest"], ["tires", 0, .83]], "oil") || one("drive", "tires");
      break;
    case "angler":
      if (!group("drive", [["boat-trailer", 0, 0, -1], ["cooler", 0, 2.32]], "grit") &&
          !group("drive", [["boat-trailer", 0, 0, -1]], "grit")) one("side", "kayak-rack", 1);
      one("back", "garden-shed", 2);
      break;
    case "camper":
      if (!winter) one("side", "kayak-rack", 1);
      fire();
      one("back", "woodpile");
      break;
    case "host":
      if ((dry || rng.chance(.42)) && group("side", [["pergola"], ["grill", 0, -1.7]], "deck")) break;
      patio();
      if (region === "US-TX" || rng.chance(.36)) one("side", "smoker");
      break;
    case "manicured":
      for (const sign of [-1, 1]) {
        const item = plan(f, { x: f.house.x + sign * (f.along / 2 + .52), y: f.front - .52 },
          [dry ? shrub() : "topiary"]);
        if (budget && space.clear(item.box)) put(item);
      }
      one("door", dry ? "planter" : "flower-border");
      one("front", dry ? shrub() : "hedge");
      break;
    case "neglected":
      group("side", [["sofa"], ["tires", 0, 1.03]]) || one("drive", "tires");
      one("back", "garden-shed", 2);
      one("door", shrub());
      break;
    case "renovator":
      group("drive", [["lumber"], ["ladder", 0, .8], ["wheelbarrow", 0, -.82]], "grit") ||
        one("drive", "lumber", 1);
      one("side", "workbench");
      break;
    case "newcomer":
      group("door", [["boxes"], ["boxes", 0, .94]]) || one("drive", "boxes");
      if (rng.chance(.6)) notice(5);
      break;
    case "luxury": pool(); break;
    case "homestead":
      one("back", "garden-shed", 2);
      garden();
      one("back", "woodpile");
      if (!winter) one("side", "clothesline");
      break;
    case "collector": collection(rng.chance(.5) ? "gnome" : "flamingo", 3); break;
    case "ordinary":
      if (rng.chance(.4)) one("back", "garden-shed", 2);
      else if (!winter && rng.chance(.45)) patio();
      break;
    case "minimalist": break;
  }
  const sparse = kind === "minimalist" || kind === "newcomer";
  const tree = () => {
    if (dry) {
      const native = town.climate.id === "sonoran-desert" ? "saguaro-cactus" :
        town.climate.id === "mojave-desert" ? "joshua-tree" : "agave";
      return one("front", rng.pick([native, "agave", "prickly-pear", "yucca-scrub"]));
    }
    const young = (age === "new" && rng.chance(.73)) || kind === "newcomer";
    const species = rng.pick(young ? town.biome.saplings : town.biome.trees);
    const id = species === "oak" && age === "mature" ? "mature-tree" : species;
    return one(rng.chance(.54) ? "front" : "side", id) || one("back", id);
  };
  if (rng.chance(sparse ? .56 : age === "mature" ? .99 : .9)) tree();
  if (old.some(p => p.assetId === "mailbox") || rng.chance(.7)) one("curb", "mailbox", -1);
  if (profile.fence && budget >= 2) {
    const n = fenceRun(profile, f, space, hand, budget - (budget > 4 ? 1 : 0), put);
    if (!n) delete profile.fence;
  } else delete profile.fence;
  for (const p of [...old]) {
    if (!budget || sparse) break;
    const zone = p.assetId === "trash-can" ? "drive" : p.assetId === "shrub" ? "door" : "side";
    if (p.assetId === "mailbox" || (winter && p.assetId === "picnic-table")) continue;
    if (dry && (p.assetId === "sapling" || p.assetId === "shrub")) one(zone, shrub());
    else one(zone, p.assetId);
  }
  if (sparse) return;
  if (budget && !dry && rng.chance(age === "mature" ? .74 : .36)) tree();
  if (budget && rng.chance(.55)) one("door", care === "tidy" ? "planter" : shrub());
  if (budget && rng.chance(.48)) one("drive", "recycling-bin");
}

/** Grow a back run and return down the side. Keep one walk-in gap at the
 * street end. Reject a parallel neighbour and never leave an isolated post. */
function fenceRun(profile: Household, f: Frame, space: Space, hand: number, budget: number, put: (p: Plan) => void) {
  const id = profile.fence!, thickness = getAsset(id).footprint.d;
  const variant = profile.seed % 3;
  const placed: Plan[] = [];
  const panels = (side: number, inset: number) => {
    const along = side ? f.depth * .69 : f.width - 2 * inset;
    const count = Math.min(budget - placed.length, Math.ceil(along / 3.1));
    if (count < 1) return;
    const length = Math.min(3.1, along / count);
    if (length < 1.4) return;
    const run: Plan[] = [];
    for (let i = 0; i < count; i++) {
      const offset = (i + .5) * length;
      const u = side ? side * (f.width / 2 - inset) : hand * (f.width / 2 - inset - offset);
      const v = f.depth - inset - (side ? offset + thickness / 2 : 0);
      const p = f.world(u, v);
      const angle = f.axis + (side ? 1 : 0);
      const box = angle % 2 ? centered(p.x, p.y, thickness, length - .008) : centered(p.x, p.y, length - .008, thickness);
      if (!space.clear(box, false, .035) || space.panels.some(b => (b.w > b.d) === (box.w > box.d) && overlaps(box, b, 1.1))) break;
      run.push({ id, heading: angle * quarter, box, variant });
    }
    if (run.length >= 2 || (side && placed.length)) placed.push(...run);
  };
  for (const inset of [.26, .53, .82]) {
    panels(0, inset);
    const spansRear = placed.length === Math.ceil((f.width - inset * 2) / 3.1);
    panels(hand, inset);
    if (!placed.length || spansRear) panels(-hand, inset);
    if (placed.length) break;
  }
  if (profile.care === "rough" && placed.length >= 5) placed.splice(2, 1);
  for (const p of placed) { put(p); space.panels.push(p.box); }
  return placed.length;
}

/** One final pass after roads, landmark dressing, terrain and vehicle migration.
 * Neither the layout stream nor any building or roadway is modified. */
export function composeNeighborhoods(town: Town, region: string, study?: PropertyStudy) {
  const homes = new Map<string, Building>();
  for (const b of town.buildings) {
    if (b.kind === "house" && b.lotId && !b.campaignLandmark && !b.commandHq &&
        !/garden-center-shop|motel-room-block|mansion-|hall/.test(b.archetypeId)) homes.set(b.lotId, b);
  }
  const lots = town.lots.filter(l => l.identity === "residence" && homes.has(l.id));
  if (!lots.length) return;
  const ids = new Set(lots.map(l => l.id));
  const originals = town.props.filter(p => p.lotId && ids.has(p.lotId));
  const removed = new Set(originals);
  town.props = town.props.filter(p => !removed.has(p));
  const survey = parcelSurvey(town);
  const cap = town.campaignLevel ? campaignLevelById(town.campaignLevel).generation.dressingBudget : DRESSING.districtMax[town.district];
  const groves = town.climate.landscape === "tropical-island" ? town.props.filter(p => p.assetId === "coconut-palm").length : 0;
  for (const [i, lot] of lots.entries()) {
    const building = homes.get(lot.id)!;
    const profile = chooseHousehold(town, lot, building, region, study);
    lot.household = profile;
    const old = originals.filter(p => p.lotId === lot.id);
    const available = Math.floor((cap + groves - town.props.length) / (lots.length - i));
    const limit = profile.shared ? 6 : profile.interest === "ordinary" ? 8 : DRESSING.perLotMax;
    place(town, lot, building, survey(lot), Math.max(0, Math.min(available, limit)), old, region);
  }
}
