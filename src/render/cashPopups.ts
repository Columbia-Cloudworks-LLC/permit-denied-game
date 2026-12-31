import { Container, Text } from 'pixi.js';
import { heightAt, type Relief } from "../world/elevation";
import { worldToScreen } from '../world/iso';
import type { SalvageKind, WorldEvent } from '../structure/types';

export const POPUP_SECONDS = 1.25;
/** Credits landing this close to a fresh popup add to it instead of stacking a new one. */
const MERGE_RADIUS = 3;
const MERGE_AGE = 0.55;
const MAX_POPUPS = 10;

interface SafeArea {
  x:number; y:number; width:number; height:number; top:number; bottom:number;
  aim?:{x:number; y:number}; cab:{x:number; y:number};
}
interface Popup { halfWidth: number; node: Text; x: number; y: number; z: number; amount: number; shown: number; age: number; salvage?: SalvageKind }

/** Scrap pops up in its own metal: copper for coils and windings, steel grey for mixed mechanical scrap. */
const SALVAGE_STYLE: Record<SalvageKind, { label: string; fill: number }> = {
  copper: { label: 'COPPER', fill: 0xf0955a },
  mechanical: { label: 'SCRAP', fill: 0xc3d0d6 },
};

/** `+$120`, or `+$120 COPPER` for salvage. */
export function popupText(whole: number, salvage?: SalvageKind): string {
  const cash = '+$' + whole.toLocaleString('en-US');
  return salvage ? cash + ' ' + SALVAGE_STYLE[salvage].label : cash;
}

/** Floating `+$X` markers anchored to the world spot that paid, sized for the screen. */
export class CashPopups {
  readonly root = new Container();
  private popups: Popup[] = [];
  /** The campus pays out whole rows of server cabinets at once. */
  grouped = false;

  get count(): number { return this.popups.length; }
  amounts(): number[] { return this.popups.map(p => Math.floor(p.amount)); }

  /** Salvage credits keep their own labelled popup: they merge only with the same scrap, never with plain cash. */
  credit(amount: number, x: number, y: number, z: number, salvage?: SalvageKind): void {
    if (!(amount > 0)) return;
    const near = this.popups.find(p => p.salvage === salvage && (this.grouped || p.age < MERGE_AGE && Math.hypot(p.x - x, p.y - y) < MERGE_RADIUS));
    if (near) {
      near.amount += amount;
      if (this.grouped) Object.assign(near, {x, y, z});
      near.age = Math.min(near.age, 0.12);
      return;
    }
    if (this.popups.length === MAX_POPUPS) this.popups.shift()!.node.destroy();
    const node = new Text({ text: '', style: {
      fontFamily: 'Arial', fontSize: 17, fontWeight: '900', fill: salvage ? SALVAGE_STYLE[salvage].fill : 0xffd66f,
      stroke: { color: 0x1a140c, width: 4 }, dropShadow: { color: 0x000000, alpha: 0.5, distance: 2, blur: 1, angle: Math.PI / 2 },
    } });
    node.anchor.set(0.5, 1);
    this.root.addChild(node);
    this.popups.push({ halfWidth:0, node, x, y, z, amount, shown: -1, age: 0, salvage });
  }

  clear(): void {
    for (const p of this.popups) p.node.destroy();
    this.popups = [];
  }

  draw(dt: number, zoom: number, field?: Relief, view?: SafeArea): void {
    if (!this.popups.length) return;
    const taken:{x:number; y:number; w:number; h:number}[] = [];
    for (const p of this.popups) p.age += dt;
    for (const p of this.popups) if (p.age >= POPUP_SECONDS) p.node.destroy();
    this.popups = this.popups.filter(p => p.age < POPUP_SECONDS);
    for (const p of this.popups) {
      const whole = Math.floor(p.amount);
      p.node.visible = whole >= 1;
      if (whole !== p.shown) {
        p.node.text = popupText(whole, p.salvage);
        // Measure only on amount changes. Include stroke and drop shadow.
        if (view) p.halfWidth = p.node.getLocalBounds().width*.5 + 4;
        p.shown = whole;
      }
      const at = worldToScreen(p.x, p.y, p.z + (field ? heightAt(field, p.x, p.y) : 0)), t = p.age / POPUP_SECONDS;
      // Pop in, drift up at constant screen speed, and fade over the last third.
      const pop = 1 + 0.25 * Math.max(0, 1 - p.age / 0.16);
      const rise = (this.grouped ? 47 : 14) + (p.salvage ? 20 : 0) + t * 46;
      if (!view) p.node.position.set(at.x, at.y - rise/zoom);
      else {
        const x = at.x*zoom + view.x, y = at.y*zoom + view.y;
        const w = p.halfWidth*pop, h = 13*pop;
        // Keep the 24px edge bearings and their discs clear of the digits.
        const margin = w+Math.min(44,Math.max(8,(view.width-2*w)/2));
        const left = Math.max(margin,Math.min(x,view.width-margin));
        const top = view.top+h, floor = view.height-view.bottom-h;
        // No misleading edge rewards for distant hits. Try above the source
        // first, then adjacent clear rows. The cash counter always updates.
        const onScreen = x>=-8 && x<=view.width+8 && y>=0 && y<=view.height+30 && 2*margin<=view.width;
        let placed = false;
        if (onScreen) for (const shift of [0,-30,30,-60,60,-90,90]) {
          const cy = Math.max(top,Math.min(floor,y-rise-h+shift));
          if (cy>floor || Math.abs(left-view.cab.x)<w+39 && Math.abs(cy-view.cab.y)<h+29) continue;
          if (view.aim && Math.abs(left-view.aim.x)<w+50 && Math.abs(cy-view.aim.y)<h+50) continue;
          if (taken.some(r=> Math.abs(left-r.x)<r.w+w+2 && Math.abs(cy-r.y)<r.h+h+1)) continue;
          taken.push({x:left,y:cy,w,h});
          p.node.position.set((left-view.x)/zoom, (cy+h-view.y)/zoom);
          placed = true;
          break;
        }
        p.node.visible &&= placed;
      }
      p.node.scale.set(pop / zoom);
      p.node.alpha = Math.min(1, (1 - t) * 3);
    }
  }
}

const DAMAGE_KINDS = new Set<WorldEvent['kind']>(['breach', 'chip', 'impact', 'collapse', 'crush', 'snap', 'blast']);

/** Where a step's earnings came from: the last paying event, else the last damage, else unknown. */
export function cashAnchor(events: readonly WorldEvent[]): { x: number; y: number; z: number } | undefined {
  let damage: WorldEvent | undefined;
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i]!;
    if ((e.cash ?? 0) > 0) return e;
    damage ??= DAMAGE_KINDS.has(e.kind) ? e : undefined;
  }
  return damage;
}
