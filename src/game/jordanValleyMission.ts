import { heightAt } from '../world/elevation';
import type { Building } from '../structure/types';
import type { Town } from '../world/town';
import { CityProjects, project, untouched, type DistrictLine } from './cityProjects';

export class JordanValleyMission extends CityProjects {
  readonly notices = [
    'MALHEUR COUNTY · Sign permit denied. Visual intrusion on a scenic corridor.',
    'My sign was three feet wide. Fine. Let’s clean up the view.',
  ];
  readonly victoryLine = 'Dispatch · Traffic remains unaffected. The light is still blinking.';
  protected readonly response: [string, string] = [
    'Dispatch · Reports of widespread damage downtown. Correction. In town.',
    'Dispatch · Units requesting directions. Turn left at the blinking light.',
  ];
  protected readonly districts: DistrictLine[] = [
    [86, 16, 'Check in at the gas station. Check out whenever you find the clerk.'],
    [66, 21, 'They measured the rope. Now they want to measure the loop.'],
    [83, 73, 'That wall’s been here longer than your department.'],
    [66, 81, 'Apparently the word PHARMACY came with the mountain.'],
    [62, 90, 'The office closed on Mountain Time. My appointment was Pacific.'],
    [76, 107, 'Takes six offices to make a light blink.'],
  ];
  readonly projects;
  readonly extras;
  private readonly court;
  private readonly stands;

  constructor(town: Town) {
    super(town);
    // Frame the suspended signal and the rubble together, even if another site falls last.
    town.victoryFocus = { x: 76.315, y: 112.315, z: heightAt(town.terrain, 76, 112) + 5.48 };
    const pizza = this.site('roadside-diner');
    this.court = this.site('jv-fronton');
    this.stands = this.site('jv-stands');
    this.projects = [
      project('Onion Reload', 'Drop the onion depot. I’d like to keep the pizza place.',
        () => untouched(pizza) ? 'One onion. At least we can still get a pizza.' : 'So much for delivery.',
        this.site('jv-onion')),
      project('Scenic Office', 'Flatten Scenic Enforcement below Pharmacy Hill.',
        () => 'Well, there’s the view they were worried about.', this.site('jv-scenic')),
      project('Traffic Center', 'Level Traffic Management at the blinking light.',
        () => 'Dispatch · Traffic remains unaffected.', this.site('jv-traffic')),
    ];
    this.extras = [
      this.precision('Drop Rope Check. Spare the Big Loop stands.', 1250, this.site('jv-rope'), this.stands),
      this.precision('Drop Rec Plans. Spare both fronton walls.', 2000, this.site('jv-rec'), this.court),
    ];
  }

  // Never bank a bonus early. Later damage, including on the final tick, counts.
  private precision(text: string, cash: number, office: Building, landmark: Building) {
    const job = this.demolish(text, cash, office);
    let down = false;
    return {
      text, cash,
      earned: () => {
        down = job.earned();
        return down && this.down === this.projects.length && untouched(landmark);
      },
      detail: () => !untouched(landmark) ? 'Lost' : down ? 'Intact' : job.detail(),
    };
  }

  protected alert() {
    if (!untouched(this.court)) return 'Dispatch · That was the fronton. Rec Plans is next door.';
    if (!untouched(this.stands)) return 'Dispatch · Stands hit. Rope Check is east of the ring.';
  }

  private lostSignal = false;
  protected visit({ x, y }: { x: number; y: number }) {
    if (!this.lostSignal && (x > 138 || y > 128)) {
      this.lostSignal = true;
      this.notices.push('Dispatch · Unit on the byway, you’re breaking up. Can you hea—');
    }
  }
}
