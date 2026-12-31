// Loaded by the game, the asset camera and the dense-city benchmark.
import "./installLowRise";
import * as frontages from "./mixed/art";
import * as offices from "./offices/art";
import * as skyline from "./skyline/art";
import * as spans from "./spans/art";
import { registerStoreys } from "./storeys";
registerStoreys(frontages, offices, skyline, spans);
