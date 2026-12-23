import { seattleJobs } from './cityContracts';
import { damageObservers, type DamageObserver } from '../sim/demolition';
import { SpatialHash } from '../sim/spatial';
import type { Building } from '../structure/types';
import type { Town } from '../world/town';

export const JOB_NAMES = {
  ...seattleJobs,
  shutdown: 'The Shutdown Tower', water: 'Boil Notice Expired', deposit: '$200 Basement Deposit', standard: 'My list', wrecking: 'Wrecking Run', chain: 'Chain Reaction',
  sweep: 'Clean Sweep', overtime: 'Overtime', big: 'The Big One',
  finale: 'Illinois state offices',
};
export type JobKind = keyof typeof JOB_NAMES;

const TIERS = [
  [0, 1, ''], [2, 2, 'Property Damage'], [4, 3, 'Code Violation'], [7, 5, 'Unscheduled Renovation'],
  [11, 8, 'Urban Renewal'], [16, 12, 'Zoning Nightmare'], [23, 20, 'Countywide Incident'],
  [32, 30, 'Municipal Nightmare'], [45, 50, 'Federal Inquiry'], [65, 100, 'PERMIT DENIED'],
] as const;

// A damage sequence has five thresholds plus one settled demolition per property.
// One collapsing high-rise and its thousand cells can never take over the scoreboard.
const DAMAGE = [.08, .24, .4, .56, .72];
const CLEAR = .77;
const CHICAGO = 'gn-4887398';
const SPRINGFIELD = 'gn-4250542';
const FEATURED: Partial<Record<string, JobKind>> = {
  'gn-4235980': 'big', 'gn-4243951': 'big', 'gn-4915703': 'sweep', 'gn-4233813': 'sweep',
  [CHICAGO]: 'chain', [SPRINGFIELD]: 'finale',
};

// Chicago runs its three landmarks and tracks collateral damage concurrently.
export function mapJob(id?: string): JobKind {
  return id && id !== CHICAGO ? FEATURED[id] ?? 'standard' : 'standard';
}

export function mapClock(job: JobKind, seconds: number) {
  if (job === 'mercer') return 220;
  if (job === 'shutdown') return 240;
  if (job === 'water') return 300;
  if (job === 'deposit') return 360;
  if (job === 'overtime') return 65;
  if (job === 'finale') return 115;
  // The fair and mall also require the district landmark after the four stops.
  if (job === 'sweep') return 220;
  if (job === 'big') return 110;
  return seconds;
}

function distance(b: Building, x: number, y: number) {
  return Math.hypot(b.x + b.w * b.cellSize / 2 - x, b.y + b.d * b.cellSize / 2 - y);
}

function gap(a: Building, b: Building) {
  return Math.hypot(
    Math.max(0, a.x - b.x - b.w * b.cellSize, b.x - a.x - a.w * a.cellSize),
    Math.max(0, a.y - b.y - b.d * b.cellSize, b.y - a.y - a.d * a.cellSize),
  );
}

/** Validate real receiving frontages at dispatch. Tall sites can throw debris across
 * a wider service lane. Store at most three alternatives per tower, nearest first. */
function linkTowers(properties: Building[]) {
  const links = new Map<Building, Building[]>();
  const hash = new SpatialHash<Building>(12);
  for (const b of properties) hash.insert(b.x, b.y, b.w * b.cellSize, b.d * b.cellSize, b);
  const near: Building[] = [];
  for (const b of properties) {
    if (!b.coreCollapse || b.floors < 3) continue;
    const reach = Math.min(6, .9 * b.floors);
    hash.query(b.x - reach, b.y - reach, b.w * b.cellSize + 2 * reach, b.d * b.cellSize + 2 * reach, near);
    const sites = near.filter(n => n !== b && gap(b, n) <= reach)
      .sort((a, c) => gap(b, a) - gap(b, c)).slice(0, 3);
    if (sites.length) links.set(b, sites);
  }
  return links;
}

function settling(b: Building) {
  return b.coreCollapse?.phase === 'warning' || b.coreCollapse?.phase === 'falling' ||
    b.cells.some(c => c.state === 'falling') ||
    b.roofs.some(r => r.state === 'falling' || r.state === 'sagging') ||
    b.floorTiles.some(t => t.state === 'falling') || b.silos?.some(s => s.phase === 'falling');
}

interface Claim {
  share: number;
  thresholds: number;
  down: boolean;
}

export class ArcadeRun implements DamageObserver {
  /** The same one-shot, settled demolition used by the score and the results card. */
  onDown?: (building: Building) => void;
  readonly changed = new Set<Building>();
  readonly available: JobKind[] = ['standard'];
  readonly recommended: JobKind;
  private readonly links: Map<Building, Building[]>;
  private readonly claims = new Map<Building, Claim>();
  private readonly recipients = new Set<Building>();
  private readonly plots: Partial<Record<JobKind, Building[]>> = {};
  readonly properties: readonly Building[];

  /** Count the same settled claims as scoring, excluding HQ and non-playable scenery. */
  get remaining() {
    return this.properties.filter(b => !b.retired && !b.fullyDown && !this.claims.get(b)?.down).length;
  }

  private readonly wreckGoal: number;
  private readonly overtimeGoal: number;
  private readonly chicago: boolean;
  private readonly window: number;
  private timer = 0;
  private span = 0;
  private rank = 0;
  private extra = 0;
  private discovered = false;
  private readonly cow?: Town['exhibit'];
  private readonly grain?: Town['exhibit'];
  private cowRest = 0;
  deposits = 0;
  private readonly notices?: Town['props'];
  private ticks = 0;
  job: JobKind = 'standard';
  targets: Building[] = [];
  score = 0;
  streak = 0;
  bestStreak = 0;
  bestMultiplier = 1;
  structures = 0;
  lastEvent = '';

  constructor(town: Town, requested: JobKind = 'standard', readonly destinationId?: string, seconds = 7) {
    this.window = Number.isFinite(seconds) ? Math.max(1, Math.min(30, seconds)) : 7;
    this.chicago = destinationId === CHICAGO;
    damageObservers.set(town, this);
    const properties = town.buildings.filter(b => !b.commandHq && !b.retired && !b.fullyDown && b.cells.length >= 8 &&
      b.cells.some(c => c.floor === 0 && c.state === 'intact'))
      .sort((a, b) => distance(a, town.spawnX, town.spawnY) - distance(b, town.spawnX, town.spawnY));
    this.properties = properties;
    this.wreckGoal = properties.length > 30 ? 15 : properties.length > 15 ? 12 : 9;
    this.overtimeGoal = properties.length > 25 ? 6 : 4;
    this.links = linkTowers(properties);
    const exhibit = town.exhibit;
    if (exhibit?.kind === 'grain') this.grain = exhibit;
    if (exhibit?.kind === 'cow') this.cow = exhibit;
    // Keep the school and grocer out of automatic sweep and big-job selections.
    const candidates = destinationId === 'gn-6172763' ? properties.filter(b => !b.cityLandmark) : properties;
    const listed = exhibit?.targets.filter(b => !b.retired && b.cells.length) ?? [];
    const local = FEATURED[destinationId ?? ''];
    const offer = (job: JobKind, sites: Building[]) => {
      this.available.push(job);
      this.plots[job] = sites;
    };
    if (properties.length >= 4) offer('wrecking', properties);
    if (this.links.size >= 2) offer('chain', [...this.links.keys()]);
    if (candidates.length >= 3) {
      const anchor = candidates[0];
      const block = [...candidates].sort((a, b) => gap(anchor, a) - gap(anchor, b)).slice(0, 3);
      offer('sweep', local === 'sweep' && listed.length >= 2 ? listed.slice(0, 4) : block);
    }
    if (properties.length >= this.overtimeGoal + 1) offer('overtime', properties);
    const largest = candidates.reduce<Building | undefined>((a, b) => !a || b.cells.length > a.cells.length ? b : a, undefined);
    if (local === 'big' && listed.length) offer('big', [listed[0]]);
    else if (largest && largest.cells.length >= 40) offer('big', [largest]);
    // Recorded runs can reference the original estate before the office refit.
    if (destinationId === SPRINGFIELD) {
      const offices = exhibit?.kind === 'office' ? listed : properties.filter(b => /^estate-[0-3]$/.test(b.lotId ?? ''));
      if (offices.length === 4) offer('finale', offices);
    }
    if (destinationId === 'gn-5809844') {
      for (const key of Object.keys(seattleJobs) as (keyof typeof seattleJobs)[]) offer(key, []);
    }
    if (destinationId === 'gn-6172763') {
      const tower = properties.find(b => b.archetypeId === 'uc-tower');
      const booth = properties.find(b => b.archetypeId === 'uc-careers');
      if (tower && booth && properties.some(b => b.archetypeId === 'uc-mill')
        && town.props.some(p => p.mineFixture === 'brochures') && town.props.some(p => p.mineFixture === 'relay'))
        offer('shutdown', [tower, booth]);
      const annex = properties.find(b => b.archetypeId === 'uc-annex');
      this.notices = town.props.filter(p => p.waterFixture === 'notice');
      if (annex && this.notices.length === 15 && town.props.some(p => p.waterFixture === 'chlorine')
        && town.props.some(p => p.waterFixture === 'reserve')) offer('water', [annex]);
      const houses = properties.filter(b => b.archetypeId === 'uc-split');
      if (houses.length === 6) offer('deposit', houses);
    }
    this.recommended = local && this.available.includes(local) ? local :
      this.available[1 + ((town.seed >>> 0) % Math.max(1, this.available.length - 1))] ?? 'standard';
    this.select(requested);
  }

  select(job: JobKind) {
    if (this.ticks) return;
    this.job = this.available.includes(job) ? job : 'standard';
    this.targets = this.plots[this.job] ?? [];
  }

  /** Distinct properties that need an approach, independent of score and timing. */
  get approachCount() {
    switch (this.job) {
      case 'chain': return 1;
      case 'wrecking': return 2;
      case 'overtime': return this.overtimeGoal;
      default: return this.targets.length;
    }
  }

  get multiplier() { return TIERS[this.rank][1]; }
  get tier() { return TIERS[this.rank][2]; }
  get fill() { return this.span ? this.timer / this.span : 0; }
  get chains() { return this.recipients.size; }
  get title() {
    if (this.destinationId === 'gn-5809844' && this.job === 'standard') return 'Return to Sender';
    if (this.destinationId === 'gn-6172763' && this.job === 'standard') return 'The Three-Year Warranty';
    if (this.destinationId === 'gn-4699066' && this.job === 'standard') return 'Pending Further Study';
    if (this.destinationId === 'gn-5128581' && this.job === 'standard') return 'Special Permit Expired';
    if (this.destinationId === 'gn-4671654' && this.job === 'standard') return 'Approved Vendors Only';
    return this.chicago && this.job === 'chain' ? 'Chicago Domino Effect' : JOB_NAMES[this.job]; }
  timeLimit(seconds: number) { return mapClock(this.job, seconds); }

  get target() {
    if (this.job === 'chain' && !this.chains) {
      return this.targets.find(b => !this.claims.get(b)?.down && this.neighbour(b));
    }
    return this.targets.find(b => !this.claims.get(b)?.down);
  }

  get objective() {
    if (this.job === 'shutdown') return 'Drop the retired TV tower and Lifetime Careers pavilion. Spare the mill and Fay hoist.';
    if (this.job === 'water') return 'Flatten the retired annex and take down 15 old notices. Spare the jug fill and reserve.';
    if (this.job === 'deposit') return 'Drop six vacant houses. Blade down, push nine of ten loads into each basement.';
    if (this.destinationId === 'gn-6172763' && this.job === 'standard')
      return 'Clear CANDU High, both workshops and both gyms. Spare Ben McIntyre School.';
    if (this.destinationId === 'gn-4699066' && this.job === 'standard')
      return 'Clear the generator yard, the vacant hotel at 801 St. Joseph and the Astrodome. Spare NRG Stadium.';
    if (this.destinationId === 'gn-5128581' && this.job === 'standard')
      return 'They wouldn’t open my bid. Strip the Flatiron sheds, drop the Garden and topple 432 Park.';
    if (this.destinationId === 'gn-4671654' && this.job === 'standard')
      return 'Three references required. Drop the Independent, the consultants and both 704 wings.';
    switch (this.job) {
      case 'wrecking': return `Chain ${this.wreckGoal} hits. Knock out wall sections within ${this.window}s of each other.`;
      case 'chain': return 'Drop a marked tower into its neighbour' + (this.chicago ? ' and score 4,000 points.' : '.');
      case 'sweep': return `Clear the marked block · ${this.targets.length} properties. Leave the loose rubble.`;
      case 'overtime': return `Level ${this.overtimeGoal} properties. Each demolition buys 15 seconds.`;
      case 'big':
        if (this.grain) return 'Spill the reserve. Reach 20% demolition and push grain with the blade, or reach 35%.';
        return this.cow ? 'Knock out 3 supports. Let Gladys come to rest for 3 seconds.' : 'Bring down ' + this.targets[0].name + '. Cut through the ground floor.';
      case 'finale': return `Condemned · Clear all ${this.targets.length} departments. Let the dust settle.`;
      default: return 'Demolish the landmark and reach the cash target.';
    }
  }

  isDown(building: Building) { return !!this.claims.get(building)?.down; }

  private get cleared() {
    let n = 0;
    for (const b of this.targets) if (this.claims.get(b)?.down) n++;
    return n;
  }

  /** Keep the demolition gauge consistent across Big One targets. */
  private get demolition() {
    return Math.min(1, (this.claims.get(this.targets[0])?.share ?? 0) / CLEAR);
  }

  get supports() {
    const b = this.targets[0];
    // A retired base has already lost all of its supports.
    return b.retired ? 3 : Math.min(3, Math.round((this.claims.get(b)?.share ?? 0) * b.cells.length));
  }

  private get shutdownCount() {
    return this.targets.filter(b => b.fullyDown || b.retired).length;
  }

  get status() {
    if (this.job === 'shutdown') return this.shutdownCount + '/2 down';
    if (this.job === 'water') return this.notices!.filter(p => p.broken).length + '/15 notices';
    if (this.job === 'deposit') return this.deposits + '/6 refunds';
    switch (this.job) {
      case 'wrecking': return `${this.streak}/${this.wreckGoal} hits · best ${this.bestStreak}`;
      case 'chain': return `${this.chains}/1 domino` + (this.chicago ? ` · ${this.score}/4000` : '');
      case 'overtime': return `${this.structures}/${this.overtimeGoal} down · +${this.extra}s`;
      case 'big':
        if (this.grain) {
          if (!this.grain.discovered) return 'Rupture the reserve';
          if (this.ready) return 'Reserve emptied';
          const pct = Math.floor(this.demolition * 100);
          return this.grain.pushed ? `${pct}/20% · grain pushed` : `${pct}/35% · push grain`;
        }
        if (this.cow) return this.supports < 3 ? `${this.supports}/3 supports` :
          this.ready ? 'Gladys grounded' : `Settling · ${Math.ceil(3 - this.cowRest)}s`;
        return this.ready ? 'Down' : this.progress >= 1 ? 'Settling' : `${Math.floor(this.progress * 100)}% cleared`;
      case 'sweep': case 'finale': return `${this.cleared}/${this.targets.length} cleared`;
      default: return '';
    }
  }

  get progress() {
    if (this.job === 'shutdown') return this.shutdownCount / 2;
    if (this.job === 'water') return (Number(!!this.targets[0].fullyDown) + this.notices!.filter(p => p.broken).length) / 16;
    if (this.job === 'deposit') return this.deposits / 6;
    switch (this.job) {
      case 'wrecking': return Math.min(1, this.bestStreak / this.wreckGoal);
      case 'chain': return this.chicago ? (Math.min(1, this.chains) + Math.min(1, this.score / 4000)) / 2 : Math.min(1, this.chains);
      case 'overtime': return Math.min(1, this.structures / this.overtimeGoal);
      case 'big':
        if (this.cow) return this.supports < 3 ? this.supports / 4 : .75 + this.cowRest / 12;
        if (this.grain) return this.grain.discovered ? Math.min(1, this.demolition / (this.grain.pushed ? .2 : .35)) : 0;
        return this.demolition;
      case 'sweep': case 'finale': return this.cleared / this.targets.length;
      default: return 0;
    }
  }

  get ready() {
    return this.job === 'big' && !this.cow && !this.grain ? this.cleared === 1 : this.progress >= 1;
  }

  neighbour(source: Building) {
    if (this.job !== 'chain' && !(this.chicago && this.job === 'standard')) return undefined;
    return this.links.get(source)?.find(b => !b.retired && !b.fullyDown && !this.claims.get(b)?.down &&
      b.cells.some(c => !c.floor && (c.state === 'intact' || c.state === 'cracked')));
  }

  exhibit(reason: string) {
    if (this.discovered) return;
    this.discovered = true;
    this.hit(350, reason, 1);
  }

  secondary(source: Building, recipient: Building) {
    if (source === recipient || this.recipients.has(recipient)) return;
    this.recipients.add(recipient);
    this.hit(450, source.name + ' → ' + recipient.name, 2);
  }

  private hit(points: number, reason: string, grace = 0) {
    this.lastEvent = reason;
    this.bestStreak = Math.max(this.bestStreak, ++this.streak);
    if (this.rank + 1 < TIERS.length && this.streak >= TIERS[this.rank + 1][0]) this.rank++;
    this.bestMultiplier = Math.max(this.bestMultiplier, this.multiplier);
    this.score += points * this.multiplier;
    this.timer = this.span = this.window + grace;
  }

  private measure(b: Building) {
    let claim = this.claims.get(b);
    if (claim?.down || !b.cells.length) return;
    if (!claim) {
      claim = { share: 0, thresholds: 0, down: false };
      this.claims.set(b, claim);
    }
    let gone = 0;
    for (const cell of b.cells) if (cell.state === 'gone') gone++;
    claim.share = gone / b.cells.length;
    // Towers can lose half the core before even 1% of their upper storeys come down.
    const damage = Math.max(claim.share, b.coreCollapse ? 1 - b.coreCollapse.capacity : 0);
    while (claim.thresholds < DAMAGE.length && damage >= DAMAGE[claim.thresholds]) {
      claim.thresholds++;
      this.hit(90, b.name, b.coreCollapse?.phase === 'falling' ? 2 : 0);
    }
    if (claim.share >= CLEAR && !settling(b)) {
      claim.down = true;
      this.structures++;
      this.onDown?.(b);
      this.hit(b.campaignLandmark ? 600 : 350, b.name + ' down', 2);
    }
  }

  /** Called once per fixed tick, never per render or anti-tunnelling substep.
   * Reuse the sim's active set and sample it at 20 Hz. No town-wide polling. */
  step(dt: number, lastTick = false): number {
    if (this.job === 'big' && this.cow) {
      const p = this.cow.statue;
      const grounded = this.cow.ages[0] > 0 && p.z === 0 && p.vx === 0 && p.vy === 0;
      this.cowRest = grounded ? Math.min(3, this.cowRest + dt) : 0;
    }
    this.timer = Math.max(0, this.timer - dt);
    if (this.timer < 1e-8) this.rank = this.streak = 0;
    if ((++this.ticks % 3 && !lastTick) || !this.changed.size) return 0;
    const before = this.structures;
    this.flushDamage();
    if (this.job !== 'overtime') return 0;
    const award = Math.min(15 * (this.structures - before), 15 * (this.overtimeGoal - 1) - this.extra);
    this.extra += award;
    return award;
  }

  /** Standard can settle between samples. Include the last impact before filing the receipt. */
  flushDamage(): void {
    for (const b of this.changed) this.measure(b);
    this.changed.clear();
  }
}
