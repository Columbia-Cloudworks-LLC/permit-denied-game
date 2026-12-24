import { performance } from 'node:perf_hooks';
import { setTimeout as delay } from 'node:timers/promises';
import { afterEach } from 'vitest';

// Consecutive CPU-bound cases can run as one long chain of microtasks. Give
// the parent process a turn to acknowledge results, even with fake clocks.
let lastTurn = performance.now();
afterEach(async () => {
  if (performance.now() - lastTurn < 1000) return;
  await delay(15);
  lastTurn = performance.now();
});
