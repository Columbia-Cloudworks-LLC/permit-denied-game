import { authorityProfile } from '../game/authority';
import type { CampaignLevelDef } from '../game/campaign';
import { PileField } from '../sim/pile';
import { createBuildingFromArchetype } from '../structure/building';
import { emptyTerrain, linePoints, pt, RoadBuilder } from './roads';
import { emptyGrassGrid } from './terrain';
import { createTown } from './town';

// Dispatch and vehicle logic need working exits, lanes and collision targets.
// Keep placement, traffic flow and replay tests on the generated counties.
export function testCrossroads(level: CampaignLevelDef, seed = 19) {
  return createTown({
    seed,
    populate(town) {
      const size = 120;
      town.district = 'd30';
      town.campaignLevel = level.id;
      town.maxX = town.maxY = size;
      town.terrain = emptyTerrain(0, 0, size, size);
      town.surface = emptyGrassGrid(0, 0, size, size);
      town.pile = new PileField(0, 0, size, size);
      const roads = new RoadBuilder();
      const junction = roads.node(28, 28);
      for (const exit of [roads.node(0, 28), roads.node(size, 28), roads.node(28, 0), roads.node(28, size)]) {
        exit.gateway = true;
        roads.segment(junction, exit, linePoints(pt(junction), pt(exit)), { roadClass: 'residential' });
      }
      town.network = roads.finish();
      const hq = createBuildingFromArchetype(authorityProfile(level.index).hq.buildingId, 'COMMAND', 50, 48);
      hq.commandHq = true;
      const landmark = createBuildingFromArchetype(level.landmark.buildingId, level.landmark.label, 82, 70);
      landmark.campaignLandmark = true;
      town.buildings.push(hq, landmark);
      return town;
    },
  });
}
