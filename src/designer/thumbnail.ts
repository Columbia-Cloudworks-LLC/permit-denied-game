import '../render/installCityArt';
import { Application } from 'pixi.js';
import { AssetCaptureSession } from '../debug/assetCapture';
import { WorldRenderer } from '../render/WorldRenderer';
import type { Subject } from './package';
import { registerVehicle, subjectAsset } from './smash';

/** The catalog capture frame, and the size a thumbnail is scaled to. */
const CAPTURE = { width: 1280, height: 960 } as const;
export const THUMBNAIL = { width: 640, height: 480 } as const;

let studio: Promise<{ app: Application; session: AssetCaptureSession }> | undefined;

/** One off-screen capture session, the same class the catalog capture scripts drive, made on first use. */
function captureStudio(): Promise<{ app: Application; session: AssetCaptureSession }> {
  studio ??= (async () => {
    const app = new Application();
    await app.init({ ...CAPTURE, resolution: 1, antialias: false, autoStart: false, background: 0x30362e, preference: 'webgl', preserveDrawingBuffer: true });
    const renderer = new WorldRenderer();
    app.stage.addChild(renderer.root);
    return { app, session: new AssetCaptureSession(renderer, () => app.render()) };
  })();
  return studio;
}

/**
 * A catalog-style thumbnail of the subject: intact, as authored, framed and lit exactly as
 * `debug/assetCapture.ts` frames every catalogued asset.
 */
export async function captureThumbnail(subject: Subject, variant = 0): Promise<Blob> {
  const { app, session } = await captureStudio();
  if (subject.kind === 'vehicle') registerVehicle(subject.definition);
  const asset = subjectAsset(subject);
  const at = session.assets.findIndex(item => item.id === asset.id);
  if (at >= 0) session.assets[at] = asset; else session.assets.push(asset);
  session.load(asset.id, subject.kind === 'vehicle' ? variant % 2 : 0);
  const out = document.createElement('canvas');
  out.width = THUMBNAIL.width;
  out.height = THUMBNAIL.height;
  const context = out.getContext('2d');
  if (!context) throw new Error('No 2D canvas for the thumbnail');
  context.imageSmoothingQuality = 'high';
  context.drawImage(app.canvas, 0, 0, out.width, out.height);
  return new Promise((resolve, reject) => out.toBlob(blob => blob ? resolve(blob) : reject(new Error('The thumbnail could not be encoded')), 'image/png'));
}
