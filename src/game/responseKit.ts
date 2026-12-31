import '../render/installCityArt';
import "../render/installStoreys";
import "../grocers/install";
import "../libraries/install";
import "../render/utilities/install";
import "../render/farms/install";
import "../render/installMosques";
import "../churches/install";
import '../render/estate/install';
// The fixed-step world (including water, materials and fire spread) is
// needed for playable sessions only. Load alongside their presentation.
export { planConfluence } from '../world/confluence';
import { CiaDetail } from '../sim/cia';
import { MountedPatrol } from '../sim/mounted';
import { Pedestrians } from '../sim/pedestrians';
export { submitAgents } from '../render/cia';
export { submitMounted } from '../render/mounted';
export { legendHud } from '../render/legendHud';
export { submitPedestrians } from '../render/pedestrians';
import { prepareRoadArt } from '../render/roadAhead';
import { prepareWorld as prepareContacts } from '../sim/worldSim';

export function prepareWorld(
  ...[town, driver, preset, device, mapSeed]: [...Parameters<typeof prepareRoadArt>, mapSeed?: number]
) {
  if (town.traffic?.config.civilians && !town.pedestrians)
    town.pedestrians = new Pedestrians(town, town.traffic.config, mapSeed);
  if (town.authority) {
    town.authority.mounted ??= MountedPatrol.forTown(town);
    town.authority.cia ??= CiaDetail.forTown(town);
  }
  prepareContacts(town);
  prepareRoadArt(town, driver, preset, device);
}
export { prepareImpacts } from './galenaImpact';
export { prepareEffects } from '../render/warmEffects';
export { buildPost } from '../world/raidPost';
export { operation } from './raidPlan';
export { Command, raidObjectives } from '../sim/command';
export { CountyWorks } from './countyWorks';
export { WorksDesk } from '../render/worksDesk';
export { populatePublicWorks } from './publicWorks';
export { stepWorld } from '../sim/worldSim';
export { Airlift } from './airlift';
export { Rampage } from './rampage';
export { RampageHud, ledger } from '../render/rampageHud';
export { Survival } from '../sim/survival';
export { Encore, pickShow } from '../fx/encore';
export { submitFleet } from '../render/quadcopter';
export { submitCounty } from '../render/countySignals';
import { Filter, defaultFilterVert, passthroughFrag } from 'pixi.js';
export { Rectangle } from 'pixi.js';
export function victoryPass() {
  return Filter.from({
    gl: { vertex: defaultFilterVert, fragment: passthroughFrag },
    antialias: 'on',
    resolution: 'inherit',
  });
}
export { submitConvoy } from '../render/victoryDetails';
export { envelopeShade } from '../render/recoveryDraw';
export { drawSurvival } from '../render/survivalDraw';
export { playSurvivalFeedback } from '../fx/survivalFeedback';
export { Retribution } from '../sim/retribution';
export { MapObjectives } from './objectives';
export { DivineHud } from '../render/divine';
export { submitDivine } from '../render/divineDraw';

export { createReports } from '../privacy/performance';
