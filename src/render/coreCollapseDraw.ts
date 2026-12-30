import type { Graphics } from 'pixi.js';
import { Rng, mixSeed } from '../game/rng';
import { FLOOR_Z } from '../game/constants';
import { defaultDebugView } from '../debug/view';
import { DETAILED_FLOORS, fallingShell } from '../structure/coreCollapse';
import type { Building } from '../structure/types';
import { flatRoofDecks } from './buildingSurfaces';
import { worldToScreen } from '../world/iso';
import { shade } from './palette';
import { drawFaceWindow, drawIsoBox, drawOrientedIsoBox, drawOrientedGround, drawWorldPoly, PAL } from './drawIso';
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
      // Crush the finish into the rising dust instead of blanking every
      // window on the very first millimetre of downward travel.
      const show = 1 - smooth((burial-z) / (FLOOR_Z*.43));
      if (show > 0) drawWallSpan(g, b, s, show, true);
    }
  }
  // Reuse the exposed room plan on the cached top storey. It translates
  // with the shell instead of switching to bare concrete at first drop.
  if (live.strippedCrown && suite && floor >= DETAILED_FLOORS && floor === b.floors - 1 && z >= burial) {
    const cut = suite.sections(b, defaultDebugView(), () => 1, b.construction.skin === 'glass');
    const room = cut.filter(c => c.floor === floor).sort((a, c) => a.depth - c.depth);
    for (const command of room) command.run(g);
  }
  // The roofless shell still has a floor. Cap the exposed storey in
  // its real footprint so a neighbouring tower cannot show through it.
  if (live.strippedCrown && floor === live.floors - 2 && z + FLOOR_Z > burial + .16) {
    for (const r of live.coreCollapse!.floors) if (r.floor === floor) {
      const x = b.x + r.x * cs, y = b.y + r.y * cs, w = r.w * cs, d = r.d * cs, top = z + FLOOR_Z;
      drawIsoBox(g,x,y,w,d,top-.16,.16,0x544f4b,0x463d39,0x343136);
      // The last exposed slab has snapped beams and a torn edge, held
      // in the same coordinate system as the descending storey.
      const cols = Math.min(6,r.w), rows = Math.min(6,r.d);
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        const u = x + i*w/cols, v = y + j*d/rows, seed = 19*i + 13*j;
        drawIsoBox(g,u+.025,v+.025,w/cols-.05,d/rows-.05,top,.04,
          seed%3===1 ? 0x817d75 : 0x74736e,0x504a43,0x605c55);
        if (seed%3 === 0) drawIsoBox(g,u+.13,v+.17,w/cols*.41,d/rows*.25,top+.04,.15+seed%5*.08,
          0xaaa69b,0x564f49,0x655849);
        if (i === 0 || j === 0) drawIsoBox(g,u,v,.16,.16,top,.22+seed%4*.32,0xaea394,0x57453f,0x473d39);
      }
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

const unit = (t: number) => Math.min(1, Math.max(0,t));
const smooth = (t: number) => unit(t) ** 2 * (3 - 2 * unit(t));

/** The editable pile has fine grit but no pieces of the window bays. Use
 * the crushed storey count to expose slab edges, steel and glass. */
export function drawCoreWreckage(g: Graphics, b: Building) {
  const core = b.coreCollapse!;
  const progress = unit(core.drop / (FLOOR_Z * b.floors));
  const w = b.w * b.cellSize, d = b.d * b.cellSize;
  const pieces = Array.from({length: 156}, (_, i) => {
    const a = i * 2.399963 + b.id;
    const r = Math.sqrt((i+.5)/156);
    const c = Math.cos(a), s = Math.sin(a);
    const reach = r * (.49 + .15 * Math.cos(2*a)**2 + .06*Math.sin(i*71));
    const x = b.x + w * (.5 + c * reach), y = b.y + d * (.5 + s * reach);
    return { x, y, r, a, i };
  }).sort((a,b)=>a.x+a.y-b.x-b.y);
  const scale = Math.min(1.36,Math.min(w,d)/11);
  const height = (r:number) => (.38 + 3.5 * Math.max(0, 1 - r*r)) * smooth(.13+progress*1.38);
  for (const {x,y,r,a,i} of pieces) {
    const t = smooth((progress + .15 - .73 * r * r) * 3.3);
    if (t <= 0) continue;
    const angle = a + .7 * Math.cos(37*i);
    const z = height(r), length = (1.6 + .67*Math.sin(i*19))*scale*t;
    const color = i%6===1 ? 0x9fc3cb : i%6===3 ? 0x615d5a : i%3===0 ? 0xd4c9b5 : 0xa39b8c;
    const size = .63 * length;
    const rim = Array.from({length:5}, (_,j)=>{
      const u = j*Math.PI*.4 + a;
      return {x:x+size*Math.cos(u),y:y+size*Math.sin(u),z:.02};
    });
    const peak = {x,y,z:z+.22*size};
    for (let k=0; k<5; k++) drawWorldPoly(g,[rim[k]!,rim[(k+1)%5]!,peak],
      shade(0x948b7d, .55 + .17*Math.cos(a+k)),t);
    drawOrientedIsoBox(g,x,y,angle,length,(i%4===0 ? .14 : .78)*scale*t,z,.35*scale*t,
      color,shade(color,.64),shade(color,.44),t,false,.31*Math.sin(i));
    if (i%5 === 0) drawOrientedIsoBox(g,x,y,angle+.18,length*1.36,.1,z+.18,.14,
      0xc99c73,0x76503d,0x543830,t,false,.5*Math.cos(i));
  }
}

const finishes = new Map([
  ['bmo-police',    [0x324c63, 0xc0b498, 0x616770, 0x37506a, 0x948779]],
  ['cottage',       [0xb7ab91, 0x744a3a, 0x95654b, 0x604137, 0xcfb58c]],
  ['ranch',         [0xb9ad9a, 0x89735b, 0x684c40, 0x594d48, 0x9f7551]],
  ['corner-shop',   [0xb78961, 0x69392f, 0xa96845, 0x608381, 0xc8b999]],
  ['bmo-guitar',    [0x75372a, 0xd89545, 0xb27c43, 0x504745, 0x8e4023]],
  ['bmo-club',      [0x36535e, 0xb68b67, 0x497374, 0x412f33, 0x996a42]],
  ['bmo-inverted',  [0x683f30, 0x799445, 0xba9f70, 0x614d3f, 0x668452]],
  ['warehouse',     [0x999487, 0xa77743, 0x685b4c, 0x555254, 0xb1afa8]],
  ['rowhouse-unit', [0x8c4537, 0xb88a69, 0x864037, 0x584c46, 0x995444]],
  ['bmo-booth',     [0xab4634, 0xbe8752, 0x934036, 0x846855, 0xe1c398]],
  ['bmo-palace',    [0x993845, 0xceb070, 0x70303c, 0x965347, 0xc39577]],
  ['bmo-porcelain', [0xd4cebc, 0x97a69e, 0xafa996, 0x935e4c, 0xe2d9bb]],
  ['bmo-liner',     [0x486072, 0xb38050, 0x283748, 0xc6b993, 0xc7a582]],
]);

// Read the actual fall instead of waiting for the last bay to retire.
// An intact lower wall keeps the pile hidden during partial damage.
export function lotSettlement(b: Building, streetImpact = false) {
  if (!finishes.has(b.archetypeId) || b.coreCollapse) return 0;
  if (b.fullyDown) return 1;
  let progress = 0, count = 0;
  for (const c of b.cells) {
    if (c.floor || !(c.exterior.east || c.exterior.south)) continue;
    // On a staggered street collapse the far jamb can remain upright
    // well after the near wall lands. Give that bay zero progress while
    // rubble accumulates beneath the others.
    if (c.state !== 'falling' && c.state !== 'gone' && !b.blastCrown && !streetImpact) return 0;
    progress += c.state === 'gone' ? 1 : c.state === 'falling' ? c.fallT : 0;
    count++;
  }
  return count ? smooth((progress/count - .38)/.61) : 0;
}

/** Broken bays, tipped roof sheets and twisted battens. Bake the low ridges
 * once per lot. The renderer reveals them under the last falling walls. */
export function drawLotWreckage(g: Graphics, b: Building) {
  const palette = finishes.get(b.archetypeId)!;
  const w = b.w*b.cellSize, d = b.d*b.cellSize;
  const count = Math.min(148, 14 + b.w*b.d);
  const rng = new Rng(mixSeed(b.id + 137*b.w));
  const ship = b.archetypeId === 'bmo-liner';
  const scale = Math.min(w/8, d/6, 1.48);
  const pieces = Array.from({length:count}, (_,i)=>{
    const a = i*2.39996 + b.id, r = Math.sqrt((i+.3)/count);
    const u = Math.cos(a)*r, v = Math.sin(a)*r;
    const spread = .48 + .11*Math.sin(2*a)**2;
    const x = b.x + (.5 + spread*u + rng.range(-.085,.085))*w;
    const y = b.y + (.5 + spread*v + rng.range(-.085,.085))*d;
    const ridge = ship ? 1-v*v : 1-Math.abs(v*.7 + u*.55);
    const z = .05 + (.33+.42*b.floors)*(.72+.28*Math.sin(i*7))*(1-r*r)*ridge;
    return {x,y,i,r,z,a};
  }).sort((l,r)=>l.x+l.y-r.x-r.y);
  // Keep each shadow under the slab that casts it, including the small
  // splinters on the perimeter. Sample the details in their original order.
  const slabs = pieces.map(({x,y,a,i,z,r}) => {
    const size = scale*(.54+.43*(1-r)+rng.range(-.24,.17));
    const pitch = rng.range(-.49,.49);
    const beam = i%6===1;
    const len = size*(beam ? 2.7 : 1.44+.42*Math.sin(i*29));
    const angle = ship && i%3===0 ? .24*Math.cos(i) : rng.range(0,Math.PI*2);
    const paint = i%3===0 ? 0x837569 : shade(rng.pick(palette), rng.range(.67,1.03));
    const h = Math.max(z,len*Math.abs(pitch)*.5);
    const chips = [0,1].map(() => ({chip:rng.range(.18,.52), offset:size*rng.range(.16,.61)}));
    const width = beam ? .18 : size*.76;
    const p = worldToScreen(x, y, .02);
    g.ellipse(p.x,p.y,19*size,9*size).fill({color:0x302129,alpha:.22});
    drawOrientedGround(g,x-.19*h,y+.12*h,angle,len*Math.cos(pitch),width+.04,0x231c1d,.42,.02);
    return {x,y,a,i,z,size,pitch,len,angle,paint,h,width,chips};
  });
  for (const {x,y,a,i,z,size,pitch,len,angle,paint,h,width,chips} of slabs) {
    const rim = Array.from({length:5}, (_,k)=>{
      const t = k*Math.PI*.4+a;
      return {x:x+size*Math.cos(t),y:y+size*Math.sin(t),z:.03};
    });
    const apex = {x,y,z:z+.16};
    for (let k=0;k<5;k++) drawWorldPoly(g,[rim[k]!,rim[(k+1)%5]!,apex],
      shade(0x897668,.73+.19*Math.sin(a+k)),1);
    drawOrientedIsoBox(g,x,y,angle,len,width,h,.21,paint,
      shade(paint,.44),shade(paint,.68),1,false,pitch);
    if (i%7===0) drawOrientedIsoBox(g,x,y,angle+.05,len*.91,.11,h+.21,.11,
      palette[1]!,0x564433,0x45392f,1,false,pitch);
    for (const [j,{chip,offset}] of chips.entries()) {
      const side = j ? size*.52 : -size*.24;
      drawOrientedIsoBox(g,x+side,y+offset,a+j,chip,chip*.68,
        j ? .04 : h+.17,chip*.59,j ? 0x938878 : 0x716456,0x56483d,0x483835);
    }
  }
}

/** Emit from the two visible walls. Each row clears the pavement as the
 * next storeys compress. Run the last wave out past the last floor. */
export function drawCorePressure(g: Graphics, b: Building, after: number) {
  const core = b.coreCollapse!;
  const dt = core.elapsed + after, duration = core.definition.duration;
  const w = b.w * b.cellSize, d = b.d * b.cellSize;
  // When the broken crown meets the mound, a last short bloom
  // vents up through the open rooms before the dust blows clear.
  const impact = dt - duration + Math.min(.47, duration / b.floors * 1.5 + .155);
  if (impact>0 && impact<1.16) for (let i=0; i<19; i++) {
    const a = i*2.4;
    const t = unit((impact-(i%5)*.022)/1.05);
    const strength = smooth(t*5.4)*(1-smooth((t-.26)/.74));
    if (strength < .002) continue;
    const r = (.19+.29*Math.sqrt(t))*Math.sqrt((i+1)/19);
    const p = worldToScreen(b.x+w*(.5+r*Math.cos(a)),b.y+d*(.5+r*Math.sin(a)),
      2.2+(5+2*Math.sin(i*7))*Math.sqrt(t));
    const size = Math.min(w,d,14)*(.09+.29*Math.sqrt(t));
    for (let k=4;k>=0;k--) {
      const q = size*(1+.21*k);
      g.ellipse(p.x,p.y,q*17,q*12).fill({color:k===0 ? 0xdccbb6 : 0xb3a18d,alpha:strength*(k===0 ? .21 : .115)});
    }
  }
  const layers = Math.min(b.floors, 24);
  for (let j = 0; j <= layers; j++) {
    const level = j/layers;
    const age = dt - duration * level ** (1/1.78);
    if (age<0 || age>1.45) continue;
    for (let i=0; i<12; i++) {
      const seed = b.id+53*j+27*i;
      const t = unit((age-.05*(1+Math.sin(seed)))/(1.04+.24*Math.cos(7*seed)));
      const power = smooth(6*t)*(1-smooth((t-.22)/.78));
      if (power < .002) continue;
      const u = (i%6 + .48 + .27*Math.sin(seed*5))/6;
      const drift = (1-(1-t)**3)*(2.32 + level*3.2 + 1.1*Math.cos(seed));
      const x = b.x+(i<6 ? w*u : w+drift), y=b.y+(i<6 ? d+drift : d*u);
      const p = worldToScreen(x,y,.19 + Math.sqrt(t)*(3.48 + level*3.4 + 1.42*Math.sin(13*seed)));
      const radius = Math.min(w,d,14)*(1+level*.27)*(.09+.208*Math.sqrt(t))*(1+.21*Math.cos(seed*3));
      // Pressure puffs trail along the facade as the leading edge rolls
      // outwards. Separate the dusty underside from the sunlit crest.
      const out = i<6 ? -1 : 1;
      const curl = Math.sin(seed + t*4);
      for (let k=0; k<7; k++) {
        const a = seed*1.74 + k*2.4 + t*(1.1 + .8*curl);
        const r = radius*(1.48 - .121*k);
        const px = p.x + radius*(8*Math.cos(a) + out*(k-3)*(1+t));
        const py = p.y + radius*(4*Math.sin(a) + 3.4 - 1.25*k + curl*t);
        g.ellipse(px,py,r*(14 + 4*Math.sin(a)),r*(8 + 2*Math.cos(a)))
          .fill({color:k < 3 ? 0x948679 : k < 6 ? 0xd2bfa6 : 0xffe5c4,alpha:power*(.065+.055*Math.sin(k*.52))});
      }
      const chip = worldToScreen(x+(i<6 ? 0 : 1.6*t),y+(i<6 ? 1.6*t : 0),(20+8*Math.sin(seed*3))*t*(1-t));
      g.poly([chip.x-4,chip.y+1,chip.x+2,chip.y-3,chip.x+5,chip.y+3])
        .fill({color:i%3 ? 0x544740 : 0xffe1b0,alpha:.82*power});
    }
  }
}
