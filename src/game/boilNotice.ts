import { CityProjects, project, untouched, type DistrictLine } from './cityProjects';
import { heightAt } from '../world/elevation';
import type { Town } from '../world/town';
import type { Prop } from '../structure/types';

// The empty shell pivots away from the contact point. Its top rim lands
// 3.6 units from the base. The red binders sit due east of the plinth.
export function binderHit(tank: Prop) {
  const tip = tank.tipDirection;
  return !!tip && Math.hypot(3.6*tip.x-3.6, 3.6*tip.y) <= 1.35;
}

export class BoilNotice extends CityProjects {
  readonly notices = [
    'BOIL NOTICE EXPIRED · Retire the old annex. The blue jug fill stays open.',
    'Fifteen notices. Apparently the only thing rated for 25 winters was the laminate.',
    'Bonus · Tip the empty rust tank east onto the red inspection binders.',
  ];
  readonly salvageLine = 'That covers the return postage on the laminator.';
  protected readonly response: [string, string] = [
    'Dispatch · The auditor wants proof of removal. In triplicate.',
    'Dispatch · One last inspection.',
  ];
  protected readonly districts: DistrictLine[] = [
    [130,85,'Settlement shop. The upgrade came with a handle and a screw cap.'],
    [161,104,'We put a notice on both banks. Nobody checked which way the river reads.'],
    [98,53,'Nuclear Avenue. That notice has been here longer than the pole.'],
    [67,72,'Fission Avenue. The tree has grown around the staples.'],
    [87,104,'Parkes sells jugs. The province supplies the commute.'],
  ];
  readonly projects;
  readonly extras;
  private readonly signs;
  private readonly fill;
  private readonly reserve: Prop;
  private readonly tank: Prop;
  private tipStart?: number;
  private readonly west;
  private readonly east;
  standby?: string;

  constructor(town: Town) {
    super(town);
    const crossing = (x: number, y: number) => ({
      x, y, w: 0, d: 0, elev: heightAt(town.terrain, x, y), broken: false,
    });
    this.west = crossing(149, 105);
    this.east = crossing(175, 103);
    const annex = this.site('uc-annex');
    const fill = this.fill = this.site('uc-fill');
    this.signs = town.props.filter(p => p.waterFixture === 'notice');
    const tank = town.props.find(p => p.waterFixture === 'chlorine');
    const reserve = town.props.find(p => p.waterFixture === 'reserve');
    if (!tank || !reserve || this.signs.length !== 15) throw Error('Incomplete waterworks');
    const shed = project('Retired annex', 'Flatten the rusted annex beside the Fredette. Leave the blue shop alone.',
      () => 'Annex retired. The file is staying on for another fiscal year.', annex);
    shed.fullClearance = true;
    const route = project('Old notices', 'Knock down all 15 yellow BOIL signs. Follow the pin via the bridge after the annex falls.',
      () => 'All notices collected. We can finally take down the notice about the notices.');
    route.inspect = () => {
      const remaining = this.signs.filter(p => !p.broken);
      return { done: remaining.length === 0, detail: (15 - remaining.length) + '/15' };
    };
    this.projects = [shed, route];
    this.tank = tank;
    this.reserve = reserve;
    this.extras = [
      this.preserve('Keep the settlement shop and jug filler intact.', 2000, () => untouched(fill)),
      this.preserve('Spare the blue 1,000 L emergency reserve.', 1250, () => reserve.hp === reserve.maxHp && !reserve.broken),
      { text: 'Tip the empty chlorine tank east onto the inspection binders.', cash: 1500,
        detail: () => !tank.broken ? 'Push east' : binderHit(tank) ? 'Filed' : 'Missed',
        earned: () => tank.broken && binderHit(tank) },
    ];
  }

  protected alert() {
    if (!untouched(this.fill) || this.reserve.hp < this.reserve.maxHp)
      return 'Dispatch · Wrong equipment! The blue side is still in service.';
  }

  protected visit() {}

  override step(elapsed: number, position?: {x:number; y:number}) {
    const tank = this.tank;
    if (tank.broken) {
      this.tipStart ??= elapsed;
      tank.tipProgress = Math.min(1,(elapsed-this.tipStart)/.65);
    }
    const changed = super.step(elapsed, position);
    const next = this.projects[0].done ? this.signs.find(p => !p.broken) : undefined;
    this.noticeTarget = next;
    this.standby = undefined;
    if (next && position) {
      // Approach the near end before aiming across the Fredette. Otherwise the
      // arrow points through the bank, particularly on the way back to town.
      const eastbound = next.x > this.east.x;
      const near = eastbound ? this.west : this.east;
      const far = eastbound ? this.east : this.west;
      const direction = eastbound ? 1 : -1;
      if ((far.x - position.x) * direction > 2) {
        const before = (near.x - position.x) * direction;
        this.noticeTarget = before > 3 || (before > -8 && Math.abs(position.y - near.y) > 4)
          ? near : far;
        this.standby = eastbound ? 'Cross the Fredette bridge to the mine.' : 'Take the bridge back to town.';
      }
    }
    return changed;
  }
}
