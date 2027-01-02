import { Container, Graphics } from 'pixi.js';
import { PILE_TILE, type PileField } from '../sim/pile';
import type { Town } from '../world/town';
import { corePileAreas, drawCorePiles, pileLead, pileTint, type PileArea } from './corePileDraw';
import { drawWorldPoly, drawOrientedIsoBox } from './drawIso';
import { shade } from './palette';

/** Tiles repainted per frame at most. A tower pulse dirties a whole mound; this spreads it over a few frames. */
const REDRAW_BUDGET = 8;
const DIRTY = 0xffffffff;

/**
 * Loose-pile hints and core-collapse pile surfaces, one Graphics per pile tile.
 * A tile redraws only when its pile tile revision moves and it is on screen, so a dozer
 * working one spot repaints a few small tiles, and a mound growing off screen costs nothing.
 */
export class PileHintLayer {
  readonly root = new Container();
  private pile?: PileField;
  private areas: PileArea[] = [];
  private readonly byTile = new Map<number, PileArea[]>();
  private readonly drawn = new Set<number>();
  private readonly empty: PileArea[] = [];
  private seen = new Uint32Array(0);
  private tiles: (Graphics | undefined)[] = [];
  /** Where the last frame's budget ran out, so later tiles are not starved. */
  private cursor = 0;
  rebuilt = 0;

  constructor() {
    this.root.sortableChildren = true;
  }

  invalidate(): void {
    this.pile = undefined;
  }

  update(town: Town, enabled: boolean, visible: (x: number, y: number, w: number, d: number) => boolean, immediate = false): void {
    this.rebuilt = 0;
    this.root.visible = enabled;
    if (!enabled) return;
    const pile = town.pile;
    const count = pile.tilesX * pile.tilesY;
    if (pile !== this.pile) this.adopt(pile, count);
    const span = PILE_TILE * pile.cell;
    this.syncAreas(town, span);
    let budget = immediate ? count : REDRAW_BUDGET;
    let resume = -1;
    const start = this.cursor < count ? this.cursor : 0;
    for (let n = 0; n < count; n++) {
      const t = (start + n) % count;
      if (!this.needsRedraw(pile, t, span, visible)) continue;
      if (budget === 0) {
        if (resume < 0) resume = t;
        continue;
      }
      budget--;
      this.seen[t] = pile.tileRevision[t]!;
      this.redrawTile(town, this.byTile.get(t) ?? this.empty, t, t % pile.tilesX, Math.floor(t / pile.tilesX));
    }
    this.cursor = Math.max(0, resume);
  }

  /** Start over on a new pile field. Untouched tiles sit at revision 0 and have nothing to draw. */
  private adopt(pile: PileField, count: number): void {
    for (const g of this.tiles) g?.destroy({ context: true });
    this.tiles = new Array(count);
    this.seen = new Uint32Array(count);
    this.pile = pile;
    this.areas = [];
    this.byTile.clear();
  }

  /** A mound starting or settling changes how its tiles draw, not the pile under them; dirty those tiles. */
  private syncAreas(town: Town, span: number): void {
    const areas = corePileAreas(town, this.areas);
    if (areas === this.areas) return;
    for (const t of this.byTile.keys()) this.seen[t] = DIRTY;
    this.byTile.clear();
    for (const a of areas) this.dirtyArea(town.pile, a, span);
    this.areas = areas;
  }

  /** Show or hide tile t for this view; true when it is on screen and its pile has changed. */
  private needsRedraw(pile: PileField, t: number, span: number, visible: (x: number, y: number, w: number, d: number) => boolean): boolean {
    const dirty = pile.tileRevision[t] !== this.seen[t];
    const g = this.tiles[t];
    if (!dirty && !g) return false;
    const tx = t % pile.tilesX, ty = Math.floor(t / pile.tilesX);
    const on = visible(pile.ox + tx * span, pile.oy + ty * span, span, span);
    if (g) g.visible = on;
    return dirty && on;
  }

  private dirtyArea(pile: PileField, a: PileArea, span: number): void {
    const tx0 = Math.max(0, Math.floor((a.x - pile.ox) / span)), tx1 = Math.min(pile.tilesX - 1, Math.floor((a.x + a.w - pile.ox) / span));
    const ty0 = Math.max(0, Math.floor((a.y - pile.oy) / span)), ty1 = Math.min(pile.tilesY - 1, Math.floor((a.y + a.d - pile.oy) / span));
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const tile = ty * pile.tilesX + tx;
      this.seen[tile] = DIRTY;
      const list = this.byTile.get(tile);
      if (list) list.push(a);
      else this.byTile.set(tile, [a]);
    }
  }

  private redrawTile(town: Town, areas: readonly PileArea[], t: number, tx: number, ty: number): void {
    this.rebuilt++;
    const g = this.tiles[t] ?? new Graphics();
    g.clear();
    const pile = town.pile;
    const ix0 = tx * PILE_TILE, iy0 = ty * PILE_TILE;
    const ix1 = Math.min(pile.cols, ix0 + PILE_TILE), iy1 = Math.min(pile.rows, iy0 + PILE_TILE);
    let drawn = drawCorePiles(g, town, areas, { ix0, iy0, ix1, iy1 }, this.drawn);
    for (let iy = iy0; iy < iy1; iy++) {
      for (let ix = ix0; ix < ix1; ix++) if (drawLooseCell(g, pile, areas, ix, iy, town.wreckage)) drawn++;
    }
    if (!drawn) {
      g.destroy({ context: true });
      this.tiles[t] = undefined;
      return;
    }
    if (!this.tiles[t]) {
      g.zIndex = t;
      this.tiles[t] = g;
      this.root.addChild(g);
    }
  }
}

/** One loose-pile cell outside any tower mound. False when it is too low to draw or a mound covers it. */
function drawLooseCell(g: Graphics, pile: PileField, areas: readonly PileArea[], ix: number, iy: number, art?: Town['wreckage']): boolean {
  const i = iy * pile.cols + ix;
  const h = pile.height[i]!;
  if (h < 0.05) return false;
  const x = pile.ox + (ix + 0.12) * pile.cell;
  const y = pile.oy + (iy + 0.12) * pile.cell;
  if (areas.some((a) => x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.d)) return false;
  const tint = pileTint(pile, i);
  const seed = Math.imul(ix*73+iy*151,0x45d9f3b) >>> 0;
  const s = pile.cell, cx=x+s*.38, cy=y+s*.38;
  if (art) { art.deposit(g,cx,cy,h,s,pileLead(pile,i),seed); return true; }
  const top = Math.min(.85,h*.76);
  const lit = shade(tint, .93+(seed%17)*.009);
  const peak = {x:cx + s*.13*Math.sin(seed), y:cy + s*.12*Math.cos(seed), z:top};
  // A dusting should dissolve into grit rather than mark out the grid.
  if (h<.18) {
    const reach=s*(.37+.19*Math.cos(seed));
    const flakes=Array.from({length:9},(_,k)=>{
      const a=k*Math.PI*2/9+seed, l=s*(.4+.17*Math.sin(3*k+seed));
      return {x:cx+l*Math.cos(a),y:cy+l*Math.sin(a),z:.01};
    });
    drawWorldPoly(g,flakes,tint,h*1.85);
    for(let j=0;j<4;j++) {
      const a=seed*.31+j*17, px=cx+reach*Math.sin(a), py=cy+reach*Math.cos(a);
      drawWorldPoly(g,[{x:px-.065,y:py,z:.01},{x:px+.09,y:py+.027,z:.01},
        {x:px+.08*Math.cos(a),y:py+.087,z:top*.75}],shade(tint,.78+.12*j),.82);
    }
    return true;
  }
  // One shared, slightly displaced corner for each group of four deposits.
  // Along the boundary of a heap taper to the ground instead of a square ledge.
  const corner=(u:number,v:number)=>{
    const a=u*19+v*37;
    let height=0, count=0;
    for(let dy=-1;dy<=0;dy++) for(let dx=-1;dx<=0;dx++) {
      if (u+dx<0 || u+dx>=pile.cols) continue;
      const sample=pile.height[(v+dy)*pile.cols+u+dx] ?? 0;
      if(sample>=.18) { count++; height+=Math.min(.85,sample*.76); }
    }
    return {x:pile.ox+s*(u+.17*Math.cos(a)),y:pile.oy+s*(v+.17*Math.sin(a*3)),z:count===4 ? height/4 : 0};
  };
  const rim=[corner(ix,iy),corner(ix+1,iy),corner(ix+1,iy+1),corner(ix,iy+1)];
  for(let k=0;k<4;k++) {
    const a=rim[k], b=rim[(k+1)%4];
    const relief=Math.min(1,(top-(a.z+b.z)*.5)/s);
    drawWorldPoly(g,[a,b,peak],shade(lit,.93+[.04,-.38,.19,.09][k]*relief),Math.min(.97,.32+3*h));
  }
  {
    const lead=pileLead(pile,i);
    drawHeapAccent(g,lead,peak.x,peak.y,top*.81,seed,lit);
    if (seed%4===1 || h>.42) {
      const length=lead===0 || lead===3 ? .84 : .26;
      drawOrientedIsoBox(g,cx+.1,cy-.08,seed*.31,length,.084,top*.68,.06,shade(tint,1.11),shade(tint,.55),lit);
    }
  }
  return true;
}

/** One piece poking out of a heap cell, so its material shows: a board, a brick, a slab edge, a steel bar, a glass glint. */
const ACCENT: readonly (readonly [length: number, width: number, height: number, color: number])[] = [
  [0.46, 0.07, 0.05, 0xe2b877],
  [0.2, 0.1, 0.07, 0xa9523f],
  [0.3, 0.2, 0.08, 0xa3a08e],
  [0.5, 0.05, 0.05, 0x3e4240],
  [0.16, 0.1, 0.02, 0xe6f4f8],
];

function drawHeapAccent(g: Graphics, lead: number, x: number, y: number, z: number, hash: number, lit: number): void {
  const [length, width, height, color] = ACCENT[lead]!;
  drawOrientedIsoBox(g, x, y, hash * 1.1, length, width, z, height, color, shade(lit, 0.55), shade(color, 0.78));
}
