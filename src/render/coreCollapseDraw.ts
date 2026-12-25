import type { Graphics } from 'pixi.js';
import { FLOOR_Z } from '../game/constants';
import { fallingShell } from '../structure/coreCollapse';
import type { Building } from '../structure/types';
import { flatRoofDecks } from './buildingSurfaces';
import { drawFaceWindow, drawIsoBox, PAL } from './drawIso';
import { facadeDetailCommand } from './facadeDetails';
import { drawWallSpan } from './facadeDraw';
import { drawRoofBay } from './roofDraw';
import { deckHasFrontParapet, drawDeckFrontParapet, drawFlatDeck } from './roofFinish';
import { drawRooftopFixture, rooftopVisibleAt } from './rooftopDraw';
import { storeys } from './storeys';
import { wallPaintSpans, wallTone } from './wallPaint';

export type CoreFloorRect = NonNullable<Building['coreCollapse']>['floors'][number];

/** All coordinates stay at release height. The renderer translates the whole floor down,
 * including its own setback roofs, trim and plant. The pile clips the bottom storey. */
export function drawCoreStorey(g: Graphics, live: Building, floor: number, burial: number, snow: boolean): void {
  const b = fallingShell(live), cs = b.cellSize, z = floor * FLOOR_Z;
  if (z + FLOOR_Z <= burial) return;
  if (b.openDecks) {
    if (z >= burial) for (const r of b.coreCollapse!.floors) if (r.floor === floor)
      drawIsoBox(g, b.x + r.x * cs, b.y + r.y * cs, r.w * cs, r.d * cs, z, .18, PAL.concrete, PAL.concreteDark, PAL.concrete);
    return;
  }
  // Keep the gaps from blade hits even as the remains pass into the pile.
  const suite = storeys(b);
  for (const s of wallPaintSpans(b, !!suite)) {
    if (s.floor !== floor) continue;
    if (z >= burial) drawWallSpan(g, b, s, 1, true);
    else {
      const south = s.dir === 'south';
      drawFaceWindow(g, b.x + (s.gx0 + +!south) * cs, b.y + (s.gy0 + +south) * cs,
        b.x + (s.gx1 + 1) * cs, b.y + (s.gy1 + 1) * cs, burial, z + FLOOR_Z,
        0, 1, 0, 1, wallTone(b, s.material, s.dir, true), 1);
    }
  }
  const plan = flatRoofDecks(b), options = { detail: true, alpha: 1, snow };
  for (const deck of plan.decks) if (deck.floor === floor) {
    drawFlatDeck(g, b, deck, options);
    b.placeRoof?.(g, deck, 1, snow);
  }
  for (const roof of plan.loose) if (roof.floor === floor) drawRoofBay(g, b, roof, 1, snow);
  if (z >= burial) for (const d of b.facadeDetails) {
    if (d.floor !== floor || (suite && !suite.retain?.(b, d, true))) continue;
    facadeDetailCommand(b, d)?.run(g);
  }
  for (const f of b.rooftop) if (f.floor === floor && f.state === 'mounted' && rooftopVisibleAt(f.kind, true))
    drawRooftopFixture(g, b, f, 1, true, snow);
  for (const deck of plan.decks) if (deck.floor === floor && deckHasFrontParapet(b, deck))
    drawDeckFrontParapet(g, b, deck, options);
}
