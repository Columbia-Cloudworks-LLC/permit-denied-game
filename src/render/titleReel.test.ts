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
  root.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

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
  expect(clip.play).toHaveBeenCalledOnce();
  expect(clip.classList.contains('playing')).toBe(false);
  clip.dispatchEvent(new Event('playing'));
  expect(clip.classList.contains('playing')).toBe(true);
  for (const [seconds, place] of [[0, 'HOME YARD'], [6, 'TEXAS'], [13, 'BRIDGE'], [18, 'CHICAGO'], [19.9, 'HOME YARD']] as const) {
    clip.currentTime = seconds;
    clip.dispatchEvent(new Event('timeupdate'));
    expect(root.dataset.location).toContain(place);
  }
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
  await Promise.resolve();
  expect(video()).toBeNull();
  expect(poster().isConnected).toBe(true);
});
