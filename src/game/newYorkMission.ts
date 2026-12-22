import { CityProjects, project, untouched, type DistrictLine } from './cityProjects';
import type { Town } from '../world/town';

export class NewYorkMission extends CityProjects {
  readonly notices = [
    'SPECIAL PERMIT EXPIRED · NYC DOB rejected my bid. Approved firms only.',
    '“I said I’d have it down by Tuesday. They asked me which YEAR.”',
  ];
  readonly salvageLine = 'There’s my damn security deposit. For the van.';
  protected readonly response: [string, string] = [
    'Dispatch · We found the low bidder. He started without us.',
    'Dispatch · Close the avenue. Leave a lane for the guy parked in it.',
  ];
  protected readonly districts: DistrictLine[] = [
    [94, 96, 'My van casts a shadow in the park, I get a ticket. These guys sell the shadow.'],
    [94, 125, 'Grand Central. My grandfather set his watch by that clock.'],
    [62, 120, 'Times Square. Took me twenty minutes to walk past a guy selling a faster way to get here.'],
    [30, 140, 'They put a skylight in the post office. My train’s still under the damn Knicks.'],
    [62, 190, 'HOW-ston. You want Houston, take the Turnpike and keep going.'],
    [126, 182, 'Ray’s is open. The guy reviewing my bid left at two.'],
    [149, 220, 'Buddy, that’s a bike lane. Your entire wedding party’s in the bike lane.'],
    [189, 240, 'They put a steel plate over the last steel plate. That’s the second phase.'],
    [189, 160, 'There goes the G. All four cars of it.'],
    [62, 250, 'Free ferry. I checked twice. Still waiting for the convenience fee.'],
  ];
  readonly projects;
  readonly extras;
  private readonly rays;
  private readonly pearl;
  standby = '';

  constructor(town: Town) {
    super(town);
    const park = this.site('nyc-432-park'), garden = this.site('nyc-garden');
    const penn = this.site('nyc-penn'), flatiron = this.site('flatiron-wedge');
    const sheds = town.buildings.filter(b => b.archetypeId === 'nyc-shed').sort((a, b) => a.x - b.x);
    if (sheds.length !== 3) throw Error('Missing Flatiron sidewalk shed');
    const grand = this.site('nyc-grand-central'), chrysler = this.site('chrysler-spire-tower');
    const promenade = this.site('nyc-promenade');
    this.rays = this.site('nyc-rays');
    this.pearl = this.site('nyc-pearl');

    const plywood = project('Flatiron sheds',
      'TWENTY-ONE YEARS to fix a wall?? Strip all three green sheds off the Flatiron block.',
      () => untouched(flatiron) ? 'Look at that. There’s a whole damn building in there.' :
        'Great. Now they’re gonna put the shed back up.', ...sheds);
    // Six wall cells per run. A single surviving bay still has a map pin.
    plywood.describe = () => {
      let down = 0;
      for (const b of sheds) for (const c of b.cells) if (b.retired || c.state === 'gone') down++;
      return down === 18 ? 'Settling' : down + '/18 bays';
    };
    this.projects = [
      plywood,
      project('The Garden', 'I can’t get a permit to park my van. They parked an ARENA on Penn Station. Drop the Garden.',
        () => untouched(penn) ? 'Track seven, now boarding in direct sunlight.' :
          'Penn Station’s closed. Somehow my train’s still on time.', garden),
      project('432 Park', 'My shop was TWO FEET too tall. Who the hell approved THAT? Drop 432 Park.',
        () => 'First time the sun’s hit that bench since I had hair.', park),
    ];
    this.extras = [
      this.preserve('Leave Penn Station’s entrance alone. I still gotta get home.', 2000, () => untouched(penn)),
      this.preserve('Don’t scratch the Flatiron. I’m trying to get RID of the scaffolding.', 1750, () => untouched(flatiron)),
      this.preserve('Hands off Ray’s Candy Store on Avenue A. He cashed my first check.', 1250, () => untouched(this.rays)),
      this.preserve('Spare Grand Central and the Chrysler Building. They got those two right.', 800,
        () => untouched(grand) && untouched(chrysler)),
      this.demolish('A phone company with NO DAMN SERVICE. Drop 375 Pearl by the Brooklyn Bridge.', 1500, this.pearl),
      this.demolish('They want till 2040?? Drop both BQE decks south of the Brooklyn Bridge.', 1500, this.site('nyc-bqe')),
      this.preserve('Keep the Heights Promenade intact. It’s the last free view in Brooklyn.', 1200,
        () => untouched(promenade)),
    ];
  }

  protected alert() {
    if (!untouched(this.rays)) return 'Dispatch · He clipped Ray’s. Every cab on Avenue A just offered to help.';
  }

  protected visit(position: { x: number; y: number }) {
    const b = this.pearl;
    const near = Math.hypot(position.x - b.x - b.w * b.cellSize / 2, position.y - b.y - b.d * b.cellSize / 2) < 19;
    this.standby = near ? '375 PEARL ST · NO SERVICE' : '';
  }
}
