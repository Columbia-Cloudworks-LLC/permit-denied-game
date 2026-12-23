import { CityProjects, project, untouched, type DistrictLine } from './cityProjects';
import type { Town } from '../world/town';

export class ShutdownTower extends CityProjects {
  readonly notices = [
    'CBC Radio · December 1981. Some folks heard the mine was closing before their shift boss did.',
    'June 1982 · Beaverlodge shuts down. Recruitment would like to know if Thursday still works.',
    'Reunion exhibit · Drop the old TV mast and the replica careers booth. Spare the mill and hoist.',
  ];
  readonly salvageLine = 'That covers the return flight for the recruitment team.';
  protected readonly response: [string, string] = [
    'Dispatch · Head office wants a word. They can wait for the six o\u2019clock news.',
    'Dispatch · End of transmission.',
  ];
  protected readonly districts: DistrictLine[] = [
    [187,94,'Laundry bailout, 1962. Eldorado took in the wash. Twenty years later they hung us out to dry.'],
    [192,91,'The TV repeater went off air in 2012. Different shutdown. Same paperwork.'],
    [179,92,'Fay shaft · Last ore up June 25, 1982. Keep the winding wheels for the reunion.'],
    [218,92,'Beaverlodge mill · First ore through in 1953. Last shift in June of \u201982.'],
    [216,115,'New hires were still flying in. Apparently the plane got the memo at baggage claim.'],
    [74,110,'That blue relay is live. Folks here would like to hear the news from each other.'],
  ];
  readonly projects;
  readonly extras;
  private readonly relay;

  constructor(town: Town) {
    super(town);
    const mast = this.site('uc-tower'), booth = this.site('uc-careers');
    const mill = this.site('uc-mill'), hoist = this.site('uc-hoist');
    const stack = town.props.find(p => p.mineFixture === 'brochures')!;
    const relay = this.relay = town.props.find(p => p.mineFixture === 'relay')!;
    this.projects = [
      project('TV tower', 'Flatten the striped mast and its retired repeater shack east of the bridge.',
        () => 'Off air. For technical assistance, please write to 2012.', mast),
      project('Lifetime Careers', 'Silence both horns by levelling the wood-panelled recruitment booth south of the mill.',
        () => 'Lifetime Careers has closed. Your application will remain on file forever.', booth),
    ];
    for (const job of this.projects) job.fullClearance = true;
    this.extras = [
      { text: 'Crush the pink 1981 mortgage flyers beside the booth.', cash: 1982,
        detail: () => stack.broken ? 'Foreclosed' : 'For sale', earned: () => stack.broken },
      this.preserve('Protect the Fay hoist and Beaverlodge mill exhibits.', 2000, () => untouched(mill) && untouched(hoist)),
      this.preserve('Keep the blue emergency relay by the town office intact.', 1250, () => !relay.broken && relay.hp === relay.maxHp),
    ];
  }

  protected alert() {
    if (this.relay.broken || this.relay.hp < this.relay.maxHp)
      return 'Dispatch · That was the live relay! The retired mast is east of the Fredette.';
  }

  protected visit() {}
}
