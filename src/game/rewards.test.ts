// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest';
import { RECORD_KEY, RecordBook, records, blankBook } from './recordBook';
import { clearRewards, finaleBonus, finishRewards, type RunReport } from './rewards';
import { JOB_NAMES, type JobKind } from './arcade';
import { openRecordTab } from '../render/recordPage';
import { journal } from './journal';

function run(job: JobKind, index = 1, score = 500): RunReport {
  return { county: { regionId: 'US-IL', index, weather: 'clear', mapSeed: 1 }, season: 'winter',
    elapsed: 52, won: true, eligible: true, payout: 140,
    arcade: { job, title: JOB_NAMES[job], score, status: '', bestMultiplier: 3, bestStreak: 7, chains: 1, structures: 2 },
    open: vi.fn(), sound: vi.fn() };
}

function result(report: RunReport) {
  const panel = document.createElement('div');
  panel.className = 'overlay show';
  panel.innerHTML = '<h2 id="result-heading"></h2><p></p>';
  finishRewards(report)!(panel);
  return panel;
}

beforeEach(() => {
  localStorage.clear();
  clearRewards();
});

it('leaves unreadable and future records untouched, recovers from a blocked read', () => {
  for (const raw of ['{', '{"version":2}', '{"version":1,"records":null}']) {
    localStorage.setItem(RECORD_KEY, raw);
    const session = new RecordBook();
    expect(session.save()).toBe(false);
    session.reset();
    expect(localStorage.getItem(RECORD_KEY)).toBe(raw);
  }
  localStorage.setItem(RECORD_KEY, JSON.stringify({ ...blankBook(), souvenirs: ['cow'] }));
  let blocked = true;
  const book = new RecordBook(() => { if (blocked) throw Error('private'); return localStorage; });
  book.data.souvenirs.push('office');
  expect(book.save()).toBe(false);
  blocked = false;
  expect(book.save()).toBe(true);
  expect(new RecordBook().data.souvenirs).toEqual(['office','cow']);
});

it('keeps conditions, jobs and failures distinct and skips all practice writes', () => {
  finishRewards({ ...run('big'), eligible: false, exhibit: { kind: 'cow', discovered: true } });
  expect(records.data).toEqual(blankBook());
  finishRewards(run('standard'));
  finishRewards({ ...run('standard', 1, 860), won: false, elapsed: 29 });
  finishRewards({ ...run('standard'), season: 'summer' });
  finishRewards(run('big'));
  expect(Object.keys(records.data.records)).toHaveLength(3);
  expect(new RecordBook().data.records['gn-4235980:standard:winter:clear']).toMatchObject({ time: 52, score: 860 });
  const tab = document.createElement('details');
  tab.dataset.ledger = 'gn-4235980';
  tab.open = true;
  openRecordTab(tab);
  expect(tab.textContent).toContain('Career');
  expect(tab.textContent).toContain('860 pts');
});

it('caps the finale credit and cannot award a trophy twice or lose it by skipping', () => {
  finishRewards(run('standard'));
  expect(finaleBonus('US-IL')).toBe(0);
  for (const job of ['big','wrecking'] as const) finishRewards(run(job));
  expect(finaleBonus('US-IL')).toBe(10);
  for (let i=2; i<7; i++) finishRewards(run('sweep', i));
  expect(finaleBonus('US-IL')).toBe(30);
  expect(finaleBonus('US-WI')).toBe(0);
  const panel = result(run('finale', 7));
  expect(panel.textContent).toContain('Golden filing cabinet');
  panel.querySelector('button')!.click();
  expect(panel.textContent).not.toContain('EXPIRED');
  finishRewards(run('finale', 7));
  expect(new RecordBook().data.souvenirs).toEqual(['office']);
});

it('offers a real destination once and sends saved cards to atlas favorites', () => {
  const report = run('standard');
  const first = result(report);
  const [visit, save] = first.querySelectorAll('.county-invite button');
  const next = records.data.sent[0];
  (visit as HTMLButtonElement).click();
  expect(report.open).toHaveBeenCalledWith(next);
  (save as HTMLButtonElement).click();
  expect(journal().favorites.has(next)).toBe(true);
  expect(result(report).querySelector('.county-invite')).toBeNull();
});
