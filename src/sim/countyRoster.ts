/** The county files incidents against a particular tactic. No profile data
 * leaves the run. The same eight attacks are shared across the atlas. */
export type Tactic = 'sweep' | 'flush' | 'trip' | 'tow';
export type Move = 'signs' | 'brine' | 'camera' | 'hook' | 'ice' | 'grease' | 'rush' | 'cones';
export const tactics: Tactic[] = ['sweep', 'flush', 'trip', 'tow'];
export const tacticName: Record<Tactic, string> = { sweep: 'Plow', flush: 'Water', trip: 'Grid', tow: 'Winch' };
export const ranks = ['Standby', 'Watch', 'Pursuit', 'Lockdown', 'Siege'];
export const moves: Record<Move, { name: string; tip: string; detail: string; color: number }> = {
  signs: {
    name: 'Stop work',
    tip: 'Blade down through the signs',
    detail:
      'Code enforcement drops a row of folding signs. A raised blade takes radiator heat. Break the row with the blade down or send a car through it.',
    color: 0xffaa3a,
  },
  brine: {
    name: 'Salt blast',
    tip: 'Leave the salt or flush it',
    detail:
      'Salt under the tracks builds stress. Burst a nearby main to rinse the lane. Cars lose traction in the spray too.',
    color: 0xffdd7b,
  },
  camera: {
    name: 'Citation',
    tip: 'Clear the lens or find cover',
    detail:
      'A battery camera bills three seconds in Time Challenge. Leave the frame, hide behind a wall or park another vehicle in the beam.',
    color: 0xff5c59,
  },
  hook: {
    name: 'Repo cable',
    tip: 'Pivot hard or reverse blade down',
    detail:
      'A hit snags your tracks. Turn sharply, reverse with the blade down or hook the wrecker. Another car can catch the hook for you.',
    color: 0xff7651,
  },
  ice: {
    name: 'Black ice',
    tip: 'Coast straight or flush the ice',
    detail:
      'The resurfacer paints a ribbon of ice for 18 seconds. Steering slides wide. A burst main clears it. Patrol cars slide too.',
    color: 0x65dcff,
  },
  grease: {
    name: 'Grease spill',
    tip: 'Ease off and cross straight',
    detail:
      'Grease kills sideways grip and drags the engine. Flush the spill with water or let pursuit skid through it first.',
    color: 0xb4d078,
  },
  rush: {
    name: 'Ramming run',
    tip: 'Dodge sideways after lock',
    detail:
      'The driver commits to the striped lane. Sidestep to let the truck hit traffic, then hook it while the driver recovers.',
    color: 0xff5c48,
  },
  cones: {
    name: 'Cone fortress',
    tip: 'Blade down to open a gap',
    detail:
      'Contractors drop staggered cones. They drag the tracks until cleared. Cut a gap with the blade or let another vehicle take the row.',
    color: 0xff8e46,
  },
};
type Signature = { name: string; move: Move };
const districts: [string, string, Move][] = [
  ['ME NH VT MA RI CT', 'Rotary runners', 'rush'],
  ['NY NJ PA DE MD DC', 'Street cart detail', 'grease'],
  ['VA WV NC SC GA FL AL MS TN LA AR KY TX OK', 'Stock car patrol', 'rush'],
  ['OH IN IL MI WI MN IA MO ND SD KS NE', 'County salt fleet', 'brine'],
  ['MT WY ID CO UT NV AZ NM', 'Canyon interceptors', 'rush'],
  ['CA OR WA', 'Commuter blockade', 'signs'],
  ['AK', 'Ice road patrol', 'ice'],
  ['HI', 'Rental return crew', 'cones'],
  ['NS NB PE NL', 'Harbour hook crew', 'hook'],
  ['QC', 'Brigade orange', 'cones'],
  ['ON', '401 lane closure', 'signs'],
  ['MB SK AB', 'Tactical Zamboni', 'ice'],
  ['BC', 'Timber recovery', 'hook'],
  ['YT NT NU', 'Winter road patrol', 'ice'],
];
export function districtSignature(region: string): Signature {
  const area = districts.find(([codes]) => codes.split(' ').includes(region.split('-')[1]));
  return { name: area?.[1] ?? 'Road commission', move: area?.[2] ?? 'cones' };
}

export function department(tier: number, canada: boolean) {
  return (
    canada
      ? [
          'Bylaw patrol',
          'Rural detachment',
          'Weight inspectors',
          'Provincial patrol',
          'Tactical response',
          'Metro ERT',
          'Defence convoy',
        ]
      : [
          'Code enforcement',
          'County sheriff',
          'DOT inspectors',
          'State patrol',
          'Surplus armor',
          'Metro tactical',
          'National Guard',
        ]
  )[tier - 1];
}

const base: Record<Tactic, Move> = { sweep: 'signs', flush: 'brine', trip: 'camera', tow: 'hook' };

/** Recent actions matter more than old reports. Repeating one tactic
 * reinforces it, alternating tactics can bait a different response. */
export class CaseFile {
  readonly uses: Record<Tactic, number> = { sweep: 0, flush: 0, trip: 0, tow: 0 };
  readonly scores: Record<Tactic, number> = { sweep: 0, flush: 0, trip: 0, tow: 0 };
  pressure = 0;
  peak = 0;
  incidents = 0;
  last?: Tactic;
  quiet = 0;
  readonly signature: Signature;
  readonly agency: string;
  constructor(
    readonly tier: number,
    region: string
  ) {
    this.signature = districtSignature(region);
    this.agency = department(tier, region.startsWith('CA-'));
  }
  get rank() {
    return this.pressure >= 8 ? 4 : this.pressure >= 5 ? 3 : this.pressure >= 2.5 ? 2 : this.pressure > 0 ? 1 : 0;
  }
  get focus() {
    let current = this.last;
    if (!current) return;
    for (const name of tactics) if (this.scores[name] > this.scores[current]) current = name;
    return this.scores[current] > 0 ? current : undefined;
  }
  observe(t: Tactic) {
    const repeat = this.scores[t] > 0.8;
    for (const name of tactics) this.scores[name] *= 0.52;
    this.scores[t] += 2;
    this.last = t;
    this.uses[t]++;
    this.incidents++;
    this.raise((repeat ? 2.8 : 1.65) + this.tier * 0.12);
  }
  raise(amount: number) {
    this.quiet = 0;
    this.pressure = Math.min(10, this.pressure + amount);
    this.peak = Math.max(this.peak, this.rank);
  }
  age(dt: number) {
    this.quiet += dt;
    if (this.quiet > 12) {
      this.pressure = Math.max(0, this.pressure - dt * 0.27);
      for (const t of tactics) this.scores[t] = Math.max(0, this.scores[t] - dt * 0.12);
    }
  }
  choose(volley: number): Move {
    const focus = this.focus;
    if (!focus) return this.signature.move;
    if (volley % 3 === 1) return this.signature.move;
    if (volley % 3 === 2 && (this.rank >= 3 || this.tier >= 5)) return this.tier >= 5 ? 'rush' : 'cones';
    if (focus === 'flush' && this.signature.move === 'ice') return 'ice';
    return base[focus];
  }
}
