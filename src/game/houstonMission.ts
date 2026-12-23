import { CityProjects, project, untouched, type DistrictLine } from './cityProjects';
import type { Town } from '../world/town';

export class HoustonMission extends CityProjects {
  readonly notices = [
    'PENDING FURTHER STUDY · They’ve been reviewing my driveway for six months.',
    'Generators straight ahead. Spare the orange roof behind you.',
  ];
  readonly salvageLine = 'That covers the tolls. One way.';
  protected readonly response: [string, string] = [
    'Dispatch · He’s on the feeder. No, the other feeder.',
    'Dispatch · Close the Loop. Start with the lanes that are already closed.',
  ];
  protected readonly districts: DistrictLine[] = [
    [132, 52, 'Houston Avenue. Every trucker in town has left a little something here.'],
    [84, 85, 'That siding took years of dedicated drinking. Go easy.'],
    [109, 99, 'Waugh Drive. Hold the horn till the bats get up.'],
    [26, 174, 'Six lanes to cross. You’ve got till the end of this sentence.'],
    [190, 93, 'Allen’s Landing. Two bayous, one port and a button that used to make bubbles.'],
    [268, 151, 'Turning Basin. Freight gets a train. I get the Gulf Freeway.'],
    [96, 235, 'The rodeo’s next door. I need that stadium in one piece.'],
  ];
  readonly projects;
  readonly extras;
  private readonly diner;

  constructor(town: Town) {
    super(town);
    this.diner = this.site('htx-burger');
    const stadium = this.site('htx-stadium'), house = this.site('htx-cans'), magic = this.site('htx-magic');
    const bridge = town.buildings.filter(b => b.archetypeId === 'htx-bridge');
    if (bridge.length !== 2) throw Error('Houston Avenue needs both abutments');
    this.projects = [
      project('Generator yard', 'Clear the Katy feeder generator yard.',
        () => untouched(this.diner) ? 'Orange sign’s still lit. Grid looks fine from here.' : 'There goes my outage tracker.',
        this.site('htx-yard')),
      project('801 St. Joseph', 'Drop the hotel at 801 St. Joseph.',
        () => 'First checkout in twenty years.', this.site('htx-hotel')),
      project('Astrodome', 'Bring down the Astrodome.',
        () => untouched(stadium) ? 'Study complete. Feasible.' : 'I said the OLD stadium.', this.site('htx-astrodome')),
    ];
    this.extras = [
      this.preserve('Keep Wattaburger open.', 1250, () => untouched(this.diner)),
      this.preserve('Spare NRG Stadium.', 2500, () => untouched(stadium)),
      this.preserve('Save the Beer Can House.', 800, () => untouched(house)),
      this.preserve('Spare Magic Island.', 800, () => untouched(magic)),
      this.demolish('Drop the 59/610 flyover.', 1700, this.site('htx-flyover')),
      ...bridge.map(b => this.demolish('Houston Ave · Drop the ' + (b.y < 52 ? 'north' : 'south') + ' pier.', 750, b)),
    ];
  }

  protected alert() {
    if (!untouched(this.diner)) return 'Dispatch · We just lost the orange sign. Anybody have a flashlight?';
  }

  protected visit() {}
}
