import { CityProjects, project, untouched, type DistrictLine } from './cityProjects';
import { LOCKS, lockLevel } from '../sim/ottawaLocks';
import type { Town } from '../world/town';

export class OttawaMission extends CityProjects {
  readonly notices = [
    'Gatineau says my canal pass has to be issued in Ottawa.',
    'Ottawa sent me to Gatineau.',
    'Lower the blade and follow the yellow winches along the west bank.',
  ];
  readonly salvageLine = 'That covers parking in the Market.';
  readonly victoryLine = 'I finally got through. They can mail me the pass.';
  protected readonly response: [string, string] = [
    'Dispatch · Which side of the river is the bulldozer on?',
    'Dispatch · Both offices have referred the matter to the other office.',
  ];
  protected readonly districts: DistrictLine[] = [
    [487, 707, 'The Centennial Flame stayed lit. I checked.'],
    [588, 629, 'The Bytown Museum used to store the tools for this job.'],
    [550, 320, 'The sign says to walk your bike. I’m fine.'],
    [793, 646, 'I only came here for a BeaverTail.'],
    [700, 477, 'That spider’s got a better parking spot than I do.'],
    [343, 175, 'The museum wants a copy of the original application.'],
    [600, 734, 'They said I could take the canal if I got here before it froze.'],
  ];
  readonly projects;
  readonly extras;
  private readonly tower;

  constructor(town: Town) {
    super(town);
    const locks = town.ottawaLocks!;
    const find = (name: string) => town.buildings.find((b) => b.name === name)!;
    this.tower = find('Peace Tower');
    const museum = find('Bytown Museum'),
      hall = find('ByWard Market Heritage Hall');
    const upstream = locks.chambers.slice().reverse();
    const flight = project(
      'Ottawa Locks',
      'Lower the blade and hit all 8 yellow winches.',
      () => 'The Ottawa River just got my application.',
    );
    flight.inspect = () => {
      const next = upstream.find((c) => !c.tripped);
      this.noticeTarget = next
        ? { x: LOCKS.winch - 0.5, y: next.y - 0.5, w: 1, d: 1, elev: lockLevel(next.i - 1), broken: false }
        : undefined;
      return {
        done: locks.cleared === 8,
        detail: locks.tripped === 8 ? locks.cleared + '/8 open' : locks.tripped + '/8 winches',
      };
    };
    this.projects = [
      project(
        'Parliament Hill',
        'Clear the Wellington Street barricade.',
        () => 'The public entrance is open again.',
        this.site('ott-wellington'),
      ),
      flight,
      project(
        'ByWard Market',
        'Clear the barricade on York Street.',
        () => 'Deliveries can get through to the Market.',
        this.site('ott-york'),
      ),
      project(
        'Gatineau',
        'Clear the barricade on rue Laurier.',
        () => 'They’re on lunch until two.',
        this.site('ott-laurier'),
      ),
    ];
    this.extras = [
      this.preserve('Keep the Peace Tower standing without a scratch.', 3000, () => untouched(this.tower)),
      this.preserve('Leave the Bytown Museum intact.', 2500, () => untouched(museum)),
      this.preserve('Spare Heritage Hall.', 1500, () => untouched(hall)),
    ];
  }
  protected alert() {
    if (!untouched(this.tower)) return 'Dispatch · Has anyone got the time?';
  }
  protected visit() {}
}
