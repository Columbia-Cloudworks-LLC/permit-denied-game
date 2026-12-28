import type { SessionKind } from './session';

/** Demand, before admission checks. Only Sandbox may override the county. */
export const TRAFFIC = {
  deserted: ['Deserted', 0, 'Parked vehicles and police remain.'],
  quiet: ['Quiet', 0.5, 'Long gaps between cars.'],
  normal: ['Normal', 1, 'Everyday county traffic.'],
  busy: ['Busy', 1.25, 'More cars on the main roads.'],
  rush: ['Rush Hour', 1.5, 'Expect lines at busy crossings.'],
  gridlock: ['Gridlock', 3, 'Heavy queues. May reduce frame rate.'],
  maximum: ['Maximum Occupancy', 1, 'A rally of up to 2,500 people with normal traffic. May reduce frame rate.'],
} as const;
export type Density = keyof typeof TRAFFIC;
const KEY = 'pd.sandboxTraffic';

export function isDensity(value: unknown): value is Density {
  return typeof value === 'string' && Object.hasOwn(TRAFFIC, value);
}

export function trafficDemand(base: number, kind: SessionKind, choice?: Density): number {
  if (kind !== 'sandbox' || !isDensity(choice)) return base;
  return Math.round(base * TRAFFIC[choice][1]);
}

// The draft belongs to the atlas. Once dispatched, the choice travels with
// the run and its recordings. An older replay always gets ordinary traffic.
export function preferredTraffic(): Density {
  try {
    const value = localStorage.getItem(KEY);
    if (isDensity(value)) return value;
  } catch { /* Blocked storage still permits in-session changes. */ }
  return 'normal';
}

export function rememberTraffic(value: Density): void {
  try { localStorage.setItem(KEY, value); } catch { /* Keep the menu draft. */ }
}
