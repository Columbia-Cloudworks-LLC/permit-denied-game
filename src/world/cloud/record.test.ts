// @vitest-environment happy-dom
import { expect, it } from 'vitest';
import type { Building } from '../../structure/types';
import { CloudRecord } from './record';
import quotes from './quotes.json';
import people from './portraits.json';

it('links every rotating excerpt, preserves its speaker and date in pause, and cleans up between visits', () => {
  const root = document.createElement('div');
  root.innerHTML = '<section class="pause-open"><aside class="cloud-report"><h3>Clearwater</h3></aside></section>';
  document.body.append(root);
  const read = new Set<string>();
  const locations = Object.keys(quotes) as (keyof typeof quotes)[];
  const buildings = locations.map((name) => ({ name }) as Building);
  const max = Math.max(...Object.values(quotes).map((q) => q.length));
  for (let visit = 0; visit < max; visit++) {
    const record = new CloudRecord(buildings, () => true);
    const play = () => record.render(root, 'play', 40, false);
    play();
    expect(record.history).toHaveLength(0);
    record.step(1 / 60);
    expect(record.history).toHaveLength(locations.length);
    play();
    expect(root.querySelector('.cloud-record:not([hidden])')).toBeNull();
    record.step(0.42);
    for (const place of locations) {
      play();
      const card = root.querySelector<HTMLElement>('.cloud-record:not([hidden]) .divine-message')!;
      const pool = quotes[place],
        q = pool[visit % pool.length];
      const link = card.querySelector('a')!;
      const speaker = people.find((p) => p.id === q.by)!;
      expect(card.querySelector('strong')!.textContent).toBe(speaker.name);
      expect(card.querySelector('img')!.src).toContain(q.by + '.jpg');
      expect(link.firstChild!.textContent).toBe('\u201c' + q.text + '\u201d');
      expect(link.getAttribute('href')).toBe(q.source);
      expect(link.rel).toContain('noopener');
      expect(link.target).toBe('_blank');
      expect(link.querySelector('time')!.textContent).toBe(q.date);
      expect(link.querySelector('time')!.getAttribute('datetime')).toMatch(/^20\d\d-(0[1-9]|1[0-2])$/);
      read.add(q.text);
      card.querySelector('button')!.click();
      record.step(1 / 60);
    }
    expect(record.current).toBeUndefined();
    record.render(root, 'pause', 40, false);
    root.querySelector<HTMLButtonElement>('.record-open')!.click();
    const book = root.querySelector('dialog')!;
    expect(book.open).toBe(true);
    expect(book.querySelectorAll('.record-page')).toHaveLength(locations.length);
    expect(book.querySelectorAll('details a[href*="commons.wikimedia.org"]')).toHaveLength(people.length);
    expect(book.querySelector('article a')!.getAttribute('href')).toBe(record.history.at(-1)!.quote.source);
    record.destroy();
    expect(root.querySelector('dialog, .record-open, .cloud-record')).toBeNull();
  }
  expect(read.size).toBe(Object.values(quotes).flat().length);
  root.remove();
});

it('retires a read excerpt when the next, unquoted house falls', () => {
  const lab = { name: 'CLOSED COMPUTER LAB' } as Building;
  const house = { name: 'HOUSE FOR SALE' } as Building;
  const hit = new Set([lab]);
  const record = new CloudRecord([lab, house], (b) => hit.has(b));
  record.step(3.4);
  expect(record.current?.place).toBe(lab.name);
  hit.add(house);
  record.step(1 / 60);
  expect(record.current).toBeUndefined();
  expect(record.history).toHaveLength(1);
});

it('clears the impact, gives a short queue priority and holds on deliberate hover', () => {
  const root = document.createElement('div');
  document.body.append(root);
  const first = { name: 'HUMAN EXPERIENCE CENTER' } as Building,
    second = { name: 'PROMPT ROUTING' } as Building;
  const down = new Set([first]);
  const record = new CloudRecord([first, second], (b) => down.has(b));
  const tick = (dt: number) => {
    record.step(dt);
    record.render(root, 'play', 50, false);
  };
  const text = () => root.querySelector('.cloud-record:not([hidden]) small')?.textContent;
  tick(0.41);
  expect(text()).toBeUndefined();
  tick(0.02);
  expect(text()).toBe(first.name);
  const panel = root.querySelector<HTMLElement>('.cloud-record')!;
  panel.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse' }));
  tick(25);
  expect(text()).toBe(first.name);
  panel.dispatchEvent(new PointerEvent('pointerleave'));
  tick(3.5);
  down.add(second);
  tick(0.05);
  expect(text()).toBe(first.name);
  tick(0.39);
  expect(text()).toBe(second.name);
  expect(record.history).toHaveLength(2);
  tick(26);
  expect(text()).toBeUndefined();
  record.destroy();
  root.remove();
});

it('leaves room for the second impact even when the first quote is about to expire', () => {
  const first = { name: 'HUMAN EXPERIENCE CENTER' } as Building;
  const second = { name: 'PROMPT ROUTING' } as Building;
  const lost = new Set([first]);
  const record = new CloudRecord([first, second], (b) => lost.has(b));
  const root = document.createElement('div');
  record.render(root, 'play', 0, false);
  record.step(0.42);
  const duration = Math.min(14, 2.6 + record.history[0].quote.text.split(/\s+/).length * 0.23);
  record.step(duration - 0.12);
  lost.add(second);
  record.step(0.25);
  expect(record.current?.place).toBe(first.name);
  record.step(0.18);
  expect(record.current?.place).toBe(second.name);
  record.destroy();
});
