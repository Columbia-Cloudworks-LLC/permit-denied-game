import { CityProjects, project, untouched, type DistrictLine } from './cityProjects';
import { displays, fixtures, slabs } from '../world/cityPlans/dubuque';
import type { Town } from '../world/town';

export class DubuqueMission extends CityProjects {
  readonly notices = [
    'DENIED · Driveway apron filed at 12:01 PM. Noon deadline. $25 late fee.',
    'I was under the Town Clock at 11:59. All four faces saw me.',
    'Down Dodge to the Julien. Hit a yellow pier, then back up.',
  ];
  readonly salvageLine = 'That ought to cover the late fee.';
  override victoryLine: string | undefined = undefined;
  protected readonly response: [string,string] = [
    'Dispatch · One complaint has been resolved without a hearing.',
    'Dispatch · All units, the caller is handling the rest in person.',
  ];
  protected readonly districts: DistrictLine[] = [
    [96,306,'Whoever said Iowa was flat never drove down Dodge.'],
    [207,291,'North on Locust. If you hit Wisconsin, you missed the turn.'],
    [198,267,'Mustard. Pickle. Onion. Don’t make me come back.'],
    [178,250,'He got a railroad for lunch. I asked for a driveway.'],
    [175,185,'Ninth to Elm. Follow the brick all the way to the bus stop.'],
    [268,119,'Turn where the Pack was. Oh. You’re new.'],
    [235,63,'They get until 2040 for the alleys. I can’t get a minute.'],
    [195,171,'Main Street. Get the little red booth. Leave my witnesses.'],
    [338,291,'East Dubuque. Now it’s two states to get back to Iowa.'],
    [313,182,'Somebody owes that tower a horse.'],
  ];
  readonly projects;
  readonly extras;
  private readonly clock;
  private readonly signs;
  private readonly panels;
  private readonly bridge;

  constructor(town: Town) {
    super(town);
    this.clock = this.site('dbq-clock');
    const theater = this.site('dbq-theater');
    const bridge = this.bridge = town.roadBridges![0];
    const signs = this.signs = fixtures(town, displays);
    const panels = this.panels = fixtures(town, slabs);

    const crossing = project('Julien Bridge','Drop two spans. Hit a yellow pier on the Julien.',
      () => 'Illinois is still right there.');
    crossing.inspect = () => {
      const count = bridge.spans.filter(s => s.phase === 'down').length;
      return {done:count >= 2, detail:count >= 2 ? '2/2 down' : bridge.spans.some(s => s.phase === 'falling') ? 'Falling' : '0/2'};
    };
    const terminal = project('Intermodal','Flatten both Chicago train displays. I’ll take the bus.',
      () => 'Funny. The bus made it all the way to Illinois.');
    terminal.inspect = () => {
      const count = signs.filter(p => p.broken).length;
      return {done:count === 2, detail:count + '/2'};
    };
    const alley = project('Green alley','Lift six test slabs. My alley’s waited long enough.',
      () => 'I’ll be damned. It’s 2040.');
    alley.inspect = () => {
      const count = panels.filter(p => p.tipProgress === 1).length;
      return {done:count === 6, detail:count + '/6'};
    };
    this.projects = [
      crossing,
      project('Five Flags','Drop the Five Flags arena. I’ve got tickets next door.',
        () => untouched(theater) ? 'That’s the short version of the study.' : 'So much for my tickets.',this.site('dbq-arena')),
      terminal, alley,
      project('Town Clock','Flatten the red permit booth. I’ve got four witnesses.',
        () => 'I’d like a second opinion. And a third. And a fourth.',this.site('dbq-permit')),
    ];
    const spare = (label:string, cash:number, ...keys:string[]) => {
      const sites = keys.map(k => this.site('dbq-' + k));
      return this.preserve(label,cash,() => sites.every(untouched));
    };
    this.extras = [
      spare('Spare Paul’s Tavern.',1250,'pauls'),
      spare('Keep the Five Flags Theater intact.',2500,'theater'),
      spare('Keep the Jule bus bay open.',1500,'jule'),
      spare('Spare Eagle Country Market.',1500,'eagle'),
      spare('Save the Town Clock.',2500,'clock'),
      spare('Save both Fourth Street Elevator stations.',1000,'upper','lower'),
    ];
    this.noticeTarget = bridge.piers[0][1];
    if (town.season === 'winter') this.districts.push([56,293,'Odd days, deposits. Even days, undercarriage wash.']);
  }

  override step(elapsed:number, position?: {x:number; y:number}) {
    const radio = super.step(elapsed,position);
    const [crossing, , terminal, alley] = this.projects;
    const next = this.projects.find(job => !job.done);
    this.noticeTarget = next === crossing ? this.bridge.piers[0][1]
      : next === terminal ? this.signs.find(p => !p.broken)
      : next === alley ? this.panels.find(p => !p.broken) : undefined;
    // Freeze the receipt with the preservation checks, even when the booth went first.
    if (!next && !this.victoryLine) {
      const saved = untouched(this.clock);
      const receipt = saved ? '11:59 AM · LATE FEE REVERSED · PERMIT DENIED' : '12:01 PM · APPEAL DISMISSED';
      this.victoryLine = receipt + (saved ? '. Good. Now I’m denied on time.' : '. There went my witnesses.');
      this.town.victoryFocus = {x:185,y:244,z:4,receipt};
    }
    return radio;
  }

  protected alert() {
    if (!untouched(this.clock)) return 'Dispatch · All four witnesses have stopped talking.';
  }
  protected visit() {}
}
