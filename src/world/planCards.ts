import { destinationPlan } from './destinationPlans';
import { placeRows } from './placeRows';

// A map needs the facts on a county card, never the code that builds its city.
// Vite serializes only these fields. The authoritative plans stay in gameplay.
interface PlanCard {
  id: string;
  name: string;
  landmark: string;
  timeLimit: number;
  dollarTarget: number;
}

export const planCards: Record<string, PlanCard | undefined> = {};
for (const [geoname, , regionId, index, , , , , , , , primary] of placeRows) {
  const id = 'gn-' + geoname;
  const plan = destinationPlan({ id, regionId, index, primary });
  if (plan) planCards[id] = {
    id: plan.id, name: plan.name, landmark: plan.landmarks[0]!.label,
    timeLimit: plan.timeLimit, dollarTarget: plan.dollarTarget,
  };
}
