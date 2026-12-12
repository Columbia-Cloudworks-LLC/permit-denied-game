import { afterEach, describe, expect, it } from "vitest";
import { Graphics } from "pixi.js";
import { carryDebugQuery, shouldInstallDebugBridge } from "../debug/bridge";
import { defaultDebugView } from "../debug/view";
import { FLOOR_Z } from "../game/constants";
import { createBuildingFromArchetype } from "../structure/building";
import { CLIMATES } from "../world/climate";
import { worldToScreen } from "../world/iso";
import { weatherPresetFor } from "../world/season";
import { shadowColumns } from "./buildingShade";
import { daylightPreset, NEUTRAL_SUN, setSunlight, sunlightFor, wallLight, type Daylight } from "./lighting";
import { clipToDeck, project, sweep } from "./shadowGeometry";
import { ShadowLayer } from "./shadowLayer";
import { Skyline, shadeFacade } from "./skyline";
import { getBuildingSurfaces } from "./buildingSurfaces";

const climate = CLIMATES.temperate;
const light = (preset: Daylight) => sunlightFor(climate, weatherPresetFor("summer", "clear", climate), "summer", preset);
const tower = () => createBuildingFromArchetype("union-tower", "TEST", 0, 0);

afterEach(() => setSunlight(NEUTRAL_SUN));

describe("daylight", () => {
  it("keeps the preset in session links without enabling the debug bridge", () => {
    const params = new URLSearchParams();
    carryDebugQuery(new URLSearchParams("daylight=golden-hour"), params);
    expect(daylightPreset(params.toString())).toBe("golden-hour");
    expect(shouldInstallDebugBridge(params.toString(), false)).toBe(false);
    expect(daylightPreset("?daylight=constructor")).toBe("default");
    expect(daylightPreset("?daylight=__proto__")).toBe("default");
  });

  it("changes key, cast length and lit face with the sky", () => {
    const presets: Daylight[] = ["early-morning", "morning", "midday", "late-afternoon", "golden-hour", "overcast", "default"];
    expect(new Set(presets.map(p => light(p).key)).size).toBe(presets.length);
    for (const p of presets) {
      const sun = light(p);
      const length = Math.hypot(sun.dx, sun.dy);
      expect(length * Math.tan(sun.elevation)).toBeCloseTo(1);
      expect(sun.dx * sun.x + sun.dy * sun.y).toBeCloseTo(-length);
      expect(sun.opacity).toBeLessThan(.5);
    }
    expect(light("overcast").opacity).toBeLessThan(light("midday").opacity * .3);
    expect(light("golden-hour").elevation).toBeLessThan(light("late-afternoon").elevation);
    const red = (face: "east" | "south") => wallLight(0xa69988, face) >> 16;
    setSunlight(light("morning"));
    expect(red("south")).toBeGreaterThan(red("east"));
    setSunlight(light("golden-hour"));
    expect(red("east")).toBeGreaterThan(red("south"));
  });

  it("clips a long equipment cast at deck edges and drops it entirely over a hole", () => {
    setSunlight(light("golden-hour"));
    const poly = sweep(0, 0, 1, 1, .6, 0, 4);
    const deck = { x0: -2, y0: 0, x1: 2, y1: 2, z: 3 };
    const cut = clipToDeck(poly, deck);
    expect(cut.length).toBeGreaterThan(2);
    expect(cut.every(p => Math.abs(p.x) <= 2 && p.y >= 0 && p.y <= 2)).toBe(true);
    expect(clipToDeck(poly, { ...deck, x0: 9, x1: 10 })).toEqual([]);
  });

  it("keeps an offscreen tower in view at its shadow tip at different zooms", () => {
    const layer = new ShadowLayer();
    setSunlight(light("golden-hour"));
    const tip = project(0, 0, 40);
    const screen = worldToScreen(tip.x, tip.y);
    for (const zoom of [.5, 1, 2]) {
      const camera = { viewW: 390, viewH: 844, camX: screen.x * zoom, camY: screen.y * zoom, zoom };
      expect(layer.visible(camera, 0, 0, 5, 5, 40)).toBe(true);
      expect(layer.visible(camera, 0, 0, 5, 5, 3)).toBe(false);
    }
    layer.root.destroy({ children: true });
  });

  it("preserves missing bays, inspection height and shrinking core shells without mutating simulation", () => {
    const b = tower(), rev = b.visualRevision;
    const heights = () => shadowColumns(b, 99).map(c => c.hi);
    expect(Math.max(...heights())).toBeCloseTo(b.floors * FLOOR_Z);
    expect(Math.max(...shadowColumns(b, 0).map(c => c.hi))).toBeCloseTo(FLOOR_Z);
    const before = shadowColumns(b, 0).length;
    b.cells.find(c => c.floor === 0)!.state = "gone";
    expect(shadowColumns(b, 0)).toHaveLength(before - 1);
    const core = b.coreCollapse!;
    core.phase = "falling";
    core.drop = 7.25;
    expect(Math.max(...heights())).toBeCloseTo(b.floors * FLOOR_Z - core.drop);
    core.phase = "settled";
    expect(heights()).toEqual([]);
    expect(b.visualRevision).toBe(rev);
  });

  it("reuses cached silhouettes until a revision and releases every expired drawing", () => {
    const b = tower(), layer = new ShadowLayer(), view = defaultDebugView();
    const render = () => { layer.structure(b, view, true, false); layer.submit(1); };
    render();
    const child = layer.root.children[0]!.children[0] as Graphics;
    const polygon = child.context.instructions[0];
    expect(polygon).toBeDefined();
    render();
    expect(child.context.instructions[0]).toBe(polygon);
    b.visualRevision++;
    render();
    expect(child.context.instructions[0]).not.toBe(polygon);
    layer.submit(1);
    expect(child.destroyed).toBe(true);
    expect(layer.root.children.every(c => !c.children.length)).toBe(true);
    layer.root.destroy({ children: true });
  });

  it("releases a shaded facade when its neighbouring tower settles", () => {
    const b = tower(), roof = b.coreCollapse!;
    const x = b.w * b.cellSize / 2 + NEUTRAL_SUN.dx * 16;
    const y = b.d * b.cellSize / 2 + NEUTRAL_SUN.dy * 16;
    const house = createBuildingFromArchetype("cottage", "HOUSE", x - 3, y - 3);
    const skyline = new Skyline([b, house]);
    const g = new Graphics();
    const draw = () => {
      skyline.update(99);
      g.clear();
      const receiver = skyline.forBuilding(house);
      for (const span of getBuildingSurfaces(house).walls) shadeFacade(g, house, span, 1, receiver);
      return receiver?.key;
    };
    const key = draw();
    expect(g.context.instructions.length).toBeGreaterThan(0);
    roof.phase = "settled";
    expect(draw()).not.toBe(key);
    expect(g.context.instructions).toEqual([]);
    g.destroy();
  });
});
