import { describe, expect, it } from "vitest";
import { advanceSimulation, sweepSubsteps } from "./fixedStep";

describe("fixed step", () => {
  const dt = 1 / 60;

  it("presents every pose at 60 Hz with fractional timestamp jitter and keeps the signed remainder", () => {
    let acc = 0, last = 0;
    for (let i = 1; i <= 600; i++) {
      const stamp = i * dt + Math.sin(13 * i) * .00065;
      let steps = 0;
      const frame = advanceSimulation(acc + stamp - last, dt, 5, () => true, () => { steps++; });
      expect(steps).toBe(1);
      expect(frame.dropped).toBe(0);
      expect(frame.acc).toBeCloseTo(stamp - i * dt, 10);
      last = stamp;
      acc = frame.acc;
    }
  });

  it.each([30, 59.94, 75, 90, 120, 144, 165])("keeps real elapsed time at %s Hz", (hz) => {
    let acc = 0, ticks = 0;
    const n = Math.round(hz * 20);
    for (let i = 0; i < n; i++) {
      const frame = advanceSimulation(acc + 1 / hz, dt, 5, () => true, () => { ticks++; });
      expect(frame.dropped).toBe(0);
      acc = frame.acc;
    }
    expect(ticks * dt + acc).toBeCloseTo(n / hz, 9);
    expect(acc).toBeGreaterThanOrEqual(-.001000001);
    expect(acc).toBeLessThan(dt);
  });

  it("never reports an early tick as a negative drop and clears debt on pause", () => {
    const early = advanceSimulation(dt - .0006, dt, 1, () => true, () => {});
    expect(early.acc).toBeCloseTo(-.0006, 9);
    expect(early.dropped).toBe(0);
    expect(advanceSimulation(early.acc, dt, 5, () => false, () => {}).acc).toBe(0);
    const short = advanceSimulation(dt - .002, dt, 5, () => true, () => { throw Error('early'); });
    expect(short.acc).toBeCloseTo(dt - .002, 9);
  });

  it("runs the steps a frame owes and keeps the remainder", () => {
    let steps = 0;
    const out = advanceSimulation(dt * 2.5, dt, 5, () => true, () => { steps++; });
    expect(steps).toBe(2);
    expect(out.acc).toBeCloseTo(dt * 0.5, 9);
    expect(out.dropped).toBe(0);
  });

  it("drops what is still owed at the step limit", () => {
    let steps = 0;
    const out = advanceSimulation(dt * 9, dt, 5, () => true, () => { steps++; });
    expect(steps).toBe(5);
    expect(out.acc).toBe(0);
    expect(out.dropped).toBeCloseTo(dt * 4, 9);
  });

  it("stops catching up once the frame's simulation budget is spent", () => {
    // Each step costs 9 ms: the first always runs, the second passes the 12 ms budget.
    let clock = 0, steps = 0;
    const out = advanceSimulation(dt * 5, dt, 5, () => true, () => { steps++; clock += 9; }, 12, () => clock);
    expect(steps).toBe(2);
    expect(out.acc).toBe(0);
    expect(out.dropped).toBeCloseTo(dt * 3, 9);
  });

  it("keeps a sub-step remainder when the budget runs out with nothing more owed", () => {
    let clock = 0, steps = 0;
    const out = advanceSimulation(dt * 1.5, dt, 5, () => true, () => { steps++; clock += 30; }, 12, () => clock);
    expect(steps).toBe(1);
    expect(out.acc).toBeCloseTo(dt * 0.5, 9);
    expect(out.dropped).toBe(0);
  });

  it("stops at once when a step leaves play", () => {
    let playing = true, steps = 0;
    const out = advanceSimulation(dt * 4, dt, 5, () => playing, () => { steps++; playing = false; });
    expect(steps).toBe(1);
    expect(out).toEqual({ steps: 1, acc: 0, dropped: 0 });
  });
});

describe('sweep sub-steps', () => {
  it('keeps stock speeds on one step and splits rocket speeds so no sweep exceeds 0.45 of a cell', () => {
    expect(sweepSubsteps(8.6, 1 / 60, 1.15)).toBe(1);
    const n = sweepSubsteps(51.2, 1 / 60, 1.15);
    expect(n).toBeGreaterThan(1);
    expect((51.2 / 60) / n).toBeLessThanOrEqual(0.45 * 1.15);
    expect(sweepSubsteps(1e6, 1 / 60, 1.15)).toBe(4);
  });
});
