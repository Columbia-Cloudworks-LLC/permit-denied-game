import * as decor from './cityDecor';
import { monumentCommands } from './monument';
import { registerCityArt } from './cityArt';

registerCityArt({ ...decor, monumentCommands });
