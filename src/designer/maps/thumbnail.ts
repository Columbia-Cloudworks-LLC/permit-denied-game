import { Container, Rectangle } from 'pixi.js';
import { FLOOR_Z } from '../../game/constants';
import { WorldRenderer } from '../../render/WorldRenderer';
import { worldBoundsToScreen, worldToScreen } from '../../world/iso';
import { compileMap, type Scene } from '../../maps/compile';
import { TILE, intersects, type Box, type MapFile } from '../../maps/document';
import { bindVehicles, catalogFor, cellsUnder, tileBox } from '../../maps/layout';
import { previewMap } from './neighborhood';
import { isBlock, type LibraryItem } from './shelf';
import type { Editor } from './editor';
import { fitView, WIDTH, HEIGHT, outline } from './historyView';

/** Render the complete lot in a dedicated Pixi container. Keep the working camera, cutaways and overlays untouched. */
export class Thumbnails {
  private renderer = new WorldRenderer();
  private stage = new Container();
  constructor(private editor: Editor) {
    this.renderer.isolatedPreview = true;
    this.stage.addChild(this.renderer.root);
  }
  snapshot(item: LibraryItem, scene?: Scene) {
    const cols = isBlock(item) ? item.cols : item.size;
    const rows = isBlock(item) ? item.rows : item.size;
    if (scene) return this.frame(scene, cols, rows);
    const doc: MapFile = isBlock(item) ? previewMap(item) : item;
    const catalog = catalogFor({ ...this.editor.local, ...doc.assets });
    const restore = bindVehicles(catalog);
    try {
      return this.frame(compileMap(doc, catalog), cols, rows);
    } finally {
      restore();
    }
  }
  /** Use one fixed world extent for both sides of the slider, even after adding a tower. */
  aligned(left: MapFile, right: MapFile, region?: Box) {
    const prepare = (doc: MapFile) => {
      const catalog = catalogFor({ ...this.editor.local, ...doc.assets });
      const restore = bindVehicles(catalog);
      try {
        return { catalog, scene: compileMap(doc, catalog), size: doc.size };
      } finally {
        restore();
      }
    };
    const a = prepare(left),
      b = prepare(right);
    const extent = Math.max(a.size, b.size) * TILE;
    // Re-render a selection at full preview resolution. Include the same roofs and relief on both sides.
    const pad = 2 * TILE;
    const bounds =
      region && Math.max(region.w, region.d) + 2 * pad < extent
        ? worldBoundsToScreen(region.x - pad, region.y - pad, region.w + pad * 2, region.d + pad * 2, 0, 1)
        : worldBoundsToScreen(0, 0, extent, extent, 0, 1);
    for (const { scene } of [a, b]) {
      if (!region) {
        this.includeRoofs(scene, bounds);
        continue;
      }
      for (const [id, b] of scene.buildings) {
        if (intersects(region, scene.layout.objects[id]))
          bounds.minY = Math.min(bounds.minY, worldToScreen(b.x, b.y, b.elev + b.floors * FLOOR_Z + 1.6).y);
      }
      for (const key of cellsUnder(region)) {
        const z = scene.layout.tiles[key]?.height;
        if (!z) continue;
        const lot = tileBox(key);
        bounds.minY = Math.min(bounds.minY, worldToScreen(lot.x, lot.y, z + 2).y);
        bounds.maxY = Math.max(bounds.maxY, worldToScreen(lot.x + TILE, lot.y + TILE, z - 2).y);
      }
    }
    const render = (side: typeof a) => {
      const restore = bindVehicles(side.catalog);
      try {
        return this.frame(side.scene, side.size, side.size, bounds);
      } finally {
        restore();
      }
    };
    return { images: [render(a), render(b)] as [string, string], view: fitView(bounds) };
  }
  private includeRoofs(scene: Scene, box: { minY: number }) {
    for (const b of scene.town.buildings)
      box.minY = Math.min(box.minY, worldToScreen(b.x, b.y, b.elev + b.floors * FLOOR_Z + 1.6).y);
  }
  private frame(scene: Scene, cols: number, rows: number, extent?: ReturnType<typeof worldBoundsToScreen>) {
    const width = WIDTH,
      height = HEIGHT;
    const w = cols * TILE,
      d = rows * TILE;
    const r = this.renderer;
    const box = extent ?? worldBoundsToScreen(0, 0, w, d, 0, 1);
    if (!extent) this.includeRoofs(scene, box);
    const view = fitView(box);
    r.zoom = view.zoom;
    r.camX = view.camX;
    r.camY = view.camY;
    r.invalidate();
    r.layout(width, height, 0, 0);
    r.draw(scene.town, scene.dozer, this.editor.view.particles, [], 10, false);
    const image = this.editor.view.app.renderer.extract.canvas({
      target: this.stage,
      frame: new Rectangle(0, 0, width, height),
    }) as HTMLCanvasElement;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#334b3d';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(image, 0, 0);
    const edge = outline(view, { x: 0, y: 0, w, d });
    ctx.strokeStyle = '#fff5cda6';
    ctx.lineWidth = 1.4;
    ctx.stroke(edge);
    edge.rect(0, 0, width, height);
    ctx.fillStyle = '#10251f69';
    ctx.fill(edge, 'evenodd');
    return canvas.toDataURL('image/webp', 0.87);
  }
}
