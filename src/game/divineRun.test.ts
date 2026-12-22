import { describe, expect, it } from 'vitest';
import { CareerStore, normalizeProfile } from './career';
import { DivineRun, acts, sum } from './divineRun';
import { emptyDivine, readDivine, retributionFor, speakers, type Points, type Speaker } from './retribution';
import { offended, punishment } from './divineDialogue';

const point = (speaker: Speaker, props: Partial<Points> = {}): Points => ({
  speaker,
  origin: 'Philadelphia, PA',
  wait: 1,
  left: 5,
  count: 1,
  joke: 0,
  ...props,
});
const saved = (...groups: Points[]) => ({ ...emptyDivine(), seed: 12345, groups });
function next(run: DivineRun, limit = 1500) {
  for (let i = 0; i < limit; i++) {
    const event = run.step(false);
    if (event) return { event, delay: i + 1 };
  }
  throw Error('Missing encounter');
}
const win = (run: DivineRun) => run.win(() => {});

describe('Divine Retribution', () => {
  it('uses authored identities and leaves secular lookalikes alone', () => {
    for (const id of [
      'church-onion',
      'painted-church',
      'st-louis-cathedral',
      'cecilia-twin-spire-cathedral',
      'josaphat-dome-basilica',
    ])
      expect(retributionFor(id)).toBe('Jesus');
    expect(retributionFor('synagogue-rowhouse')).toBe('Yahweh');
    expect(retributionFor('mosque-storefront')).toBe('Allah');
    for (const id of ['mission-hall', 'city-hall', 'churchyard', 'temple-front'])
      expect(retributionFor(id)).toBeUndefined();
  });

  it('loads old careers, validates malformed points, and groups identical rolls', () => {
    expect(normalizeProfile({ version: 1, walletBalance: 350 }).retribution).toEqual(emptyDivine());
    const p = point('Jesus');
    expect(
      readDivine(
        saved(
          p,
          p,
          { ...p, count: 0 },
          { ...p, left: 0 },
          { ...p, wait: 6 },
          { ...p, joke: 20 },
          { ...p, count: 1.5 },
          { ...p, speaker: 'fake' as Speaker },
        ),
      ).groups,
    ).toEqual([{ ...p, count: 2 }]);
  });

  it('saves earnings immediately, discards provisional debits on exit and banks once on success', () => {
    let raw = '';
    const backend = {
      getItem: () => raw || null,
      setItem: (_: string, v: string) => {
        raw = v;
      },
    };
    const career = new CareerStore(backend);
    const a = new DivineRun(saved(point('Yahweh')), 5, false);
    a.earn('Allah', 'Cleveland, OH');
    career.update((p) => {
      p.retribution = a.snapshot();
    });
    const before = raw;
    expect(next(a).event.act).toBe('frog');
    expect(a.used).toBe(1);
    career.bank(123, 1, 0);
    expect(JSON.parse(raw).retribution).toEqual(JSON.parse(before).retribution);
    const b = new DivineRun(new CareerStore(backend).profile.retribution, 6, false);
    expect(b.counts()).toEqual({ Jesus: 0, Yahweh: 1, Allah: 1 });
    expect(next(b).event.point.origin).toBeTruthy();
    const after = win(b);
    expect(win(b)).toEqual(after);
    career.bank(456, 2, 0, 0, [], after);
    expect(new CareerStore(backend).profile.retribution).toEqual(after);
    expect(sum(new DivineRun(after, 7, false).counts())).toBe(1);
    career.reset();
    expect(new CareerStore(backend).profile.retribution).toEqual(emptyDivine());
  });

  it('a warning or stalled spawn never spends a point, even if the map finishes', () => {
    const run = new DivineRun(saved(point('Allah')), 8, false);
    for (let i = 0; i < 960 && !run.warning; i++) run.step(false);
    expect(run.warning).toBe('carpet');
    for (let i = 0; i < 121; i++) expect(run.step(true)).toBeUndefined();
    expect(run.used).toBe(0);
    expect(win(run).groups).toEqual([point('Allah', { left: 4 })]);
  });

  it('ages inherited points only, including a demolition during the winning step', () => {
    const run = new DivineRun(saved(point('Jesus', { wait: 5 })), 19, false);
    const fresh = run.earn('Jesus', 'Philadelphia, PA');
    const result = win(run);
    expect(result.groups).toContainEqual({ ...fresh, wait: Math.max(1, fresh.wait), left: 5 });
    expect(result.groups).toContainEqual(point('Jesus', { wait: 4, left: 4 }));
    run.earn('Allah', 'Overtime');
    expect(run.snapshot().groups.at(-1)?.left).toBe(5);
    for (let i = 0; i < 1200; i++) if (run.step(false)) throw Error('Post-win trigger');
  });

  it('keeps both the timing roll and the five real victories through repeated failures', () => {
    let save = saved(point('Yahweh', { wait: 5, count: 60 }));
    for (let i = 0; i < 4; i++) {
      const run = new DivineRun(save, i, false);
      for (let j = 0; j < 1000; j++) if (run.step(false)) throw Error('Early trigger');
      expect(run.snapshot()).toEqual(save);
      save = win(run);
      expect(save.groups[0].left).toBe(4 - i);
    }
    const fail = new DivineRun(save, 8, false);
    const { event, delay } = next(fail);
    expect(delay).toBeGreaterThanOrEqual(120);
    expect(delay).toBeLessThanOrEqual(240);
    expect(event.extras.Yahweh).toBe(59);
    expect(fail.snapshot()).toEqual(save);
    const retry = new DivineRun(save, 8, false);
    expect(retry.step(false, true)?.act).toBe('frog');
    expect(retry.used).toBe(60);
    expect(win(retry).groups).toHaveLength(0);
    expect(retry.cleared).toBe(60);
  });

  it('accounts for every last-tick miracle without aging a new point or clearing unplayed ones', () => {
    const run = new DivineRun(
      saved(point('Jesus', { left: 1, count: 40 }), point('Allah', { left: 1, count: 8 }), point('Yahweh')),
      1,
      false,
    );
    run.earn('Jesus', 'Austin, TX');
    let calls = 0;
    const result = run.win((v) => {
      expect(v).toEqual({ Jesus: 40, Allah: 8, Yahweh: 0 });
      calls++;
    });
    expect(calls).toBe(1);
    expect(run.quick).toEqual(48);
    expect(result.groups.map((g) => g.left)).toEqual([4, 5]);
  });

  it('reserves the third distinct turn for Intervention once, with regular spacing and no extra debit', () => {
    const run = new DivineRun(
      saved(...speakers.map((s, i) => point(s, { left: i + 2 })), point('Jesus', { left: 5 })),
      42,
      false,
    );
    const first = next(run);
    expect(first.event.act).toEqual('rapture');
    expect(first.delay).toBeGreaterThanOrEqual(480);
    expect(first.delay).toBeLessThanOrEqual(960);
    const second = next(run);
    expect(second.delay).toBeGreaterThanOrEqual(1080);
    expect(second.delay).toBeLessThanOrEqual(1440);
    expect(second.event.act).toBe('frog');
    expect(next(run).event.act).toBe('intervention');
    expect(run.used).toBe(3);
    expect(sum(run.counts())).toBe(1);
    expect(run.snapshot().groups).toHaveLength(4);
    expect(next(run).event.act).toBe('rapture');
    expect(win(run).groups).toHaveLength(0);
  });

  it('all five gags rotate per voice and the setup stays paired to the original town', () => {
    for (const speaker of speakers) {
      const run = new DivineRun(undefined, 124, true);
      const choices = Array.from({ length: 5 }, () => run.earn(speaker, 'Austin, TX'));
      expect(new Set(choices.map((p) => p.joke % 5)).size).toEqual(5);
      expect(choices.every((p) => p.wait === 0)).toBe(true);
      expect(punishment(choices[0], acts[speaker][0]).text).toContain('Austin');
      expect(offended(choices[0]).origin).toBe('Austin, TX');
      expect(new DivineRun(run.snapshot(), 87, true).earn(speaker, 'Austin, TX').joke).toBe(5);
    }
  });

  it('conserves every point across a long mix of delayed strikes, losses, reloads and short wins', () => {
    let save = emptyDivine();
    const balance = { Jesus: 0, Allah: 0, Yahweh: 0 };
    for (let i = 0; i < 100; i++) {
      const run = new DivineRun(save, 5000 + i, false);
      if (i < 95)
        for (let n = 0; n < (i * 7) % 9; n++) {
          const speaker = speakers[(i + n) % 3];
          run.earn(speaker, 'Austin, TX');
          balance[speaker]++;
        }
      const winThisRun = i % 4 !== 0 || i >= 95;
      for (let tick = 0; tick < (i % 4) * 750; tick++) {
        const strike = run.step(tick % 13 < 4);
        if (!strike || !winThisRun) continue;
        balance[strike.point.speaker]--;
        for (const name of speakers) balance[name] -= strike.extras[name];
      }
      save = winThisRun
        ? run.win((v) => {
            for (const name of speakers) balance[name] -= v[name];
          })
        : run.snapshot();
      expect(new DivineRun(JSON.parse(JSON.stringify(save)), 777, false).counts()).toEqual(balance);
    }
    expect(save.groups).toEqual([]);
  });

  it('replays the same choices and activation ticks without mutating the recording', () => {
    const live = new DivineRun(saved(...speakers.map((s, i) => point(s, { count: i + 1 }))), 44, false);
    const setup = JSON.stringify(live.start);
    const copy = new DivineRun(JSON.parse(setup), 44, false);
    expect(live.earn('Jesus', 'Cleveland, OH')).toEqual(copy.earn('Jesus', 'Cleveland, OH'));
    for (let i = 0; i < 5; i++) expect(next(live)).toEqual(next(copy));
    expect(JSON.stringify(live.start)).toBe(setup);
    expect(win(live)).toEqual(win(copy));
  });
});
