import { churches, churchBuildings } from './catalog';
import { churchCommands } from './damage';
import { churchArt, churchHeadroom, installChurchCatalog } from './registry';

import { CELL, ISO_H, ISO_Z } from '../game/constants';
import { drawChurch } from './exterior';

installChurchCatalog({ churches, churchBuildings });
for (const c of churches) {
  churchArt.set(c.id, (b, alpha) => churchCommands(c, b, alpha));
  let height: number | undefined;
  churchHeadroom.set(c.id, () => {
    if (height !== undefined) return height;
    let top = 0;
    drawChurch(undefined, c, 0, 0, (_surface, _color, points) => {
      for (const [x, y, z] of points) top = Math.max(top, CELL * (z * 1.55 - ((x + y) * ISO_H) / ISO_Z));
    });
    return (height = top);
  });
}
