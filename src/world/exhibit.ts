import { distToSegment } from '../game/math';
import type { ShadowLayer } from '../render/shadowLayer';
import type { Graphics } from 'pixi.js';
import type { ParticlePool } from '../fx/particles';
import type { JobKind } from '../game/arcade';
import { createBuildingFromDefinition } from '../structure/building';
import type { Building, WorldEvent } from '../structure/types';
import type { Dozer } from '../vehicle/dozer';
import { stepExhibit } from '../sim/exhibit';
import { drawExhibit } from '../render/exhibit';
import { archetypeFootprint } from './parcels';
import { archetypeById } from './archetypes';
import { restoreSurface } from './geography';
import { gradeSurvey } from './grading';
import { SURFACE_ID } from './terrain';
import { projectPointToPolyline } from './roads';
import type { Town } from './town';

const locations = {
  'gn-4235980': 'grain', 'gn-4243951': 'cow', 'gn-4915703': 'fair',
  'gn-4233813': 'mall', 'gn-4250542': 'office',
} as const;
export function hasExhibit(id: string | undefined, job: JobKind) {
  const kind = locations[id as keyof typeof locations];
  return !!kind && job !== 'standard' && (kind !== 'office' || job === 'finale');
}
type Kind = typeof locations[keyof typeof locations];
type Tenant = [lot: string, title: string, sign: string, refit?: string];

// A temporary lease, applied only to a fresh specialty instance. All roads,
// jurisdiction assets, the regular job and the atlas photograph stay original.
const leases: Record<Kind, Tenant[]> = {
  grain: [['', 'The Great Grain Avalanche', 'CORN RESERVE']],
  cow: [['', 'Gladys • World’s Largest Fiberglass Cow', 'WORLD RECORD MILK', 'service-station-canopy']],
  mall: [
    ['', 'Dead Mall • Anchor Store', 'MALL CLOSED'],
    ['', 'Permanent Clearance', 'CLEARANCE', 'laundromat'],
    ['', 'Food Court of Appeals', 'FOOD COURT'],
    ['', 'Vacancy Outfitters', 'VACANCY', 'storefront'],
  ],
  fair: [
    ['', 'County Fair • Wheel of Cheese', 'COUNTY FAIR', 'service-station-canopy'],
    ['', 'Exhibition Hall', 'PRIZE HOGS', 'small-grocery'],
    ['', 'Everything Fried', 'FRIED CORN'],
    ['', 'Bureau of Ribbons', 'BLUE RIBBON'],
  ],
  office: [
    ['estate-3', 'Illinois Department of Transportation', 'IDOT'],
    ['estate-1', 'Illinois Department of Revenue', 'REVENUE'],
    ['estate-2', 'Illinois Department of Natural Resources', 'IDNR'],
    ['estate-0', 'Illinois Department of Commerce and Economic Opportunity', 'DCEO'],
  ],
};

export type Emit = (x: number, y: number, radius: number, depth: number, run: (g: Graphics) => void,
  key?: string, offsetX?: number, offsetY?: number) => void;
/** z is clearance above the contact surface, including during flight. */
export interface Heap {
  x: number; y: number; vx: number; vy: number; z: number; vz: number; size: number;
}
export interface Link {
  a: Building; b: Building; x: number; y: number; dx: number; dy: number;
  fall: number; from?: Building;
}
export interface Exhibit {
  kind: Kind;
  job: JobKind;
  targets: Building[];
  signs: string[];
  discovered: boolean;
  pushed?: boolean;
  time: number;
  trussStrain: number;
  ages: number[];
  revisions: number[];
  links: Link[];
  statue: Heap & { spin: number; contact: number };
  step(dozer: Dozer, dt: number, events: WorldEvent[], particles: ParticlePool): number;
  draw(emit: Emit, shadows?: Pick<ShadowLayer,'batch'>): void;
}

export function center(b: Building) {
  return { x: b.x + b.cellSize * b.w / 2, y: b.y + b.cellSize * b.d / 2 };
}

/** Pull both ends of the skywalk back to the outside wall. */
function link(a: Building, b: Building): Link {
  const p = center(a), q = center(b);
  const dx = q.x - p.x, dy = q.y - p.y;
  const inset = (host: Building) => .5 * host.cellSize / Math.max(Math.abs(dx)/host.w, Math.abs(dy)/host.d);
  const u = inset(a), span = 1 - u - inset(b);
  return { a, b, x: p.x + dx*u, y: p.y + dy*u, dx: dx*span, dy: dy*span, fall: 0 };
}

// Pick a walkable group on this survey. Parcel numbers change as water moves
// the street grid, and the wheel needs an actual canopy-sized foundation.
function streetHosts(town: Town, tenants: Tenant[]) {
  const hosts: Building[] = [];
  const lots = new Map(town.lots.map(lot => [lot.id, lot]));
  const candidates = town.buildings.filter(b => !b.commandHq && !b.campaignLandmark && b.lotId && lots.get(b.lotId)?.drivewayId);
  for (const [, , , id] of tenants) {
    const spec = id && archetypeFootprint(archetypeById(id));
    const aim = hosts.length ? center(hosts[0]) : { x: town.spawnX, y: town.spawnY };
    const distance = (b: Building) => Math.hypot(center(b).x - aim.x, center(b).y - aim.y);
    const host = candidates.filter(b => {
      const pad = lots.get(b.lotId!)!.buildable;
      return !hosts.includes(b) && (spec ? spec.w <= pad.w && spec.d <= pad.d : b.floors <= 3);
    }).sort((a, b) => distance(a) - distance(b))[0];
    if (!host) return [];
    hosts.push(host);
  }
  return hosts;
}

function mallLinks(targets: Building[]): Link[] {
  const x = targets.reduce((sum, b) => sum + center(b).x, 0) / targets.length;
  const y = targets.reduce((sum, b) => sum + center(b).y, 0) / targets.length;
  const angle = (b: Building) => Math.atan2(center(b).y - y, center(b).x - x);
  const ring = [...targets].sort((a, b) => angle(a) - angle(b));
  // The first and third spans meet at the lantern landing. Connect the
  // diagonals first and put the second doorway on Clearance's adjacent wall.
  const shop = ring.indexOf(targets[1]);
  const at = (offset: number) => ring[(shop + offset) % ring.length];
  return [link(at(2), at(0)), link(at(0), at(1)), link(at(1), at(3)), link(at(3), at(2))];
}

function refit(town: Town, b: Building, id: string, name: string) {
  const lot = town.lots.find(l => l.id === b.lotId)!;
  const spec = archetypeById(id);
  const { w, d } = archetypeFootprint(spec);
  if (!lot || w > lot.buildable.w || d > lot.buildable.d) return b;
  const pad = lot.buildable;
  // A trussed center spine carries the oversized attraction. A pass down
  // the middle can sever its base, unlike a four-corner fuel canopy.
  const frame = spec.canopy ? {...spec, canopy: {columns: [
    {x:1,y:1},{x:6,y:1},{x:1,y:5},{x:6,y:5},
    {x:0,y:3},{x:3,y:3},{x:4,y:3},{x:7,y:3},
  ]}} : spec;
  const replacement = createBuildingFromDefinition(frame, name, pad.x + (pad.w-w)/2, pad.y + (pad.d-d)/2);
  replacement.lotId = lot.id;
  replacement.campaignLandmark = b.campaignLandmark;
  replacement.elev = b.elev;
  replacement.facadeDetails = replacement.facadeDetails.filter(d => d.kind !== 'rooftop-sign');
  town.buildings[town.buildings.indexOf(b)] = replacement;
  town.props = town.props.filter(p => p.lotId !== lot.id || p.x+p.w < replacement.x-.3 ||
    p.y+p.d < replacement.y-.3 || p.x > replacement.x+w+.3 || p.y > replacement.y+d+.3);
  return replacement;
}

export function installExhibit(town: Town, destinationId: string | undefined, job: JobKind): void {
  const kind = locations[destinationId as keyof typeof locations];
  if (town.exhibit || !hasExhibit(destinationId, job)) return;
  const tenants = leases[kind];
  // Parcel indices change as rivers displace lots. A single attraction
  // needs a real approach from its own frontage, clear of the command post.
  const single = kind === 'cow' || kind === 'grain';
  const hosts = single ? [town.buildings.find(b => b.campaignLandmark && !b.commandHq)]
    : kind !== 'office' ? streetHosts(town, tenants)
    : tenants.map(([id]) => town.buildings.find(b => b.lotId === id && !b.commandHq));
  if (hosts.length !== tenants.length || hosts.some(b => !b)) return;
  const targets = tenants.map(([, name,, id], i) => {
    const host = hosts[i]!;
    const b = id ? refit(town, host, id, name) : host;
    b.name = name;
    if (b.canopy && (kind === 'cow' || kind === 'fair')) b.exhibitDeck = kind;
    b.fasciaColor = kind === 'office' ? 0x254463 : kind === 'mall' ? 0x208486 : 0xba4029;
    if (kind === 'mall') { b.wallColor = 0xd3b79d; b.powerOut = true; }
    b.visualRevision++;
    return b;
  });
  const f = town.surface.geography?.relief;
  if (f && targets.some((b, i) => b !== hosts[i])) {
    restoreSurface(f, i => town.surface.surface[i] === SURFACE_ID.water);
    gradeSurvey(town, f);
  }
  const c = center(targets[0]);
  if (kind !== 'office') {
    const lot = town.lots.find(l => l.id === targets[0].lotId);
    const drive = town.network.segments.find(s => s.id === lot?.drivewayId);
    if (drive) {
      const curb = drive.points[0];
      const street = town.network.segments.find(s => s.id === lot?.frontage.segmentId);
      const p = street ? projectPointToPolyline(street.points, c.x, c.y) : curb;
      town.spawnX = p.x;
      town.spawnY = p.y;
    }
  }
  // On a regional estate the approach starts well outside the office grounds.
  if (!town.estateApproach) town.spawnHeading = Math.atan2(c.y - town.spawnY, c.x - town.spawnX);
  const links = kind === 'mall' ? mallLinks(targets)
    : kind === 'office' ? targets.slice(0,3).map(b => link(b,targets[3])) : [];
  if (kind === 'mall') {
    // Clear only crowns in the leased corridors. Keep the other street trees.
    town.props = town.props.filter(p => !p.crown || !links.some(l =>
      distToSegment(p.x+p.w/2,p.y+p.d/2,l.x,l.y,l.x+l.dx,l.y+l.dy) < 1.1+p.crown!.radius));
  }
  town.exhibit = {
    kind, job: kind === 'office' ? 'finale' : kind === 'grain' || kind === 'cow' ? 'big' : 'sweep', targets, discovered: false, signs: tenants.map(t => t[2]), time: 0, trussStrain: 0,
    ages: targets.map(() => -1), revisions: targets.map(() => -1), links,
    statue: { ...c, vx: 0, vy: 0, vz: 0, z: 0, size: 2, spin: 0, contact: 0 },
    step(dozer, dt, events, particles) { return stepExhibit(town, this, dozer, dt, events, particles); },
    draw(emit, shadows) { drawExhibit(this, emit, town.network.grade, shadows); },
  };
  town.visualRevision++;
}
