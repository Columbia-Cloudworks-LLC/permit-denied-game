import { Graphics } from "pixi.js";
import { afterEach, describe, expect, it } from "vitest";
import { ParticlePool } from "../fx/particles";
import { SIM_DT } from "../game/constants";
import { destroyProp } from "../sim/assets";
import { shakeTree, stepTrees } from "../sim/trees";
import { stepWorld } from "../sim/worldSim";
import type { WorldEvent } from "../structure/types";
import { createDozer, stepDozer } from "../vehicle/dozer";
import { spawnAsset } from "../world/catalog";
import type { Household } from "../world/household";
import { screenToWorld, worldToScreen } from "../world/iso";
import { dressCanopy, leafTone, stemLength } from "../world/residentialTrees";
import { createTown } from "../world/town";
import { NEUTRAL_SUN, setSunlight } from "./lighting";
import { crownAlpha, crownPlacement, drawResidentialTree } from "./residentialTrees";
import { WorldRenderer } from "./WorldRenderer";
import { PropPaintVersions } from "./assets";

const home: Household = {
  seed: 42, streetSeed: 0, community: "historic", maintenance: "ordinary",
  compact: false, interest: "ordinary", age: "mature", care: "usual", shared: false,
};

function yard(id = "mature-tree", old = true) {
  const town = createTown({ populate: t => t });
  const p = spawnAsset(id, 9.69, 11.69, 0, 0, { w: .62, d: .62 });
  p.parcelAligned = p.residential = true;
  dressCanopy(p, town, home, old);
  town.props.push(p);
  const particles = new ParticlePool(), events: WorldEvent[] = [];
  const step = (count: number) => {
    for (let i = 0; i < count; i++) stepTrees(town, SIM_DT, particles, events);
  };
  return { town, p, particles, events, step };
}

afterEach(() => setSunlight(NEUTRAL_SUN));

describe("residential trees", () => {
  it("reuses prop paint only while body, pose, canopy, movement and season match", () => {
    const { p } = yard();
    const stamps = new PropPaintVersions();
    const version = () => stamps.version(p, "summer");
    let last = version();
    for (const change of [
      () => p.x++, () => p.heading += .1, () => p.hp--, () => p.dark = true,
      () => p.pose.roll += .03, () => p.pose.crush += .05, () => p.pose.leanY += .2,
      () => p.crown!.radius++, () => p.crown!.sparse = !p.crown!.sparse,
      () => p.tree = { sway: 0, swayT: 0, dirX: 1, dirY: 0 },
      () => p.tree!.dirX = -1, () => p.tree!.fall = .3, () => p.tree!.shed = true,
    ]) {
      expect(version()).toBe(last);
      change();
      const changed = version();
      expect(changed).not.toBe(last);
      last = changed;
    }
    expect(stamps.version(p, "winter")).not.toBe(last);
    expect(stamps.version({ ...p }, "summer")).not.toBe(last);
  });

  it("grows independently of the collider and preserves old trees through redevelopment", () => {
    const { town, p } = yard();
    const veteran = p.crown!;
    dressCanopy(p, town, home, true);
    expect(p.crown).toEqual(veteran);
    expect(veteran.radius).toBeGreaterThan(2);
    expect(veteran.height).toBeGreaterThan(6);
    expect(veteran.girth).toBeLessThanOrEqual(p.w);
    expect(p.w).toBe(.62);
    const newHome = { ...home, age: "new" } as const;
    dressCanopy(p, town, newHome, true);
    expect(p.crown).toEqual(veteran);
    const sapling = spawnAsset("oak-sapling", p.x, p.y);
    dressCanopy(sapling, town, newHome, false);
    expect(sapling.crown?.stage).toBe("new");
    expect(sapling.crown!.height).toBeLessThan(veteran.height * .4);
    const box = spawnAsset("mailbox", 1, 2);
    dressCanopy(box, town, home, false);
    expect(box.crown).toBeUndefined();
  });

  it("keeps the blade clear of overhanging trees until the actual stem is struck", () => {
    const { town, p, particles } = yard();
    const dozer = createDozer(3, 12, 0);
    const adjacent = spawnAsset("oak", 7, 13.69, 0, 0, { w: .62, d: .62 });
    adjacent.parcelAligned = adjacent.residential = true;
    dressCanopy(adjacent, town, home, true);
    expect(adjacent.crown!.radius).toBeGreaterThan(2);
    town.props.push(adjacent);
    let cash = 0;
    for (let i = 0; i < 180 && !p.broken; i++) {
      stepDozer(dozer, { throttle: 1, steer: 0, blade: true }, SIM_DT);
      cash += stepWorld(town, dozer, particles, SIM_DT).cash;
    }
    expect(cash).toBe(0);
    expect(adjacent.hp).toBe(adjacent.maxHp);
    expect(p.broken).toBe(true);
    expect(p.tree?.dirX).toBeGreaterThan(.9);
  });

  it("fades only the canopy in front of the projected cab, with a continuous edge", () => {
    const { p } = yard();
    const at = crownPlacement(p);
    const screen = worldToScreen(at.x, at.y, at.z);
    const cab = screenToWorld(screen.x, screen.y, .66);
    const alpha = (d: number) => crownAlpha(p, at, { x: cab.x + d, y: cab.y - d });
    expect(alpha(0)).toBeLessThan(.1);
    expect(alpha(9)).toBe(1);
    expect(crownAlpha(p, at, { x: at.x + 1, y: at.y + 1 })).toBe(1);
    for (let d = 0; d < 5; d += .1) expect(alpha(d + .1) - alpha(d)).toBeLessThan(.15);
  });

  it("carries the canopy and shadow with the fall, then releases all standing graphics", () => {
    const { town, p, particles, events, step } = yard();
    const dozer = createDozer(3, 12, 0), renderer = new WorldRenderer();
    const { shadows } = renderer as unknown as { shadows: { direct: { keys(): string[] }; ao: { keys(): string[] } } };
    const bounds = () => {
      const g = new Graphics();
      drawResidentialTree(g, p, "summer", "shadow");
      const x = g.getLocalBounds().maxX;
      g.destroy({ context: true });
      return x;
    };
    renderer.layout(1280, 760, 0, 0);
    const draw = () => renderer.draw(town, dozer, particles, [], SIM_DT);
    try {
      draw();
      const at = crownPlacement(p), right = bounds();
      expect(destroyProp(town, p, particles, events, 7, 12)).toBe(0);
      step(60);
      draw();
      expect(renderer.submittedKeys()).toContain("crown:" + p.id);
      expect(shadows.direct.keys()).toContain("p" + p.id);
      expect(shadows.ao.keys()).toContain("p" + p.id);
      expect(crownPlacement(p).x).toBeGreaterThan(at.x + 2);
      expect(crownPlacement(p).z).toBeLessThan(at.z);
      expect(bounds()).toBeGreaterThan(right);
      step(80);
      draw();
      expect(renderer.submittedKeys()).not.toContain("crown:" + p.id);
      expect(renderer.submittedKeys()).not.toContain("prop:" + p.id);
      expect(shadows.direct.keys()).not.toContain("p" + p.id);
      expect(shadows.ao.keys()).not.toContain("p" + p.id);
      expect(town.trees?.moving).toHaveLength(0);
    } finally {
      renderer.invalidate();
      renderer.root.destroy({ children: true });
    }
  });

  it.each(["autumn", "winter"] as const)("drops matching litter and a correctly sized log in %s", look => {
    const { town, p, particles, events, step } = yard();
    town.look = look;
    const crown = p.crown!;
    destroyProp(town, p, particles, events, 7, 12);
    step(150);
    const log = town.rubble.find(r => r.skin === "log")!;
    expect(log.w).toBeCloseTo(stemLength(crown));
    expect(log.d).toBeCloseTo(crown.girth);
    expect(log.x - log.w / 2).toBeCloseTo(10);
    expect(log.tint).toBe(crown.bark);
    const leaves = town.rubble.filter(r => r.skin === "leaf");
    if (look === "winter") expect(leaves).toHaveLength(0);
    else {
      expect(leaves.length).toBeGreaterThan(0);
      expect(leaves.length).toBeLessThanOrEqual(4);
      expect(leaves.every(l => l.tint === leafTone(crown, look))).toBe(true);
    }
  });

  it("keeps evergreen needles through winter and releases the scaled fruit only once", () => {
    const { town, p } = yard("citrus-tree", false);
    const pine = spawnAsset("pine", 6, 5);
    dressCanopy(pine, town, home, false);
    expect(leafTone(pine.crown!, "winter")).toBeDefined();
    shakeTree(town, p, 1, 1, 0);
    shakeTree(town, p, 1, 1, 0);
    const fruit = town.rubble.filter(r => r.skin === "fruit");
    expect(fruit).toHaveLength(2);
    expect(fruit[0].elev).toBeCloseTo(p.crown!.height * 1.1 / 1.9);
  });
});
