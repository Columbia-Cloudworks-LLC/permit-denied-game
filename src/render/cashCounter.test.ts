// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest';
import './domTestShims';
import { CashCounter } from './cashCounter';

it('keeps the starting balance and allows an immediate gain after lighting the counter', () => {
  const root = document.createElement('div');
  const light = vi.fn();
  root.animate = light;
  const counter = new CashCounter(root);
  counter.reset(250);
  counter.light();
  expect(root.getAttribute('aria-label')).toBe('Cash: $250');
  expect(light).toHaveBeenCalledOnce();
  counter.update(375);
  expect(root.getAttribute('aria-label')).toBe('Cash: $375');
  expect(light).toHaveBeenCalledTimes(2);
  counter.reset();
});

it('leaves the counter still for reduced motion', () => {
  const root = document.createElement('div');
  const light = vi.fn();
  root.animate = light;
  const query = matchMedia('(prefers-reduced-motion: reduce)');
  vi.spyOn(query, 'matches', 'get').mockReturnValue(true);
  vi.spyOn(window, 'matchMedia').mockReturnValue(query);
  try {
    const counter = new CashCounter(root);
    counter.reset();
    counter.light();
    counter.update(125);
    expect(light).not.toHaveBeenCalled();
  } finally {
    vi.restoreAllMocks();
  }
});
