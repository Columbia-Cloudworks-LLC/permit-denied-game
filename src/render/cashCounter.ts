import { cashDigits, wheelDestination, wheelDigit } from './instrumentValues';

interface Wheel { reel: HTMLElement; shown: number; position: number; start: number; target: number; since: number; digit: number }

export class CashCounter {
  #wheels: Wheel[] = [];
  #balance = 0;
  #initialized = false;
  #frame = 0;
  #flashedAt = -Infinity;
  #reduced = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(private root: HTMLElement) {
    root.classList.add('cash-counter');
    root.setAttribute('role', 'img');
    document.addEventListener('visibilitychange', () => this.reset(this.#balance));
    this.#reduced.addEventListener('change', () => this.reset(this.#balance));
  }

  reset(balance = 0): void {
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    this.#initialized = false;
    this.update(balance);
  }

  update(cash: number): void {
    const balance = Math.max(0, Math.floor(cash));
    if (this.#initialized && balance === this.#balance) return;
    const digits = cashDigits(balance);
    const immediate = !this.#initialized || this.#reduced.matches || document.hidden;
    const direction = balance >= this.#balance ? 1 : -1;
    const now = performance.now();
    this.#balance = balance;
    this.root.setAttribute('aria-label', `Cash: $${balance.toLocaleString('en-US')}`);
    // Keep the live reel and punctuation layers attached across digit
    // boundaries. Only the new prefix needs layout on a large payout.
    if (!this.#wheels.length) {
      const dollar = document.createElement('span');
      dollar.className = 'cash-symbol'; dollar.textContent = '$'; dollar.setAttribute('aria-hidden', 'true');
      this.root.replaceChildren(dollar);
    }
    while (this.#wheels.length > digits.length) {
      this.#wheels.shift()!.reel.parentElement!.remove();
      if (this.#wheels.length % 3 === 0) this.root.children[1].remove();
    }
    while (this.#wheels.length < digits.length) {
      const n = this.#wheels.length;
      if (n && n % 3 === 0) {
        const comma = document.createElement('span');
        comma.className = 'cash-comma'; comma.textContent = ','; comma.setAttribute('aria-hidden', 'true');
        this.root.insertBefore(comma,this.root.children[1]);
      }
      const shell = document.createElement('span'), reel = document.createElement('span');
      shell.className = 'cash-wheel'; shell.setAttribute('aria-hidden', 'true');
      reel.className = 'cash-reel';
      for (let i=0; i<3; i++) {
        const cell = document.createElement('span');
        cell.append(document.createTextNode('0'));
        reel.append(cell);
      }
      shell.append(reel);
      this.root.insertBefore(shell,this.root.children[1] ?? null);
      this.#wheels.unshift({reel, shown:-1, position:0, start:0, target:0, since:now, digit:-1});
    }
    this.#wheels.forEach((wheel, i) => {
      const digit = Number(digits[i]);
      if (immediate) { wheel.position = wheel.start = wheel.target = digit; wheel.digit = digit; }
      else if (wheel.digit !== digit) {
        this.#sample(wheel, now);
        wheel.start = wheel.position;
        wheel.target = wheelDestination(wheel.position, digit, direction);
        wheel.since = now; wheel.digit = digit;
      }
      this.#draw(wheel);
    });
    this.#initialized = true;
    if (!immediate && direction > 0 && now - this.#flashedAt > 320) {
      this.#flashedAt = now;
      this.light();
    }
    if (!immediate && !this.#frame) this.#frame = requestAnimationFrame(this.#tick);
  }

  /** Lighting the instrument alone never changes the balance or throttles a gain. */
  light(): void {
    if (this.#reduced.matches || document.hidden) return;
    // Promote the wheel masks alongside the first visible glow. This
    // keeps their initial raster work out of the first balance change.
    this.root.classList.add('cash-lit');
    this.root.animate?.(
      // Fade the halo itself. Sweeping its blur through several kernel
      // sizes can stall the compositor on the first payout of a run.
      [{ filter: 'brightness(1.7) drop-shadow(0 0 6px #ffcf5c)', transform: 'scale(1.06)' },
        { filter: 'brightness(1) drop-shadow(0 0 6px #ffcf5c00)', transform: 'none' }],
      { duration: 420, easing: 'ease-out' },
    );
  }

  #sample(wheel: Wheel, now: number): void {
    const progress = Math.min(1, (now - wheel.since) / 350);
    wheel.position = wheel.start + (wheel.target - wheel.start) * (1 - (1 - progress) ** 3);
  }

  #draw(wheel: Wheel): void {
    const whole = Math.floor(wheel.position), fraction = wheel.position - whole;
    const shown = wheelDigit(whole);
    if (wheel.shown !== shown) {
      wheel.shown = shown;
      for (let i=0;i<3;i++) {
        wheel.reel.children[i].firstChild!.nodeValue = String(wheelDigit(shown+i-1));
      }
    }
    wheel.reel.style.transform = `translateY(${-100 * (1 + fraction) / 3}%)`;
  }

  #tick = (now: number): void => {
    this.#frame = 0;
    let moving = false;
    for (const wheel of this.#wheels) {
      this.#sample(wheel, now); this.#draw(wheel);
      moving ||= wheel.position !== wheel.target;
    }
    if (moving) this.#frame = requestAnimationFrame(this.#tick);
  };
}
