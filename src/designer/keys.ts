const DRIVE_KEYS = new Set(['w', 'a', 's', 'd', ' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']);

/**
 * Keyboard state for the Test Smash sandbox, with the game's bindings: W/S or up/down drive,
 * A/D or left/right steer, Space holds the blade down. The editor keeps its own reader so the
 * game's input module is not shared between the two entries.
 */
export class Keys {
  private readonly down = new Set<string>();

  /** Start listening; returns the function that stops. Typing in a form field never drives. */
  attach(target: Window): () => void {
    const typing = (event: KeyboardEvent) =>
      event.target instanceof Element && !!event.target.closest('input, select, textarea');
    const onDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (!DRIVE_KEYS.has(key) || typing(event)) return;
      event.preventDefault();
      this.down.add(key);
    };
    const onUp = (event: KeyboardEvent) => {
      this.down.delete(event.key.toLowerCase());
    };
    const onBlur = () => this.reset();
    target.addEventListener('keydown', onDown);
    target.addEventListener('keyup', onUp);
    target.addEventListener('blur', onBlur);
    return () => {
      target.removeEventListener('keydown', onDown);
      target.removeEventListener('keyup', onUp);
      target.removeEventListener('blur', onBlur);
      this.reset();
    };
  }

  hold(key: string, on: boolean) {
    if (on) this.down.add(key);
    else this.down.delete(key);
  }
  reset(): void {
    this.down.clear();
  }

  private held(...keys: string[]): number {
    return keys.some((key) => this.down.has(key)) ? 1 : 0;
  }

  axis(): { throttle: number; steer: number } {
    return {
      throttle: this.held('w', 'arrowup') - this.held('s', 'arrowdown'),
      steer: this.held('d', 'arrowright') - this.held('a', 'arrowleft'),
    };
  }

  blade(): boolean {
    return this.down.has(' ');
  }
}
