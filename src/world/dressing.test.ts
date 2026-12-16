import { describe, expect, it } from "vitest";
import { createTown } from "./town";
import { DRESS_TEMPLATES, drivewayPatch, lotLocalToWorld, pickTemplate } from "./dressing";
import { Rng } from "../game/rng";
import { validateTown } from "./districts";
import { completeLot } from "./parcels";
import { meshQuadPolygon, projectPointToPolyline } from "./roads";
import type { GroundPatch, Lot } from "../structure/types";

function dressingSig(town: ReturnType<typeof createTown>): string {
  return town.props
    .map((p) => `${p.assetId}:${p.variant}:${p.x.toFixed(2)}:${p.y.toFixed(2)}:${p.heading.toFixed(2)}`)
    .join("|");
}

describe("lot dressing", () => {
  it("reproduces the same assets for the same seed", () => {
    const a = createTown({ district: "d10", seed: 0x51a11 });
    const b = createTown({ district: "d10", seed: 0x51a11 });
    expect(dressingSig(a)).toBe(dressingSig(b));
    expect(a.ground.map((g) => `${g.cover}:${g.x.toFixed(2)}:${g.y.toFixed(2)}`).join("|")).toBe(
      b.ground.map((g) => `${g.cover}:${g.x.toFixed(2)}:${g.y.toFixed(2)}`).join("|"),
    );
  });

  it("changes dressing when the seed changes", () => {
    const a = createTown({ district: "d10", seed: 11 });
    const b = createTown({ district: "d10", seed: 12 });
    expect(dressingSig(a)).not.toBe(dressingSig(b));
  });

  it("picks templates compatible with lot identity", () => {
    const rng = new Rng(7);
    const t = pickTemplate("farm", rng);
    expect(t.identities).toContain("farm");
    expect(DRESS_TEMPLATES.some((d) => d.id === "farmstead")).toBe(true);
  });

  it("keeps dressed districts inside placement rules", () => {
    for (const district of ["d10", "d30"] as const) {
      const town = createTown({ district, seed: 19 });
      const report = validateTown(town);
      expect(report.issues, report.issues.map((i) => i.detail).join("; ")).toEqual([]);
    }
  });

  it("places front-yard slots inside a north-facing lot, not past the road edge", () => {
    const lot: Lot = completeLot({
      id: "t",
      x: 10,
      y: 10,
      w: 11.4,
      d: 10.2,
      heading: Math.PI / 2,
      zone: "residential",
      identity: "residence",
      accessId: "",
      templateId: "family-yard",
    });
    const p = lotLocalToWorld(lot, 0.16, 0);
    expect(p.y).toBeGreaterThan(lot.y + 0.55);
    expect(p.y).toBeLessThan(lot.y + lot.d * 0.5);
  });

  it("keeps yard assets on lots and fills the world with ground", () => {
    const town = createTown({ district: "d10", seed: 19 });
    const yardIds = new Set([
      "mailbox",
      "trash-can",
      "shrub",
      "sapling",
      "picnic-table",
      "doghouse",
      "swing-set",
      "clothesline",
      "woodpile",
      "hay-bale-round",
      "hay-bale-square",
      "water-trough",
    ]);
    const yard = town.props.filter((p) => yardIds.has(p.assetId));
    expect(yard.length).toBeGreaterThanOrEqual(10);
    expect(town.props.some((p) => p.assetId === "mailbox")).toBe(true);
    expect(town.surface.cols * town.surface.rows).toBeGreaterThan(20);
    expect(town.ground.some((g) => g.w === 6.2 || g.z === -0.02)).toBe(false);
    expect(town.ground.filter((g) => g.cover === "grass" || g.cover === "dirt" || g.cover === "gravel").length).toBeGreaterThan(0);
  });

  it("keeps lot cover identities on snow maps", () => {
    const town = createTown({ district: "d10", seed: 1, topology: "tjunction", season: "winter" });
    expect(town.groundCondition).toBe("snow");
    expect(town.ground.some((g) => g.cover === "grass" || g.cover === "dirt" || g.cover === "gravel")).toBe(true);
    expect(town.ground.some((g) => g.cover === "driveway")).toBe(true);
    expect(town.surface.surface.some((id) => id !== undefined)).toBe(true);
  });

  it("keeps lot-front gravel off public pavement", () => {
    const patchPoly = (g: GroundPatch) =>
      meshQuadPolygon({
        x: g.x + g.w * 0.5,
        y: g.y + g.d * 0.5,
        w: g.w,
        d: g.d,
        z: 0,
        heading: g.heading,
        color: 0,
        kind: "pavement",
      });
    for (const seed of [334353, 0x51a11, 19]) {
      const town = createTown({ district: "d10", seed });
      const publics = town.network.segments.filter((s) => s.roadClass !== "driveway");
      const patches = town.ground.filter((g) => g.cover === "driveway");
      expect(patches.length).toBeGreaterThan(0);
      for (const g of patches) {
        for (const p of patchPoly(g)) {
          for (const seg of publics) {
            const hit = projectPointToPolyline(seg.points, p.x, p.y);
            expect(hit.dist).toBeGreaterThan(seg.width * 0.5 - 0.08);
          }
        }
      }
    }
    const lot = completeLot({
      id: "front",
      x: 10,
      y: 10,
      w: 11.4,
      d: 10.2,
      heading: Math.PI / 2,
      zone: "residential",
      identity: "residence",
      accessId: "",
      templateId: "family-yard",
    });
    const drive = drivewayPatch(lot);
    const center = { x: drive.x + drive.w * 0.5, y: drive.y + drive.d * 0.5 };
    const front = lotLocalToWorld(lot, 0, 0);
    expect(center.y).toBeGreaterThan(front.y);
  });

  it("dresses classic yards and covers the fixture with grass", () => {
    const town = createTown();
    expect(town.props.some((p) => p.assetId === "picnic-table" || p.assetId === "pallet-stack" || p.assetId === "swing-set")).toBe(
      true,
    );
    expect(town.ground.some((g) => g.cover === "grass" || g.cover === "scrub")).toBe(true);
    expect(validateTown(town).ok).toBe(true);
  });

  it("packs contractor and utility lots denser than residences", () => {
    // Compare across neighborhoods so a single small sample of households
    // with extra garden props cannot dominate the comparison.
    const work: number[] = [], homes: number[] = [];
    let hasEquipment = false;
    for (const seed of [1, 7, 19, 42, 600]) {
      const town = createTown({ district: "d10", seed });
      for (const lot of town.lots) {
        const count = town.props.filter(p => p.lotId === lot.id).length + town.vehicles.filter(v => v.lotId === lot.id).length;
        if (lot.identity === "residence") homes.push(count);
        if (lot.identity === "contractor" || lot.identity === "utility" || lot.identity === "shop") work.push(count);
      }
      hasEquipment ||= town.props.some(p => p.assetId === "dumpster" || p.assetId === "car" || p.assetId === "barricade");
    }
    expect(work.length).toBeGreaterThan(0);
    expect(homes.length).toBeGreaterThan(0);
    const mean = (counts: number[]) => counts.reduce((a, b) => a + b, 0) / counts.length;
    expect(mean(work)).toBeGreaterThanOrEqual(mean(homes));
    expect(hasEquipment).toBe(true);
  });
});
