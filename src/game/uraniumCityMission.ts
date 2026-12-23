import { CityProjects, project, untouched, type DistrictLine } from './cityProjects';
import { facadeDetailPose } from '../structure/facadeDetails';
import type { Town } from '../world/town';

export class UraniumCityMission extends CityProjects {
  readonly notices = [
    'THE THREE-YEAR WARRANTY · CANDU High. Eleven million dollars. Two graduating classes.',
    'Eldorado shut the mine in 1982. School closed in 1983. Work order finally came through.',
  ];
  readonly salvageLine = 'Put it on the barge. We still have cars waiting from 1982.';
  protected readonly response: [string, string] = [
    'Dispatch · Check the school address. Ben McIntyre is OPEN.',
    'Dispatch · Reinforcements requested. How thick is the lake?',
  ];
  protected readonly districts: DistrictLine[] = [
    [38, 43, 'Grade Ten wrote the town history in 1982. Good thing they didn’t wait for Grade Twelve.'],
    [39, 62, 'The gym floor came up in waves. Only place in town you could surf.'],
    [97, 66, 'Nuclear and Fission. Somebody really committed to the theme.'],
    [107, 89, 'Parkes closes at half past five. The next store is a flight away.'],
    [110, 96, 'Ghost town? Try getting to Parkes five minutes before closing.'],
    [76, 108, 'The temporary office just approved its own 44th extension.'],
    [144, 105, 'Ice Road Parking Authority ticketed my truck in July. The road was a lake.'],
    [159, 105, 'Over the Fredette for the mine exhibit. Admission is one story we haven’t heard.'],
    [205, 149, 'Goldfields sent whole houses over the ice. My parcel still says “in transit.”'],
    [33, 140, 'That’s Ben McIntyre. Best library in the division. Keep the blade up.'],
  ];
  readonly projects;
  readonly extras;
  private readonly school;
  private visited = false;

  constructor(town: Town) {
    super(town);
    const main = this.site('uc-main');
    const school = this.school = this.site('school-classroom-wing');
    const store = this.site('small-grocery');
    const exhibit = this.site('uc-hoist');
    this.projects = [
      project('CANDU High', 'Clear the old classroom block. The warranty claim is still pending.',
        () => 'They wanted the original receipt. We found two yearbooks.', main),
      project('Art & wood shop', 'Take down the art studio and wood shop. Keep the good lumber.',
        () => 'Somebody put in a bid for the lumber. In 1983.', this.site('uc-art'), this.site('uc-shop')),
      project('Both gyms', 'Clear both gyms. The snow has already taken out the skylights.',
        () => 'Two gyms down. We can finally cancel the floor wax.', this.site('uc-west'), this.site('uc-east')),
    ];
    for (const job of this.projects) {
      job.fullClearance = true;
      if (job.parts.length > 1) job.describe = () => {
        const next = job.parts.find(p => !p.done)!;
        return next.building.name.replace(/^CANDU /i, '') + ' ' + Math.floor(next.progress * 100) + '%';
      };
    }
    const sign = main.facadeDetails.find(d => d.id === 'name')!;
    let recovered = false;
    this.extras = [
      { text: 'Save the CANDU HIGH sign. Drop it before half the classroom walls go.', cash: 1000,
        detail: () => recovered ? 'Salvaged' : this.projects[0].parts[0].progress >= .5 ? 'Lost' : 'On wall',
        earned: () => recovered ||= this.projects[0].parts[0].progress < .5 && !facadeDetailPose(main, sign) },
      this.preserve('Leave Ben McIntyre School untouched. Library books are due Monday.', 2000, () => untouched(school)),
      this.preserve('Keep Parkes General Store intact. We’re out of milk.', 1500, () => untouched(store)),
      { text: 'Visit the mining exhibit east of the bridge. Leave it intact.', cash: 1250,
        detail: () => !untouched(exhibit) ? 'Lost' : this.visited ? 'Visited' : 'East bank',
        earned: () => this.visited && untouched(exhibit) && this.down === this.projects.length },
      this.demolish('Revoke the Permanent Temporary Office’s latest extension.', 1250, this.site('public-works-office')),
    ];
  }

  protected alert() {
    if (!untouched(this.school)) return 'Dispatch · Wrong school! CANDU is northwest of the shops.';
  }

  protected visit(position: {x: number; y: number}) {
    if (this.visited || Math.hypot(position.x - 180, position.y - 96) > 13) return;
    this.visited = true;
    this.notices.push(
      'BEAVERLODGE · Mining began in 1952. Thirty years later, Eldorado shut it down.',
      'GUNNAR · Closed in 1964. Funny how the cleanup outlasts the payroll.',
      'LORADO · Ran from 1957 to 1960. Cleanup finished in 2017. Three years rings a bell.',
    );
  }
}
