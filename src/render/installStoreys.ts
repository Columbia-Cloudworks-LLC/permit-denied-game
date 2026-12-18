// Loaded by the game, the asset camera and the dense-city benchmark.
import { sanctuaryDetails } from "./sanctuaryDetails";
import { installCivicArt } from "./civicArt";
import { civicEntry, civicWall } from "./civicFacade";
import { synagogueGrounds } from "./synagogue";
import { synagogueRoof } from "./synagogueRoof";
import * as frontages from "./mixed/art";
import * as offices from "./offices/art";
import * as skyline from "./skyline/art";
import * as spans from "./spans/art";
import { registerStoreys } from "./storeys";
installCivicArt({
  sanctuaryDetails,
  civicEntry,
  civicWall,
  synagogueGrounds,
  synagogueRoof,
});
registerStoreys(frontages, offices, skyline, spans);
