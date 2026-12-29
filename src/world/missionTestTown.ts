import { buildMonorail } from '../sim/monorail';
import { createBuildingFromArchetype } from '../structure/building';
import type { CityPlan } from './cityPlan';
import { createTown } from './town';

// Contract tests damage real structures. Only stand the authored sites and
// transit they can damage. Layout tests separately exercise the dispatched
// city, including the street graph, generated infill, grading and site art.
export function missionTestTown(plan: CityPlan, seed: number) {
  return createTown({
    seed,
    populate(town) {
      town.standardJob = plan.standardJob;
      if (plan.spawn) {
        town.spawnX = plan.spawn.x;
        town.spawnY = plan.spawn.y;
        town.spawnHeading = plan.spawn.heading;
      }
      town.buildings = plan.landmarks.map(({ buildingId, label, x, y }, i) => {
        const building = createBuildingFromArchetype(buildingId, label.toUpperCase(), x, y);
        if (i === 0) building.campaignLandmark = true;
        else {
          building.cityLandmark = true;
          building.regionalSignature = label;
        }
        return building;
      });
      town.monorails = plan.monorails?.map(buildMonorail);
      for (const line of town.monorails ?? []) town.props.push(...line.pylons);
      return town;
    },
  });
}
