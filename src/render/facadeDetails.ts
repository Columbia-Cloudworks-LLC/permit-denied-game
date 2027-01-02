import { cityArt } from './cityArt';
import { utilities } from "./utilities/registry";
import { estate } from "./estate/registry";
import { civic } from "./civicStyle";
import { canopy, shopColor, shopCrest, shopWindow } from "./mainStreet";
import { freightDoor } from "./industrial";
import type { Graphics } from 'pixi.js';
import { FLOOR_Z, ISO_H, ISO_W, ISO_Z } from '../game/constants';
import type { FaceGraphics } from './solidFace';
import { currentGround } from './groundProjection';
import { facadeDetailPose, facadeDetailSupports, onRoof, roofDetailPoint, type FacadeDetailDef } from '../structure/facadeDetails';
import { impactWear, type Building, type Cell } from '../structure/types';
import { depthKey } from '../world/iso';
import { drawWorldPoly } from './drawIso';
import { shade } from './palette';
import { flatRoofDecks, getBuildingSurfaces, type WallSpan } from './buildingSurfaces';
import { displacedRoofVerts } from '../structure/roof';
import { roofCommandDepth } from './interiorDraw';

// A small world-space lettering alphabet keeps signs crisp at the game's pixel scale.
export const LETTERS: Record<string, string> = {
  A:'010101111101101', B:'110101110101110', C:'011100100100011', D:'110101101101110',
  E:'111100110100111', F:'111100110100100', G:'011100101101011', H:'101101111101101',
  I:'111010010010111', J:'001001001101010', K:'101101110101101', L:'100100100100111',
  M:'101111111101101', N:'101111111111101', O:'010101101101010', P:'110101110100100',
  Q:'010101101111011', R:'110101110101101', S:'011100010001110', T:'111010010010010',
  U:'101101101101111', V:'101101101101010', W:'101101111111101', X:'101101010101101',
  Y:'101101010010010', Z:'111001010100111', ' ':'000000000000000',
  '0':'111101101101111','1':'010110010010111','2':'110001010100111','3':'110001010001110',
  '4':'101101111001001','5':'111100110001110','6':'011100111101111','7':'111001010010010',
  '8':'111101111101111','9':'111101111001110','%':'101001010100101',
};

type Pose = NonNullable<ReturnType<typeof facadeDetailPose>>;
type Vec3 = { x: number; y: number; z: number };
/** A point on the detail's plane: u along the wall, v up it, out away from it. */
type PlanePoint = (u: number, v: number, out?: number, target?: Vec3) => Vec3;

// drawWorldPoly projects synchronously, even when Pixi retains the projected
// path. A caller of pen.point without a target still owns its vertex.
const corners = Array.from({length:4}, () => ({x:0,y:0,z:0}));
const panel = new Array<Vec3>(4);
const wallQuad = new Array<number>(8);

interface WallFrame {
  front: boolean;
  along: number;
  across: number;
  grid: number;
  scale: number;
  base: number;
  rise: number;
}

export function facadeDetailCommand(b: Building, d: FacadeDetailDef, alpha = 1) {
  const pose = facadeDetailPose(b, d);
  if (!pose) return null;
  const point = detailPoint(b, d, pose);
  return {
    depth: detailDepth(b, d, pose),
    run: (g: Graphics) => {
      const pen = new DetailPen(g, point, alpha, pose.width);
      PAINTERS[d.kind]({ pen, b, d, pose });
      // A shutter covers ordinary blade marks on the wall behind it.
      if (d.kind === 'roll-up-door' && !d.floor && b.visualRevision > 1) {
        facadeDetailSupports(b, d).forEach((c, i) => {
          const wear = impactWear(c.hp, c.maxHp);
          if (!wear) return;
          const x = (i + .26) * b.cellSize, w = b.cellSize * .46;
          pen.poly([[x,.59],[x+w,.63],[x+w*.75,.42],[x+.08,.41]],0x393531,.18);
          pen.rect(x,.38,w*.74,.06,0xcab490,.19);
          if (c.state === 'cracked') pen.rect(x+.09,.69,w,.11,0x473b33,.19);
        });
      }
    },
  };
}

function detailPoint(b: Building, d: FacadeDetailDef, pose: Pose): PlanePoint {
  if (onRoof(d)) return (u, v, out = .045) => roofDetailPoint(b, d, u, out, v);
  const south = d.side === 'south';
  return (u, v, out = .045) => ({ x: pose.x + (south ? u : out), y: pose.y + (south ? out : u), z: pose.z + v * pose.scaleZ });
}

/**
 * Faded wall runs use the face plane, not the grid cell center. Bound all possible
 * split-run depths on this plane so a broad host facade cannot overpaint its mounts.
 */
function detailDepth(b: Building, d: FacadeDetailDef, pose: Pose): number {
  const south = d.side === 'south', w = pose.width;
  let depth = depthKey(pose.x + (south ? w / 2 : .25), pose.y + (south ? .25 : w / 2), pose.z + FLOOR_Z / 2);
  for (const span of getBuildingSurfaces(b).walls) if (hostsDetail(span, d)) depth = Math.max(depth, wallPlaneDepth(b, span) + .5);
  if (onRoof(d)) for (const roof of b.roofs) if (roof.state !== 'gone')
    depth = Math.max(depth, roofCommandDepth(b, roof, displacedRoofVerts(roof)) + 1);
  // Stepped wings can place a merged roof between a mount and the viewer.
  if (onRoof(d) || d.floor > 0) for (const deck of flatRoofDecks(b).decks) {
    if (deck.floor < d.floor || onRoof(d)) depth = Math.max(depth, depthKey(deck.x1,deck.y1,deck.z) + 13);
  }
  return depth;
}

/** A wall run on the detail's face: same side, and the same row or column of cells. */
function hostsDetail(span: WallSpan, d: FacadeDetailDef): boolean {
  if (span.dir !== d.side) return false;
  return d.side === 'south' ? span.gy0 === d.gy : span.gx0 === d.gx;
}

/** Deepest point of a wall run on its face plane. */
export function wallPlaneDepth(b: Building, span: WallSpan): number {
  const south = span.dir === 'south';
  return depthKey(b.x + (south ? span.gx1 + .5 : span.gx0 + 1) * b.cellSize,
    b.y + (south ? span.gy0 + 1 : span.gy1 + .5) * b.cellSize, span.floor * FLOOR_Z);
}

export function labelPixels(w:number,text:string,v:number,height:number,fill:number,pixel:(x:number,y:number,size:number)=>void) {
    const unit = Math.min((w - .2) / (text.length * 4), height / 5), left = (w - (text.length * 4 - 1) * unit) / 2;
    [...text].forEach((ch, i) => [...(LETTERS[ch] ?? LETTERS[' '])].forEach((bit, j) => {
      if (bit === '1') pixel(left + (i * 4 + j % 3) * unit, v + (4 - Math.floor(j / 3)) * unit, unit * fill);
    }));
}

/** World-space drawing on one detail's plane. */
export class DetailPen {
  constructor(private readonly g: Graphics, readonly point: PlanePoint, private readonly alpha: number, readonly w: number) {}

  private frame?: WallFrame;

  static wall(g: Graphics, b: Building, cell: Cell, front: boolean, floor: number, alpha: number) {
    const cs = b.cellSize;
    return DetailPen.flat(g, {
      front, along: front ? b.x : b.y, grid: front ? cell.gx : cell.gy, scale: cs,
      across: front ? b.y + (cell.gy + 1) * cs : b.x + (cell.gx + 1) * cs,
      base: floor * FLOOR_Z, rise: 1 - (cell.sag * .38) / FLOOR_Z,
    }, alpha, 1, 0);
  }

  static facade(g: Graphics, x: number, y: number, z: number, front: boolean,
    scale: number, alpha: number, width: number, offset = 0) {
    return DetailPen.flat(g, {
      front, along: front ? x : y, across: front ? y : x,
      grid: 0, scale, base: z, rise: 1,
    }, alpha, width, offset);
  }

  private static flat(g: Graphics, f: WallFrame, alpha: number, width: number, offset: number) {
    const pen = new DetailPen(g, (u, v, d = offset, target = { x: 0, y: 0, z: 0 }) => {
      const along = f.along + (f.grid + u) * f.scale;
      const across = f.across + d;
      target.x = f.front ? along : across;
      target.y = f.front ? across : along;
      target.z = f.base + v * f.rise;
      return target;
    }, alpha, width);
    pen.frame = f;
    return pen;
  }

  plane(point: PlanePoint, width: number, opacity = 1): DetailPen {
    const pen = new DetailPen(this.g, point, this.alpha * opacity, width);
    if (point === this.point) pen.frame = this.frame;
    return pen;
  }

  world(points: Vec3[], color: number): void {
    drawWorldPoly(this.g, points, color, this.alpha);
  }

  poly(coords: number[][], color: number, out = .045): void {
    if (coords.length === 4 && this.frame) {
      for (let i=0; i<4; i++) panel[i] = this.point(coords[i][0], coords[i][1], out, corners[i]);
      this.world(panel, color);
    } else this.world(coords.map(([u, v]) => this.point(u!, v!, out)), color);
  }

  rect(u: number, v: number, width: number, height: number, color: number, out = .045): void {
    this.band(u, u+width, v, v+height, out, out, color);
  }

  /** Balcony top with different overhangs at its two ends. */
  ledge(left: number, right: number, z: number, near: number, far: number, color: number) {
    const p = this.point;
    panel[0] = p(left,z,0,corners[0]);
    panel[1] = p(right,z,0,corners[1]);
    panel[2] = p(right,z,far,corners[2]);
    panel[3] = p(left,z,near,corners[3]);
    this.world(panel,color);
  }

  /** A vertical panel with independently projected ends, including curved balconies. */
  band(left: number, right: number, low: number, high: number, near: number, far: number, color: number) {
    // A vertical band needs two plan points and two heights. Preserve
    // the exact operation order used by point() and drawSlopedQuad.
    const f = this.frame, mesh = (this.g as FaceGraphics).overviewFaces;
    if (f && mesh && !currentGround()) {
      const a = f.along + (f.grid + left) * f.scale;
      const b = f.along + (f.grid + right) * f.scale;
      const c = f.across + near, d = f.across + far;
      const h0 = (f.base + low * f.rise) * ISO_Z;
      const h1 = (f.base + high * f.rise) * ISO_Z;
      const y0 = (a + c) * ISO_H, y1 = (b + d) * ISO_H;
      wallQuad[0] = wallQuad[6] = (f.front ? a - c : c - a) * ISO_W;
      wallQuad[2] = wallQuad[4] = (f.front ? b - d : d - b) * ISO_W;
      wallQuad[1] = y0 - h0;
      wallQuad[3] = y1 - h0;
      wallQuad[5] = y1 - h1;
      wallQuad[7] = y0 - h1;
      mesh.polygon(wallQuad, color, this.alpha);
      return;
    }
    const p = this.point;
    panel[0] = p(left,low,near,corners[0]);
    panel[1] = p(right,low,far,corners[1]);
    panel[2] = p(right,high,far,corners[2]);
    panel[3] = p(left,high,near,corners[3]);
    this.world(panel, color);
  }

  /** A block standing off the plane: top, front face, then the right side. */
  box(u: number, out: number, z: number, width: number, depth: number, height: number, color: number): void {
    const p = this.point;
    panel[0] = p(u,z+height,out,corners[0]);
    panel[1] = p(u+width,z+height,out,corners[1]);
    panel[2] = p(u+width,z+height,out+depth,corners[2]);
    panel[3] = p(u,z+height,out+depth,corners[3]);
    this.world(panel,color);
    this.rect(u,z,width,height,shade(color,.67),out+depth);
    this.band(u+width,u+width,z,z+height,out,out+depth,shade(color,.82));
  }

  label(text: string, v: number, height: number, color: number, out: number, fill = .85): void {
    labelPixels(this.w, text, v, height, fill, (x,y,size)=>this.rect(x,y,size,size,color,out));
  }
}

interface DetailPaint { pen: DetailPen; b: Building; d: FacadeDetailDef; pose: Pose }

function drawDormer({ pen }: DetailPaint): void {
  const { w, point } = pen;
  const left=.08, right=w-.08, center=w/2, front=.9, back=-.45, eave=.8, peak=1.2;
  pen.box(left,back,-.15,right-left,front-back,eave+.15,0xb5a184);
  pen.poly([[left,eave],[right,eave],[center,peak]],0xcbbb9e,front);
  pen.rect(w*.25,.08,w*.5,.59,0x433f37,front+.01);
  pen.rect(w*.29,.12,w*.42,.51,0x7c9a9c,front+.02);
  pen.rect(center-.022,.1,.044,.55,0xe0d5b6,front+.03);
  pen.rect(w*.27,.35,w*.46,.035,0xe0d5b6,front+.03);
  pen.rect(w*.22,.05,w*.56,.055,0xe0d5b6,front+.04);
  pen.world([point(left-.08,eave,back-.06),point(center,peak,back-.06),point(center,peak,front+.12),point(left-.08,eave,front+.12)],0x705546);
  pen.world([point(center,peak,back-.06),point(right+.08,eave,back-.06),point(right+.08,eave,front+.12),point(center,peak,front+.12)],0x503d33);
}

function drawRoofDuct({ pen, b }: DetailPaint): void {
  if (utilities && (b.archetypeId === "ccgt-hall" || b.archetypeId === "ccgt-condenser")) return utilities.powerEquipment(pen, b.archetypeId === "ccgt-hall");
  if (b.archetypeId === "textile-mill") {
    pen.box(.02,.02,0,1.1,1.1,.32,0x383534);
    for(let i=0;i<7;i++) {
      const inset=.08+i*.035, w=1.14-2*inset;
      pen.box(inset,inset,.32+i*.65,w,w,.65,i===5 ? 0xf6deb9 : 0x9f462d);
    }
    pen.box(.19,.19,4.87,.76,.76,.17,0x3c3937);
    pen.box(.26,.26,5.04,.62,.62,.01,0x151c22);
    return;
  }
  const { w } = pen;
  pen.box(.08,.08,.01,w-.16,.75,.12,0x697b79);
  pen.box(w*.32,.23,.13,w*.36,.42,.85,0xa8b4ad);
  pen.box(w*.2,.13,.98,w*.6,.63,.1,0x60736f);
  pen.box(w*.25,.18,1.08,w*.5,.53,.1,0xb8c0b6);
  for (let z=.22;z<.9;z+=.16) pen.rect(w*.32,z,w*.36,.025,0x718680,.66);
}

function drawDisplayGlazing({ pen, b, d, pose }: DetailPaint): void {
  const { w } = pen;
  // A backing across the whole bank would fill the holes in its shattered panes.
  const color = shopColor(b.archetypeId,d);
  for(let i=0;i<d.width;i++) {
    const pane = pose.panes?.[i];
    drawGlazingPane(pen, b.cellSize, i, pane);
    if (color && pane?.hp) shopWindow(pen,b.archetypeId,i*b.cellSize+.08,b.cellSize-.16,color,i);
  }
  pen.rect(w-.045,.12,.045,FLOOR_Z*.63,0xb3bab2,.075);
  pen.rect(0,.12,w,.065,0xb3bab2,.075);pen.rect(0,FLOOR_Z*.66,w,.065,0xb3bab2,.075);
  if (color) canopy(pen,b.archetypeId,color,d.width);
}

/** One storefront pane: glass with a glint while it holds, a crack once hit, then its mullion. */
function drawGlazingPane(pen: DetailPen, cellSize: number, i: number, pane: NonNullable<Pose['panes']>[number] | undefined): void {
  const left=i*cellSize+.08, width=cellSize-.16;
  if (pane?.hp) {
    pen.rect(i*cellSize,.12,cellSize,FLOOR_Z*.63,0x333f40);
    pen.rect(left,.22,width,FLOOR_Z*.54,0x759da1,.06);
    pen.poly([[left+.03,.25],[left+width*.25,.25],[left+width*.75,FLOOR_Z*.61],[left+width*.55,FLOOR_Z*.61]],0x9bb7b8,.065);
    if(pane.hp<pane.maxHp) pen.poly([[left+width*.4,.45],[left+width*.45,.47],[left+width*.62,1.2],[left+width*.58,1.2]],0x36464a,.07);
  } else {
    // The sill and a few glass teeth are all that is left in the opening.
    pen.rect(left,.18,width,.045,0x293435,.06);
    pen.poly([[left,.21],[left,.48],[left+.09,.27],[left+.21,.36],[left+.28,.21]],0x9bb7b8,.065);
  }
  pen.rect(i*cellSize,.12,.045,FLOOR_Z*.63,0xb3bab2,.075);
}

/** Each numbered shutter belongs to its own wall mounts, including during collapse. */
function serviceDoor(p: DetailPen, color: number, number: string, damaged: boolean) {
  const w = p.w, steel = 0x28343e, paint = damaged ? shade(color, .62) : color;
  const gold = 0xffbd36, ivory = 0xffefc6;
  p.rect(0, 0, w, 2.29, steel);
  p.rect(.17, .10, w-.34, 1.75, paint);
  for (let i=1; i<=7; i++) {
    const z = .10 + i*.22;
    p.rect(.17,z,w-.34,.023,shade(paint,.55));
    p.rect(.17,z+.023,w-.34,.018,shade(paint,1.32));
  }
  const step = (w-.48)/5;
  for (let i=0;i<5;i++) {
    const x = .24 + i*step;
    p.rect(x,.82,step-.04,.68,steel);
    if (damaged && i%2) continue;
    p.rect(x+.035,.86,step-.11,.59,0x486678);
    p.rect(x+.035,1.27,step-.11,.18,0x86a6ad);
    p.rect(x+.035,1.11,step-.11,.033,steel);
  }
  p.rect(.18,.38,w-.36,.072,ivory);
  p.rect(w/2-.15,.22,.3,.05,steel);
  for (const x of [0,w-.15]) {
    p.box(x,.04,.02,.15,.13,2.1,0xcfc5a6);
    p.box(x,.17,.02,.15,.055,.52,steel);
    for (const z of [.08,.29]) p.rect(x,z,.15,.11,gold,.23);
  }
  p.box(0,.04,1.87,w,.2,.41,paint);
  p.rect(0,2.22,w,.052,ivory,.245);
  p.rect(w/2-.24,1.85,.48,.54,steel,.25);
  p.label(number,1.91,.41,ivory,.26,1);
  for (const x of [.33,w-.59]) {
    p.box(x,.23,1.97,.26,.075,.13,steel);
    p.rect(x+.03,1.99,.2,.08,gold,.31);
  }
}

function drawRollUpDoor({ pen, pose, d, b }: DetailPaint): void {
  if (estate && b.archetypeId === "mansion-garage") return estate.carriage(pen,estate.style(b)!,pose.damaged);
  const station=civic(b);
  if(station?.station){
    const index=b.facadeDetails.filter(bay=>bay.kind==="roll-up-door" && bay.gx<d.gx).length;
    serviceDoor(pen,station.trim,String(index+1),pose.damaged);
    if(!pose.damaged) {
      pen.box(0,.05,2.25,pen.w,.51,.088,station.trim);
      pen.rect(0,2.25,pen.w,.033,0xe9be65,.57);
    }
    return;
  }
  if (d.id.startsWith("dock-") && d.text && d.faceColor !== undefined)
    return freightDoor(pen,d.faceColor,d.text,pose.damaged);
  if (d.text && d.faceColor !== undefined) return serviceDoor(pen, d.faceColor, d.text, pose.damaged);
  const { w } = pen;
  pen.rect(.03,.03,w-.06,FLOOR_Z*.84,0x424a46);
  pen.rect(.1,.06,w-.2,FLOOR_Z*.75,pose.damaged?0x777568:0x9c9f92);
  for (let z=.14;z<FLOOR_Z*.8;z+=.13) pen.rect(.1,z,w-.2,.022,0x59625c);
  pen.rect(w*.44,.19,w*.12,.045,0x333b36);
}

function drawEntrySteps({ pen, b, d }: DetailPaint): void {
  // Visual shallow steps intentionally add no collision; existing entrance access stays clear.
  for (let i=0;i<3;i++) pen.box(.1,.04+i*.28,.01,pen.w-.2,.28,.27-i*.08,0x9b998c);
  // After a portico detaches, the exposed steps still carry the damage.
  if (d.floor || b.visualRevision <= 1) return;
  facadeDetailSupports(b, d).forEach((c, i) => {
    const wear = impactWear(c.hp, c.maxHp);
    if (!wear) return;
    const x = (i + .24) * b.cellSize, w = b.cellSize * (wear === 2 ? .54 : .35);
    const q = pen.point;
    pen.world([q(x,.12,.88),q(x+.1,.12,.64),q(x+w,.12,.73),q(x+w*.63,.12,.88)],0x54463b);
    pen.rect(x,.02,w*.63,.1,0x403935,.88);
  });
}

/** Porch and fire escape share a railed deck; a porch opens a center gate, a fire escape adds a ladder. */
function drawRailedDeck({ pen, d, b }: DetailPaint): void {
  const { w } = pen;
  const porch = d.kind === 'porch', depth = porch ? 1.1 : .8, base = porch ? .12 : .08;
  const color = porch ? 0x634c32 : 0x303c35;
  pen.box(.03,.035,.015,w-.06,depth,base,porch ? 0xaa8a64 : 0x747e77);
  for (const u of [.08,w-.14]) pen.box(u,.03,base,.07,depth,.045,color);
  for (let u=.09;u<w-.05;u+=.24) {
    if (porch && u>w*.33 && u<w*.67) continue;
    pen.box(u,depth,base,.04,.04,.58,color);
  }
  if (porch) {
    drawPorchRails(pen, depth, base, color);
    if (b.archetypeId==="boarding-house" || b.archetypeId==="farmhouse-rear-wing") {
      for (const x of [.07,w*.31,w*.67,w-.16]) {
        pen.box(x,depth-.045,base,.105,.12,1.84,0xf2e3c1);
        pen.box(x-.03,depth-.078,base,.165,.18,.42,0x978875);
      }
      const p=pen.point;
      pen.box(0,0,1.95,w,depth+.14,.1,0xebdbbf);
      pen.world([p(0,2.34,0),p(w,2.34,0),p(w,2.05,depth+.14),p(0,2.05,depth+.14)],0x44585a);
      cityArt?.mountDamage(pen, b, d, depth+.14, 2.05, true);
    } else cityArt?.mountDamage(pen, b, d, depth+.035, base+.015);
  }
  else if (b.archetypeId === "fire-station") {
    // This landing opens onto a setback roof. Climb to the upper parapet.
    pen.box(.06,depth,base+.56,w-.12,.065,.055,color);
    for (const u of [.24,.79]) pen.box(u,.13,base,.05,.065,3.1,color);
    for (let z=.26;z<2.95;z+=.24) pen.box(.24,.13,z,.58,.07,.045,0xbca676);
  } else drawFireEscapeLadder(pen, depth, base, color);
}

function drawPorchRails(pen: DetailPen, depth: number, base: number, color: number): void {
  const { w } = pen;
  pen.box(.06,depth,base+.56,w*.27,.065,.055,color);
  pen.box(w*.67,depth,base+.56,w*.27,.065,.055,color);
  for(const u of [.06,w-.14]) pen.box(u,depth-.03,base,.08,.08,FLOOR_Z*.75,color);
}

function drawFireEscapeLadder(pen: DetailPen, depth: number, base: number, color: number): void {
  const { w } = pen;
  pen.box(.06,depth,base+.56,w-.12,.065,.055,color);
  for(const u of [w-.62,w-.12]) pen.box(u,depth+.08,-FLOOR_Z+.08,.045,.055,FLOOR_Z+.5,color);
  for(let z=-FLOOR_Z+.15;z<.4;z+=.23) pen.box(w-.62,depth+.08,z,.54,.055,.045,color);
}

function drawClockFace({ pen, pose, b }: DetailPaint): void {
  const historic = b.archetypeId === "city-hall" || b.archetypeId === "clock-hall" || b.archetypeId === "village-hall";
  // Match the horizontal radius of the new dials to a story's projected height.
  const { w } = pen;
  const cx = w / 2, cy = FLOOR_Z * .53, r = Math.min(w * .43, FLOOR_Z * .4);
  const rx = historic ? .66 : 1;
  const circle = (radius: number, color: number, out = .045) => pen.poly(Array.from({length: 32}, (_, i) => {
    const angle = i / 32 * Math.PI * 2; return [cx + Math.cos(angle) * radius * rx, cy + Math.sin(angle) * radius];
  }), color, out);
  if (historic) {
    circle(1.084, 0x342921, .09);
    circle(1.022, 0xc59043, .108);
  }
  circle(r, 0x3f443f); circle(r * .87, pose.damaged ? 0xb4b19b : 0xf1e9ce);
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    pen.rect(cx + Math.cos(a) * r * .7 * rx - .025, cy + Math.sin(a) * r * .7 - .04, .05, .08, 0x333831);
  }
  pen.poly([[cx-.035,cy],[cx+.035,cy],[cx+.035,cy+r*.62],[cx-.035,cy+r*.62]],0x333831);
  pen.poly([[cx,cy-.035],[cx+r*.48*rx,cy-.035],[cx+r*.48*rx,cy+.035],[cx,cy+.035]],0x333831);
}

const SIGN_TOP = FLOOR_Z * .93;

function drawMarquee({ pen, b, d }: DetailPaint): void {
  const { w, point } = pen;
  const top = SIGN_TOP, bottom = top - .58, out = .85;
  pen.world([point(0,bottom,.02),point(w,bottom,.02),point(w,bottom,out),point(0,bottom,out)], 0x847c64);
  for (const u of [.08, w-.08]) pen.world([point(u,bottom,.02),point(u,bottom,out),point(u,top-.05,.02)], 0x5b615a);
  pen.rect(0,bottom,w,top-bottom,d.trimColor ?? 0x8d4239,out);
  pen.rect(.08,bottom+.09,w-.16,top-bottom-.18,d.faceColor ?? 0xe9d7a7,out+.01);
  pen.label(d.text ?? 'STAR',bottom+.15,.28,d.textColor ?? 0x3d3933,out+.02);
  for(let u=.12;u<w;u+=.2) pen.rect(u,bottom+.025,.045,.045,0xffedac,out+.025);
  cityArt?.mountDamage(pen, b, d, out, bottom);
}

function drawSignboard({ pen, b, d, pose }: DetailPaint): void {
  const { w } = pen;
  const plant = b.archetypeId === 'ccgt-hall';
  const top = plant ? 1.85 : SIGN_TOP, bottom = top - (plant ? 1.28 : .5), out = .08;
  const shop = shopColor(b.archetypeId,d);
  const face = d.faceColor ?? shop ?? 0x947446;
  if (shop) pen.box(0,0,bottom-.035,w,.075,.57,0xffd484);
  pen.rect(0,bottom,w,top-bottom,d.trimColor ?? 0x343f39,out);
  pen.rect(.045,bottom+.04,w-.09,top-bottom-.08,pose.damaged?shade(face,.8):face,out+.005);
  pen.label(d.text ?? 'SHOP',bottom+(shop ? .06 : .1),plant ? 1.05 : shop ? .38 : .3,d.textColor ?? 0xf3e4ba,out+.01);
}

/** A lit cabinet on steel struts at the roof edge, facing the street side it is mounted on. */
function drawRooftopSign({ pen, b, d }: DetailPaint): void {
  const { w } = pen, edge = b.cellSize - .3;
  const color = shopColor(b.archetypeId,d);
  if (color && d.id.startsWith("store-")) return shopCrest(pen,b.archetypeId,d,edge,color);
  for (const u of [.2, w-.3]) pen.box(u,edge+.04,0,.1,.1,.5,0x59625c);
  pen.box(.04,edge,.42,w-.08,.2,.86,d.trimColor ?? 0x2f3a36);
  pen.rect(.11,.5,w-.22,.7,d.faceColor ?? 0xb5372e,edge+.21);
  pen.label(d.text ?? 'OPEN',.65,.4,d.textColor ?? 0xfff3c4,edge+.22);
}

const PAINTERS: Record<FacadeDetailDef['kind'], (paint: DetailPaint) => void> = {
  signboard: drawSignboard,
  marquee: drawMarquee,
  'clock-face': drawClockFace,
  'roll-up-door': drawRollUpDoor,
  porch: drawRailedDeck,
  'fire-escape': drawRailedDeck,
  'entry-steps': drawEntrySteps,
  'display-glazing': drawDisplayGlazing,
  'roof-duct': drawRoofDuct,
  dormer: drawDormer,
  'rooftop-sign': drawRooftopSign,
};
