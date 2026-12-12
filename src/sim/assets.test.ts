import { describe, expect, it } from "vitest";
import { ParticlePool } from "../fx/particles";
import { resetPropIds, spawnAsset } from "../world/catalog";
import { createTown } from "../world/town";
import { applyAssetHit, destroyProp } from "./assets";
import { stepTrees } from "./trees";
import { totalDebrisMass } from "./debris";
import { getAsset } from "../world/catalog";
import { validateTown } from "../world/districts";

describe("catalog destruction", () => {
  it("removes collision after an asset is destroyed", () => {
    resetPropIds();
    const town = createTown();
    const mailbox = spawnAsset("mailbox", town.spawnX + 3, town.spawnY);
    town.props.push(mailbox);
    const particles = new ParticlePool();
    destroyProp(town, mailbox, particles, [], town.spawnX, town.spawnY);
    expect(mailbox.broken).toBe(true);
    expect(town.props.filter((p) => !p.broken && p.id === mailbox.id)).toHaveLength(0);
  });

  it("topples oak and pine with the catalog destruction path", () => {
    resetPropIds();
    const town = createTown();
    const oak = spawnAsset("oak", 8, 8);
    const pine = spawnAsset("pine", 12, 8);
    town.props.push(oak, pine);
    const particles = new ParticlePool();
    destroyProp(town, oak, particles, [], 6, 8);
    destroyProp(town, pine, particles, [], 10, 8);
    expect(oak.broken).toBe(true);
    expect(pine.broken).toBe(true);
    for (let i = 0; i < 180; i++) stepTrees(town, 1 / 60, particles, []);
    expect(town.rubble.filter((r) => r.skin === "log")).toHaveLength(2);
  });

  it("fells a mature tree into one long log", () => {
    resetPropIds();
    const town = createTown();
    const tree = spawnAsset("mature-tree", 8, 8);
    town.props.push(tree);
    applyAssetHit(tree, 40, 1, 0);
    const before = town.rubble.length;
    const particles = new ParticlePool();
    destroyProp(town, tree, particles, [], 6, 8);
    expect(tree.broken).toBe(true);
    for (let i = 0; i < 180; i++) stepTrees(town, 1 / 60, particles, []);
    expect(town.rubble.length).toBeGreaterThan(before);
    expect(town.rubble.some((r) => r.skin === "log" && r.w > r.d * 3)).toBe(true);
  });

  it("rolls or crushes hay according to profile", () => {
    resetPropIds();
    const town = createTown();
    const round = spawnAsset("hay-bale-round", 10, 10);
    const square = spawnAsset("hay-bale-square", 14, 10);
    town.props.push(round, square);
    const mass0 = totalDebrisMass(town);
    destroyProp(town, round, new ParticlePool(), [], 9, 10);
    destroyProp(town, square, new ParticlePool(), [], 13, 10);
    expect(round.broken).toBe(true);
    expect(square.broken).toBe(true);
    expect(totalDebrisMass(town)).toBeGreaterThan(mass0);
    expect(town.rubble.some((r) => Math.hypot(r.vx, r.vy) > 0.5)).toBe(true);
  });

  it("explodes a propane tank but does not chain forever", () => {
    resetPropIds();
    const town = createTown();
    const a = spawnAsset("propane-tank", 12, 12);
    const b = spawnAsset("propane-tank", 13.2, 12);
    const c = spawnAsset("propane-tank", 14.4, 12);
    town.props.push(a, b, c);
    const events: { kind: string }[] = [];
    destroyProp(town, a, new ParticlePool(), events as never, 11, 12, 0);
    const blasts = events.filter((e) => e.kind === "blast").length;
    expect(blasts).toBeLessThanOrEqual(2);
    expect(a.broken).toBe(true);
    expect(getAsset("propane-tank").destruction).toBe("explosive");
  });

  it("accounts for new debris mass after dressing destruction", () => {
    const town = createTown({ district: "d10", seed: 5 });
    const particles = new ParticlePool();
    const before = totalDebrisMass(town);
    for (const p of town.props.slice(0, 6)) {
      if (!p.broken) destroyProp(town, p, particles, [], p.x - 1, p.y);
    }
    expect(totalDebrisMass(town)).toBeGreaterThanOrEqual(before);
    expect(validateTown(town).ok).toBe(true);
  });
});
