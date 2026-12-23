import type { Building } from '../structure/types';
import { CityProjects, project, untouched, type DistrictLine } from './cityProjects';
import type { Town } from '../world/town';

export class SeattleMission extends CityProjects {
  readonly notices = ['CARPORT DENIED · Roof out of character with the neighborhood.'];
  readonly salvageLine = 'That covers the design review.';
  readonly victoryLine: string;
  protected readonly response: [string, string] = [
    'Dispatch · We have a second reading on that proposal.',
    'Dispatch · Send the whole committee.',
  ];
  protected readonly districts: DistrictLine[] = [
    [58, 134, 'That line’s for coffee. The other place has no line. Must be closed.'],
    [84, 164, 'Fourth and Spring. They kept the box the Needle came in.'],
    [136, 44, 'Half an inch of snow in the forecast. There go the bananas.'],
    [32, 194, 'Next ferry’s been moved to yesterday.'],
  ];
  readonly projects;
  readonly extras: CityProjects['extras'];
  private readonly protectedSite?: () => string | undefined;
  private elapsed = 0;

  constructor(town: Town, contract: string) {
    super(town);
    const sites = (key: string) => town.buildings.filter(b => b.archetypeId === 'sea-' + key).sort((a,b) => a.x-b.x);
    const protect = (key: string, name: string) => {
      const b = this.site(key);
      return () => untouched(b) ? undefined : name + ' DAMAGED';
    };
    const rail = town.monorails![0];
    const running = () => rail.pylons.every(p => !p.broken && p.hp >= p.maxHp);
    const group = (label: string, text: string, line: string, ...parts: Building[]) => {
      const job = project(label, text, () => line, ...parts);
      job.describe = () => job.parts.filter(p => p.done).length + '/' + parts.length;
      return job;
    };
    switch (contract) {
      case 'ship': {
        this.notices.push('South on First. Turn into the garage before Smith Tower.');
        this.protectedSite = protect('smith-pyramid-tower', 'SMITH TOWER');
        this.victoryLine = 'Dispatch · The Sinking Ship has finally sunk.';
        this.projects = [group('Sinking Ship', 'Drop all three decks. Spare Smith Tower.', this.victoryLine,
          this.site('sea-bow'), this.site('sea-mid'), this.site('sea-stern'))];
        const shops = this.site('sea-store');
        this.extras = [this.preserve('Spare the First Avenue shops.', 1500, () => untouched(shops))];
        break;
      }
      case 'process':
        this.notices.push('Another feasibility study? I brought one.');
        this.protectedSite = protect('sea-court', 'COURTHOUSE');
        this.victoryLine = 'Dispatch · Preliminary study complete. Feasible.';
        this.projects = [project('County Admin', 'Hit County Admin from the west. Spare the court.', () => this.victoryLine, this.site('sea-county'))];
        this.extras = [{ text: 'Finish within 60 seconds.', cash: 2000,
          detail: () => this.elapsed > 60 ? 'Lost' : Math.ceil(60 - this.elapsed) + 's',
          earned: () => this.down === 1 && this.elapsed <= 60 }];
        break;
      case 'mercer':
        this.notices.push('I’ve spent enough of my life at this light.');
        this.protectedSite = () => running() ? undefined : 'MONORAIL DAMAGED';
        this.victoryLine = 'Dispatch · Traffic is moving on Mercer. Check the instruments.';
        this.projects = [
          group('Signals', 'Drop six Mercer signals. Spare the monorail.', 'All lights out. Treat as a four-way stop.', ...sites('signal')),
          group('Detours', 'Clear three orange barricades.', 'Detour ends here.', ...sites('barrier')),
        ];
        this.extras = [];
        break;
      case 'climate': {
        this.notices.push('Three glass rainforests. My carport was too intrusive.');
        this.victoryLine = 'Dispatch · The indoor rainforest is now outdoors.';
        this.projects = [group('The Spheres', 'Shatter all three Spheres.', this.victoryLine, ...sites('sphere'))];
        const office = this.site('sea-office');
        this.extras = [this.preserve('Spare the Day One tower.', 1750, () => untouched(office))];
        break;
      }
      default:
        this.notices.push('They told me to recycle the packaging. Fair enough.');
        this.protectedSite = protect('saucer-needle-tower', 'SPACE NEEDLE');
        this.victoryLine = 'Dispatch · Packaging removed. Contents intact.';
        this.projects = [project('Safeco Plaza', 'Drop Safeco Plaza. Spare the Space Needle.', () => this.victoryLine, this.site('sea-box'))];
        this.extras = [this.preserve('Keep the monorail intact.', 1500, running)];
    }
  }

  override step(elapsed: number, position?: { x: number; y: number }) {
    this.elapsed = elapsed;
    this.failure ??= this.protectedSite?.();
    return !this.failure && super.step(elapsed, position);
  }

  protected alert() { return undefined; }
  protected visit() {}
}
