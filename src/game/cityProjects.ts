import type { Building } from '../structure/types';
import type { Town } from '../world/town';
import { demolitionStatus } from './campaignRun';

export const untouched = (b: Building) => !b.retired && b.cells.every(c => c.hp >= c.maxHp && c.state !== 'gone');
export type DistrictLine = [x: number, y: number, line: string];
type Position = { x: number; y: number };

export function project(label: string, text: string, line: () => string, ...buildings: Building[]) {
  return {
    label, text, line, fullClearance: false, done: false, detail: '0%',
    refund: 0,
    checklist: undefined as (() => { done: boolean; detail: string }) | undefined,
    inspect: undefined as (() => { done: boolean; detail: string }) | undefined,
    describe: undefined as (() => string) | undefined,
    parts: buildings.map(building => ({ building, done: false, progress: 0 })),
  };
}

type Project = ReturnType<typeof project>;
type Extra = { text: string; cash: number; detail(): string; earned(): boolean };

function advance(job: Project) {
  if (job.inspect) {
    Object.assign(job, job.inspect());
    return;
  }
  for (const part of job.parts) {
    if (part.done) continue;
    const b = part.building;
    if (b.retired) {
      part.done = true;
      part.progress = 1;
      continue;
    }
    const state = demolitionStatus([b]);
    if (job.fullClearance) {
      part.progress = 1 - state.remaining / b.cells.length;
      part.done = !!b.fullyDown;
      continue;
    }
    part.progress = state.progress;
    part.done = state.ready && b.coreCollapse?.phase !== 'falling' && b.coreCollapse?.phase !== 'warning';
  }
  // Switch the live map pin even when the player tackles parts out of order.
  const next = job.parts.find(p => !p.done);
  const checklist = job.checklist?.();
  job.done = !next && (!checklist || checklist.done);
  if (checklist && !checklist.done) job.detail = checklist.detail;
  else if (!next) job.detail = 'Down';
  else job.detail = job.describe?.() ?? (next.progress === 1 ? 'Settling' : Math.floor(next.progress * 100) + '%');
}

/** The checklist settles bonuses on the tick that clears the last project.
 * Keep the radio, pursuit and preservation checks on that same snapshot. */
export abstract class CityProjects {
  abstract readonly notices: string[];
  abstract readonly projects: Project[];
  abstract readonly extras: Extra[];
  readonly victoryLine?: string;
  get streetPlate() { return false; }
  readonly salvageLine?: string;
  protected abstract readonly districts: DistrictLine[];
  protected abstract readonly response: [string, string];
  protected abstract alert(): string | undefined;
  protected abstract visit(position: Position): void;

  private reported = false;
  private readonly heard = new Set<string>();
  private until = 5;
  failure?: string;
  down = 0;
  noticeTarget?: Pick<import('../structure/types').Prop, 'x' | 'y' | 'w' | 'd' | 'elev' | 'broken'>;

  constructor(protected readonly town: Town) {}

  protected site(id: string) {
    const b = this.town.buildings.find(b => b.archetypeId === id);
    if (!b) throw Error('Missing project site ' + id);
    return b;
  }

  protected preserve(text: string, cash: number, safe: () => boolean): Extra {
    return {
      text, cash, detail: () => safe() ? 'Intact' : 'Lost',
      earned: () => this.down === this.projects.length && safe(),
    };
  }

  protected demolish(text: string, cash: number, building: Building): Extra {
    let progress = 0;
    return {
      text, cash, detail: () => Math.floor(progress * 100) + '%',
      earned: () => {
        if (building.retired) { progress = 1; return true; }
        const state = demolitionStatus([building]);
        progress = state.progress;
        return state.ready && building.coreCollapse?.phase !== 'falling';
      },
    };
  }

  private dispatch(block: boolean) {
    const a = this.town.authority;
    if (!a || a.level === 'offline') return;
    a.waveT = 0;
    if (block) { a.roadblocksLeft++; a.roadblockT = 0; }
  }

  step(elapsed: number, position?: Position) {
    if (elapsed >= this.until && this.notices.length) {
      this.notices.shift();
      this.until = elapsed + 4;
    }
    const before = this.notices.length;
    const alert = !this.reported && this.alert();
    if (alert) {
      this.reported = true;
      this.notices.unshift(alert);
      this.until = elapsed + 4;
      this.dispatch(true);
    }
    for (const job of this.projects) {
      if (job.done) continue;
      advance(job);
      if (!job.done) continue;
      this.notices.push(job.line());
      this.down++;
      if (this.down < this.projects.length && this.response[this.down - 1]) {
        this.notices.push(this.response[this.down - 1]);
        this.dispatch(this.down === 2);
      }
    }
    if (position) {
      this.visit(position);
      if (!this.notices.length && elapsed >= this.until && this.down < this.projects.length) {
        for (const [x, y, line] of this.districts) {
          if (this.heard.has(line) || Math.hypot(position.x - x, position.y - y) > 14) continue;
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
