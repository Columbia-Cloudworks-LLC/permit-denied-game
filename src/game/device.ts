/** Presentation only. The simulation still runs at 60 Hz. */
export const DISPLAY = {
  standard: { density: 2, fps: 0 },
  balanced: { density: 1.5, fps: 60 },
  saver: { density: 1, fps: 30 },
} as const;
export type DisplayMode = keyof typeof DISPLAY;

export function displayMode(value: string | null): DisplayMode {
  return value && Object.hasOwn(DISPLAY, value) ? value as DisplayMode : 'standard';
}

/** Request once per active stretch. Return a late grant if already paused. */
export class ScreenAwake {
  private active = false;
  private lock?: WakeLockSentinel;
  private pending = false;

  set(active: boolean): void {
    if (active === this.active) return;
    this.active = active;
    if (!active) {
      void this.lock?.release().catch(() => {});
      this.lock = undefined;
    } else if (navigator.wakeLock && !this.pending) {
      void this.acquire();
    }
  }

  private async acquire(): Promise<void> {
    this.pending = true;
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (this.active) this.lock = lock;
      else await lock.release();
    } catch { /* Power saving or browser policy can deny the request. */ }
    finally { this.pending = false; }
  }
}

/** A wall can generate many contacts in a single frame. */
export class Haptics {
  private next = 0;

  pulse(kind: 'blade' | 'impact'): void {
    const now = performance.now();
    if (now < this.next || document.hidden || !navigator.vibrate) return;
    this.next = now + 180;
    try { navigator.vibrate(kind === 'blade' ? 14 : 32); } catch { /* Optional hardware. */ }
  }
}
