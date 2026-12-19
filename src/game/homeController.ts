import { applyCellDamage } from '../structure/building';
import { restoreRenewal, setLabRenewal, showKey, flushRenewal, type Renewal } from './renewal';
import { advanceTraffic, surveyDamage, workInProgress } from '../world/community';
import { VillageLamps } from '../render/villageLamps';
import type { WorldRenderer } from '../render/WorldRenderer';
import { worldToScreen } from '../world/iso';
import type { AudioBus } from '../audio/synth';
import { Guide, type Section } from './villaGuide';
import { PlazaBand } from './plazaBand';
import { dismissPorvenir, openPorvenir } from './porvenir';
import { HeavyShop } from '../render/heavyShop';
import type { ParticlePool } from '../fx/particles';
import { dozerSpeed, type Dozer } from '../vehicle/dozer';
import { resetRange, type HomeYardOptions } from '../world/homeYard';
import type { HomeZone, Town } from '../world/town';
import type { CareerStore } from './career';

/** What the yard needs from the running game. */
export interface HomeHost {
  town(): Town;
  dozer(): Dozer;
  readonly audio: AudioBus;
  readonly career: CareerStore;
  readonly hudRoot: HTMLElement;
  readonly previewRenderer?: import('pixi.js').Renderer;
  readonly particles: ParticlePool;
  options(): HomeYardOptions;
  /** False during a replay: the shop and dispatch stay shut, the range reset still runs. */
  interactive(): boolean;
  /** Freeze play under the shop overlay. */
  enterShop(): void;
  /** Put the dozer at the apron exit with the career's current loadout, and resume play. */
  leaveShop(exit: { x: number; y: number; heading: number } | undefined): void;
  /** Pause over the yard with the atlas open. */
  dispatch(): void;
  sound(kind: 'click' | 'rumble' | import('../audio/synth').ShopCue): void;
  invalidate(): void;
  rebuild(renewal: Renewal): void;
}

/**
 * The Home Yard's zone triggers and Heavy Shop. Stop on the apron to shop, roll over the reset
 * pad to rebuild the range, halt on the Spruce Moose ramp to dispatch. Each trigger fires once per
 * entry; leaving the zone re-arms it.
 */
export class HomeYardController {
  private readonly latch = { apron: false, reset: false, lowboy: false };
  private shop?: HeavyShop;

  private guide: Guide;
  private reading = false;
  private lamps = new VillageLamps();
  private band = new PlazaBand();

  constructor(private readonly host: HomeHost) {
    this.guide = new Guide(host, () => this.read(), action => {
      this.guide.map.close();
      if (action === 'resume') host.leaveShop(undefined);
      else if (action === 'dispatch') host.dispatch();
      else if (action === 'restore') this.restore();
      else if (action === 'range') { this.resetRange(); host.leaveShop(undefined); }
      else if (action === 'shop') this.openShop();
      else this.read(action);
    });
  }

  read(section?:Section) {
    if(!this.host.town().home || !this.host.interactive()) return;
    const visit=this.host.options().visit;
    if(!visit) return;
    this.host.enterShop();
    if(!section) { this.guide.show(this.host,visit); return; }
    this.reading=true;
    openPorvenir(visit,()=>{
      this.reading=false;
      this.host.leaveShop(undefined);
    },section,this.host.options().renewal);
  }

  present(view:Town,renderer:WorldRenderer,playing:boolean) {
    const options=this.host.options();
    this.guide.button.hidden=!playing || !options.visit || !this.host.interactive();
    if(options.sky==='golden-hour'||options.sky==='night')
      this.lamps.paint(view,renderer,this.host.dozer(),options.sky==='night',options.stage??1);
  }

  hideGuide() { this.guide.button.hidden=true; }

  restore() {
    if (!this.host.town().home || !this.host.interactive()) return;
    const state=this.host.options().renewal;
    if (!state) return;
    this.host.rebuild(restoreRenewal(state));
    this.host.sound('rumble');
  }

  fixture(state:Renewal) {
    if(import.meta.env.DEV && this.host.town().home && this.host.interactive())
      this.host.rebuild(setLabRenewal(state));
  }

  /** The developer dock strikes the same physical cells used by the blade. */
  testImpact(id:string,partial:boolean) {
    if(!import.meta.env.DEV || !this.host.town().home || !this.host.interactive()) return;
    const t=this.host.town();
    for(const b of t.buildings) {
      if(!b.lotId?.startsWith('vp.') || (id!=='*' && b.lotId!==id)) continue;
      for(const c of b.cells) {
        if(c.state!=='intact' && c.state!=='cracked') continue;
        const force=(c.cladding?.hp??0)+(partial?c.maxHp*.6:c.maxHp*3);
        applyCellDamage(b,c,force,.25,-1,this.host.particles,[]);
        if(partial) break;
      }
    }
    surveyDamage(t,this.host.options().renewal);
  }

  destroy() {
    flushRenewal();
    this.guide.button.remove();
    this.guide.map.remove();
    this.lamps.destroy();
    if(this.reading) dismissPorvenir();
  }

  reset(): void {
    this.guide.button.hidden=true;
    this.lamps.reset();
    const state=this.host.town().home && this.host.interactive() && this.host.options().renewal;
    if(state && state.ceremony) showKey(state);
    if(this.guide.map.open) this.guide.map.close();
    Object.assign(this.latch, { apron: false, reset: false, lowboy: false });
  }

  step(): void {
    const home = this.host.town().home;
    if (!home) return;
    const d = this.host.dozer(), speed = dozerSpeed(d);
    // Stop at the cargo door even when arriving at full throttle.
    const ramp = home.lowboy;
    if (d.x >= ramp.x && d.x <= ramp.x + ramp.w && d.y < ramp.y + 1.5 && d.y > ramp.y && d.vy < 0) {
      d.y = ramp.y + 1.5;
      d.vy = 0;
    }
    const town=this.host.town();
    surveyDamage(town,this.host.interactive() ? this.host.options().renewal : undefined);
    advanceTraffic(town,d,1/60);
    if(!workInProgress(town)) this.band.step(this.host.audio,d,this.host.options().event ?? '',this.guide.music);
    const at = (z: HomeZone) => d.x >= z.x && d.x <= z.x + z.w && d.y >= z.y && d.y <= z.y + z.d;
    const interactive = this.host.interactive();
    if (!at(home.apron)) this.latch.apron = false;
    else if (interactive && !this.latch.apron && speed < 0.75) { this.latch.apron = true; this.openShop(); return; }
    if (!at(home.reset)) this.latch.reset = false;
    else if (!this.latch.reset) { this.latch.reset = true; this.resetRange(); }
    if (!at(home.lowboy)) this.latch.lowboy = false;
    else if (interactive && !this.latch.lowboy && dozerSpeed(d) < 1.5) { this.latch.lowboy = true; this.host.dispatch(); }
  }

  /** Ease out to reveal the wingspan when the driver approaches the ramp. */
  frameRamp(r: WorldRenderer, w: number, h: number) {
    const d = this.host.dozer(), pad = this.host.town().home!.lowboy;
    const x = pad.x + pad.w * .5, y = pad.y;
    const t = Math.min(1, Math.max(0, (22 - Math.hypot(d.x - x, d.y - y - 3)) / 13));
    if (!t) return;
    const aircraft = worldToScreen(x, y - 6);
    const f = t * t * (3 - 2 * t);
    const mix = (a: number, b: number) => a * (1 - f) + b * f;
    const zoom = mix(r.zoom, Math.min(r.zoom, w / 980, h / 795));
    r.camX = mix(r.camX / r.zoom, aircraft.x) * zoom;
    r.camY = mix(r.camY / r.zoom, aircraft.y - 96) * zoom;
    r.zoom = zoom;
  }

  openShop(): void {
    const host = this.host;
    this.shop ??= new HeavyShop(host.hudRoot, host.career, {
      close: () => this.closeShop(),
      testDrive: () => {
        const lane = host.town().home?.lanes[0];
        if (!lane) return;
        this.shop?.hide();
        host.leaveShop({ x: lane.x + lane.w / 2, y: lane.y + 2, heading: Math.PI / 2 });
      },
      click: () => host.sound('click'),
      purchased: kind => host.sound(kind),
      previewRenderer: host.previewRenderer,
    });
    host.career.wash();
    host.enterShop();
    this.shop.show();
  }

  /** Roll out onto the apron's exit facing the yard, with whatever was just bought installed. */
  closeShop(): void {
    if(this.reading) { dismissPorvenir(); return; }
    if(this.guide.map.open) {
      this.guide.map.close();
      this.host.leaveShop(undefined);
      return;
    }
    this.shop?.hide();
    this.host.leaveShop(this.host.town().home?.exit);
  }

  resetRange(): void {
    const town = this.host.town();
    if (!town.home) return;
    resetRange(town, this.host.dozer(), this.host.options(), this.host.particles);
    this.host.invalidate();
    this.host.sound('rumble');
  }

  hint(): string {
    const home = this.host.town().home;
    if (!home) return '';
    const d = this.host.dozer();
    const near = (z: HomeZone) => Math.hypot(d.x - (z.x + z.w / 2), d.y - (z.y + z.d / 2));
    if (near(home.apron) < 9) return 'Stop on the yellow apron to open the Heavy Shop.';
    if (near(home.lowboy) < 9) return 'Stop on the orange ramp to board the Spruce Moose.';
    const visit=this.host.options().visit;
    if(visit) {
      const state=this.host.options().renewal;
      const n=state?.pending ? Object.keys(state.pending).length : 0;
      if(n) return n+' work order'+(n===1?'':'s')+' · J for public works, restoration or dispatch.';
      if (Math.hypot(d.x-38,d.y-13)<10 || near(home.trophy)<8) return 'J · Browse your collection or read the bulletin board.';
      if (d.y<0) return 'Zona Industrial · Rafa keeps every part. Even the ones that came in two bags.';
      if (d.x>175 && d.y<82) return 'Jacaranda · The lawn on the corner has its own water bill.';
      if (d.x<0 || d.y>148) return 'Paseo del Agua · Follow the orchard back to the yard.';
      if (d.y>75) return d.x<43 ? 'Los Bandidos · Municipal softball. Receipts required.' :
        d.x<120 ? 'El Centro · Kiosco, municipal offices and the afternoon paper.' : 'Bulevar del Sol · Breakfast served until the second breakfast.';
      if (visit.delivery && d.y<30) return 'New arrival · '+visit.delivery+' · See the museum east of the shop.';
    }
    if (home.lanes.some(z => d.y >= z.y - 2)) return 'Proving ground: free test wrecks, no pay. Blue pad or T rebuilds the range.';
    return 'Shop on yellow · Dispatch on orange · Follow the west gate into town.';
  }
}
