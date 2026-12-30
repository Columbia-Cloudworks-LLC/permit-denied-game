import { villagePlan, winding, type Address, type Village } from './estateVillages';
import { linePoints, type RoadBuilder, type RoadPoint } from './roads';
import { estateTemplate } from './estateTemplate';
import { estateSurvey, STATE_ESTATES, type EstateSurvey } from './estateRegions';
import { estateSurface, fitEstate } from './estateTerrain';
import { dressApproach } from './estateStreetscape';
import type { BuildingSite } from './buildingSites';
import { estatePlan, placeEstate } from './estatePlans';
import { connectEstate } from './estateGround';
import type { Lot } from '../structure/types';
import type { Town } from './town';

type Point = { x: number; y: number };
const flat = ({x, y}: Point) => ({ x, y, elev: 0 });

function approachRoad(s: EstateSurvey) {
  const { portal, gate, bend, land } = s;
  const at = (t: number, scale = 0) => ({
    x: portal.x + (gate.x - portal.x) * t + bend * scale,
    y: portal.y + (gate.y - 18 - portal.y) * t,
  });
  // Each region has a different silhouette even before the state offsets.
  const turns = () => {
    switch (land) {
      case 'pass': return [at(.22, 1.12), at(.4, 1.03), at(.42, -1.18), at(.67, -1.1), at(.7, .84), at(.86, .78)];
      case 'mesa': return [at(.18, -.55), at(.32, -1.37), at(.48, -1.4), at(.56, 1.34), at(.79, 1.11)];
      case 'prairie': return [at(.45, .76), at(.7, .28)];
      case 'keys': return [at(.38, .45), at(.66, -.38)];
      case 'cape': return [at(.29, 1.22), at(.55, 1.14), at(.72, -.74)];
      case 'lakes': return [at(.3, -.85), at(.55, -1.18), at(.77, -.19)];
      case 'river': return [at(.26, -.5), at(.53, .86), at(.7, .84)];
      case 'marsh': return [at(.29, .82), at(.44, .73), at(.65, -.81), at(.79, -.68)];
      case 'hills': return [at(.27, -.92), at(.49, -1), at(.57, 1.22), at(.8, 1)];
    }
  };
  return winding([portal, { x: portal.x, y: portal.y + 11 }, ...turns(),
    { x: gate.x, y: gate.y - 25 }, { x: gate.x, y: gate.y - 18 }]);
}

function layOut(s: EstateSurvey, drive: RoadPoint[], b: RoadBuilder, towns: Village[]) {
  const plots: Address[] = [];
  const { gate, villages } = s;
  const street = (points: RoadPoint[], width: number, local = false) => {
    const a = points[0], z = points.at(-1)!;
    b.segment(b.node(a.x, a.y), b.node(z.x, z.y), points, {
      roadClass: local ? 'residential' : 'rural', width, shoulder: local ? .42 : .65,
    });
  };
  street(drive.map(flat), 6.2);
  street(linePoints(flat(drive.at(-1)!), flat({ x: gate.x, y: villages[0].north })), 7.2);
  for (const side of [-1, 1]) plots.push({
    id: 'mansion-gatehouse', name: side < 0 ? 'Visitor Control' : 'Security Office',
    x: gate.x + side * 9, y: gate.y,
  });

  for (const town of towns) {
    for (const lane of town.streets) street(lane.points.map(flat), lane.width, lane.local);
    plots.push(...town.plots);
  }
  return plots;
}

/** The lazy atlas supplies the state survey. The campaign still owns the site,
 * objective, command post, access graph, terrain features and lot validation. */
export function estateDistrict(region: string) {
  const template = estateTemplate(region);
  if (!template || !STATE_ESTATES[template]) return;
  const s = estateSurvey(STATE_ESTATES[template]);
  const towns = s.villages.map((v, i) => villagePlan(s, v, i));
  const drive = approachRoad(s);
  const plan = estatePlan(template, s.portal);
  const bounds = { minX: 0, minY: 0, maxX: s.width, maxY: s.depth };
  return {
    ...s, bounds, plan,
    villages: towns.map(({ name, x, north, south, court }) => ({ name, x, north, south, court })),
    place: (site: BuildingSite, id: string) => placeEstate(plan, site, id),
    courts: towns.map(({ court: c }) => {
      return { x: c.x - 7, y: c.y - 6, w: 14, d: 12 };
    }),
    streets: (b: RoadBuilder) => layOut(s, drive, b, towns),
    connect: (b: RoadBuilder, lots: Lot[], site: BuildingSite) => connectEstate(plan, b, lots, site.buildings),
    surface: (seed: number) => estateSurface(s, drive, bounds, seed, plan, towns),
    dress(t: Town) {
      fitEstate(t, s);
      dressApproach(t, s, towns);
    },
  };
}
