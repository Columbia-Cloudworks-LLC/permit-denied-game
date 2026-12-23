import { CityProjects, project, untouched, type DistrictLine } from './cityProjects';
import { barriers } from '../world/cityPlans/branson';
import type { Town } from '../world/town';

export class BransonMission extends CityProjects {
  readonly notices = [
    'DENIED · Wider driveway conflicts with future improvements to 76.',
    'They’ve had since 2010. I’ll take it from here.',
    'Twelve barricades ahead. Three orange trailers on the left.',
  ];
  readonly salvageLine = 'That ought to cover the curb cut.';
  readonly victoryLine = 'I can finally back out of my driveway.';
  protected readonly response: [string,string] = [
    'Dispatch · All units to the theater.',
    'Dispatch · The OTHER theater.',
  ];
  protected readonly districts: DistrictLine[] = [
    [57,76,'I came in for two tickets. I came out with a mortgage.'],
    [98,76,'Take the red auditorium. The white wing has a pool table.'],
    [133,77,'Apparently my shed was out of character.'],
    [85,114,'Yellow Route. Don’t tell anybody.'],
    [215,86,'They told me MY lot was in a floodplain.'],
  ];
  readonly projects;
  readonly extras;
  private readonly wing;

  constructor(town: Town) {
    super(town);
    const all = (key: string) => town.buildings.filter(b => b.archetypeId === 'bmo-' + key);
    const row = barriers.map(pin => town.props.find(p => p.assetId === pin.assetId &&
      Math.hypot(p.x+p.w/2-pin.x,p.y+p.d/2-pin.y) < .01)!);
    if (row.some(p => !p)) throw Error('Missing 76 barricade');
    const wing = this.wing = this.site('bmo-porcelain'), pump = this.site('bmo-pump');
    const [opry, family] = all('show').sort((a,b) => a.x-b.x);
    const box = this.site('bmo-box');
    const road = project('Spirit of 76','Clear 12 barricades and 3 trailers.',() => 'Phase one complete. Took me a morning.',...all('trailer'));
    road.checklist = () => {
      this.noticeTarget = row.find(p => !p.broken);
      return { done: !this.noticeTarget, detail: row.filter(p => p.broken).length + '/12 barriers' };
    };
    this.projects = [
      road,
      project('Just 90 Minutes','Drop 6 FREE booths and the travel club.',() => 'I’ve got my afternoon back.',...all('booth'),this.site('bmo-club')),
      project('Porcelain Preservation','Drop the red Palace. Spare the white wing.',
        () => untouched(wing) ? 'Best bathroom in town. Now with a view.' : 'There goes the mahogany pool table.',this.site('bmo-palace')),
      project('The Show Must Go On','Drop the ship, upside-down house and guitar.',
        () => 'The county can have its skyline back.',this.site('bmo-liner'),this.site('bmo-inverted'),this.site('bmo-guitar')),
      project('Waterfront Renewal','Drop the annex and both Landing shops.',
        () => untouched(pump) ? 'Free show at the fountain.' : 'Show canceled.',this.site('bmo-annex'),...all('shop')),
    ];
    for (const job of this.projects) if (job.parts.length > 1)
      job.describe = () => job.parts.filter(p => p.done).length + '/' + job.parts.length + ' down';
    this.extras = [
      this.preserve('Keep the Palace restrooms spotless.',5000,() => untouched(wing)),
      this.preserve('Save the Opry marquee.',1000,() => untouched(opry)),
      this.preserve('Spare the box office.',1000,() => untouched(box)),
      this.preserve('Spare Family Jubilee.',1250,() => untouched(family)),
      this.preserve('Save the fountain controls.',1500,() => untouched(pump)),
    ];
  }
  protected alert() {
    if (!untouched(this.wing)) return 'Dispatch · Damage to the restrooms. Cancel the five grand.';
  }
  protected visit() {}
}
