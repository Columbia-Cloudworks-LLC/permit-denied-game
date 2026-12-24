/**
 * Run the fixed steps this frame owes. Stops immediately when a step opens a modal; paused
 * time never leaks into resume.
 *
 * Two caps keep a slow step from feeding on itself: at most `limit` steps, and no new step
 * once this frame has spent `budgetMs` simulating. Either way the time still owed is dropped,
 * so a collapse spike plays out a little slow instead of stretching every following frame.
 */
export function advanceSimulation(
  acc: number,
  dt: number,
  limit: number,
  playing: () => boolean,
  step: () => void,
  budgetMs = Infinity,
  now: () => number = () => performance.now(),
) {
  let steps = 0;
  let spent = false;
  const start = budgetMs < Infinity ? now() : 0;
  // Display timestamps straddle the fixed boundary (16.6 / 16.7 ms).
  // Accept an early boundary by at most 1 ms and carry the signed debt.
  // Never round the incoming delta or the accumulator. This avoids a
  // duplicate pose followed by a double tick, without speeding up time.
  const due = dt - Math.min(.001, dt * .06);
  while (playing() && acc >= due && steps < limit && !spent) {
    step();
    acc -= dt;
    steps++;
    spent = budgetMs < Infinity && now() - start >= budgetMs;
  }
  const capped = (steps === limit && acc >= 0) || (spent && acc >= dt);
  const dropped = playing() && capped ? acc : 0;
  return { steps, acc: !playing() || capped ? 0 : acc, dropped };
}

/**
 * Anti-tunneling: how many sub-steps a fixed step needs so the dozer never moves more than 0.45
 * of a cell per sweep. Drivetrain and rocket speeds would otherwise skip a thin wall in one tick.
 */
export function sweepSubsteps(speed: number, dt: number, cellSize: number, max = 4): number {
  const reach = Math.abs(speed) * dt;
  return Math.min(max, Math.max(1, Math.ceil(reach / (0.45 * cellSize))));
}
