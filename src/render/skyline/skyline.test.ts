import { Graphics } from "pixi.js";
import { expect, it } from "vitest";
import { defaultDebugView } from "../../debug/view";
import { ParticlePool } from "../../fx/particles";
import {
  createBuildingFromArchetype as make,
  stepStructures,
  applyCellDamage,
} from "../../structure/building";
import { floorIndex } from "../../structure/floorIndex";
import { roofCoverage } from "../../structure/roof";
import { getBuildingSurfaces } from "../buildingSurfaces";
import { interiorCmds } from "../interiorDraw";
import { storeys } from "../storeys";
import "../installStoreys";
import * as art from "./art";
import { court, crown, needle, plaza, wave, deco, pair, union, bank } from "./style";
import { roofLayout } from "./roof";
import { projection } from "./windows";
import { hasLanding } from "../offices/sections";
const towers = [court, crown, needle, plaza, wave, deco, pair, union];

it.each(towers)("renders every %s level, corner and roof without mutating its simulation", (id) => {
  const b = make(id, "VIEW", 13, 7),
    g = new Graphics();
  const scene = () =>
    JSON.stringify([b.cells, b.floorTiles, b.fixtures, b.roofs, b.rooftop, b.coreCollapse, b.visualRevision]);
  const original = scene();
  expect(storeys(b)?.has(b)).toBe(true);
  expect(b.coreCollapse!.floors).toHaveLength(b.floors);
  for (const s of getBuildingSurfaces(b).walls) {
    g.clear();
    expect(art.wall(g, b, s, 1, true)).toBe(true);
    expect(g.getLocalBounds().height).toBeGreaterThan(0);
  }
  for (const r of b.roofs) {
    g.clear();
    expect(roofCoverage(r)).toHaveLength(1);
    expect(art.panel(g, b, r, 0.5, true, false)).toBe(true);
    expect(art.panel(g, b, r, 1, false, true)).toBe(true);
    expect(Number.isFinite(g.getLocalBounds().height)).toBe(true);
  }
  for (let f = 0; f < b.floors; f++) {
    const view = { ...defaultDebugView(), roofs: false, reveal: true, maxFloor: f };
    const cmds = [...interiorCmds(b, 1, view), ...art.sections(b, view, () => 1, true)];
    const level = cmds.filter((c) => c.floor === f);
    expect(cmds.every((c) => c.floor <= f)).toBe(true);
    expect(level.some((c) => c.kind === "floor")).toBe(true);
    expect(
      level.some((c) => c.kind === "fixture"),
      id + " level " + f,
    ).toBe(true);
    g.clear();
    for (const c of level) c.run(g);
    expect(g.getLocalBounds().height).toBeGreaterThan(0);
    const band = b.coreCollapse!.floors[f];
    g.clear();
    art.shell(g, b, band, -0.43, 0.23);
    expect(g.getLocalBounds().height).toBeGreaterThan(0);
    g.clear();
    art.shell(g, b, band, -3, 0);
    expect(g.context.instructions).toHaveLength(0);
  }
  expect(scene()).toEqual(original);
  g.destroy();
});

it.each(towers)("cuts the entrance and a shaft panel out of %s one cell at a time", (id) => {
  const b = make(id, "CORNER", 2, 5),
    g = new Graphics(),
    fx = new ParticlePool();
  for (const f of [0, 6]) {
    const r = b.coreCollapse!.floors[f],
      gx = r.x + Math.floor(r.w / 2);
    const s = getBuildingSurfaces(b).walls.find(
      (v) => v.floor === f && v.dir === "south" && v.gx0 <= gx && gx <= v.gx1,
    )!;
    const c = b.grid[f][gx][s.gy0];
    const draw = (x: number) => {
      g.clear();
      art.wall(g, b, { ...s, gx0: x, gx1: x }, 1, true);
      return g.context.instructions.map((i) => (i.action === "texture" ? i.data.style : i.data.style.color));
    };
    const adjacent = draw(gx - 1),
      whole = draw(gx);
    expect(whole.length).toBeGreaterThan(0);
    applyCellDamage(b, c, c.maxHp * 0.48, 0, -1, fx, []);
    expect(draw(gx).length).toBeGreaterThan(0);
    expect(draw(gx)).not.toEqual(whole);
    applyCellDamage(b, c, 9999, 0, -1, fx, []);
    expect(draw(gx)).toEqual([]);
    expect(draw(gx - 1)).toEqual(adjacent);
  }
  g.destroy();
});
it.each([needle, plaza, crown, deco, union])(
  "retires the actual %s core piers and all standing rooms during a drop",
  (id) => {
    const b = make(id, "CORE", 0, 0),
      g = new Graphics(),
      fx = new ParticlePool();
    const supports = b.cells.filter((c) => c.coreSupport);
    expect(supports.length).toBeGreaterThan(0);
    for (const c of supports) {
      g.clear();
      art.support(g, b, c, 1);
      expect(g.context.instructions.length).toBeGreaterThan(0);
      applyCellDamage(b, c, 9999, 0, -1, fx, []);
      g.clear();
      art.support(g, b, c, 1);
      expect(g.context.instructions).toHaveLength(0);
    }
    for (let i = 0; i < 90; i++) stepStructures([b], 1 / 60, fx, []);
    expect(b.coreCollapse!.phase).toBe("falling");
    expect(art.sections(b, defaultDebugView(), () => 1, true)).toHaveLength(0);
    g.destroy();
  },
);
it.each(towers)("drops %s suite contents on loss of the slab and checks the next landing", (id) => {
  const b = make(id, "SECTION", 1, 3),
    f = 6,
    tiles = floorIndex(b),
    { x, y } = bank(b, f);
  const view = { ...defaultDebugView(), maxFloor: f };
  const draw = () => art.sections(b, view, () => 1, true);
  expect(draw().some((c) => c.kind === "fixture")).toBe(true);
  expect(b.fixtures.every((q) => q.floor < 3)).toBe(true);
  expect(hasLanding(b, x - 1, y, f)).toBe(true);
  tiles.at(f + 1, x - 1, y)!.state = "gone";
  expect(hasLanding(b, x - 1, y, f)).toBe(false);
  for (const q of tiles.byFloor[f]) q.state = "gone";
  expect(draw()).toHaveLength(0);
});
it.each([needle, pair, deco])(
  "keeps %s pinnacles clear of mechanical equipment and loses them with the host",
  (id) => {
    for (const x of [1, 17, 41]) {
      const b = make(id, "ROOF", x, 7),
        g = new Graphics(),
        f = b.floors - 1,
        t = b.coreCollapse!.floors[f];
      const { reserved, peaks } = roofLayout(b);
      expect(peaks).toHaveLength(id === deco ? 1 : 2);
      for (const { u, v } of peaks) {
        const gx = u + t.x,
          gy = v + t.y;
        expect(reserved.has((f * b.d + gy) * b.w + gx)).toBe(false);
        const r = b.roofs.find(
          (q) => q.floor === f && roofCoverage(q).some((c) => c.gx === gx && c.gy === gy),
        )!;
        g.clear();
        art.panel(g, b, r, 1, false, true);
        expect(g.getLocalBounds().height).toBeGreaterThan(86);
        r.state = "gone";
        g.clear();
        expect(art.panel(g, b, r, 1, false, true)).toBe(false);
        expect(g.context.instructions).toHaveLength(0);
        expect(roofLayout(b).peaks).toEqual(peaks);
      }
      g.destroy();
    }
  },
);
it("varies balcony profiles with the plan and returns to shallow edge depths", () => {
  expect(projection(wave, 7, 3, 7, true)).not.toBe(projection(wave, 8, 3, 7, true));
  expect(projection(wave, 7, 7, 7, true)).toBe(projection(wave, 7, 0, 7, false));
  expect(projection(crown, 8, 1, 6, true)).toBeGreaterThan(projection(crown, 8, 2, 6, true));
});
