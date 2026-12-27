import type { Town, WreckageArt } from '../town';
import { body, deposit, silk } from './scrap';
import { paintFoundation } from './ruins';
import { finishProp, identifySalvage } from './propFinish';
export function wreckageArt(town: Pick<Town, 'buildings'>): WreckageArt {
  const hosts = new Map(town.buildings.map((b) => [b.id, b]));
  const towerColor = town.buildings.find((b) => b.monument?.definition.figure === 'cooling-tower')?.monument?.definition
    .color;
  return {
    site: (g, site) => paintFoundation(g, site, hosts.get(site.buildingId)),
    trim: finishProp,
    salvage: identifySalvage,
    silk,
    body: (g, r) => body(g, r, towerColor),
    deposit,
  };
}
