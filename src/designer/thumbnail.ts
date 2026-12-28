import '../render/farms/install';
import '../render/installCityArt';
import { Application, Rectangle } from 'pixi.js';
import { WorldRenderer } from '../render/WorldRenderer';
import { ParticlePool } from '../fx/particles';
import type { Subject } from './package';
import { createSubjectLot } from './smash';

export const THUMBNAIL = { width: 640, height: 480 };
let studio: Promise<{ app: Application; renderer: WorldRenderer; particles: ParticlePool }> | undefined;

async function boot() {
  const app = new Application();
  await app.init({
    width: 8,
    height: 8,
    resolution: 1,
    antialias: true,
    autoStart: false,
    backgroundAlpha: 0,
    preference: 'webgl',
  });
  const renderer = new WorldRenderer();
  renderer.isolatedPreview = true;
  renderer.debug.terrain = renderer.debug.roads = renderer.debug.effects = false;
  app.stage.addChild(renderer.root);
  return { app, renderer, particles: new ParticlePool() };
}

export async function thumbnailRenderer() {
  return (await (studio ??= boot())).app.renderer;
}

/** Draw a clean, tightly framed copy. Never borrow the editing camera, selection, or damage preview. */
export async function captureThumbnail(subject: Subject, variant = 0): Promise<Blob> {
  const { app, renderer: r, particles } = await (studio ??= boot());
  const lot = createSubjectLot(subject, { variant });
  r.zoom = 1;
  r.camX = 0;
  r.camY = lot.pad * 22;
  r.invalidate();
  r.layout(4096, 4096, 0, 0);
  r.draw(lot.town, lot.dozer, particles, [], 10, false);
  const target = r.paintedObjects,
    b = target.getLocalBounds();
  const out = document.createElement('canvas');
  out.width = THUMBNAIL.width;
  out.height = THUMBNAIL.height;
  if (b.width && b.height) {
    // Round outwards before extraction. A fractional camera origin can otherwise
    // trim several pixels off a tiny wheel or rotor at high resolution.
    const frame = new Rectangle(
      Math.floor(b.minX) - 1,
      Math.floor(b.minY) - 1,
      Math.ceil(b.maxX) - Math.floor(b.minX) + 2,
      Math.ceil(b.maxY) - Math.floor(b.minY) + 2,
    );
    const f = Math.min(600 / frame.width, 452 / frame.height);
    const pic = app.renderer.extract.canvas({
      target,
      frame,
      resolution: Math.min(8, f * 1.2),
    }) as HTMLCanvasElement;
    const ctx = out.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      pic,
      (640 - frame.width * f) / 2,
      (480 - frame.height * f) / 2,
      frame.width * f,
      frame.height * f,
    );
  }
  return new Promise((resolve, reject) =>
    out.toBlob((b) => (b ? resolve(b) : reject(Error('Could not render thumbnail.'))), 'image/png'),
  );
}
