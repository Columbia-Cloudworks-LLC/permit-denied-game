import { describe, expect, it } from "vitest";
import { Intervals } from "./fieldMeter";

describe("tablet interval report", () => {
  it("uses all foreground samples and strict cutoffs, even when the display rounds up", () => {
    const times = new Intervals();
    for (const x of [NaN,Infinity,-3,0]) times.add(x);
    expect(times.summary()).toMatchObject({fps:0,frames:0,p99:0});
    for (let i=0; i<94; i++) times.add(16.6667);
    for (const x of [33.34,33.35,50,50.01,100,100.01]) times.add(x);
    expect(times.summary()).toMatchObject({frames:100, median:16.7, p95:33.3, p99:100,
      over33_34:5, over50:3, over100:1});
  });
  it("bounds storage while retaining a long stall in the mean", () => {
    const times = new Intervals();
    times.add(2000);
    expect(times.summary()).toMatchObject({seconds:2, fps:.5, p99:1000, over100:1});
  });
});
