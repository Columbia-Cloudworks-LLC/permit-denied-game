import { Container, Graphics } from "pixi.js";
import { breakableRoad } from "../sim/roadBridge";
import type { RoadMeshQuad } from "../world/roads";
import type { FieldFeature } from "../world/terrainFeatures";
import type { Town } from "../world/town";
import { drawGroundPoly, drawOrientedGround, drawWorldPoly, PAL } from "./drawIso";
import { drawRoadFinish, drawTerrainFeatures } from "./groundDraw";
import type { RenderFrame } from "./renderFrame";
import { drawResidentialDrive, drawResidentialEntry } from "./residentialAccessDraw";

interface RoadRun {
  cuttable: boolean;
  quads: RoadMeshQuad[];
  graphics: Graphics;
}

/** Separate only mutable features and cuttable ribbons, preserving original painter order. */
export class GroundDetails {
  readonly root = new Container();
  roadQuadsRebuilt = 0;
  fieldsRebuilt = 0;
  private fields: { field: FieldFeature; revision?: number; graphics: Graphics }[] = [];
  private roads: RoadRun[] = [];
  private mesh?: RoadMeshQuad[];
  private length = 0;
  private drives = new Map<string, Town["lots"][number]>();

  clear() {
    for (const g of this.root.removeChildren()) g.destroy({ context: true });
    this.fields.length = this.roads.length = 0;
    this.drives.clear();
    this.mesh = undefined;
  }

  update({ town, view, condition }: RenderFrame, reset: boolean) {
    this.roadQuadsRebuilt = this.fieldsRebuilt = 0;
    const mesh = town.network.mesh;
    if (!reset && view.roads && (mesh !== this.mesh || this.length !== mesh.length)) {
      reset = !this.refreshRoads(town);
    }
    if (reset) {
      this.clear();
      let fixed: Graphics | undefined;
      if (view.terrain) for (const feature of town.features ?? []) {
        if (feature.kind === "field") {
          this.fields.push({ field: feature, graphics: this.root.addChild(new Graphics()) });
          fixed = undefined;
        } else if (feature.kind === "mesa" || feature.kind === "wash") {
          fixed ??= this.root.addChild(new Graphics());
          drawTerrainFeatures(fixed, [feature], condition, town.look);
        }
      }
      if (view.roads) this.buildRoads(town);
      if (view.terrain) {
        let entries: Graphics | undefined;
        for (const lot of town.lots) if (lot.access) {
          entries ??= this.root.addChild(new Graphics());
          drawResidentialEntry(entries, lot, condition === "snow");
        }
      }
    }
    this.mesh = mesh;
    this.length = mesh.length;
    for (const item of this.fields) {
      const revision = item.field.churnRevision ?? 0;
      if (item.revision === revision) continue;
      drawTerrainFeatures(item.graphics.clear(), [item.field], condition, town.look);
      item.revision = revision;
      this.fieldsRebuilt++;
    }
  }

  private buildRoads(town: Town) {
    const bridges = town.roadBridges;
    if (!town.network.mesh.length) {
      // A fully cut bridge must not reappear as a legacy rectangular road.
      if (bridges?.some(b => b.spans.some(s => s.phase !== "up"))) return;
      const g = this.root.addChild(new Graphics());
      for (const r of town.roads) drawGroundPoly(g, r.x, r.y, r.w, r.d, PAL.asphalt);
      return;
    }
    for (const lot of town.lots) if (lot.access && lot.drivewayId) this.drives.set(lot.drivewayId, lot);
    let run: RoadRun | undefined;
    for (const quad of town.network.mesh) {
      const cuttable = !!bridges?.length && breakableRoad(quad, bridges);
      if (run?.cuttable !== cuttable) {
        run = { cuttable, quads: [], graphics: this.root.addChild(new Graphics()) };
        this.roads.push(run);
      }
      run.quads.push(quad);
    }
    for (const r of this.roads) this.paint(r, town);
  }

  /** cutRoadMesh preserves identity and order outside a cut. Unchanged neighbours delimit
   * each mutable run even when several spans vanish between draws. Replan on unrelated edits. */
  private refreshRoads(town: Town): boolean {
    const mesh = town.network.mesh;
    let at = 0;
    for (let i = 0; i < this.roads.length; i++) {
      const run = this.roads[i]!;
      if (!run.cuttable) {
        for (const q of run.quads) if (mesh[at++] !== q) return false;
        continue;
      }
      const next = this.roads[i + 1]?.quads[0];
      const end = next ? mesh.indexOf(next, at) : mesh.length;
      if (end < 0) return false;
      if (end - at !== run.quads.length || run.quads.some((q, j) => q !== mesh[at + j])) {
        run.quads = mesh.slice(at, end);
        this.paint(run, town);
      }
      at = end;
    }
    return at === mesh.length;
  }

  private paint(run: RoadRun, town: Town) {
    const g = run.graphics.clear();
    this.roadQuadsRebuilt += run.quads.length;
    for (const q of run.quads) {
      const lot = q.drivewayId && this.drives.get(q.drivewayId);
      if (lot) {
        drawResidentialDrive(g, q, lot, town);
        continue;
      }
      const alpha = q.kind === "mark" ? 0.72 : 1;
      if (q.poly && q.poly.length >= 3) {
        drawWorldPoly(g, q.poly.map(p => ({ x: p.x, y: p.y, z: q.z })), q.color, alpha);
      } else {
        drawOrientedGround(g, q.x, q.y, q.heading, q.w, q.d, q.color, alpha, q.z);
      }
      drawRoadFinish(g, q);
    }
  }
}
