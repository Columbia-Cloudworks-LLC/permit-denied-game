import { heightAt } from '../world/elevation';
import { CityProjects, project, untouched, type DistrictLine } from './cityProjects';
import { bladePoints, type Dozer } from '../vehicle/dozer';
import { drawDeposit } from '../render/basementDeposit';
import type { Building } from '../structure/types';
import type { Town } from '../world/town';

const flatbed = { x: 86, y: 45 };

export class SalvageLot {
  beam = false;
  // Ten equal shares of this house's demolition volume. Unlike loose fragments
  // they survive retirement and camera-distance cleanup. Two windrows on the
  // avenue side run east down the chute into this foundation only.
  readonly loads;
  constructor(readonly house: Building) {
    this.loads = Array.from({length: 10}, (_, i) => ({
      x: house.x - (i < 5 ? 1.85 : .75), y: house.y + .88 + i%5,
      z: house.elev, buried: false,
    }));
  }

  get down() { return this.house.fullyDown || this.house.retired; }
  get count() { return this.loads.filter(load => load.buried).length; }
  get rack() { return { x: this.house.x + 4, y: this.house.y + this.house.d*this.house.cellSize + 1.4 }; }

  status() {
    const count = this.count;
    return { done: !!this.down && count >= 9,
      detail: this.down ? count*10 + '% buried' : 'Demolish' };
  }

  push(blade: {x: number; y: number}[], advance: number) {
    if (!this.down || advance <= 0) return;
    for (const load of this.loads) {
      if (load.buried || !blade.some(p => Math.abs(p.y-load.y) < .53 &&
        p.x >= load.x-.65 && p.x <= load.x+.38)) continue;
      load.x += advance;
      const drop = Math.min(1, Math.max(0, load.x-this.house.x));
      load.z = this.house.elev - 1.6*drop;
      load.buried = drop === 1;
    }
  }
}

export class BasementDeposit extends CityProjects {
  readonly flatbed;
  readonly notices = [
    '$200 BASEMENT DEPOSIT · Settlement salvage policy, 1984-ish. Six vacant homes only.',
    'After each collapse, drive east from the avenue with the blade down. Bury 9 of 10 loads.',
    'Optional · Collect four spruce beams at the front steps before demolition. Deliver to the yellow truck.',
  ];
  readonly salvageLine = 'Keep the lumber. Apparently the drywall goes downstairs.';
  protected readonly response: [string,string] = [
    'Dispatch · The inspector wants a forwarding address for the basement.',
    'Dispatch · No insurance in S0J 2W0. Please stop asking for the broker.',
  ];
  protected readonly districts: DistrictLine[] = [
    [66, 52, 'Fission Avenue. The living room has a poplar. The poplar has a living room.'],
    [98, 26, 'Nuclear Avenue. That green carpet has needed mowing since 1983.'],
    [80, 78, 'Cutoff at First Street. South of here people still live in those houses.'],
  ];
  readonly lots;
  readonly projects;
  readonly extras;
  private readonly occupied;
  delivered = 0;
  private previousX?: number;

  constructor(town: Town) {
    super(town);
    this.flatbed = { ...flatbed, z: heightAt(town.terrain, flatbed.x, flatbed.y) };
    this.lots = town.buildings.filter(b => b.archetypeId === 'uc-split').map(b => new SalvageLot(b));
    if (this.lots.length !== 6) throw Error('Missing Nuclear or Fission Avenue home');
    this.projects = this.lots.map(lot => {
      const name = lot.house.name;
      const job = project(name, name + ' · Drop the house. Push 90% east into its own basement.',
        () => name + ' · $200 returned. Foundation inspected from the road.', lot.house);
      job.inspect = () => lot.status();
      job.refund = 200;
      return job;
    });
    this.occupied = town.buildings.filter(b => b.kind === 'house' && b.y >= 78);
    this.extras = [
      this.preserve('Leave occupied homes south of First Street untouched.', 2000,
        () => this.occupied.every(untouched)),
      { text: 'Pick up four spruce beams before collapse. Deliver to the yellow flatbed on Second Street.',
        cash: 1200, detail: () => this.delivered + '/4 delivered · ' + this.carrying + ' aboard',
        earned: () => this.delivered >= 4 },
    ];
    town.placeDecor = () => drawDeposit(this);
  }

  get carrying() { return this.lots.filter(l => l.beam).length - this.delivered; }
  get standby() {
    return this.lots.some(l => l.down && l.count < 9)
      ? 'Blade down · Push east from the avenue into the concrete pit.' : undefined;
  }
  protected alert() {
    if (!this.occupied.every(untouched)) return 'Dispatch · Occupied home hit. Stay north of First Street.';
  }

  protected visit() {}

  override step(elapsed: number, dozer?: Dozer | { x:number; y:number }) {
    if (dozer && 'bladeDown' in dozer) {
      const dx = dozer.x - (this.previousX ?? dozer.x);
      this.previousX = dozer.x;
      const blade = bladePoints(dozer);
      for (const lot of this.lots) {
        if (!lot.beam && !lot.down && untouched(lot.house) &&
          blade.some(p => Math.hypot(p.x-lot.rack.x,p.y-lot.rack.y) < 1.1)) {
          lot.beam = true;
          this.notices.push('Spruce truss aboard. Yellow flatbed between the avenues, north of Second.');
        }
        if (dozer.bladeDown && Math.cos(dozer.heading) > .45 && dx > 0 && dx < 1)
          lot.push(blade, dx);
      }
      if (this.carrying && Math.hypot(dozer.x-flatbed.x,dozer.y-flatbed.y) < 4) {
        this.delivered += this.carrying;
        this.notices.push('Municipal salvage · ' + this.delivered + ' spruce beams signed in.');
      }
    }
    return super.step(elapsed, dozer);
  }
}
