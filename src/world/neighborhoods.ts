import { DRESSING } from "../game/constants";
import { campaignLevelById } from "../game/campaign";
import { Rng } from "../game/rng";
import type { Building, GroundPatch, Lot, Prop } from "../structure/types";
import { campaignEligible } from "./campaignPlacement";
import { getAsset, spawnAsset } from "./catalog";
import { PALM_GROVES } from "./landforms";
import { communityMap } from "./communities";
import { aridLandscape } from "./climate";
import { chooseHousehold, type PropertyStudy } from "./household";
import { centered, overlaps, parcelSurvey, type Point, type Rect } from "./parcelSpace";
import { parkHousehold } from "./residentialParking";
import { residentialAccess } from "./residentialAccess";
import { dressCanopy } from "./residentialTrees";
import { plantFoundation } from "./foundation";
import { fenceRun } from "./boundaries";
import { indexNetwork, terrainHeightAt } from "./roads";
import type { Town } from "./town";

const quarter = Math.PI / 2;
export type Space = ReturnType<ReturnType<typeof parcelSurvey>>;
type Piece = [id: string, across?: number, inward?: number, turns?: number, variant?: number];
type Zone = "yard" | "side" | "front" | "drive" | "door" | "curb" | "back";
export interface Plan { veteran?: boolean; gate?: 1 | -1; id: string; box: Rect; heading: number; variant?: number }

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
export type Frame = ReturnType<typeof frame>;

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
  b.gardenTrim = {
    number: 10 + seed % 90, winter,
    flowers: !dry && (kind === "gardener" || care === "tidy" || profile.compact && seed % 3 !== 0),
    timber: profile.community === "rural" || profile.community === "lakeside" || profile.maintenance === "weathered",
    bloom: town.look === "autumn" ? 0xff992c : town.look === "spring" ? 0xffa9bd : seed % 2 ? 0xff644b : 0xffcc55,
  };
  const shrub = () => rng.pick(town.biome.shrubs);
  const vehicleBoxes = parkHousehold(town, lot, kind, region, new Rng(seed ^ 0x53aa), box => space.clear(box, true));
  space.occupied.push(...vehicleBoxes);
  const paint = town.ground.find(p => p.parcel && p.x === lot.x && p.y === lot.y);
  if (paint?.parcel) paint.parcel.care = care;
  const slab = (area: Rect, finish: GroundPatch["finish"]) => {
    town.ground.push({ ...area, finish, seed, cover: "concrete", heading: 0, z: .025 });
  };
  residentialAccess(town, lot, b, space, f);
  // Preserve the original id and salvage of reused template slots. New pieces have no payout.
  const put = ({ id, box, heading, variant, gate, veteran }: Plan) => {
    const at = old.findIndex(p => p.assetId === id);
    const p = at < 0 ? spawnAsset(id, box.x, box.y, heading, variant ?? rng.int(0, id === "yard-pool" ? 2 : getAsset(id).variants - 1), box)
      : Object.assign(old.splice(at, 1)[0]!, box, { heading });
    if (at < 0) p.residential = true;
    p.parcelAligned = true;
    if (gate) p.gate = gate;
    if (profile.maintenance === "weathered" || care === "rough") p.worn = true;
    dressCanopy(p, town, profile, !!veteran);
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
        case "model-town": return one("front", "model-town") || one("side", "model-town");
        case "legal-shed": return one("side", "garden-shed", 2) && notice(8);
        case "duck-club": return !winter && group("yard", [["yard-pool", 0, 0, 0, 3]], undefined, .34);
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
  const green = new Rng(seed ^ 0xf53e);
  const tree = (street: boolean) => {
    if (!budget) return;
    const veteran = green.chance(age === "mature" ? .28 : age === "new" ? .085 : .12);
    const young = !veteran && (age === "new" || (!street && green.chance(.3)));
    if (dry && (!street || !green.chance(.16) || town.props.filter(p => p.assetId === "mesquite" || p.assetId === "desert-palm").length >= 14)) {
      const native = town.climate.id === "sonoran-desert" ? "saguaro-cactus" :
        town.climate.id === "mojave-desert" ? "joshua-tree" : "agave";
      return one("front", green.pick([native, "agave", "prickly-pear", "yucca-scrub"]));
    }
    const species = dry ? "mesquite" : town.biome.id === "subtropical-coast" && !young &&
      !veteran && green.chance(.22) ? "citrus-tree" : green.pick(young ? town.biome.saplings : town.biome.trees);
    const id = species === "oak" && (age === "mature" || veteran) ? "mature-tree" : species;
    if (town.campaignLevel && !campaignEligible(getAsset(id).campaign, town.campaignLevel)) return;
    if (["palmetto-scrub", "ti-plant", "yucca-scrub", "saguaro-cactus"].includes(id)) return one("front", id);
    const stem = id === "banyan" ? 1.2 : /^(mature-tree|oak|pine)$/.test(id) ? .62 : young ? .5 : .52;
    // Reserve the line of sight to the focal point of an unusual yard.
    const display = profile.discovery ? town.props.filter(p => p.lotId === lot.id && !p.crown) : [];
    const anchors = street ? [1, -1].map(n => ({
      x: n * hand * (f.width / 2 - green.range(1.23, 2.15)), y: green.range(1.15, 1.94),
    })) : [];
    anchors.push(...sockets(f, street ? "front" : "back", street ? hand : -hand), ...sockets(f, "side", -hand));
    for (const a of anchors) {
      const pos = f.world(a.x, a.y);
      const box = centered(pos.x, pos.y, stem, stem);
      if (!space.clear(box, false, young ? .23 : .47)) continue;
      if (display.some(p => {
        const dx = pos.x - p.x - p.w / 2, dy = pos.y - p.y - p.d / 2;
        return dx + dy > -.5 && dx + dy < (young ? 8 : 17) && Math.abs(dx - dy) < (young ? 2.1 : 4.5);
      })) continue;
      if (town.props.some(p => (p.crown || p.assetId === "yard-pool") &&
          Math.hypot(pos.x - p.x - p.w / 2, pos.y - p.y - p.d / 2) < (p.crown ? p.crown.radius + (young ? .8 : 1.25) : 3.65))) continue;
      put({ id, box, veteran, heading: f.axis * quarter });
      return true;
    }
  };
  if (green.chance(sparse && age === "new" ? .57 : age === "mature" ? 1 : .94)) tree(true);
  if (!sparse && !dry && green.chance(age === "mature" ? .73 : age === "established" ? .42 : .12)) tree(false);
  const rain = /-(WA|OR|BC)$/.test(region);
  const beds = !budget || (sparse && green.chance(.48)) ? 0 : Math.min(budget,
    kind === "gardener" || care === "tidy" || green.chance(.43) ? 2 : 1);
  plantFoundation(b, profile, space, dry, rain, beds, put);
  if (profile.collection) one("curb", "recycling-bin");
  else if (profile.sale && one("front", "yard-sale")) notice(9);
  if (profile.maintenance === "renovating" && kind !== "renovator") one("drive", green.chance(.5) ? "lumber" : "ladder");
  const mailbox = old.some(p => p.assetId === "mailbox") || rng.chance(.7);
  if (mailbox && (!profile.fence || budget > 5)) one("curb", "mailbox", -1);
  if (profile.fence && budget >= 2) {
    const n = fenceRun(profile, f, space, hand, budget, put);
    if (!n) delete profile.fence;
  } else delete profile.fence;
  if (budget && !sparse && (rain || kind === "gardener") && green.chance(.55)) one("door", "rain-barrel");
  if (budget && (profile.compact || profile.shared || care === "tidy") && green.chance(.6)) one("front", "garden-bench", 2);
  if (budget && !sparse && green.chance(dry ? .72 : .24)) one("side", "condenser");
  for (const p of [...old]) {
    if (!budget || sparse) break;
    const zone = p.assetId === "trash-can" ? "drive" : p.assetId === "shrub" ? "door" : "side";
    if (p.assetId.endsWith("sapling") || p.assetId === "mailbox" || (winter && p.assetId === "picnic-table")) continue;
    if (dry && (p.assetId === "sapling" || p.assetId === "shrub")) one(zone, shrub());
    else one(zone, p.assetId);
  }
  if (sparse) return;
  if (budget && rng.chance(.55)) one("door", care === "tidy" ? "planter" : shrub());
  if (budget && rng.chance(.48)) one("drive", "recycling-bin");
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
  const blocks = communityMap(town, lots, study?.community);
  const ids = new Set(lots.map(l => l.id));
  const originals = town.props.filter(p => p.lotId && ids.has(p.lotId));
  const removed = new Set(originals);
  town.props = town.props.filter(p => !removed.has(p));
  const survey = parcelSurvey(town);
  const cap = town.sceneryLimit ?? (town.campaignLevel ? campaignLevelById(town.campaignLevel).generation.dressingBudget : DRESSING.districtMax[town.district]);
  const groves = town.climate.landscape === "tropical-island" ? Math.min(PALM_GROVES.cap, town.props.filter(p => p.assetId === "coconut-palm").length) : 0;
  for (const [i, lot] of lots.entries()) {
    const building = homes.get(lot.id)!;
    const profile = chooseHousehold(town, lot, building, region, study, blocks.get(lot));
    lot.household = profile;
    const old = originals.filter(p => p.lotId === lot.id);
    const available = Math.floor((cap + groves - town.props.length) / (lots.length - i));
    const limit = profile.shared ? 8 : profile.interest === "ordinary" && !profile.fence ? 10 : DRESSING.perLotMax;
    place(town, lot, building, survey(lot), Math.max(0, Math.min(available, limit)), old, region);
  }
}
