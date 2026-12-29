import { countyAt } from './counties';
import { installExhibit } from './exhibit';
import { completeLot } from './parcels';
import { testCrossroads } from './testCrossroads';

// Scoring and grain painting need the real regional landmark, its cells
// and a lease. world/exhibit.test.ts drives the full surveyed approaches.
export function singleExhibit(id: 'gn-4243951' | 'gn-4235980') {
  const county = countyAt('US-IL', 1, id)!;
  const town = testCrossroads(county.level, county.seed);
  const host = town.buildings.find(b => b.campaignLandmark)!;
  host.lotId = 'exhibit';
  town.lots.push(completeLot({
    id: host.lotId, x: host.x - 3, y: host.y - 3, w: 28, d: 28, heading: 0,
    identity: 'farm', zone: 'industrial', accessId: '', templateId: '',
  }));
  town.spawnX = town.spawnY = 28;
  installExhibit(town, id, 'big');
  return town;
}
