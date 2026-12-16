// Loaded by the game, the asset camera and the dense-city benchmark.
import * as frontages from "./mixed/art";
import * as offices from "./offices/art";
import { registerStoreys } from "./storeys";
registerStoreys(frontages, offices);
