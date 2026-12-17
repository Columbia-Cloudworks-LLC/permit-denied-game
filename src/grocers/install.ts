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
    masonry: g.wall,
    trim: g.trim,
    label: g.sign,
    start: g.entry - Math.floor(width / 2),
    width,
    windows: 'ribbon',
    storefront: (p, i, f, front, glass) => bay(g, p, i, f, front, glass),
    panel: (p, _, x, y, _f, snow) => panel(g, p, x, y, snow),
  };
}
