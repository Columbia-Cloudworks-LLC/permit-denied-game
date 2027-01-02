import { shellRevision } from '../structure/silos';
import { OverviewBatches } from './overviewBatches';
import { cityArt } from './cityArt';
import type { OverviewMesh } from './overviewMesh';
import { AlphaFilter, Bounds, Container, type Graphics, type Renderer, type WebGLRenderer } from "pixi.js";
import type { DebugView } from "../debug/view";
import { FLOOR_Z, ISO_H, ISO_W, ISO_Z } from "../game/constants";
import type { Building, Prop } from "../structure/types";
import type { Dozer } from "../vehicle/dozer";
import type { VehicleState } from "../vehicle/types";
import { screenAabbVisible, worldBoundsToScreen } from "../world/iso";
import type { Town } from "../world/town";
import { groundPatchContains, surfaceAt } from "../world/terrain";
import type { SeasonId } from "../world/season";
import { drawFootings, drawStructureShade, fallingColumns, mergeColumns, shadowColumns } from "./buildingShade";
import { DrawCache, type CachedDraw } from "./drawCache";
import type { ForestGarnish } from "./forestCanopy";
import { daylight } from "./lighting";
import { dozerContact, dozerShade, forestShade, propShade, vehicleShade } from "./objectShade";
import { heightAt } from "../world/elevation";
import { currentGround } from "./groundProjection";
import { contact, penumbra } from "./shadowGeometry";

interface Camera { viewW: number; viewH: number; camX: number; camY: number; zoom: number }

/** Union opaque silhouettes in one reduced-resolution Pixi pass, then apply
 * opacity once. These are world graphics, below every depth-sorted object.
 * Contacts are independent of the direct beam, even under cloud cover. */
export class ShadowLayer {
  field?: Town["network"]["grade"];
  readonly root = new Container();
  private readonly direct = new DrawCache(360, 12000);
  private readonly ao = new DrawCache(360, 12000);
  private readonly silhouettes: CachedDraw[] = [];
  private readonly contacts: CachedDraw[] = [];
  private bases = new WeakMap<Building, number>();
  private binColumns = new WeakMap<Building, { version: CachedDraw['version']; runs: ReturnType<typeof shadowColumns> }>();
  private readonly filter?: AlphaFilter;

  constructor() {
    this.root.addChild(this.direct.root, this.ao.root);
    this.root.once("destroyed", () => this.releaseMeshes());
    // CPU-only scene preparation (the Node benches) has no graphics context.
    if (typeof WebGLRenderingContext !== "undefined") {
      const filter = this.filter = new AlphaFilter({ alpha: .38, resolution: .5 });
      this.direct.root.filters = [filter];
      this.root.once("destroyed", () => filter.destroy());
    }
  }

  private readonly directGroups = new OverviewBatches();
  private readonly contactGroups = new OverviewBatches();

  private meshes?: { direct: OverviewMesh; contact: OverviewMesh; bounds: Bounds };
  private fallback = false;

  private releaseMeshes() {
    if (!this.meshes) return;
    this.meshes.direct.destroy();
    this.meshes.contact.destroy();
    this.meshes = undefined;
    this.direct.root.filterArea = undefined;
  }

  // Preserve the existing union filter, its world-space sampling bounds
  // and the separate full-resolution contacts. Only replace the casters.
  private drawMeshes(renderer: WebGLRenderer) {
    if (!cityArt) return false;
    if (!this.meshes) {
      this.direct.clear();
      this.ao.clear();
      this.directGroups.clear();
      this.contactGroups.clear();
      this.meshes = { direct: new cityArt.OverviewMesh(true), contact: new cityArt.OverviewMesh(true), bounds: new Bounds() };
      this.direct.root.addChild(this.meshes.direct.mesh);
      this.ao.root.addChild(this.meshes.contact.mesh);
    }
    const { direct, contact, bounds } = this.meshes;
    if (!direct.draw(renderer, this.silhouettes, bounds) || !contact.draw(renderer, this.contacts)) {
      this.fallback = true;
      return false;
    }
    this.direct.root.filterArea = bounds.isValid ? bounds.rectangle : undefined;
    this.direct.rebuilt = direct.rebuilt;
    this.ao.rebuilt = contact.rebuilt;
    return true;
  }

  clear(): void {
    this.releaseMeshes();
    this.fallback = false;
    this.directGroups.clear();
    this.contactGroups.clear();
    this.bases = new WeakMap();
    this.direct.clear();
    this.ao.clear();
    this.silhouettes.length = this.contacts.length = 0;
  }

  submit(zoom: number, batch = false, device?: Renderer, fine = false): void {
    if (this.filter) {
      this.filter.alpha = daylight().opacity;
      this.filter.resolution = fine ? 1 : zoom < .95 ? .375 : .5;
    }
    else this.direct.root.alpha = daylight().opacity;
    if (device && "gl" in device && device.context.webGLVersion === 2 &&
        !this.fallback && this.drawMeshes(device)) {
      this.silhouettes.length = this.contacts.length = 0;
      return;
    }
    this.releaseMeshes();
    if (!batch) {
      this.directGroups.clear();
      this.contactGroups.clear();
    }
    this.direct.draw(batch ? this.directGroups.collect(this.silhouettes) : this.silhouettes);
    this.ao.draw(batch ? this.contactGroups.collect(this.contacts) : this.contacts);
    this.silhouettes.length = this.contacts.length = 0;
  }

  /** Screen-space bounds of both ends of the sweep. A tower can be a whole
   * viewport away from the piece of road it darkens. */
  visible(cam: Camera, x: number, y: number, w: number, d: number, height: number): boolean {
    // Include the widened sides and the extended tip even at high zoom.
    const field = this.field;
    const range = w + d + 1.5 * height;
    if (field) height *= 2.5;
    const spread = penumbra(height);
    const b = worldBoundsToScreen(x-spread,y-spread,w+spread*2,d+spread*2,field?.low ?? 0,field?.high ?? 0);
    height += spread;
    const { dx, dy } = daylight();
    const sx = (dx - dy) * height * ISO_W, sy = (dx + dy) * height * ISO_H;
    b.minX += Math.min(0, sx); b.maxX += Math.max(0, sx);
    b.minY += Math.min(0, sy); b.maxY += Math.max(0, sy);
    // Cull against the entire relief first. Distant lots, moving props and
    // forests can miss all receivers without sampling the height field.
    const inView = screenAabbVisible(b, cam.viewW, cam.viewH, cam.camX, cam.camY, cam.zoom);
    if (!inView || !field || field.high - field.low <= range) return inView;
    const base = heightAt(field, x + w / 2, y + d / 2);
    b.minY += (field.high - Math.min(field.high, base + range))*ISO_Z;
    b.maxY -= (Math.max(field.low, base - range) - field.low)*ISO_Z;
    return screenAabbVisible(b, cam.viewW, cam.viewH, cam.camX, cam.camY, cam.zoom);
  }

  /** Sample once per lot. Snow overrides the underlying parcel finish. */
  private footingStrength(b: Building, town?: Town): number {
    if (!town) return 1;
    if (town.groundCondition === "snow") return .74;
    const known = this.bases.get(b);
    if (known !== undefined) return known;
    const x = b.x + b.w * b.cellSize / 2, y = b.y + b.d * b.cellSize;
    let cover: string | undefined;
    for (let i = town.ground.length - 1; i >= 0; i--) {
      const patch = town.ground[i]!;
      if (groundPatchContains(patch, x, y)) { cover = patch.cover; break; }
    }
    if (!cover && town.surface) cover = surfaceAt(town.surface, x, y);
    const strength = cover === "parking" ? 1.24 : cover === "concrete" ? .86 :
      cover === "gravel" || cover === "dirt" ? 1.11 : 1;
    this.bases.set(b, strength);
    return strength;
  }

  structure(b: Building, view: DebugView, detail: boolean, animating: boolean, town?: Town): void {
    if ((!view.walls && !view.roofs) || b.coreCollapse?.phase === "settled") return;
    const key = "b" + b.id;
    const moving = animating || b.coreCollapse?.phase === "falling";
    const version = moving ? undefined : [b.visualRevision, +view.walls, +view.roofs, +view.gear, +detail, view.maxFloor].join(":");
    let runs: ReturnType<typeof shadowColumns> | undefined;
    // Bin poses move independently of wall columns. Recast their full
    // silhouettes each pose, retaining only the unaffected foundation.
    const baseVersion = b.silos && !moving ? shellRevision(b) + ':' + view.maxFloor : version;
    const columns = () => {
      if (runs) return runs;
      if (!view.walls) return [];
      const saved = b.silos && !moving && this.binColumns.get(b);
      if (saved && saved.version === baseVersion) return runs = saved.runs;
      runs = b.coreCollapse?.phase === 'falling' ? fallingColumns(b, view.maxFloor)
        : mergeColumns(shadowColumns(b, view.maxFloor));
      if (b.silos && !moving) this.binColumns.set(b, {version:baseVersion, runs});
      return runs;
    };
    // An empty Graphics contributes the origin to Pixi's filter bounds.
    // Keep collapsed casters separate so grouping cannot shift shadow sampling.
    this.silhouettes.push({ key, version, retain: !moving && !b.fullyDown, run: g => drawStructureShade(g, b, view, detail, columns()) });
    if (view.walls) {
      const core = b.coreCollapse;
      let contactVersion = baseVersion;
      // A falling tower moves its sun shadow every frame. Its footing is
      // fixed until the next floor crossing unless a band is fading in or
      // out. Reuse that projection only while all visible contacts are flat.
      if (core?.phase === 'falling') {
        const floor = Math.floor(core.drop/FLOOR_Z);
        const cols = columns();
        let fixed = true;
        for (const c of cols) if (c.lo < 1 && (c.lo !== 0 || c.exposure !== 1)) {
          fixed = false;
          break;
        }
        if (fixed) contactVersion = `foot:${floor}:${view.maxFloor}:${this.field?.revision}:${this.footingStrength(b,town)}`;
      }
      this.contacts.push({ key, version:contactVersion, retain: !moving, run: g => drawFootings(g, columns(), this.footingStrength(b, town)) });
    }
  }

  prop(p: Prop, season: SeasonId, version: string | number): void {
    const key = "p" + p.id;
    this.silhouettes.push({ key, version, retain: !p.broken, run: g => propShade(g, currentGround() ? { ...p, elev: 0 } : p, season) });
    if (this.field || p.elev < .3) this.contacts.push({ key, version, retain: !p.broken, run: g => {
      const round = p.assetId === "stock-tank" || p.assetId === "grain-bin" || p.assetId === "water-trough" || p.assetId === "hay-bale-round" || p.assetId === "yard-pool" || p.assetId === "trampoline" || p.assetId === "paddling-pool";
      const size = p.crown?.girth ?? (p.tree ? .42 : round ? p.w * .61 : undefined);
      contact(g, p.x + p.w / 2, p.y + p.d / 2, size ?? p.w, round ? p.d*.61 : size ?? p.d, p.parcelAligned ? 0 : p.heading, p.tree || p.crown ? 1.23 : round || p.assetId === "chain-fence" ? .46 : .92);
    } });
  }

  private readonly forestPairs = new WeakMap<ForestGarnish, { cast: CachedDraw; foot: CachedDraw }>();

  forest(tree: ForestGarnish, overview = false): void {
    // Authored grove geometry is fixed for the life of the garnish plan.
    // Keep both commands in the same order even when neighbouring lots fall.
    const pair = overview && this.forestPairs.get(tree);
    if (pair) {
      this.silhouettes.push(pair.cast);
      this.contacts.push(pair.foot);
      return;
    }
    const key = "f" + tree.seed;
    const cast = { key, version: 1, retain: true, immutable: overview, run: (g: Graphics) => forestShade(g, tree) };
    const foot = { key, version: 1, retain: true, immutable: overview,
      run: (g: Graphics) => contact(g, tree.x, tree.y, .64 * tree.scale, .61 * tree.scale, tree.heading) };
    if (overview) this.forestPairs.set(tree, { cast, foot });
    this.silhouettes.push(cast);
    this.contacts.push(foot);
  }

  groupParked = false;
  readonly #vehiclePoses = new WeakMap<VehicleState, NonNullable<Parameters<typeof vehicleShade>[3]>>();

  vehicle(v: VehicleState, version: string, offsetX = 0, offsetY = 0): void {
    const retain = this.groupParked && !!v.residential && v.status === "operational";
    const key = "v" + v.id;
    // A cache hit can skip either pass. Reuse values only when the
    // silhouette actually ran for this submission, otherwise refill them.
    let poses = this.#vehiclePoses.get(v);
    if (!poses) this.#vehiclePoses.set(v, poses = []);
    let ready = false;
    this.silhouettes.push({ vehicle: v, key, version, offsetX, offsetY, retain, run: g => {
      vehicleShade(g, v, false, poses);
      ready = true;
    } });
    this.contacts.push({ vehicle: v, key, version, offsetX, offsetY, retain, run: g => vehicleShade(g, v, true, poses, ready) });
  }

  player(d: Dozer, recovery = false, key = 'player', strength = 1): void {
    const version = [strength, d.x, d.y, d.heading, d.bladeDown, d.fall && d.elev, recovery && d.fall?.angle, recovery && d.fall?.roll].join(":");
    this.silhouettes.push({ key, version, run: g => dozerShade(g, d, recovery, strength) });
    const lift = recovery ? Math.max(0, (d.elev ?? 0) - (this.field ? heightAt(this.field, d.x, d.y) : 0)) : 0;
    if (!d.fall || (recovery && lift < .65)) {
      this.contacts.push({ key, version, run: g => dozerContact(g, d, strength * (1 - lift / .65)) });
    }
  }

  batch(key: string, version: string | number | undefined, run: (g: Graphics) => void, retain = false): void {
    this.silhouettes.push({ key, version, run, retain });
  }
}
