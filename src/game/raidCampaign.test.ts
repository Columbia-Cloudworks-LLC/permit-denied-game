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

const command = () => (internal.town as Town).countyWorks!.command!;
async function start(raid: number, commissioned: boolean) {
  let raw = JSON.stringify({ cleared: commissioned ? ['US-DC#6'] : [] });
  const book = resetSharedCountyProgress({
    getItem: () => raw,
    setItem: (_, value) => {
      raw = value;
    },
  });
  history.replaceState(null, '', '/?raid=' + raid);
  document.body.innerHTML = '<div id="game-root"></div><div id="hud-root"></div>';
  await bootGame();
  const { airlift } = internal.renderer as { airlift?: { landForRecording(): void } };
  airlift?.landForRecording();
  frames(2);
  return { book, read: () => JSON.parse(raw) };
}

describe('Act II campaign handoff', () => {
  skipWorldPaint();
  it('keeps a locked deployment out of the campaign ledger', async () => {
    const { book } = await start(4, false);
    expect(command().practice).toBe(true);
    expect(command().rank).toBe(4);
    expect(book.clearance).toBe(0);
  }, 60000);
  it('takes the old D.C. stamp through all four transfers and stops on the world map action', async () => {
    const { book, read } = await start(1, true);
    const step = (n: number) => {
      for (let i = 0; i < n && internal.mode === 'play'; i++) internal.step(SIM_DT);
    };
    for (const id of [1, 2, 3, 4]) {
      const c = command();
      expect(c.base?.id).toBe(id);
      expect(c.practice).toBe(false);
      expect(c.rank).toBe(id);
      expect(location.search).toContain('raid=' + id);
      if (id > 1) {
        const { airlift } = internal.renderer as { airlift?: { landForRecording(): void } };
        airlift?.landForRecording();
        frames(2);
      }
      for (let i = 0; i < 6 && !c.transferReady; i++) {
        const pin = c.aims(internal.dozer)[0];
        expect(c.issue({ ...pin, kind: c.suggestion(pin), angle: 0 })).toBe(true);
        step(265);
      }
      expect(c.transferReady).toBe(true);
      expect(book.clearance).toBe(id);
      expect(c.issue({ ...c.pad, kind: 'marine', angle: 0, winch: true })).toBe(true);
      key(' ');
      step(980);
      key(' ', 'keyup');
      frames(2);
      expect(c.captured).toBe(true);
      expect(internal.mode).toBe('results');
      expect(book.clearance).toBe(id + 1);
      expect(read().raids[id - 1]).toBe(c.medal);
      expect(document.querySelectorAll('#hud-panel .op-ribbons .earned')).toHaveLength(c.medal);
      expect(read().cleared).toEqual(['US-DC#6']);
      const next = hud('.choices .primary');
      if (id < 4) {
        expect(next.dataset.act).toBe('raid');
        expect(next.textContent).toContain('Deploy');
        next.click();
      } else {
        expect(next.dataset.act).toBe('world');
        expect(hud('[data-act="raid"]')).toBeNull();
      }
    }
  }, 120000);
});
