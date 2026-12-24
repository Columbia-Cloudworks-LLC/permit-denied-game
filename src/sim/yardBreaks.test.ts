import { describe, expect, it } from "vitest";
import { Graphics } from "pixi.js";
import { ParticlePool } from "../fx/particles";
import { availableTownValue } from "../game/campaignValue";
import { DEBRIS, SIM_DT } from "../game/constants";
import { drawDebris } from "../render/debrisDraw";
import { drawYardFootprint, drawYardSplash } from "../render/yardBreakDraw";
import type { WorldEvent } from "../structure/types";
import { createDozer, stepDozer } from "../vehicle/dozer";
import { getAsset, spawnAsset } from "../world/catalog";
import { restoreBay } from "../world/testYard";
import { createTown } from "../world/town";
import { destroyProp } from "./assets";
import { totalDebrisMass } from "./debris";
import { lightGroundFire } from "./fuse";
import { stepWorld } from "./worldSim";
import { MAX_YARD_BREAKS } from "./yardBreaks";

function emptyLot() {
  const town = createTown({ populate: t => t });
  const dozer = createDozer(3, 12, 0);
  const particles = new ParticlePool(), events: WorldEvent[] = [];
  return { town, dozer, particles, events };
}

describe("household demolition", () => {
  it("pushes through narrow fence panels from a standstill, breaks only touched sections and then breaches the pool", () => {
    const { town, dozer, particles } = emptyLot();
    const panel = (x: number, y: number) => spawnAsset("privacy-fence", x, y, Math.PI / 2, 1, { w: .18, d: 3 });
    const first = panel(4, 10.5), neighbor = panel(4, 13.5), second = panel(7, 10.5);
    const pool = spawnAsset("yard-pool", 10, 10.25);
    town.props.push(first, neighbor, second, pool);
    for (const p of town.props) p.residential = true;
    let cash = 0;
    const steps = new Map<string, number>();
    for (let i = 0; i < 300; i++) {
      stepDozer(dozer, { throttle: 1, steer: 0, blade: true }, SIM_DT);
      cash += stepWorld(town, dozer, particles, SIM_DT).cash;
      for (const [k, p] of Object.entries({ first, second, pool })) if (p.broken && !steps.has(k)) steps.set(k, i);
      if (pool.broken) break;
    }
    expect([...steps.keys()]).toEqual(["first", "second", "pool"]);
    expect(steps.get("first")).toBeLessThan(steps.get("second")!);
    expect(neighbor.hp).toBe(neighbor.maxHp);
    expect(cash).toBe(0);
    expect(town.yardBreaks).toHaveLength(1);
  });

  it("does not hit the empty corner of a circular vessel", () => {
    const { town, dozer, particles } = emptyLot();
    const pool = spawnAsset("yard-pool", 10, 10);
    town.props.push(pool);
    dozer.x = 8.9;
    dozer.y = 9.25;
    dozer.vx = 2;
    stepWorld(town, dozer, particles, SIM_DT);
    expect(pool.hp).toBe(pool.maxHp);
    expect(dozer.x).toBe(8.9);
  });

  it("excludes extra household trees from potential and collected cash", () => {
    const { town, particles, events } = emptyLot();
    const tree = spawnAsset("oak", 9, 9);
    const regular = spawnAsset("oak", 18, 9);
    tree.residential = true;
    town.props.push(tree, regular);
    expect(availableTownValue(town)).toBe(getAsset("oak").cash);
    expect(destroyProp(town, tree, particles, events, 7, 9)).toBe(0);
    expect(events.some(e => e.cash)).toBe(false);
    expect(destroyProp(town, regular, particles, events, 17, 9)).toBe(getAsset("oak").cash);
    expect(availableTownValue(town)).toBe(0);
  });

  it("douses nearby fire exactly once, dries up, and leaves no spill from a winter cover", () => {
    const { town, dozer, particles, events } = emptyLot();
    const pool = spawnAsset("yard-pool", 10, 10);
    lightGroundFire(town, 12, 12, .7);
    lightGroundFire(town, 24, 18, .7);
    destroyProp(town, pool, particles, events, 9, 12);
    expect(town.rubble.some(r => r.skin === "ladder")).toBe(true);
    expect(town.rubble.some(r => r.skin === "float")).toBe(true);
    expect(events.some(e => e.yardCue === "splash")).toBe(true);
    stepWorld(town, dozer, particles, SIM_DT);
    expect(town.hazards?.pools.map(p => p.x)).toEqual([24]);
    lightGroundFire(town, 12, 12, .7);
    stepWorld(town, dozer, particles, SIM_DT);
    expect(town.hazards?.pools).toHaveLength(2);
    for (let i = 0; i < 310; i++) stepWorld(town, dozer, particles, SIM_DT);
    expect(town.yardBreaks).toHaveLength(0);
    town.look = "winter";
    destroyProp(town, spawnAsset("yard-pool", 15, 10), particles, events, 9, 12);
    expect(town.yardBreaks).toHaveLength(0);
  });

  it("keeps a bounded list during mass destruction and respects the editor restore button", () => {
    const { town, particles } = emptyLot();
    for (let i = 0; i < 140; i++) destroyProp(town, spawnAsset("yard-pool", 10, 10), particles, [], 9, 12);
    expect(town.yardBreaks).toHaveLength(MAX_YARD_BREAKS);
    expect(town.rubble.length).toBeLessThanOrEqual(DEBRIS.remnantCap + DEBRIS.fragmentCap);
    const yard = createTown({ testMap: { kind: "asset", assetId: "prop:yard-pool", variant: 0 } });
    const bay = yard.yard!.bays[0]!;
    destroyProp(yard, bay.prop!, particles, [], 9, 12);
    expect(yard.yardBreaks).toHaveLength(1);
    restoreBay(yard, bay, particles);
    expect(yard.yardBreaks).toHaveLength(0);
    expect(yard.water).toBeUndefined();
    expect(yard.rubble).toHaveLength(0);
    expect(bay.prop!.broken).toBe(false);
  });

  it.each(["yard-pool", "hot-tub", "paddling-pool", "garden-shed", "greenhouse", "privacy-fence", "picket-fence",
    "weathered-fence", "rail-fence", "stone-wall", "trampoline", "patio-chair", "patio-table", "lounger", "flamingo", "recycling-bin",
    "flower-border", "planter", "raised-bed", "foundation-bed", "model-town", "yard-sale"])(
    "deterministically splits %s once into a few painted bodies with the original mass", id => {
      function impact() {
        const { town, particles, events } = emptyLot();
        const prop = spawnAsset(id, 11, 10, 0, 2);
        expect(destroyProp(town, prop, particles, events, 7, 10)).toBe(0);
        destroyProp(town, prop, particles, events, 7, 10);
        return town;
      }
      const town = impact();
      expect(town.rubble).toEqual(impact().rubble);
      expect(totalDebrisMass(town)).toBeCloseTo(getAsset(id).mass);
      expect(town.rubble.length).toBeGreaterThan(0);
      expect(town.rubble.length).toBeLessThanOrEqual(4);
      const g = new Graphics();
      for (const r of town.rubble) {
        const before = g.context.instructions.length;
        drawDebris(g, r);
        expect(g.context.instructions.length).toBeGreaterThan(before);
      }
      for (const e of town.yardBreaks ?? []) {
        e.age = .24;
        drawYardFootprint(g, e);
        if (e.radius > 0) drawYardSplash(g, e);
      }
      expect(Number.isFinite(g.bounds.width + g.bounds.height)).toBe(true);
      g.destroy();
    });
});
