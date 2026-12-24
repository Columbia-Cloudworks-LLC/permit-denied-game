import { expect, it, vi } from 'vitest';
import { PerformanceReports } from './performance';

function driver(group: string | null) {
  let revision = 0;
  const emit = vi.fn();
  const reports = new PerformanceReports(() => ({}), emit, () => group, () => revision);
  let now = 0;
  const drive = (frames: number, ms = 20, overlap = false) => {
    for (let i = 0; i < frames; i++)
      reports.frame(now += ms, 12, 4, 8, 1, 0, 1, 1, Number(overlap), 20, 10, 2, 3, 0);
  };
  return { reports, emit, drive, change(value: string | null) { group = value; revision++; } };
}

it('excludes pauses and caps periodic reports without hardware fields in normal mode', () => {
  const { reports, drive, emit } = driver('normal');
  reports.reset(250);
  drive(251);
  reports.pause();
  drive(1, 5000);
  drive(250);
  expect(emit.mock.calls.map(c => c[0])).toEqual(['performance_startup', 'performance_initial', 'performance_workload']);
  expect(emit.mock.calls[1][1]).toMatchObject({ group: 'normal', seconds: 10, gap25: 0, p95: 20 });
  expect(emit.mock.calls[1][1]).not.toHaveProperty('sim95');
  expect(emit.mock.calls[2][1]).not.toHaveProperty('sim95');
  drive(34000);
  expect(emit.mock.calls.filter(c => c[0] === 'performance_summary')).toHaveLength(10);
});

it('reports simultaneous effects once and only sends fixed failure categories once', () => {
  const { reports, drive, emit } = driver('iPad');
  drive(501, 20, true);
  reports.failure('context_lost');
  reports.failure('context_lost');
  drive(3, 110);
  reports.finish();
  reports.finish();
  expect(emit.mock.calls.map(c => c[0])).toEqual(['performance_startup', 'performance_stress', 'performance_workload', 'performance_initial', 'performance_workload', 'performance_failure', 'performance_end', 'performance_workload']);
  expect(emit.mock.calls[2][1]).toMatchObject({ phase: 'stress', group: 'iPad', overlap: 1, sim95: 4, prep95: 8 });
  for (const [, data] of emit.mock.calls) expect(Object.keys(data).length).toBeLessThanOrEqual(32);
  expect(emit.mock.calls.at(-2)![1]).toMatchObject({ worst: 150, gap100: 5 });
});

it('discards unfinished windows on withdrawal and does not backfill after a new choice', () => {
  const { reports, emit, drive, change } = driver(null);
  drive(700);
  expect(emit).not.toHaveBeenCalled();
  change('Laptop');
  drive(400);
  change(null);
  reports.finish();
  drive(20);
  change('normal');
  drive(150);
  expect(emit.mock.calls.map(c => c[0])).toEqual(['performance_startup', 'performance_startup']);
  expect(emit.mock.calls[1][1]).toMatchObject({ group: 'normal', setupMs: 'unknown' });
});
