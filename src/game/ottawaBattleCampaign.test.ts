// @vitest-environment happy-dom
import { afterEach, describe, it, expect } from 'vitest';
import { bootGame, frames, game, internal, key, skipWorldPaint } from './gameTestHarness';
import { resetSharedCountyProgress } from './countyProgress';
import type { Town } from '../world/town';
import { SIM_DT } from './constants';
import { OTTAWA_ID } from './nationalCapital';

afterEach(() => {
  game?.destroy();
  resetSharedCountyProgress();
});
const step = (n: number) => {
  for (let i = 0; i < n && internal.mode === 'play'; i++) internal.step(SIM_DT);
};
async function deploy(raids: number[], stamp = true) {
  let save = JSON.stringify({ cleared: stamp ? ['US-DC#6'] : [], raids });
  const book = resetSharedCountyProgress({
    getItem: () => save,
    setItem: (_, v) => {
      save = v;
    },
  });
  history.replaceState(null, '', '/?battle=ottawa');
  document.body.innerHTML = '<div id="game-root"></div><div id="hud-root"></div>';
  await bootGame();
  const { airlift } = internal.renderer as { airlift?: { landForRecording(): void } };
  airlift?.landForRecording();
  frames(2);
  const s = (internal.town as Town).countyWorks!.siege!;
  return { book, save: () => JSON.parse(save), s, b: s.battle!, c: s.battle!.order };
}
describe('Operation Northbound', () => {
  skipWorldPaint();
  it('takes the four raids to extraction, saves medals and never shortcuts the Canada atlas', async () => {
    const { book, save, b, c, s } = await deploy([1, 2, 1, 3]);
    expect(c.practice).toBe(false);
    expect(c.rank).toBe(5);
    for (let i = 0; i < 2; i++) {
      expect(s.redirect('pier')).toBe(true);
      step(185);
    }
    for (let i = 0; i < 3; i++) {
      const pin = c.aims(internal.dozer)[0];
      expect(c.issue({ ...pin, kind: 'marine', angle: 0 })).toBe(true);
      step(264);
    }
    step(139);
    expect(s.redirect('target')).toBe(true);
    step(256);
    expect(c.transferReady).toBe(true);
    expect(c.hint).toContain('Winch to shelter');
    expect(c.issue({ ...c.pad, kind: 'marine', winch: true, angle: 0 })).toBe(true);
    key(' ');
    step(600);
    expect(s.end?.won).toBe(true);
    expect(book.ottawaMedals).toBe(0);
    step(700);
    key(' ', 'keyup');
    frames(2);
    expect(internal.mode).toBe('results');
    expect(b.medals).toBe(3);
    expect(book.ottawaMedals).toBe(3);
    expect(save().expedition).toBe(3);
    expect(book.canadaRank).toBe(1);
    expect(document.querySelector('#hud-panel .choices .primary')?.getAttribute('data-act')).toBe('canada');
    expect(save().raids).toEqual([1, 2, 1, 3]);
    expect(save().cleared).toEqual(['US-DC#6']);
    expect(book.isUnlocked('challenge', 'CA-ON', 7, OTTAWA_ID)).toBe(false);
    expect(document.querySelectorAll('#hud-panel .op-ribbons .earned')).toHaveLength(3);
  }, 120000);
  it('gives a D.C.-only career ground command, including the canal alternative', async () => {
    const { s, b, c } = await deploy([]);
    expect(c.rank).toBe(1);
    expect(c.practice).toBe(false);
    expect(c.reject('strafe')).toBeTruthy();
    expect(s.redirect('radio')).toBe(true);
    step(6);
    expect(b.river).toBeGreaterThan(5);
    expect(s.w.town.ottawaLocks!.tripped).toBe(8);
    expect(c.charges).toBe(9);
    step(150);
    expect(s.redirect('radio')).toBe(false);
    expect(b.bridges).toBe(0);
    expect(s.redirect('target')).toBe(false);
    for (let i = 0; i < 5; i++) {
      const q = c.aims(internal.dozer)[0];
      expect(c.issue({ ...q, angle: 0, kind: 'marine' })).toBe(true);
      step(264);
    }
    expect(b.isolated).toBe(true);
    expect(b.survivors.length).toBeLessThanOrEqual(3);
    expect(b.arrival).toBeGreaterThan(0);
    expect(s.redirect('target')).toBe(false);
    expect(s.redirect('column')).toBe(true);
    expect(b.concentration).toBe('west');
    step(145);
    expect(s.redirect('tail')).toBe(true);
    expect(b.concentration).toBe('cover');
    step(180);
    expect(b.reinforcements).toBe(0);
  }, 120000);
  it('makes a new save a full practice fleet with no career medals', async () => {
    const { c, book, b, s } = await deploy([], false);
    expect(c.rank).toBe(5);
    expect(c.practice).toBe(true);
    expect(book.recordExpedition(3)).toBe(false);
    expect(book.ottawaMedals).toBe(0);
    expect(c.reject('stealth')).toContain('Airspace closed');
    for (let i = 0; i < 5; i++) {
      const q = c.aims(internal.dozer)[0];
      expect(c.issue({ ...q, angle: 0, kind: 'marine' })).toBe(true);
      step(263);
    }
    expect(b.isolated).toBe(false);
    step(370);
    expect(b.reinforcements).toBe(2);
    expect(c.reject('stealth')).toBe('');
    expect(s.redirect('radio')).toBe(true);
    step(165);
    expect(c.issue({ ...b.gun, kind: 'veto', angle: 0 })).toBe(true);
    expect(s.warning).toBeFalsy();
    expect(b.shots.every((q) => q.friendly || q.age >= q.duration)).toBe(true);
  }, 120000);
});
