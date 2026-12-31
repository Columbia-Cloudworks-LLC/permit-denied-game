import type { Application } from "pixi.js";
import { UPDATE_PRIORITY } from "pixi.js";

/** Pixi ticker registration for the simulation/render frame. */
export function startRuntimeTicker(app: Application, frame: (dt: number) => void | false, afterPresent?: () => void): void {
  // A held consent frame keeps processing input, but has no new pixels.
  let present = true;
  app.ticker.add((ticker) => {
    present = frame(Math.min(0.05, ticker.deltaMS / 1000)) !== false;
  });
  // Retain Pixi's post-update priority. The opaque atlas also covers the canvas.
  const maps = document.getElementsByClassName("map-open");
  app.ticker.remove(app.render, app);
  app.ticker.add(() => {
    if (present && !maps.length) { app.render(); afterPresent?.(); }
  }, app, UPDATE_PRIORITY.LOW);
}
