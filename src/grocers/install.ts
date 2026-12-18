import { aftermath } from './hall';
import { spill } from './market';
import { grocers, grocerBuildings } from './catalog';
import { yardGrocers } from './registry';
import { civicStyles } from '../render/civicStyle';
import { bay, grounds } from './art';
import { panel } from './roof';
yardGrocers.buildings = grocerBuildings;
yardGrocers.grounds = grounds;
for (const g of grocers) {
  const width = g.w >= 13 ? 5 : 3;
  civicStyles[g.id] = {
    detail: g.key === 'independent' ? spill : g.key === 'hall' ? aftermath : undefined,
    masonry: g.wall,
    trim: g.trim,
    label: g.key === 'independent' ? 'MARKET' : g.sign,
    start: g.entry - Math.floor(width / 2),
    width,
    windows: 'ribbon',
    storefront: (p, i, f, front, glass) => bay(g, p, i, f, front, glass),
    panel: (p, _, x, y, _f, snow) => panel(g, p, x, y, snow),
  };
}
