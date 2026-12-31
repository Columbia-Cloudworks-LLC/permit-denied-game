import { CityProjects, project, untouched, type DistrictLine } from './cityProjects';
import type { Reference } from './districtReferences';
import type { Town } from '../world/town';
import { districtScene } from '../world/cityPlans/districtScene';

// Short samples on the named corridors actually represented in the survey.
// Off-map references remain on the application.
const streets: Record<string, [number, number][]> = {
  PA: [
    [506, 163],
    [537, 183],
    [568, 203],
    [710, 305],
    [996, 497],
  ],
  NY: [
    [832, 109],
    [778, 109],
  ],
  FL: [
    [710, 56],
    [775, 83],
    [797, 93],
    [860, 115],
  ],
  MA: [
    [568, 109],
    [635, 134],
    [710, 163],
    [778, 203],
  ],
  CT: [
    [348, 56],
    [404, 95],
  ],
  RI: [
    [506, 56],
    [568, 109],
  ],
  MD: [
    [664, 468],
    [700, 468],
  ],
  NJ: [
    [807, 305],
    [850, 570],
  ],
  WI: [[107, 56]],
  VA: [
    [192, 305],
    [348, 305],
  ],
  ME: [
    [614, 570],
    [664, 570],
  ],
  OH: [
    [94, 434],
    [338, 434],
  ],
  GA: [[710, 28]],
  DE: [[915, 325]],
  MN: [[1076, 812]],
};
export class WashingtonMission extends CityProjects {
  readonly notices = [
    'BID DENIED · No prior work in the District. Submit one example per quadrant.',
    'You want local references? Give me the afternoon.',
    'Shaw · They sold “steps from live music.” Now they want quiet.',
  ];
  readonly victoryLine = 'APPROVED. Collect in person at 7th & J NW.';
  readonly salvageLine = 'Keep the change for parking.';
  protected readonly response: [string, string] = [
    'Dispatch · First reference received. Three more offices want originals.',
    'Dispatch · Two quadrants down. Which side of the river are you on?',
  ];
  protected readonly districts: DistrictLine[] = [
    [1004, 163, 'H Street · The streetcar quit before these guys moved.'],
    [1036, 812, 'The original glass apartment lasted 42 days. You get 42 seconds.'],
    [682, 519, 'I can see the Wharf. My phone says I’m in a garage.'],
    [693, 54, 'Crank Corner · Noise complaint on file since 2019.'],
    [613, 305, 'Three generators. One handwritten menu with actual prices.'],
    [957, 570, 'Navy Yard · Three leasing offices. One floor plan.'],
    [1002, 52, 'V Street · Gray upstairs. Still brick downstairs.'],
    [723, 519, 'HUD · The Dog Biscuit. Even the parking curves.'],
    [549, 468, 'Independence Avenue · They put a building across the view.'],
    [625, 299, 'Temporary debris netting. That’s what the first invoice said.'],
    [442, 400, 'Look for the change in marble about a quarter of the way up.'],
    [1021, 460, 'Eastern Market · Save room for the blueberry pancakes.'],
    [672, 54, 'Ben’s Chili Bowl · Half-smoke, all the way.'],
  ];
  readonly projects;
  readonly extras;
  readonly preserved;
  private readonly models;
  private readonly plaza;
  private readonly scene;
  private readonly read = new Set<string>();
  private elapsed = 0;
  private start?: number;
  private finish?: number;
  private junction = 0;
  private passage = 0;
  private vanished?: number;
  private readonly protections;
  get streetPlate() {
    return this.down === 4 && this.preserved();
  }
  get gps() {
    if (!this.passage) return 0;
    return this.vanished === undefined ? 1 : Math.max(0, 1 - (this.elapsed - this.vanished) / 3);
  }
  get standby() {
    return this.start !== undefined && this.finish === undefined && this.elapsed - this.start <= 42
      ? 'Big Chair · ' + Math.ceil(42 - this.elapsed + this.start) + 's left'
      : undefined;
  }

  constructor(
    town: Town,
    private readonly references: Reference[],
  ) {
    super(town);
    this.scene = districtScene(town);
    const all = (id: string) => town.buildings.filter((b) => b.archetypeId === 'dc-' + id).sort((a, b) => a.x - b.x);
    const site = (id: string) => this.site('dc-' + id);
    const safe = (...ids: string[]) => {
      const group = ids.flatMap(all);
      return () => group.every(untouched);
    };
    const crank = safe('corner', 'speaker'),
      marquee = safe('atlas'),
      chair = safe('chair');
    const market = safe('market'),
      promenade = () => !!town.network.interchange?.piers.every((p) => !p.wear && p.age === undefined);
    const cart = safe('cart'),
      local = safe('bens', 'eastern', 'castle');
    this.plaza = safe('plaza');
    this.protections = [crank, marquee, chair, market, promenade, cart, local, this.plaza];
    this.preserved = () => this.protections.every((ok) => ok());
    const central = references.find((r) => r.zone === 'Central')!;
    this.models = all('studio');
    this.projects = [
      project(
        'NW · Unmute the Block',
        'Shaw · Drop the glass leasing office opposite the speakers.',
        () => (crank() ? 'Noise complaint closed. Source still playing.' : 'Noise complaint closed. So is the shop.'),
        site('office'),
      ),
      project(
        'NE · Just a Minute',
        'H Street · Clear five empty vans from the streetcar tracks.',
        () => {
          this.scene.streetcar = this.elapsed;
          return 'First time it’s made that light.';
        },
        ...all('van'),
      ),
      project(
        'SE · A Seat at the Table',
        'Anacostia · Take down three glass models near the Big Chair.',
        () => {
          this.finish = this.elapsed;
          return chair()
            ? 'The Chair recognizes the operator from ' + (central.name || 'Public Works') + '.'
            : 'The Chair has withdrawn its support.';
        },
        ...this.models,
      ),
      project(
        'SW · You Have Arrived',
        'L’Enfant Plaza · Drop the concrete parking annex.',
        () => 'Estimated walk time revised to walking distance.',
        site('annex'),
      ),
    ];
    for (const job of this.projects)
      if (job.parts.length > 1)
        job.describe = () => job.parts.filter((p) => p.done).length + '/' + job.parts.length + ' down';
    const inTime = () => this.start !== undefined && this.finish !== undefined && this.finish - this.start <= 42 + 1e-8;
    const net = this.demolish('Net Positive · Drop the J. Edgar Hoover Building.', 2500, site('hoover'));
    const boards = all('price').map((b) => this.demolish('', 0, b));
    const generator = () => boards.filter((board) => board.earned()).length;
    const last = () => this.down === 4;
    this.extras = [
      this.preserve('Keep Central Communications and both speakers playing.', 1800, crank),
      this.preserve('Save the Atlas Performing Arts Center marquee.', 1500, marquee),
      {
        text: 'Clear the models in 42s from first impact. Spare the Big Chair.',
        cash: 2400,
        detail: () =>
          !chair()
            ? 'Chair lost'
            : this.start === undefined
              ? '42s ready'
              : inTime()
                ? 'In time'
                : this.elapsed - this.start > 42
                  ? 'Over time'
                  : Math.ceil(42 - this.elapsed + this.start) + 's',
        earned: () => last() && chair() && inTime(),
      },
      this.preserve('Save L’Enfant Promenade and the Municipal Fish Market.', 2000, () => market() && promenade()),
      this.preserve('Spare Ben’s Chili Bowl, Eastern Market and the Smithsonian Castle.', 1500, local),
      {
        ...net,
        earned: () => {
          if (!net.earned()) return false;
          if (this.scene.slab !== undefined) return true;
          this.scene.slab = this.elapsed;
          this.notices.push('That’s the first part of this project that worked.');
          return true;
        },
      },
      {
        text: 'Generator Jam · Clear three MARKET PRICE boards. Spare the cart.',
        cash: 1450,
        detail: () => (cart() ? generator() + '/3' : 'Cart lost'),
        earned: () => last() && cart() && generator() === 3,
      },
      {
        text: 'Ghost of Dave Thomas · Pass through the plaza without hitting the three greens.',
        cash: 1100,
        detail: () => (!this.plaza() ? 'Lost' : this.vanished === undefined ? 'Florida Ave' : 'Clear'),
        earned: () => last() && this.plaza() && this.vanished !== undefined,
      },
      {
        text: 'Wrong Quadrant · Visit both 7th & H intersections.',
        cash: 900,
        detail: () => (this.junction === 3 ? '2/2' : this.junction ? '1/2' : '0/2'),
        earned: () => this.junction === 3,
      },
    ];
    if (town.season === 'winter') this.notices.splice(1, 0, 'Maximum telework authorized. The dozer is essential.');
  }
  protected alert() {
    const lost = this.protections.findIndex((ok) => !ok());
    if (lost >= 0)
      return (
        'Dispatch · Preservation damage at ' +
        [
          'Crank Corner',
          'the Atlas',
          'the Big Chair',
          'the Fish Market',
          'the promenade',
          'the lunch cart',
          'a local landmark',
          'the plaza',
        ][lost] +
        '.'
      );
  }
  override step(elapsed: number, position?: { x: number; y: number }) {
    if (this.down === 4) return false;
    this.scene.time = this.elapsed = elapsed;
    if (this.start === undefined && this.models.some((b) => !untouched(b))) {
      this.start = elapsed;
      this.notices.unshift('Big Chair · 42 seconds. Three units. Same folding bed.');
    }
    return super.step(elapsed, position);
  }
  protected visit({ x, y }: { x: number; y: number }) {
    const near = (u: number, v: number, r = 6) => Math.hypot(x - u, y - v) < r;
    const stop = near(710, 163) ? 1 : near(1000, 163) ? 2 : 0;
    if (stop && !(this.junction & stop)) {
      this.junction |= stop;
      this.notices.push(
        this.junction === 3 ? 'Same address. Other Washington.' : 'Delivery ticket · 7th & H. Quadrant left blank.',
      );
    }
    if (!this.passage && near(832, 109, 12)) {
      this.passage = 1;
      this.notices.unshift('GPS · Turn at the Wendy’s.');
    }
    if (this.passage === 1 && near(832, 109, 5)) this.passage = 2;
    if (this.passage > 0 && this.passage < 3 && !near(832, 109, 12)) {
      if (this.passage === 2 && this.plaza()) {
        this.passage = 3;
        this.vanished ??= this.elapsed;
        if (!this.read.has('gps')) this.notices.push('Sir, this WAS a Wendy’s.');
        this.read.add('gps');
      } else if (this.passage !== 3) this.passage = 0;
    }
    for (const { name, postal, road, verified } of this.references) {
      if (!verified || this.read.has(postal) || !streets[postal]?.some(([u, v]) => near(u, v, 5))) continue;
      this.read.add(postal);
      this.notices.push(road + ' · ' + name + ' has asked to remain anonymous.');
    }
  }
}
