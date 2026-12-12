import { Graphics } from "pixi.js";
import { describe, expect, it } from "vitest";
import { ParticlePool } from "../fx/particles";
import { drawCatalogProp } from "../render/assets";
import { propShade } from "../render/objectShade";
import { drawYardFootprint, drawYardRubble } from "../render/yardBreakDraw";
import { destroyProp } from "../sim/assets";
import { totalDebrisMass } from "../sim/debris";
import { fenceRun, gateClearance, parallelBoundary } from "./boundaries";
import { getAsset, spawnAsset } from "./catalog";
import type { Plan } from "./neighborhoods";
import { centered, overlaps, type Rect } from "./parcelSpace";
import { createTown } from "./town";

function parcel(axis = 0, x = 0, y = 0, width = 12, depth = 13) {
  const c = Math.round(Math.cos(axis * Math.PI / 2)), s = Math.round(Math.sin(axis * Math.PI / 2));
  const world = (u: number, v: number) => ({ x: x + c * u - s * v, y: y + s * u + c * v });
  return { axis, width, depth, world };
}

function place(f = parcel(), budget = 10, panels: Rect[] = [], occupied: Rect[] = [], fence = "chain-fence") {
  const clear = (box: Rect, _parking = false, gap = .09) => !occupied.some(q => overlaps(q, box, gap));
  const out: Plan[] = [];
  const n = fenceRun({ fence, seed: 42, maintenance: "ordinary" }, f, { occupied, panels, clear }, 1, budget,
    p => { out.push(p); occupied.push(p.box); });
  expect(n).toBe(out.length);
  expect(n).toBeLessThanOrEqual(budget);
  const seen = new Set(out.slice(0, 1));
  for (const p of seen) for (const q of out) if (overlaps(p.box, q.box, .03)) seen.add(q);
  expect(seen.size).toBe(n);
  for (const p of out) {
    expect(Math.max(p.box.w, p.box.d)).toBeGreaterThan(1.38);
    expect(occupied.some(q => q !== p.box && overlaps(q, p.box))).toBe(false);
  }
  return out;
}

describe("connected residential boundaries", () => {
  it.each([-2, -1, 0, 1])("wraps both corners and protects a walk-in opening on axis %i", axis => {
    const occupied: Rect[] = [];
    const plans = place(parcel(axis), 10, [], occupied);
    expect(plans.length).toBe(10);
    expect(new Set(plans.map(p => p.heading)).size).toBe(3);
    const gates = plans.filter(p => p.gate);
    expect(gates).toHaveLength(1);
    const p = gates[0]!;
    const free = gateClearance(p.box, p.heading, p.gate!);
    expect(occupied).toContainEqual(free);
    expect(Math.min(free.w, free.d)).toBeGreaterThanOrEqual(1);
    expect(plans.some(q => overlaps(q.box, free))).toBe(false);
  });

  it("shares the earlier pickets on The Deep End's offset edge, preserving the pool approach", () => {
    // Lot 14 and lot 15. Only part of their side returns overlaps in projection.
    const pickets = [centered(32.423, 42.46, .18, 3.09), centered(32.423, 45.55, .18, 3.09)];
    const plans = place(parcel(2, 39.86686, 53.1544, 12.67, 13.35), 7, pickets.slice(), [], "privacy-fence");
    const duplicate = centered(33.794, 40.9, .18, 1.7);
    expect(parallelBoundary(pickets[0], duplicate)).toBe(true);
    expect(parallelBoundary(duplicate, pickets[0])).toBe(true);
    expect(plans.some(p => pickets.some(q => parallelBoundary(p.box, q)))).toBe(false);
    expect(plans.some(p => overlaps(p.box, centered(44.4, 40.05, .1, .2)))).toBe(true);
    expect(plans.some(p => p.box.w < p.box.d && p.box.x < 39)).toBe(false);
  });

  it("keeps one physical owner whichever lot creates the common side first", () => {
    const a = parcel(), b = parcel(0, 12.7, -2);
    for (const [first, other] of [[a, b], [b, a]]) {
      const panels: Rect[] = [];
      const owns = place(first, 10, panels);
      const borrows = place(other, 10, panels);
      expect(owns.some(p => borrows.some(q => parallelBoundary(p.box, q.box)))).toBe(false);
      expect(borrows.some(p => p.box.w < p.box.d && p.box.x > 5 && p.box.x < 8)).toBe(false);
      expect(borrows).toHaveLength(7);
    }
  });

  it("handles a clipped rear and small budgets without an isolated segment", () => {
    for (let budget = 1; budget <= 9; budget++) {
      const plans = place(parcel(), budget, [], [centered(1, 12, 2, 2)], "stone-wall");
      expect(plans.length >= 2).toBe(budget >= 2);
      expect(plans.some(p => p.gate)).toBe(false);
    }
  });

  it.each(["chain-fence", "privacy-fence", "picket-fence", "rail-fence"])(
    "detaches a %s gate locally, once, with a broken hinge post", id => {
      const town = createTown({ populate: t => t });
      const p = spawnAsset(id, 10, 10, Math.PI / 2, 1, { w: getAsset(id).footprint.d, d: 1.86 });
      p.residential = true;
      p.gate = -1;
      const g = new Graphics();
      drawCatalogProp(g, p, "summer");
      propShade(g, p, "summer");
      const particles = new ParticlePool();
      for (let i = 0; i < 2; i++) expect(destroyProp(town, p, particles, [], 7, 10)).toBe(0);
      expect(town.rubble).toHaveLength(2);
      expect(totalDebrisMass(town)).toBeCloseTo(getAsset(id).mass);
      const leaf = town.rubble[0]!;
      expect(Math.abs(leaf.omega)).toBeGreaterThan(2);
      expect(leaf.skin === "wire").toBe(id === "chain-fence");
      expect(drawYardRubble(g, leaf)).toBe(true);
      expect(town.yardBreaks).toHaveLength(1);
      drawYardFootprint(g, town.yardBreaks![0]!);
      expect(Number.isFinite(g.bounds.width + g.bounds.height)).toBe(true);
      g.destroy({ context: true });
    });
});
