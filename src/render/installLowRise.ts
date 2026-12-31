// The farm districts need the civic, storefront and industrial details.
import { sanctuaryDetails } from "./sanctuaryDetails";
import { installCivicArt } from "./civicArt";
import { civicEntry, civicWall } from "./civicFacade";
import { synagogueGrounds } from "./synagogue";
import { synagogueRoof } from "./synagogueRoof";
import * as frontages from "./mixed/art";
import * as spans from "./spans/art";
import { registerStoreys } from "./storeys";
installCivicArt({
  sanctuaryDetails,
  civicEntry,
  civicWall,
  synagogueGrounds,
  synagogueRoof,
});
registerStoreys(frontages, spans);
