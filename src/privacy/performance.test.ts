import { expect, it, vi } from 'vitest';
import { deviceClass, PerformanceReports } from './performance';

function driver(group: string | null) {
  let revision = 0;
  const emit = vi.fn();
  const reports = new PerformanceReports(() => ({ device: 'desktop', cores: 8, ramGb: 4, heapMb: 'unknown' }), emit, () => group, () => revision);
  let now = 0;
  const drive = (frames: number, ms = 20, overlap = false) => {
    for (let i = 0; i < frames; i++)
      reports.frame(now += ms, 12, 4, 8, 1, 0, 1, 1, Number(overlap), 20, 10, 2, 3, 0);
  };
  return { reports, emit, drive, change(value: string | null) { group = value; revision++; } };
}

it('excludes pauses and caps periodic reports with full reporting under ordinary consent', () => {
  const { reports, drive, emit } = driver('normal');
  reports.reset(250);
  drive(251);
  reports.pause();
  drive(1, 5000);
  drive(250);
  expect(emit.mock.calls.map(c => c[0])).toEqual(['performance_startup', 'performance_initial', 'performance_workload']);
  expect(emit.mock.calls[1][1]).toMatchObject({ group: 'normal', seconds: 10, gap25: 0, p95: 20 });
  expect(emit.mock.calls[1][1]).not.toHaveProperty('sim95');
  expect(emit.mock.calls[2][1]).toMatchObject({ device: 'desktop', cores: 8, sim95: 4, prep95: 8 });
  drive(34000);
  expect(emit.mock.calls.filter(c => c[0] === 'performance_summary')).toHaveLength(10);
});

it('reports simultaneous effects once and only sends fixed failure categories once', () => {
  const { reports, drive, emit } = driver('normal');
  drive(501, 20, true);
  reports.failure('context_lost');
  reports.failure('context_lost');
  drive(3, 110);
  reports.finish();
  reports.finish();
  expect(emit.mock.calls.map(c => c[0])).toEqual(['performance_startup', 'performance_stress', 'performance_workload', 'performance_initial', 'performance_workload', 'performance_failure', 'performance_end', 'performance_workload']);
  expect(emit.mock.calls[2][1]).toMatchObject({ phase: 'stress', group: 'normal', overlap: 1, sim95: 4, prep95: 8 });
  for (const [, data] of emit.mock.calls) expect(Object.keys(data).length).toBeLessThanOrEqual(32);
  expect(emit.mock.calls.at(-2)![1]).toMatchObject({ worst: 150, gap100: 5 });
});

it('discards unfinished windows on withdrawal and does not backfill after a new choice', () => {
  const { reports, emit, drive, change } = driver(null);
  drive(700);
  expect(emit).not.toHaveBeenCalled();
  change('verification');
  drive(400);
  change(null);
  reports.finish();
  drive(20);
  change('normal');
  drive(150);
  expect(emit.mock.calls.map(c => c[0])).toEqual(['performance_startup', 'performance_startup']);
  expect(emit.mock.calls[1][1]).toMatchObject({ group: 'normal', setupMs: 'unknown' });
});

it('uses broad device hints and keeps ambiguous clients unknown', () => {
  expect(deviceClass('Mozilla/5.0 (Macintosh; Intel Mac OS X)', 5)).toBe('tablet');
  expect(deviceClass('Mozilla/5.0 (Macintosh; Intel Mac OS X)', 0)).toBe('desktop');
  expect(deviceClass('Windows NT 10.0', 10)).toBe('desktop');
  expect(deviceClass('iPad', 5)).toBe('tablet');
  expect(deviceClass('iPhone', 5)).toBe('phone');
  expect(deviceClass('Android Mobile', 5)).toBe('phone');
  expect(deviceClass('Android', 5)).toBe('tablet');
  expect(deviceClass('Android', 5, true)).toBe('phone');
  expect(deviceClass('', 0, true)).toBe('mobile');
  expect(deviceClass('', 10)).toBe('unknown');
});
