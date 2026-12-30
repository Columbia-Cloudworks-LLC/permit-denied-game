import { approaches } from "./storeys";
import { utilities } from "./utilities/registry";
import { farms } from "./farms/registry";
import { estate } from "./estate/registry";
import { Container, Graphics } from "pixi.js";
import { crossingEdges, footways, pedestrianCrossings, retainingWalls, serviceTrack } from "./earthworks";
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
  private gardens?: () => void;
  private fields: { field: FieldFeature; revision?: number; graphics: Graphics }[] = [];
  private roads: RoadRun[] = [];
  private mesh?: RoadMeshQuad[];
  private length = 0;
  private deckShade?: Graphics;
  private closures?: number;
  private drives = new Map<string, Town["lots"][number]>();

  clear() {
    for (const g of this.root.removeChildren()) g.destroy({ context: true });
    this.fields.length = this.roads.length = 0;
    this.drives.clear();
    this.gardens = undefined;
    this.mesh = undefined;
    this.deckShade = undefined;
    this.closures = undefined;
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
        } else if ((feature.kind === "mesa" && !town.network.grade?.stone) || feature.kind === "wash") {
          fixed ??= this.root.addChild(new Graphics());
          drawTerrainFeatures(fixed, [feature], condition, town.look);
        }
      }
      if (view.terrain) approaches(this.root, town, condition === "snow");
      if (view.terrain) utilities?.grounds(this.root, town, condition === "snow");
      if (view.terrain) this.gardens = farms?.grounds(this.root, town, condition === "snow");
      if (view.terrain && estate) estate.grounds(this.root,town,condition === "snow");
      if (town.network.grade && view.terrain) retainingWalls(this.root.addChild(new Graphics()), town);
      if (view.roads) {
        if (town.network.grade) this.prepareStreets(this.root.addChild(new Graphics()), town);
        this.buildRoads(town);
        if (town.network.grade && !town.streetPaint) pedestrianCrossings(this.root.addChild(new Graphics()), town);
        if (town.placeGround) town.placeGround(this.root.addChild(new Graphics()), town);
        if (town.estateApproach && estate) estate.paintApron(this.root.addChild(new Graphics()), town, condition === "snow");
      }
      if (view.terrain) {
        let entries: Graphics | undefined;
        for (const lot of town.lots) if (lot.access) {
          entries ??= this.root.addChild(new Graphics());
          drawResidentialEntry(entries, lot, condition === "snow");
        }
      }
      if (view.roads && town.streetPaint) town.streetPaint(this.root.addChild(new Graphics()), town);
      if (view.roads && town.estateApproach && estate) estate.paintApproach(this.root.addChild(new Graphics()), town, condition === "snow");
      if (view.roads && town.surface?.geography) crossingEdges(this.root.addChild(new Graphics()), town);
    }
    const closures = town.network.interchange?.drive.closures;
    if (view.roads && town.deckShadows && closures !== this.closures) {
      this.deckShade ??= this.root.addChild(new Graphics());
      town.deckShadows(this.deckShade.clear(), town);
      this.closures = closures;
    }
    this.mesh = mesh;
    this.length = mesh.length;
    this.gardens?.();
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

  // Bridge cuts split the pavement into runs. Paint the continuous layer just once.
  private prepareStreets(g: Graphics, town: Town) {
    if (town.network.grade!.trail) serviceTrack(g, town.network.grade!.trail);
    footways(g, town);
    if (town.streetPaint) return;
    // Join curved ribbon ends below the detailed wearing course. The old
    // inscribed octagon at crossings left the four corners unpaved.
    for (const s of town.network.segments) {
      if (s.layer || s.roadClass === "driveway") continue;
      const h = s.width / 2;
      for (let j = 1; j < s.points.length - 1; j++) {
        const a = s.points[j - 1], b = s.points[j], c = s.points[j + 1];
        const turn = (b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x);
        if (Math.abs(turn) < 1e-4) continue;
        for (const r of [h + s.shoulder, h]) {
          const disc = Array.from({length: 16}, (_, i) => ({
            x: b.x + r * Math.cos(i * Math.PI / 8), y: b.y + r * Math.sin(i * Math.PI / 8), z: 0,
          }));
          drawWorldPoly(g, disc, r === h ? 0x3a3a3c : 0x4a463c);
        }
      }
    }
  }

  private paint(run: RoadRun, town: Town) {
    const g = run.graphics.clear();
    this.roadQuadsRebuilt += run.quads.length;
    if (town.network.grade && !run.cuttable && !town.streetPaint) {
      for (const q of run.quads) {
        if (q.kind === "pavement" && q.poly?.length === 8 && !q.drivewayId) {
          drawGroundPoly(g, q.x - q.w/2, q.y - q.d/2, q.w, q.d, q.color);
        }
      }
    }
    for (const q of run.quads) {
      if (town.streetPaint && !q.drivewayId) continue;
      if (q.drivewayId && town.estatePlan?.landscape.driveIds.includes(q.drivewayId)) continue;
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
