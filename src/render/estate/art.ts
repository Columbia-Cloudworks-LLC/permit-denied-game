import type { Town } from '../../world/town';
import { bind as bindStyles } from './style';
import { outfitShops } from './shops';
import { outfitVillas } from './villas';
import { outfitEstate } from './architecture';
import { bindCheckpoint } from './checkpoint';

export function bind(town: Town) {
  bindStyles(town);
  outfitEstate(town);
  outfitVillas(town);
  outfitShops(town);
  bindCheckpoint(town);
}

export { paintApproach, paintApron } from "./checkpoint";
export { plant, borders, clearGarden } from "./grove";
export { style } from "./style";
export { grounds } from "./grounds";
export { wall, entry, carriage } from "./front";
export { panel, deck } from "./roof";
export { floor, fixture } from "./rooms";
