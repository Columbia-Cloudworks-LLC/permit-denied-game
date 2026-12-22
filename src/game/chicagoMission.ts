import { demolitionStatus } from './campaignRun';
import type { Building } from '../structure/types';
import type { Town } from '../world/town';

const sites = [
  ['hancock-taper-tower', 'HANCOCK', 'We still have the address. Come back for the address.'],
  ['river-mart', 'MART', 'We projected your appeal on the Mart. People clapped.'],
  ['willis-bundle-tower', 'SEARS', '“Dispatch, we lost Sears.” “Got you on tape.”'],
] as const;

// Apply the brackets to cumulative gross so splitting a collapse across ticks
// never changes the payout. Clock and optional goal bonuses stay separate.
export function chicagoSalvage(gross: number): number {
  if (gross <= 15_000) return gross;
  if (gross <= 165_000) return 15_000 + Math.floor((gross - 15_000) / 10);
  return Math.min(45_000, 30_000 + Math.floor((gross - 165_000) / 100));
}

export class ChicagoMission {
  readonly targets;
  readonly notices: string[] = [];
  private until = 0;
  down = 0;

  constructor(buildings: Building[]) {
    this.targets = sites.map(([id, label, line]) => {
      const building = buildings.find(b => b.archetypeId === id);
      if (!building) throw new Error('Missing Chicago landmark ' + id);
      return { building, label, line, progress: 0, ready: false };
    });
  }

  get standby() { return this.down === 2 ? 'OFFICIAL DOZER OF LOWER WACKER TOWING' : ''; }
  get ready() { return this.down === sites.length; }
  get progress() { return this.targets.reduce((n, t) => n + t.progress, 0) / sites.length; }

  step(elapsed: number, authority: Town['authority']) {
    if (this.notices.length && elapsed >= this.until) {
      this.notices.shift();
      this.until = elapsed + 4;
    }
    for (const target of this.targets) {
      if (target.ready) continue;
      const status = demolitionStatus([target.building]);
      target.progress = status.progress;
      if (!status.ready) continue;
      target.ready = true;
      this.down++;
      if (!this.notices.length) this.until = elapsed + 4;
      this.notices.push(target.label + ' DOWN · ' + target.line);
      if (this.down === 1) this.notices.push('A squad car is coming to correct your spelling. Look for the lights.');
      if (this.down === 2) this.notices.push('We sold naming rights to your dozer. Pull over for the decals.');
      // Normal dispatch respects the active vehicle limit and HQ shutdown.
      if (authority && authority.level !== 'offline' && !this.ready) {
        authority.waveT = 0;
        if (this.down === 2) {
          authority.roadblocksLeft++;
          authority.roadblockT = 0;
        }
      }
    }
  }
}
