import { Graphics } from 'pixi.js';
import { WorldRenderer } from '../../render/WorldRenderer';
import { createIsolateLot } from '../../debug/isolateLot';
import { rotateBuilding } from '../../maps/rotate';
import type { YardAsset } from '../../world/yardCatalog';
import type { Point } from '../../maps/document';
import type { Editor } from './editor';

/** Hit-test the actual painted Pixi paths in reverse painter order, including transparent gaps. */
export function pick(e: Editor, point: Point) {
  const local = e.view.unproject(point),
    root = e.view.renderer.paintedObjects;
  for (let i = root.children.length - 1; i >= 0; i--) {
    const graphic = root.children[i];
    if (!(graphic instanceof Graphics) || !graphic.visible || !graphic.alpha) continue;
    const s = graphic.label;
    const b = /^(?:chunk:)?(?:building:|b)(\d+)(?=:|$)/.exec(s);
    const other = /^(prop|crown|vehicle):(\d+)/.exec(s);
    const key = b ? 'building:' + b[1] : other ? (other[1] === 'crown' ? 'prop' : other[1]) + ':' + other[2] : '';
    const id = e.scene.owners.get(key);
    if (!id) continue;
    const p = { x: local.x - graphic.x, y: local.y - graphic.y };
    if (graphic.context.bounds.containsPoint(p.x, p.y) && graphic.containsPoint(p)) return id;
  }
  return '';
}
export interface Picture {
  image: HTMLCanvasElement;
  x: number;
  y: number;
  w: number;
  h: number;
}
export class Pictures {
  private renderer = new WorldRenderer();
  private cache = new WeakMap<YardAsset, Map<number, Picture>>();
  constructor(private e: Editor) {
    this.renderer.isolatedPreview = true;
  }
  get(a: YardAsset, turn = 0) {
    const cached = this.cache.get(a);
    if (cached?.has(turn)) return cached.get(turn)!;
    if (this.e.playing) return;
    const r = this.renderer;
    const lot = createIsolateLot(a);
    const { bay, town } = lot;
    if (bay.building) rotateBuilding(bay.building, turn);
    const heading = (turn * Math.PI) / 2;
    if (bay.prop) bay.prop.heading = heading;
    if (bay.vehicle) {
      bay.vehicle.heading = heading;
      bay.vehicle.x = bay.vehicle.y = lot.pad;
    }
    r.debug.terrain = false;
    r.debug.roads = false;
    r.debug.effects = false;
    r.zoom = 1;
    r.camX = 0;
    r.camY = lot.pad * 22;
    r.invalidate();
    r.layout(4096, 4096, 0, 0);
    r.draw(town, lot.dozer, this.e.view.particles, [], 10, false);
    const target = r.paintedObjects,
      bounds = target.getLocalBounds();
    if (!bounds.width || !bounds.height) return;
    const resolution = Math.min(1.5, 320 / Math.max(bounds.width, bounds.height));
    const image = this.e.view.app.renderer.extract.canvas({ target, resolution }) as HTMLCanvasElement;
    const pic = { image, x: bounds.x, y: bounds.y - lot.pad * 22, w: bounds.width, h: bounds.height };
    const map = cached ?? new Map<number, Picture>();
    map.set(turn, pic);
    this.cache.set(a, map);
    return pic;
  }
  observe(host: HTMLElement) {
    const queue: HTMLCanvasElement[] = [];
    let work = 0;
    const process = () => {
      work = 0;
      if (!host.isConnected || this.e.playing) return;
      const c = queue.shift();
      if (!c) return;
      if (c.isConnected) {
        const a = this.e.catalog.get(c.dataset.art!);
        if (a)
          try {
            const p = this.get(a);
            if (p) {
              const f = Math.min(c.width / p.w, c.height / p.h);
              c.getContext('2d')!.drawImage(
                p.image,
                (c.width - f * p.w) / 2,
                (c.height - f * p.h) / 2,
                f * p.w,
                f * p.h,
              );
            }
          } catch {
            c.hidden = true;
          }
      }
      if (queue.length) work = requestAnimationFrame(process);
    };
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting) {
            queue.push(entry.target as HTMLCanvasElement);
            observer.unobserve(entry.target);
          }
        if (!work && queue.length) work = requestAnimationFrame(process);
      },
      { root: host },
    );
    for (const c of host.querySelectorAll('canvas')) observer.observe(c);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(work);
    };
  }
}
