import * as garage from './garage';
import { damageView } from './damageView';
import { courtSpall, buckledPost } from './coveredDamage';
import { mountDamage } from './entryWear';
import { drawCoreStorey } from './coreCollapseDraw';
import { drawWallHits } from './wallHits';
import { WaterPass } from './deluge';
import { PileHintLayer } from './pileHints';
import * as neighborhood from './nhoodOverlay';
import { Ignition } from './ignition';
import { OverviewMesh } from './overviewMesh';
import { RoofJobs } from './roofJobs';
import { drawDebugOverlay } from './debugOverlay';
import * as decor from './cityDecor';
import { monumentCommands } from './monument';
import { registerCityArt } from './cityArt';
import * as silos from './silos';
import * as fracture from './fractureDraw';
import { drawDebris } from './debrisDraw';
import * as yard from './yardBreakDraw';
import { drawBladeBank, drawLooseContact, submitLoose } from './looseDraw';
import * as effects from './effectsDraw';
import { drawDozer, lookKey } from './vehicles';

registerCityArt({
  ...garage,
  damageView, courtSpall, buckledPost,
  mountDamage,
  drawCoreStorey,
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
  monumentCommands,
  ...silos,
  drawDebris,
  ...fracture,
  ...yard,
  drawBladeBank,
  drawLooseContact,
  submitLoose,
});
