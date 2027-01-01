// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mountTitleReel } from './titleReel';

const root = document.createElement('section');
const poster = () => root.querySelector('img')!;
const video = () => root.querySelector('video');
let stop: () => void;
let still: EventTarget & { matches: boolean };

beforeEach(() => {
  vi.useFakeTimers();
  still = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal('matchMedia', () => still);
  vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('probably');
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  document.body.append(root);
  stop = mountTitleReel(root);
});

afterEach(() => {
  stop();
  root.replaceChildren();
  root.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function buffer(end: number) {
  const clip = video()!;
  Object.defineProperties(clip, {
    readyState: { value: 4, configurable: true },
    buffered: { value: { length: 1, start: () => 0, end: () => end }, configurable: true },
  });
  clip.dispatchEvent(new Event('progress'));
  if (!clip.classList.contains('decoded')) {
    clip.dispatchEvent(new Event('loadeddata'));
    expect(clip.play).not.toHaveBeenCalled();
    expect(clip.classList.contains('decoded')).toBe(true);
    vi.advanceTimersByTime(40);
  }
}

function paintPoster() {
  poster().dispatchEvent(new Event('load'));
  vi.advanceTimersByTime(40);
}

it('paints the poster before requesting a muted loop and follows the cut back to the yard', () => {
  expect(poster().getAttribute('src')).toBe('/atlas/title-poster.webp');
  expect(video()).toBeNull();
  poster().dispatchEvent(new Event('load'));
  vi.advanceTimersToNextFrame();
  expect(video()).toBeNull();
  vi.advanceTimersToNextFrame();
  const clip = video()!;
  expect(clip.muted && clip.loop && clip.playsInline).toBe(true);
  expect(clip.preload).toBe('auto');
  buffer(.3);
  clip.dispatchEvent(new Event('canplay'));
  expect(clip.play).not.toHaveBeenCalled();
  buffer(4.5);
  buffer(20);
  expect(clip.play).toHaveBeenCalledOnce();
  expect(clip.classList.contains('playing')).toBe(false);
  clip.dispatchEvent(new Event('playing'));
  expect(clip.classList.contains('playing')).toBe(true);
  for (const [seconds, place] of [[0, 'HOME YARD'], [6, 'HEAVY SHOP'], [13, 'JATO + SHAPED-CHARGE BLADE'], [18, 'CHICAGO'], [19.9, 'HOME YARD']] as const) {
    clip.currentTime = seconds;
    clip.dispatchEvent(new Event('timeupdate'));
    expect(root.dataset.location).toContain(place);
  }
});

it('cancels the first decoded frame before its deferred play', () => {
  paintPoster();
  const clip = video()!;
  clip.dispatchEvent(new Event('loadeddata'));
  vi.advanceTimersToNextFrame();
  stop();
  vi.advanceTimersByTime(40);
  expect(clip.play).not.toHaveBeenCalled();
  expect(video()).toBeNull();
});

it('buffers behind the permit intro and starts once when the stamp finishes', async () => {
  const paper = document.createElement('div');
  paper.className = 'permit-enter';
  root.append(paper);
  paintPoster();
  buffer(20);
  expect(video()!.play).not.toHaveBeenCalled();
  paper.classList.add('permit-ready');
  await vi.advanceTimersByTimeAsync(1);
  expect(video()!.play).toHaveBeenCalledOnce();
});

it('cancels a buffered start if the player leaves during the intro', async () => {
  const paper = document.createElement('div');
  paper.className = 'permit-enter';
  root.append(paper);
  paintPoster();
  buffer(20);
  stop();
  paper.classList.add('permit-ready');
  await vi.advanceTimersByTimeAsync(1);
  expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
  expect(video()).toBeNull();
});

it('never loads media in still mode and releases an active download when motion is reduced', () => {
  still.matches = true;
  paintPoster();
  expect(video()).toBeNull();
  still.matches = false;
  still.dispatchEvent(new Event('change'));
  const clip = video()!;
  still.matches = true;
  still.dispatchEvent(new Event('change'));
  expect(clip.hasAttribute('src')).toBe(false);
  expect(video()).toBeNull();
  expect(poster().isConnected).toBe(true);
});

it('cancels deferred loading on leaving the title', () => {
  poster().dispatchEvent(new Event('load'));
  vi.advanceTimersToNextFrame();
  stop();
  vi.advanceTimersByTime(40);
  window.dispatchEvent(new Event('online'));
  expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
  expect(root.childElementCount).toBe(0);
});

it('keeps the same poster on a decode failure', () => {
  const image = poster();
  paintPoster();
  video()!.dispatchEvent(new Event('error'));
  expect(video()).toBeNull();
  expect(poster()).toBe(image);
});

it('absorbs autoplay rejection without hiding the poster', async () => {
  vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValueOnce(new DOMException('Blocked', 'NotAllowedError'));
  paintPoster();
  buffer(20);
  await Promise.resolve();
  expect(video()).toBeNull();
  expect(poster().isConnected).toBe(true);
});
