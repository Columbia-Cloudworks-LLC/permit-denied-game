import { readingRoom } from './beaux';
import { garden } from './pavilion';
import { libraryBuildings, libraries, recess } from './catalog';
import { yardLibraries } from './registry';
import { civicStyles } from '../render/civicStyle';
import { libraryBay, libraryPanel, grounds } from './art';

yardLibraries.buildings = libraryBuildings;
yardLibraries.grounds = grounds;
for (const c of libraries) {
  const width = c.entry;
  const b = libraryBuildings.find((b) => b.id === c.id)!;
  const classic = ['carnegie', 'beaux-arts', 'romanesque', 'gothic', 'postmodern', 'pueblo'].includes(c.key);
  const sash = ['georgian', 'prairie', 'suburban'].includes(c.key);
  civicStyles[c.id] = {
    courtyard: c.key === 'pavilion',
    detail: c.key === 'pavilion' ? garden : c.key === 'beaux-arts' ? readingRoom : undefined,
    masonry: c.wall,
    trim: c.trim,
    label: 'LIBRARY',
    start: (b.w - width) / 2,
    width,
    windows: classic ? 'arch' : sash ? 'sash' : 'ribbon',
    peak: c.key === 'beaux-arts' ? 1.22 : c.peak,
    recess: recess(c),
    canopy: !classic && !c.peak,
    bay: (p, i, f, front, glass) => libraryBay(c, p, i, f, front, glass),
    panel: (p, b, x, y, f, snow) => libraryPanel(c, p, b, x, y, f, snow),
  };
}
