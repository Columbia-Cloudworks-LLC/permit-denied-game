import { ISO_W } from "../game/constants";
import { Graphics } from "pixi.js";
import { afterEach, describe, expect, it } from "vitest";
import { campaignEligible } from "../world/campaignPlacement";
import { getAsset, spawnAsset } from "../world/catalog";
import { RESIDENTIAL_ASSETS } from "../world/residentialAssets";
import type { SeasonId } from "../world/season";
import { discoverYardAssets } from "../world/yardCatalog";
import { drawCatalogProp } from "./assets";
import { illuminate, NEUTRAL_SUN, setSunlight, sunlightFor } from "./lighting";
import { PAL } from "./palette";
import { drawResidential } from "./residentialDraw";

function render(id: string, season: SeasonId, quarter = 0, variant = 0, run?: number) {
  const def = getAsset(id);
  const { w, d } = def.footprint;
  const size = quarter % 2 ? { w: d, d: run ?? w } : { w: run ?? w, d };
  const p = spawnAsset(id, -size.w / 2, -size.d / 2, quarter * Math.PI / 2, variant, size);
  const g = new Graphics();
  drawCatalogProp(g, Object.freeze(p), season);
  const colors = g.context.instructions.filter(cmd => cmd.action === "fill" || cmd.action === "stroke")
    .map(cmd => (cmd.data as { style: { color: number } }).style.color);
  const { width, height, x, y } = g.getLocalBounds();
  g.destroy({ context: true });
  return { colors, width, height, x, y };
}

afterEach(() => setSunlight(NEUTRAL_SUN));

describe("residential models", () => {
  it("registers every miniature for the asset yard and campaign without adding cash, hazards or fuses", () => {
    const yard = new Set(discoverYardAssets().map(a => a.id));
    for (const def of RESIDENTIAL_ASSETS) {
      expect(getAsset(def.id)).toBe(def);
      expect(yard.has("prop:" + def.id), def.id).toBe(true);
      expect(campaignEligible(def.campaign, "suburb", { zone: "residential" })).toBe(true);
      expect(def.cash + def.trackHazard + def.explodeDamage).toBe(0);
      expect(def.fireball).toBeUndefined();
    }
  });

  it("paints every variant and season with finite geometry on both street axes", () => {
    const seasons = ["summer", "winter", "spring", "autumn"] as const;
    for (const def of RESIDENTIAL_ASSETS) {
      for (let i = 0; i < Math.max(def.variants, 4); i++) {
        const { width, height, x, y, colors } = render(def.id, seasons[i % 4], i % 4, i);
        expect([width, height, x, y, ...colors].every(Number.isFinite), def.id).toBe(true);
        expect(width * height, def.id).toBeGreaterThan(0);
        expect(colors.length, def.id).toBeGreaterThan(1);
      }
    }
    const g = new Graphics();
    expect(drawResidential(g, spawnAsset("mailbox", 0, 0), "summer")).toBe(false);
    expect(g.context.instructions).toHaveLength(0);
    g.destroy({ context: true });
  });

  it("keeps boundary posts connected as run length and orientation change", () => {
    for (const id of ["privacy-fence", "picket-fence", "weathered-fence", "rail-fence", "stone-wall"]) {
      for (const run of [1.4, 2.6, 3.3]) {
        const a = render(id, "summer", 0, 0, run);
        const b = render(id, "summer", 1, 0, run);
        const width = render(id, "summer", 0, 0, run + 1).width;
        expect(a.width, id).toBeCloseTo(b.width, 2);
        expect(width - a.width, id).toBeCloseTo(ISO_W, 2);
      }
    }
  });

  it("covers cold-weather water and beds and folds the umbrella while keeping the heated tub open", () => {
    const ring = illuminate(0xff743c, .58);
    expect(render("yard-pool", "summer").colors).toContain(ring);
    expect(render("yard-pool", "winter").colors).not.toContain(ring);
    expect(render("raised-bed", "winter").colors).toContain(illuminate(PAL.roofSnow, .58));
    expect(render("hot-tub", "winter").colors).toContain(illuminate(0x38bfd8, .58));
    expect(render("patio-table", "winter").width).toBeLessThan(render("patio-table", "summer").width);
  });

  it("lights gable planes, curved pool walls and timber panels under the active sky", () => {
    const draw = (sky: "golden-hour" | "overcast") => {
      setSunlight(sunlightFor({ sun: { tint: 0xffffff, contrast: 1, shadow: PAL.shadow, shadowAlpha: .22 } },
        { light: 0xffffff, condition: "clear" }, "summer", sky));
      return ["garden-shed", "yard-pool", "privacy-fence"].map(id => render(id, "summer").colors);
    };
    const dusk = draw("golden-hour");
    draw("overcast").forEach((colors, i) => expect(colors).not.toEqual(dusk[i]));
  });
});
