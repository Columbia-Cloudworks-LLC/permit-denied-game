import type { Application } from "pixi.js";
import { UPDATE_PRIORITY } from "pixi.js";

/** Pixi ticker registration for the simulation/render frame. */
export function startRuntimeTicker(app: Application, frame: (dt: number) => void): void {
  app.ticker.add((ticker) => {
    frame(Math.min(0.05, ticker.deltaMS / 1000));
  });
  // Keep input, loading, HUD and game state alive. Skip only the GPU submission hidden
  // behind the opaque atlas, retaining Pixi's normal post-update render priority.
  const maps = document.getElementsByClassName("map-open");
  app.ticker.remove(app.render, app);
  app.ticker.add(() => {
    if (!maps.length) app.render();
  }, app, UPDATE_PRIORITY.LOW);
}
