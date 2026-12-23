import { bulldozerAd } from '../world/cityPlans/losAngelesSigns';
import type { Prop } from '../structure/types';
import type { Town } from '../world/town';
import { CityProjects, project, untouched, type DistrictLine } from './cityProjects';

export class LosAngelesMission extends CityProjects {
  readonly notices = [
    'LA BUILDING AND SAFETY · CARPORT DENIED · Incompatible with neighborhood character.',
    '“Neighborhood character? All right. Let’s take a look at the neighborhood.”',
  ];
  readonly victoryLine = '“Now, about that carport.”';
  readonly salvageLine = 'That should cover the appeal fee.';
  protected readonly response: [string, string] = [
    'Dispatch · Applicant conducting an unauthorized site inspection.',
    'Dispatch · Close the street. Put up a sign saying it’s open.',
  ];
  protected readonly districts: DistrictLine[] = [
    [77, 82, 'GPS says this saves two minutes. GPS can walk.'],
    [67, 115, 'Everybody’s got a screenplay. Nobody’s got a parking space.'],
    [58, 140, 'They made me take down my porch light. Said it bothered the neighbors.'],
    [84, 168, 'My carport’s been in review six years. How long have THESE been under construction?'],
    [120, 173, 'Easy there. The Griddle’s been serving breakfast longer than City Hall’s been issuing permits.'],
    [77, 198, 'They added a lane. Now we can all sit here together.'],
    [141, 132, 'Took me three appointments to find out I needed an appointment.'],
    [166, 140, 'THAT’S the river. Eastside’s on the other side.'],
    [110, 66, 'Easy up here. This was P-22’s neighborhood.'],
    [27, 132, 'Twenty-two bucks for a smoothie? That’s half a tank of diesel.'],
    [57, 119, 'I’m pretty sure I’m allowed to park here.'],
    [185, 168, 'At least somebody in this town still makes something.'],
  ];
  readonly projects;
  readonly extras;
  private readonly tiki;
  private readonly ads;
  private advertised = false;

  constructor(town: Town) {
    super(town);
    const site = (name: string) => this.site('la-' + name);
    const tiki = (this.tiki = site('tiki')),
      diner = site('griddle');
    const letters = town.props.filter((p) => p.ridgePanel && p.ridgePanel !== 'mast');
    const towers = project(
      'Under Construction',
      'Drop all three Graffiti Towers north of the freeway. Hit the center cores.',
      () => 'There. Project’s finished.',
      site('west'),
      site('central'),
      site('east'),
    );
    towers.describe = () => {
      const next = towers.parts.find((p) => !p.done)!;
      return (
        towers.parts.filter((p) => p.done).length +
        '/3 · ' +
        (next.progress === 1 ? 'Settling' : Math.floor(next.progress * 100) + '%')
      );
    };
    this.projects = [
      project(
        'That’s Show Business',
        'Demolish Enlightenment Broadcasting. Give the Tipsy Tiki a little patio space.',
        () => 'First round’s on me.',
        site('broadcast'),
      ),
      project(
        'A Little Shady',
        'Flatten the Bureau of Bus Shelter Approvals. Eight departments and THAT’S the shade?',
        () => 'Building was providing more shade than the bus stop.',
        site('bureau'),
      ),
      project(
        'Light Pollution',
        'Drop Sunburn Media and turn off that billboard for good.',
        () => 'Goodnight, Los Angeles.',
        site('glare'),
      ),
      towers,
      project(
        'Made in Tuscany',
        'Breach the Palazzo di Freeway south of the freeway. Take out the middle of a wing.',
        () => 'Arrivederci.',
        site('palazzo'),
      ),
    ];
    this.ads = town.props.filter((p) => p.laFixture === 'lawyer');
    const clear = (kind: Prop['laFixture'], count: number, text: string, cash: number) => {
      const fixtures = town.props.filter((p) => p.laFixture === kind);
      const broken = () => fixtures.filter((p) => p.broken).length;
      return { text, cash, detail: () => broken() + '/' + count, earned: () => broken() === count };
    };
    this.extras = [
      clear(
        'lawyer',
        6,
        'Better Call Somebody · Smash six injury lawyer ads along Hollywood, Sunset and the freeway.',
        1200,
      ),
      clear('parking', 5, 'Parking Prohibited · Knock down five red and white sign stacks on Hollywood.', 900),
      clear('shade', 4, 'Single-Occupancy Shade · Remove four teal shade poles along Sunset.', 900),
      this.demolish('Organic Damage · Flatten Somewhere Organics west of the bureau.', 1500, site('market')),
      this.preserve('Save the Tipsy Tiki · Don’t scratch the bar next to the studio.', 2000, () => untouched(tiki)),
      this.preserve('Preserve the Original Griddle · Leave the diner east of the towers untouched.', 1500, () =>
        untouched(diner),
      ),
      this.preserve(
        'Protect the Hollywood Sign · Keep all nine letters intact.',
        1000,
        () => letters.length === 9 && letters.every((p) => !p.broken && p.hp >= p.maxHp),
      ),
    ];
  }

  protected alert() {
    if (!untouched(this.tiki)) return 'Dispatch · He hit the Tiki. Where are we supposed to go after work?';
  }

  protected visit() {
    if (!this.advertised && this.ads.some((p) => p.broken)) {
      this.advertised = true;
      const next = this.ads.find((p) => !p.broken);
      if (next) next.drawSiteProp = bulldozerAd;
      this.notices.push('HIT BY A BULLDOZER? Call now. You may be entitled to a new billboard.');
    }
  }
}
