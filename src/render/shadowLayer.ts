import { AlphaFilter, Container, type Graphics } from "pixi.js";
import type { DebugView } from "../debug/view";
import { ISO_H, ISO_W } from "../game/constants";
import type { Building, Prop } from "../structure/types";
import type { Dozer } from "../vehicle/dozer";
import type { VehicleState } from "../vehicle/types";
import { screenAabbVisible, worldBoundsToScreen } from "../world/iso";
import type { SeasonId } from "../world/season";
import { drawFootings, drawStructureShade, mergeColumns, shadowColumns } from "./buildingShade";
import { DrawCache, type CachedDraw } from "./drawCache";
import type { ForestGarnish } from "./forestCanopy";
import { daylight } from "./lighting";
import { dozerContact, dozerShade, forestShade, propShade, vehicleShade } from "./objectShade";
import { contact } from "./shadowGeometry";

interface Camera { viewW: number; viewH: number; camX: number; camY: number; zoom: number }

/** Union opaque silhouettes in one reduced-resolution Pixi pass, then apply
 * opacity once. These are world graphics, below every depth-sorted object.
 * Contacts are independent of the direct beam, even under cloud cover. */
export class ShadowLayer {
  readonly root = new Container();
  private readonly direct = new DrawCache();
  private readonly ao = new DrawCache();
  private readonly silhouettes: CachedDraw[] = [];
  private readonly contacts: CachedDraw[] = [];
  private readonly filter?: AlphaFilter;

  constructor() {
    this.root.addChild(this.direct.root, this.ao.root);
    // CPU-only scene preparation (the Node benches) has no graphics context.
    if (typeof WebGLRenderingContext !== "undefined") {
      const filter = this.filter = new AlphaFilter({ alpha: .38, resolution: .5 });
      this.direct.root.filters = [filter];
      this.root.once("destroyed", () => filter.destroy());
    }
  }

  clear(): void {
    this.direct.clear();
    this.ao.clear();
    this.silhouettes.length = this.contacts.length = 0;
  }

  submit(zoom: number): void {
    if (this.filter) {
      this.filter.alpha = daylight().opacity;
      this.filter.resolution = zoom < .95 ? .375 : .5;
    }
    else this.direct.root.alpha = daylight().opacity;
    this.direct.draw(this.silhouettes);
    this.ao.draw(this.contacts);
    this.silhouettes.length = this.contacts.length = 0;
  }

  /** Screen-space bounds of both ends of the sweep. A tower can be a whole
   * viewport away from the piece of road it darkens. */
  visible(cam: Camera, x: number, y: number, w: number, d: number, height: number): boolean {
    const b = worldBoundsToScreen(x, y, w, d);
    const { dx, dy } = daylight();
    const sx = (dx - dy) * height * ISO_W, sy = (dx + dy) * height * ISO_H;
    b.minX += Math.min(0, sx); b.maxX += Math.max(0, sx);
    b.minY += Math.min(0, sy); b.maxY += Math.max(0, sy);
    return screenAabbVisible(b, cam.viewW, cam.viewH, cam.camX, cam.camY, cam.zoom);
  }

  structure(b: Building, view: DebugView, detail: boolean, animating: boolean): void {
    if ((!view.walls && !view.roofs) || b.coreCollapse?.phase === "settled") return;
    const key = "b" + b.id;
    const moving = animating || b.coreCollapse?.phase === "falling";
    const version = moving ? undefined : [b.visualRevision, +view.walls, +view.roofs, +view.gear, +detail, view.maxFloor].join(":");
    let runs: ReturnType<typeof shadowColumns> | undefined;
    const columns = () => runs ??= view.walls ? mergeColumns(shadowColumns(b, view.maxFloor)) : [];
    this.silhouettes.push({ key, version, run: g => drawStructureShade(g, b, view, detail, columns()) });
    if (view.walls) this.contacts.push({ key, version, run: g => drawFootings(g, columns()) });
  }

  prop(p: Prop, season: SeasonId, version: string): void {
    const key = "p" + p.id;
    this.silhouettes.push({ key, version, run: g => propShade(g, p, season) });
    if (p.elev < .3) this.contacts.push({ key, version, run: g => {
      const size = p.tree ? .42 : undefined;
      contact(g, p.x + p.w / 2, p.y + p.d / 2, size ?? p.w, size ?? p.d, p.heading, .76);
    } });
  }

  forest(tree: ForestGarnish): void {
    const key = "f" + tree.seed;
    this.silhouettes.push({ key, version: 1, run: g => forestShade(g, tree) });
    this.contacts.push({ key, version: 1, run: g => contact(g, tree.x, tree.y, .64 * tree.scale, .61 * tree.scale, tree.heading) });
  }

  vehicle(v: VehicleState, version: string): void {
    const key = "v" + v.id;
    this.silhouettes.push({ key, version, run: g => vehicleShade(g, v, false) });
    this.contacts.push({ key, version, run: g => vehicleShade(g, v, true) });
  }

  player(d: Dozer): void {
    const version = [d.x, d.y, d.heading, d.bladeDown].join(":");
    this.silhouettes.push({ key: "player", version, run: g => dozerShade(g, d) });
    this.contacts.push({ key: "player", version, run: g => dozerContact(g, d) });
  }

  batch(key: string, version: string | number | undefined, run: (g: Graphics) => void): void {
    this.silhouettes.push({ key, version, run });
  }
}
