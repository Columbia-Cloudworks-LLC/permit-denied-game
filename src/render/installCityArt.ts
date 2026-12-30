import '../garage/assembly';
import { yardVehicle } from './scenery/yard';
import { bayVehicle, lumberTruck } from './scenery/service';
import * as garage from './garage';
import { damageView } from './damageView';
import { courtSpall, buckledPost } from './coveredDamage';
import { mountDamage } from './entryWear';
import { drawCoreStorey, drawCorePressure, drawCoreWreckage, lotSettlement, drawLotWreckage } from './coreCollapseDraw';
import { drawWallHits } from './wallHits';
import { WaterPass } from './deluge';
import { PileHintLayer } from './pileHints';
import * as neighborhood from './nhoodOverlay';
import { Ignition } from './ignition';
import { OverviewMesh } from './overviewMesh';
import { RoofJobs } from './roofJobs';
import { drawDebugOverlay } from './debugOverlay';
import * as decor from './cityDecor';
import { drawFleetPart } from './fleetArt';
import { drawCivilianPart } from './civilianCars';
import { monumentCommands } from './monument';
import * as parked from './parkedCar';
import { registerCityArt } from './cityArt';
import * as silos from './silos';
import * as fracture from './fractureDraw';
import { drawDebris } from './debrisDraw';
import * as yard from './yardBreakDraw';
import { drawBladeBank, drawLooseContact, submitLoose } from './looseDraw';
import * as effects from './effectsDraw';
import { drawDozer, lookKey } from './vehicles';

registerCityArt({
  yardVehicle,
  bayVehicle, lumberTruck,
  ...parked,
  ...garage,
  damageView, courtSpall, buckledPost,
  mountDamage,
  drawCoreStorey, drawCorePressure, drawCoreWreckage, lotSettlement, drawLotWreckage,
  drawWallHits,
  WaterPass,
  PileHintLayer,
  ...neighborhood,
  Ignition,
  OverviewMesh,
  RoofJobs,
  drawDebugOverlay,
  drawDozer,
  lookKey,
  ...effects,
  ...decor,
  drawCivilianPart,
  drawFleetPart,
  monumentCommands,
  ...silos,
  drawDebris,
  ...fracture,
  ...yard,
  drawBladeBank,
  drawLooseContact,
  submitLoose,
});
