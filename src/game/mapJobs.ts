import { seattleJobs } from './cityContracts';

export const JOB_NAMES = {
  ...seattleJobs,
  shutdown: 'The Shutdown Tower', water: 'Boil Notice Expired', deposit: '$200 Basement Deposit', standard: 'My list', wrecking: 'Wrecking Run', chain: 'Chain Reaction',
  sweep: 'Clean Sweep', overtime: 'Overtime', big: 'The Big One',
  finale: 'Illinois state offices',
};
export type JobKind = keyof typeof JOB_NAMES;

export const CHICAGO = 'gn-4887398';
export const SPRINGFIELD = 'gn-4250542';
export const FEATURED: Partial<Record<string, JobKind>> = {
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
  // The Springfield convoy crosses both communities before the four office targets.
  if (job === 'finale') return 190;
  // The fair and mall also require the district landmark after the four stops.
  if (job === 'sweep') return 220;
  if (job === 'big') return 110;
  return seconds;
}
