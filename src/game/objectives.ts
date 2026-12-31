import type { Building } from '../structure/types';
import type { Town } from '../world/town';
import type { CampaignLevelDef } from './campaign';
import type { ArcadeRun } from './arcade';
import type { CityProjects } from './cityProjects';
import type { ChicagoMission } from './chicagoMission';
import { demolitionStatus } from './campaignRun';
import { retributionFor } from './retribution';

export interface Task {
  text: string;
  short: string;
  done: boolean;
  parts?: { building: Building; done: boolean }[];
  settling?: boolean;
  detail?: string;
  target?: Building;
  cash?: number;
  seconds?: number;
  reward?: string;
}

export interface Checklist {
  victoryLine?: string;
  required: Task[];
  extras: Task[];
}

const agencies: Record<string, string> = {
  'galena-valley': 'Galena Zoning Department',
  'st-johns': 'St. John’s Building Inspection office',
  vancouver: 'Vancouver Development, Buildings, and Licensing office',
  pittsburgh: 'Pittsburgh Department of Permits, Licenses, and Inspections',
  duluth: 'Duluth Construction Services & Inspections office',
  'uranium-city': 'Ice Road Parking Authority',
  bisbee: 'Bisbee Community Development office',
  hanalei: 'Kauaʻi County Planning Department',
  kalapana: 'Hawaiʻi County Department of Public Works',
  kahului: 'Maui County Department of Planning',
  kailua: 'Honolulu Department of Planning and Permitting',
  waikiki: 'Honolulu Department of Planning and Permitting',
  seattle: 'Seattle Department of Construction and Inspections',
  omaha: 'City of Omaha Planning Department',
  ottawa: 'National Capital Commission',
  'washington-dc': 'D.C. Department of Buildings',
  chicago: 'Chicago Department of Buildings',
  'new-york-city': 'NYC Department of Buildings',
  'los-angeles': 'Los Angeles Department of Building and Safety',
  'new-orleans': 'New Orleans Department of Safety and Permits',
  honolulu: 'Honolulu Department of Planning and Permitting',
  'honolulu-capitol': 'Honolulu Department of Planning and Permitting',
  milwaukee: 'Milwaukee Department of Neighborhood Services',
  houston: 'Houston Permitting Center',
  austin: 'Austin Development Services',
  'las-vegas': 'Las Vegas Department of Community Development',
};

const localGrievances: Record<string, string> = {
  'new-york-city': 'They wouldn’t even open my bid.',
  'los-angeles': 'My carport is still in review.',
  'galena-valley': 'My windows weren’t historic enough.',
  seattle: 'They red-tagged my rain barrel.',
  'new-orleans': 'My porch swing needed a site plan.',
  vancouver: 'My laneway house was in the way.',
  milwaukee: 'My garage needed a parking space.',
  'las-vegas': 'My sign was too bright.',
  'uranium-city': 'They ticketed my truck in July. The road was a lake.',
  houston: 'They’re still studying my driveway.',
  austin: 'They rezoned my taco truck.',
};

const grievances = [
  'My barn was six inches too tall.',
  'My porch needed a hearing.',
  'My fence needed a survey. Twice.',
  'They rejected my garage. Again.',
  'My shop sign was too visible.',
  'My shed ruined the skyline.',
  'The appeal fee cost more than my lot.',
];

// Fictional branch offices in the game world. Never overwrite a named landmark or brand.
function permitOffice(arcade: ArcadeRun, town: Town) {
  // Properties are sorted from spawn. Keep the permit office on the grounds
  // so the player never has to double back to a resort shop after the drive.
  const approach = town.estateApproach;
  if (approach || arcade.destinationId === 'gn-4957003') {
    const wing = arcade.properties.find(b => b.archetypeId === 'mansion-admin-wing');
    if (wing) return wing;
  }
  return arcade.properties.find(b => (!approach || b.y < approach.gate.y) &&
    b.kind === 'shop' && !b.brandId && !b.cityLandmark &&
    !b.campaignLandmark && !b.regionalSignature &&
    !retributionFor(b.archetypeId) && !/^(neighborhood-clinic|fire-station)/.test(b.archetypeId) &&
    !town.exhibit?.targets.includes(b) && b.floors <= 3);
}

export class MapObjectives implements Checklist {
  victoryLine?: string;
  readonly ceremonial: boolean;
  salvageGoal = 0;
  required: Task[] = [];
  extras: Task[] = [];
  private checks: (() => void)[] = [];
  bonusPaid = 0;

  constructor(town: Town, readonly arcade: ArcadeRun, level: CampaignLevelDef, city?: string, chicago?: ChicagoMission, projects?: CityProjects, drill = false) {
    this.victoryLine = projects?.victoryLine;
    this.ceremonial = level.index === 7 || arcade.job === 'finale';
    const authority = town.authority;
    if (authority) authority.nextRamShock = 0;
    if (drill) return;
    const add = (text: string, short: string, check: (task: Task) => boolean, target?: Building) => {
      const speaker = target && retributionFor(target.archetypeId);
      const task: Task = { text: speaker ? text + ' (' + speaker + ' +1)' : text, short, target, done: false };
      this.required.push(task);
      this.checks.push(() => { if (!task.done) task.done = check(task); });
    };
    const demolish = (b: Building, text: string, short: string) => {
      const site = [b];
      add(text, short, task => {
        if (b.retired) return true;
        const state = demolitionStatus(site);
        task.settling = state.progress === 1 && !state.ready;
        task.detail = state.progress === 1 && !state.ready ? 'Settling' : Math.floor(state.progress * 100) + '%';
        return state.ready;
      }, b);
    };
    // The capitol approach runs past Washington Place. Crossing back through
    // the estate after the permit wing traps a stock dozer in the response.
    const main = town.buildings.find(b => b.campaignLandmark);
    const landmarkFirst = city === 'honolulu-capitol' && arcade.job === 'standard';
    const landmarkTask = (b: Building) =>
      demolish(b, 'Demolish ' + level.landmark.label + '. Consider this my appeal.', level.landmark.label);
    if (landmarkFirst && main) landmarkTask(main);
    const office = !projects && arcade.job !== 'finale' && permitOffice(arcade, town);
    if (office) {
      const agency = agencies[city ?? ''] ?? (level.index <= 2 ? 'county permit office' : 'zoning office');
      office.name = agency;
      demolish(office, 'Flatten the ' + agency + '. ' + (localGrievances[city ?? ''] ?? grievances[level.index - 1]), 'Permit office');
      const permit = this.required[this.required.length - 1];
      if (authority) {
        permit.reward = '18s dispatch delay';
        let delayed = false;
        this.checks.push(() => {
          if (!delayed && permit.done) {
            authority.waveT += 18;
            delayed = true;
          }
        });
      }
    }
    if (projects) {
      for (const job of projects.projects) {
        add(job.text, job.label, task => {
          task.target = job.parts.find(part => !part.done)?.building;
          task.detail = job.detail;
          if (job.done && projects.down === projects.projects.length) this.victoryLine = projects.victoryLine;
          if (job.refund && job.done) {
            task.cash = job.refund;
            arcade.deposits++;
          }
          return job.done;
        }, job.parts[0]?.building);
        this.required[this.required.length - 1].parts = job.parts;
      }
    } else if (chicago) {
      const lines = [
        'Drop the John Hancock Center. My roof was too high.',
        'Level the Merchandise Mart. They got their variance.',
        'Bring down Willis Tower. My appeal still says Sears.',
      ];
      chicago.targets.forEach((site, i) => add(lines[i], site.label, task => {
        task.detail = Math.floor(site.progress * 100) + '%';
        return site.ready;
      }, site.building));
    } else if (arcade.job === 'sweep' || arcade.job === 'finale') {
      const notes = arcade.job === 'finale'
        ? ['My driveway needed a traffic study.', 'They taxed the shed I couldn’t build.', 'My ditch is a wetland now.', 'They funded the guy next door.']
        : town.exhibit?.kind === 'mall'
          ? ['They got a tax break. I got a bill.', 'All sales final.', 'My appeal goes here.', 'Finally, a vacancy.']
          : ['My booth permit expired.', 'No refunds.', 'I brought my own blade.', 'That’s the last stop.'];
      const offices = ['IDOT', 'Revenue', 'Natural Resources', 'DCEO'];
      arcade.targets.forEach((b, i) => {
        const finale = arcade.job === 'finale';
        add((finale ? 'Level the ' : 'Level ') + b.name + '. ' + notes[i],
          finale ? offices[i] : b.name, () => arcade.isDown(b), b);
      });
    } else if (arcade.job === 'big' && town.exhibit?.kind === 'cow') {
      add('Knock out three supports under Gladys. My sign was too big.', 'Gladys · supports', task => {
        task.detail = arcade.supports + '/3';
        return arcade.supports === 3;
      }, arcade.target);
      add('Let Gladys rest on the ground for three seconds.', 'Ground Gladys', () => arcade.ready, arcade.target);
    } else if (arcade.job === 'big' && town.exhibit?.kind === 'grain') {
      const bin = town.exhibit;
      add('Rupture the grain reserve. I’ll take my subsidy in corn.', 'Grain reserve', () => bin.discovered, arcade.target);
      add('Push the spill at 20% demolition or break 35% of the bin.', 'Empty the bin', task => {
        task.detail = arcade.status;
        return arcade.ready;
      }, arcade.target);
    } else if (arcade.job !== 'standard') {
      add(arcade.objective, arcade.title, task => { task.detail = arcade.status; task.target = arcade.target; return arcade.ready; }, arcade.target);
    }
    if (!projects && !chicago && (arcade.job === 'standard' || arcade.job === 'sweep')) {
      if (main && !landmarkFirst && !arcade.targets.includes(main)) landmarkTask(main);
    }
    // Preserve the cash requirement on ordinary districts. Specialty sites use their own finish.
    const cashGoal = (task: Task) => {
      const earned = Math.floor(this.salvage);
      if (earned !== this.lastShown) {
        this.lastShown = earned;
        task.detail = '$' + earned.toLocaleString('en-US');
      }
      return earned >= level.dollarTarget;
    };
    const cashText = 'Salvage $' + level.dollarTarget.toLocaleString('en-US') + '. That covers the filing fees.';
    if (arcade.job === 'standard' && !projects && !chicago) {
      this.salvageGoal = level.dollarTarget;
      add(cashText, 'Salvage $' + level.dollarTarget.toLocaleString('en-US'), cashGoal);
    }
    const bonus = this.optional.bind(this);
    if (projects) {
      for (const extra of projects.extras) bonus(extra.text, { cash: extra.cash }, task => {
        const earned = extra.earned();
        task.detail = extra.detail();
        return earned;
      });
      if (projects.salvageLine) bonus('Salvage $' + level.dollarTarget.toLocaleString('en-US') + '. ' + projects.salvageLine, { cash: 1500 }, cashGoal);
      return;
    }
    if (chicago) bonus(cashText, { cash: 1500 }, cashGoal);
    if (town.authority?.hq) bonus('Take down the red dispatch HQ. They can leave a message.', { cash: 750 }, () => town.authority?.level === 'offline');
    const hits = level.index < 4 ? 6 : 10;
    bonus('Chain ' + hits + ' hits. No waiting period.', { seconds: 12 }, task => {
      task.detail = arcade.bestStreak + '/' + hits;
      return arcade.bestStreak >= hits;
    });
    if (arcade.available.includes('chain')) bonus('Knock one building into another. Shared cost.', { cash: 1000 }, () => arcade.chains > 0);
    const count = this.required.filter(t => t.target).length >= 4 ? 6 : 4;
    if (arcade.properties.length >= count) bonus(count === 4 ? 'Drop four buildings. I filed in quadruplicate.' :
      'Drop six buildings. One for each appeal.', { cash: 500 }, task => {
      task.detail = arcade.structures + '/' + count;
      return arcade.structures >= count;
    });
  }

  operation(short:string, text:string, inspect:()=>{done:boolean;detail:string}, target?:Building) {
    const task: Task = { short, text, target, ...inspect() };
    this.required.push(task);
    this.checks.push(()=>{ if(!task.done) Object.assign(task,inspect()); });
  }

  front(short: string, check: () => boolean, detail: () => string) {
    const task: Task = { short, text: short + ' · Open the siege board with B.', done: false, detail: detail() };
    this.required.push(task);
    this.checks.push(() => { task.done = check(); task.detail = detail(); });
  }

  optional(text: string, reward: {cash: number} | {seconds: number}, check: (task: Task) => boolean) {
    const task: Task = { text, short: text, done: false, ...reward };
    this.extras.push(task);
    this.checks.push(() => { if (!task.done) task.done = check(task); });
  }

  private lastShown = -1;
  salvage = 0;
  get progress() { return this.required.filter(t => t.done).length / this.required.length; }
  get next() { return this.required.find(t => !t.done); }
  get ready() { return !this.next; }

  step(earnings: number) {
    this.salvage = earnings - this.bonusPaid;
    for (const check of this.checks) check();
    let total = 0, seconds = 0;
    for (const t of this.required) if (t.done) total += t.cash ?? 0;
    for (const t of this.extras) if (t.done) {
      total += t.cash ?? 0;
      seconds += t.seconds ?? 0;
    }
    const award = { cash: total - this.bonusPaid, seconds: seconds - this.timePaid };
    this.bonusPaid = total;
    this.timePaid = seconds;
    return award;
  }
  private timePaid = 0;
}
