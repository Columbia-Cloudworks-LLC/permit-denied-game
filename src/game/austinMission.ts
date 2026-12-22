import { demolitionStatus } from './campaignRun';
import { bridgeCrossable } from '../sim/roadBridge';
import type { Town } from '../world/town';
import type { Building } from '../structure/types';

const untouched = (b: Building) => !b.retired && b.cells.every(c => c.hp >= c.maxHp && c.state !== 'gone');

export class AustinMission {
  readonly notices = [
    'APPROVED VENDORS ONLY · Insufficient assets. Submit three comparable projects.',
    '“How the hell do I get three city jobs if you won’t let me bid on ONE?”',
  ];
  readonly projects;
  readonly extras;
  private readonly chilis;
  private reported = false;
  private readonly heard = new Set<string>();
  private readonly gantries;
  private readonly districts: [number, number, string][] = [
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
  private until = 5;
  down = 0;

  constructor(private town: Town) {
    const get = (id: string) => {
      const b = town.buildings.find(b => b.archetypeId === 'atx-' + id);
      if (!b) throw Error('Missing Austin site ' + id);
      return b;
    };
    const hall = get('spoke'), chili = this.chilis = get('chilis'), sail = get('sail');
    this.gantries = town.props.filter(p => p.austinFixture === 'gantry');
    const towers = town.buildings.filter(b => b.archetypeId === 'moonlight-tower');
    const bridge = town.roadBridges?.[0];
    const project = (label: string, text: string, line: () => string, ...ids: string[]) => ({
      label, text, line, done: false, detail: '0%',
      parts: ids.map(id => ({ building: get(id), done: false, progress: 0 })),
    });
    this.projects = [
      project('Jenga Tower', 'I can’t finish a job? LOOK AT THAT DAMN ROOF. Drop the Independent.',
        () => 'There. I finished the damn thing.', 'independent'),
      project('Consultants', '$1.1 MILLION for the letter A?? You wouldn’t even OPEN my bid! Flatten the consultants on 2nd.',
        () => 'Keep the change. Buy a B.', 'consultants'),
      project('The 704', 'My SHED was “out of character” but you let ’em bury the Spoke? Drop BOTH wings of the 704.',
        () => untouched(hall) ? 'Hell, I can see the Spoke from Lamar again.' :
          'Now leasing · The Residences at Broken Spoke.', '704-north', '704-south'),
    ];
    // Resolve preservation once, against the same snapshot as the last demolition.
    const preserve = (text: string, cash: number, safe: () => boolean) => ({
      text, cash, detail: () => safe() ? 'Intact' : 'Lost', earned: () => this.down === 3 && safe(),
    });
    const clear = (text: string, kind: 'gantry' | 'logo') => {
      const props = town.props.filter(p => p.austinFixture === kind);
      return { text, cash: 900, detail: () => props.filter(p => p.broken).length + '/' + props.length,
        earned: () => props.length > 0 && props.every(p => p.broken) };
    };
    this.extras = [
      preserve('Leave the Broken Spoke untouched. We’ve lost enough dance halls.', 2000, () => untouched(hall)),
      preserve('Hands off Chili’s at 45th & Lamar. They took my damn application.', 1250, () => untouched(chili)),
      preserve('Spare all four moon towers. Try getting THOSE permitted today.', 800, () => towers.length === 4 && towers.every(b => b.monument?.phase === 'standing')),
      preserve('Keep Congress Bridge up. The bats work nights and pay their own way.', 800, () => !!bridge && bridgeCrossable(bridge)),
      clear('$24 to sit in traffic?? Wipe out all three MoPac gantries west of Lamar.', 'gantry'),
      clear('They billed us for THREE of ’em? Smash every A outside the consultants.', 'logo'),
      { text: 'No loan for my two-bay shop. A whole damn tower for an empty office? Drop Sail Tower on W 2nd.', cash: 1500,
        detail: () => Math.floor(demolitionStatus([sail]).progress * 100) + '%',
        earned: () => !!sail.retired || demolitionStatus([sail]).ready },
    ];
  }

  step(elapsed: number, position?: {x:number; y:number}) {
    if (elapsed >= this.until && this.notices.length) {
      this.notices.shift();
      this.until = elapsed + 4;
    }
    const before = this.notices.length;
    const dispatch = (block: boolean) => {
      const a = this.town.authority;
      if (!a || a.level === 'offline') return;
      a.waveT = 0;
      if (block) { a.roadblocksLeft++; a.roadblockT = 0; }
    };
    if (!this.reported && !untouched(this.chilis)) {
      this.reported = true;
      this.notices.unshift('All units to 45th and Lamar. He’s going after the Chili’s.');
      this.until = elapsed + 4;
      dispatch(true);
    }
    for (const job of this.projects) {
      if (job.done) continue;
      for (const part of job.parts) {
        if (part.done) continue;
        const b = part.building;
        const state = b.retired ? { ready: true, progress: 1 } : demolitionStatus([b]);
        part.progress = state.progress;
        part.done = state.ready;
      }
      const next = job.parts.find(p => !p.done);
      const prefix = job.parts.length === 2 && next ? (next === job.parts[0] ? 'North ' : 'South ') : '';
      job.detail = prefix + (!next ? 'Down' : next.progress === 1 ? 'Settling' : Math.floor(next.progress * 100) + '%');
      if (next) continue;
      job.done = true;
      this.down++;
      this.notices.push(job.line());
      if (this.down < 3) {
        this.notices.push(this.down === 1 ? 'Dispatch · Applicant located. Demonstrating prior experience.' :
          'Dispatch · Still not an approved vendor. Block the road.');
        dispatch(this.down === 2);
      }
    }
    if (position) {
      const billed = this.gantries.some(p => p.broken);
      for (const gate of this.gantries) {
        const near = Math.hypot(position.x - gate.x, position.y - gate.y) < 24;
        gate.expressPrice = billed ? 3 : this.down ? 2 : near ? 1 : 0;
      }
      if (!this.notices.length && elapsed >= this.until && this.down < 3) {
        for (const [x,y,line] of this.districts) {
          if (this.heard.has(line) || Math.hypot(position.x-x, position.y-y) > 14) continue;
          this.heard.add(line);
          this.notices.push(line);
          break;
        }
      }
    }
    if (!before && this.notices.length) this.until = elapsed + 4;
    return this.notices.length > before;
  }
}
