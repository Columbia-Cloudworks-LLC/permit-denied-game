// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { bootGame, frames, game, hud, internal, key, skipWorldPaint } from './gameTestHarness';
import { resetSharedCountyProgress } from './countyProgress';
import type { Town } from '../world/town';
import { SIM_DT } from './constants';

afterEach(() => {
  game?.destroy();
  resetSharedCountyProgress();
});

const career = { cleared: ['US-DC#6'], raids: [3, 3, 3, 3], expedition: 2 };
const command = () => (internal.town as Town).countyWorks!.command!;
async function start(q: string, data: unknown = career) {
  let raw = JSON.stringify(data);
  const book = resetSharedCountyProgress({
    getItem: () => raw,
    setItem: (_, value) => {
      raw = value;
    },
  });
  history.replaceState(null, '', '/?' + q);
  document.body.innerHTML = '<div id="game-root"></div><div id="hud-root"></div>';
  await bootGame();
  const { airlift } = internal.renderer as { airlift?: { landForRecording(): void } };
  airlift?.landForRecording();
  frames(2);
  return { book, read: () => JSON.parse(raw) };
}
const step = (n: number) => {
  for (let i = 0; i < n && internal.mode === 'play'; i++) internal.step(SIM_DT);
};
function capture() {
  const c = command();
  const report: string[] = [];
  for (let i = 0; i < 10 && !c.transferReady; i++) {
    const pin = c.aims(internal.dozer)[0];
    const kind = c.suggestion(pin);
    report.push([pin.name, kind, c.charges, c.score, c.post?.counter, internal.mode].join(' '));
    expect(c.issue({ ...pin, kind, angle: 0 }), report.join(' / ')).toBe(true);
    step(244);
  }
  expect(c.transferReady, report.join(' / ')).toBe(true);
  expect(c.issue({ ...c.pad, kind: 'ice', angle: 0, winch: true })).toBe(true);
  key(' ');
  step(1080);
  key(' ', 'keyup');
  frames(2);
  expect(c.captured).toBe(true);
  expect(internal.mode).toBe('results');
}
describe('Ottawa transfer', () => {
  skipWorldPaint();
  it('carries the Ottawa expedition through the Canadian chain with both flags, without touching American marks', async () => {
    const { book, read } = await start('raid=5');
    for (const id of [5, 6, 7, 8]) {
      if (id > 5) {
        (internal.renderer as { airlift?: { landForRecording(): void } }).airlift?.landForRecording();
        frames(2);
      }
      const c = command();
      expect(c.base?.id).toBe(id);
      expect(c.practice).toBe(false);
      expect(c.rank).toBe(5);
      expect(c.canada).toBe(id - 4);
      capture();
      expect(book.canadaRank).toBe(id - 3);
      expect(read().northern[id - 5]).toBe(c.medal);
      expect(read()).toMatchObject(career);
      const next = hud('.choices .primary');
      if (id < 8) {
        expect(next.dataset.act).toBe('raid');
        next.click();
      } else {
        expect(hud('[data-act="raid"]')).toBeNull();
      }
    }
  }, 240000);
  it('cannot bank a joint exercise on a post already open for paid deployment', async () => {
    const { book, read } = await start('raid=5&joint=1');
    expect(command().practice).toBe(true);
    expect(command().canada).toBe(5);
    capture();
    expect(book.canadaRank).toBe(1);
    expect(book.medals(5)).toBe(0);
    expect(read()).toMatchObject(career);
  }, 120000);
  it.each([
    ['mode=challenge&region=CA-MB&county=1', career, 5, 1],
    ['mode=challenge&region=US-WI&county=1', { ...career, northern: [1, 2, 3, 2] }, 5, 5],
    ['mode=challenge&region=US-WI&county=1&joint=1', {}, 5, 5],
    ['mode=challenge&level=governors-mansion', { ottawa: true }, 0, 1],
    ['raid=1', { ...career, northern: [2] }, 5, 2],
  ] as const)(
    'takes the earned roster back to %s',
    async (q, data, us, ca) => {
      await start(q, data);
      const c = command();
      expect(c.rank).toBe(us);
      expect(c.canada).toBe(ca);
      const p = c.aims(internal.dozer)[0];
      expect(
        c.issue({
          ...p,
          kind: 'ice',
          angle: 0,
          ...(us ? { partner: { ...p, kind: 'marine' as const, angle: 1 } } : {}),
        })
      ).toBe(true);
      step(122);
      expect(c.orders).toBeGreaterThan(0);
    },
    90000
  );
});
