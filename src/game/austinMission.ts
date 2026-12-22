import { CityProjects, project, untouched, type DistrictLine } from './cityProjects';
import { bridgeCrossable } from '../sim/roadBridge';
import type { Town } from '../world/town';

export class AustinMission extends CityProjects {
  readonly salvageLine = 'There’s your damn proof of assets.';
  protected readonly response: [string, string] = [
    'Dispatch · Applicant located. Demonstrating prior experience.',
    'Dispatch · Still not an approved vendor. Block the road.',
  ];
  readonly notices = [
    'APPROVED VENDORS ONLY · Insufficient assets. Submit three comparable projects.',
    '“How the hell do I get three city jobs if you won’t let me bid on ONE?”',
  ];
  readonly projects;
  readonly extras;
  private readonly chilis;
  private readonly gantries;
  protected readonly districts: DistrictLine[] = [
    [46, 45, 'That taco trailer got cited for parking. Been there longer than the parking department.'],
    [98, 60, 'West Campus. Four bedrooms, five roommates, one damn parking spot.'],
    [176, 110, 'I put a finish date on my bid. Apparently that’s where I screwed up.'],
    [202, 146, 'That mural used to be on a shop. Now the shop’s a mural.'],
    [124, 164, 'Noise complaint on Sixth. Did the guy buy the condo with the windows open?'],
    [124, 211, 'Town Lake. I said what I said.'],
    [124, 254, 'South Congress. Six hundred bucks for boots that’ve never seen dirt.'],
    [46, 232, 'My bid for the sidewalk expired while I was waiting to turn left on Lamar.'],
    [15, 148, 'Got a late fee on a trailer I sold six years ago. Send THAT to collections.'],
  ];

  constructor(town: Town) {
    super(town);
    const get = (id: string) => this.site('atx-' + id);
    const hall = get('spoke'), chili = this.chilis = get('chilis'), sail = get('sail');
    this.gantries = town.props.filter(p => p.austinFixture === 'gantry');
    const towers = town.buildings.filter(b => b.archetypeId === 'moonlight-tower');
    const bridge = town.roadBridges?.[0];
    this.projects = [
      project('Jenga Tower', 'I can’t finish a job? LOOK AT THAT DAMN ROOF. Drop the Independent.',
        () => 'There. I finished the damn thing.', get('independent')),
      project('Consultants', '$1.1 MILLION for the letter A?? You wouldn’t even OPEN my bid! Flatten the consultants on 2nd.',
        () => 'Keep the change. Buy a B.', get('consultants')),
      project('The 704', 'My SHED was “out of character” but you let ’em bury the Spoke? Drop BOTH wings of the 704.',
        () => untouched(hall) ? 'Hell, I can see the Spoke from Lamar again.' :
          'Now leasing · The Residences at Broken Spoke.', get('704-north'), get('704-south')),
    ];
    const wings = this.projects[2];
    wings.describe = () => {
      const north = !wings.parts[0].done;
      const { progress } = wings.parts[north ? 0 : 1];
      return (north ? 'North ' : 'South ') + (progress === 1 ? 'Settling' : Math.floor(progress * 100) + '%');
    };
    const clear = (text: string, kind: 'gantry' | 'logo') => {
      const props = town.props.filter(p => p.austinFixture === kind);
      return { text, cash: 900, detail: () => props.filter(p => p.broken).length + '/' + props.length,
        earned: () => props.length > 0 && props.every(p => p.broken) };
    };
    this.extras = [
      this.preserve('Leave the Broken Spoke untouched. We’ve lost enough dance halls.', 2000, () => untouched(hall)),
      this.preserve('Hands off Chili’s at 45th & Lamar. They took my damn application.', 1250, () => untouched(chili)),
      this.preserve('Spare all four moon towers. Try getting THOSE permitted today.', 800, () => towers.length === 4 && towers.every(b => b.monument?.phase === 'standing')),
      this.preserve('Keep Congress Bridge up. The bats work nights and pay their own way.', 800, () => !!bridge && bridgeCrossable(bridge)),
      clear('$24 to sit in traffic?? Wipe out all three MoPac gantries west of Lamar.', 'gantry'),
      clear('They billed us for THREE of ’em? Smash every A outside the consultants.', 'logo'),
      this.demolish('No loan for my two-bay shop. A whole damn tower for an empty office? Drop Sail Tower on W 2nd.', 1500, sail),
    ];
  }

  protected alert() {
    if (!untouched(this.chilis)) return 'All units to 45th and Lamar. He’s going after the Chili’s.';
  }

  protected visit(position: { x: number; y: number }) {
    const billed = this.gantries.some(p => p.broken);
    for (const gate of this.gantries) {
      const near = Math.hypot(position.x - gate.x, position.y - gate.y) < 24;
      gate.expressPrice = billed ? 3 : this.down ? 2 : near ? 1 : 0;
    }
  }
}
