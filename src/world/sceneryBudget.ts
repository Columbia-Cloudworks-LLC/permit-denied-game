import { ISLAND_ORCHARD_TREES, ORCHARD_TREES, PALM_GROVES } from "./landforms";
import type { Town } from "./town";

/** Mirror plantOrchard and plantPalmGroves. A generated orchard is ordinary
 * dressing. Only the species and area authored in the plan have a separate
 * planting allowance. Destructibility and spatial validation are unchanged. */
export function sceneryCounts(town: Town) {
  const blocks = (town.cityDecor?.farms ?? []).filter(farm => farm.orchard && ISLAND_ORCHARD_TREES.includes(farm.orchard));
  const trees = blocks.map(() => 0);
  let palms = 0;
  for (const p of town.props) {
    if (town.climate.landscape === "tropical-island" && p.assetId === "coconut-palm") {
      palms++;
      continue;
    }
    if (!blocks.length) continue;
    const x = p.x + p.w / 2, y = p.y + p.d / 2;
    const i = blocks.findIndex(farm => p.assetId === farm.orchard &&
      x >= farm.x && x < farm.x + farm.w && y >= farm.y && y < farm.y + farm.d);
    if (i >= 0) trees[i] = trees[i]! + 1;
  }
  const grove = Math.min(palms, PALM_GROVES.cap);
  const orchard = trees.reduce((sum, n) => sum + n, 0);
  const dressing = town.props.length - grove - orchard;
  return { dressing, grove, orchard, trees };
}

export function sceneryBudgetIssue(town: Town, budget: number): string | undefined {
  if (town.props.length <= budget && !town.cityDecor?.farms?.length) return;
  const { dressing, trees, grove, orchard } = sceneryCounts(town);
  const excess = trees.findIndex(n => n > ORCHARD_TREES.authored);
  if (excess >= 0) return `orchard block ${excess + 1} has ${trees[excess]} trees, limit ${ORCHARD_TREES.authored}`;
  if (dressing > budget) {
    return `${dressing} dressing assets exceeds ${budget} (${town.props.length} total, ${grove} grove palms, ${orchard} orchard trees)`;
  }
}
