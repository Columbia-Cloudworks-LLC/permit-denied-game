import { Application } from 'pixi.js';
import { churchHeadroom } from '../churches/registry';
import { FLOOR_Z } from '../game/constants';
import { mosqueHeadroom } from '../render/mosqueRegistry';
import { CATALOG_CAPTURE_DOZER } from '../debug/catalogCaptureDozer';
import { defaultDebugView } from '../debug/view';
import { lotBounds } from '../designer/smash';
import { WorldRenderer } from '../render/WorldRenderer';
import { worldToScreen } from '../world/iso';
import { anchor, type Target } from './targets';
import type { Run } from './run';

export interface Camera { x: number; y: number; scale: number }

export class View {
  app = new Application();
  world = new WorldRenderer();
  camera: Camera = { x: 0, y: 0, scale: 1 };
  layers = defaultDebugView();
  player = true;
  private bounds!: ReturnType<typeof lotBounds>;
  private lastLot?: Run['lot'];

  async mount(host: HTMLElement) {
    await this.app.init({
      width: host.clientWidth, height: host.clientHeight, resolution: Math.min(devicePixelRatio, 2),
      autoDensity: true, antialias: false, autoStart: false, preference: 'webgl',
      background: 0xdce0d8, preserveDrawingBuffer: true,
    });
    this.world.isolatedPreview = true;
    this.app.stage.addChild(this.world.root);
    host.prepend(this.app.canvas);
  }

  // Freeze the frame around the undamaged asset, even when a tower falls or a part flies off.
  fit(run: Run) {
    const lot = run.lot;
    this.bounds = lotBounds(lot);
    // Painted steeples and minarets can extend well beyond the simulated roof envelope.
    for (const b of lot.town.buildings) {
      const church = churchHeadroom.get(b.archetypeId)?.();
      const extra = mosqueHeadroom(b.archetypeId);
      if (!church && !extra) continue;
      const top = worldToScreen(b.x, b.y, church ?? b.floors * FLOOR_Z + extra);
      this.bounds.minY = Math.min(this.bounds.minY, top.y - 20);
    }
    if (lot.bay.asset.site) {
      const { minX, minY, maxX, maxY } = lot.camera, b = this.bounds;
      this.bounds = { minX: Math.min(minX, b.minX), minY: Math.min(minY, b.minY), maxX: Math.max(maxX, b.maxX), maxY: Math.max(maxY, b.maxY) };
    }
    this.camera = { x: 0, y: 0, scale: 1 };
  }

  zoom(scale: number, x = this.app.screen.width / 2, y = this.app.screen.height / 2) {
    const c = this.camera, previous = c.scale;
    c.scale = Math.max(.33, Math.min(12, scale));
    const factor = (1 - previous / c.scale) / this.world.zoom;
    c.x += (x - this.app.screen.width / 2) * factor;
    c.y += (y - this.app.screen.height / 2) * factor;
  }

  focus(t: Target) {
    const p = anchor(t), b = this.bounds, at = worldToScreen(p.x, p.y, p.z);
    this.camera = { x: at.x - (b.minX + b.maxX) / 2, y: at.y - (b.minY + b.maxY) / 2,
      scale: Math.max(1.6, Math.min(12, 4 * this.camera.scale / this.world.zoom)) };
  }

  project(t: Target) {
    const p = anchor(t), at = worldToScreen(p.x, p.y, p.z);
    const { zoom, camX, camY } = this.world;
    return { x: this.app.screen.width / 2 + at.x * zoom - camX, y: this.app.screen.height / 2 + at.y * zoom - camY };
  }

  pick(all: Target[], x: number, y: number) {
    let distance = Math.max(12, 18 * this.world.zoom), best: Target | undefined;
    for (const t of all) {
      const p = this.project(t);
      const d = Math.hypot(x - p.x, y - p.y);
      if (d < distance) { distance = d; best = t; }
    }
    return best;
  }

  draw(run: Run, invalidate = false) {
    const { app, world, bounds: b, camera } = this;
    const { width, height } = app.screen;
    const zoom = camera.scale * Math.min(5, .91 * Math.min(width / (b.maxX - b.minX), height / (b.maxY - b.minY)));
    world.zoom = zoom;
    world.camX = ((b.minX + b.maxX) / 2 + camera.x) * zoom;
    world.camY = ((b.minY + b.maxY) / 2 + camera.y) * zoom;
    Object.assign(world.debug, this.layers, { terrain: false, roads: false });
    if (invalidate || run.lot !== this.lastLot) world.invalidate();
    this.lastLot = run.lot;
    const show = run.driving && this.player;
    const dozer = show ? run.lot.dozer : { ...run.lot.dozer, ...CATALOG_CAPTURE_DOZER };
    world.layout(width, height, 0, 0);
    // Settle visibility fades without advancing the simulation.
    world.draw(run.lot.town, dozer, run.fx, [], 10, show);
    app.render();
  }
}
