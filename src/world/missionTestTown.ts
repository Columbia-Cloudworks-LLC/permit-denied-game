import { buildMonorail } from '../sim/monorail';
import { createBuildingFromArchetype } from '../structure/building';
import { buildPlanStreets, type CityPlan } from './cityPlan';
import { emptyTerrain, RoadBuilder } from './roads';
import { emptyGrassGrid } from './terrain';
import { PileField } from '../sim/pile';
import { buildPlanGimmicks, planGimmickProps } from '../sim/planGimmick';
import { createTown, type Town } from './town';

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

// Physics scenarios need the actual streets and trigger geometry. Each run
// owns its damage, pile, network and vehicles, even for the same city.
export function missionStreets(plan: CityPlan, seed: number) {
  const town = missionTestTown(plan, seed);
  town.maxX = plan.width;
  town.maxY = plan.depth;
  town.terrain = emptyTerrain(0, 0, plan.width, plan.depth);
  town.surface = emptyGrassGrid(0, 0, plan.width, plan.depth);
  town.pile = new PileField(0, 0, plan.width, plan.depth);
  const streets = new RoadBuilder();
  buildPlanStreets(streets, plan);
  town.network = streets.finish();
  if (plan.gimmicks) {
    town.planGimmicks = buildPlanGimmicks({ landmarks: plan.landmarks, gimmicks: plan.gimmicks }, town.buildings);
    town.props.push(...planGimmickProps(town.planGimmicks));
  }
  return town;
}

// Copy the fitted ground as one graph so grade and terrain keep any aliases.
// Mutable road, damage, pile and trigger state belongs to the new test.
export function missionOnSurvey(plan: CityPlan, survey: Town) {
  const town = missionStreets(plan, survey.seed);
  const ground = structuredClone({ surface: survey.surface, terrain: survey.terrain, grade: survey.network.grade });
  town.surface = ground.surface;
  town.terrain = ground.terrain;
  town.network.grade = ground.grade;
  town.biome = survey.biome;
  town.climate = survey.climate;
  return town;
}
