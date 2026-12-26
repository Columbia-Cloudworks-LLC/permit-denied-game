import { chromium } from "playwright";
import { cpus } from "node:os";
import { createHash } from "node:crypto";
import { TERMS_KEY, TERMS_VERSION, ANALYTICS_KEY } from "../terms-version.mjs";

export function launch(edge) {
  return chromium.launch(edge
    ? { channel: "msedge", args: ["--enable-gpu", "--use-angle=d3d11"] }
    : { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
}

// Expose only the Game returned by boot, in this isolated Playwright page. Never
// publish a benchmark bridge or change the executable on disk. Fail on bundler drift.
export function instrumentBoot(source, dev) {
  // Vite retains both mutually exclusive branches. Only instrument the
  // ordinary game entry, leaving the separate county lab boot untouched.
  const ordinary = /(?<=else\s*\{\s*initPrivacy\(\);\s*)void boot\(\)/g;
  const pattern = dev && source.includes("isolateLab()") ? ordinary : dev ? /void boot\(\)/g : /Missing #game-root or #hud-root[^}]+?await ([$\w]+)\.start\([^)]*\)(?:,\1)?(?=})/g;
  if ([...source.matchAll(pattern)].length !== 1) throw Error("Expected exactly one Game boot");
  return source.replace(pattern, dev
    ? "void boot().then(g=>{g.app.stop();window.game=g})"
    : "$&,$1.app.stop(),window.game=$1");
}

export async function openGame(browser, options, query) {
  const { origin, dev, revision } = options;
  const url = new URL(origin);
  if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) throw Error("Use a local Vite/preview server");
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, serviceWorkers: "block" });
  const errors = [];
  let entry;
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(([terms, version, analytics]) => {
    localStorage.setItem(terms, version);
    localStorage.setItem(analytics, "declined");
  }, [TERMS_KEY, TERMS_VERSION, ANALYTICS_KEY]);
  await page.route(dev ? "**/src/main.ts*" : "**/assets/game-*.js", async route => {
    const response = await route.fetch();
    const source = await response.text();
    entry = createHash("sha256").update(source).digest("hex");
    await route.fulfill({ response, body: instrumentBoot(source, dev) });
  });
  await options.prepare?.(page);
  await page.goto(url.origin + "/?" + query);
  await page.waitForFunction(() => window.game?.town, null, { timeout: options.prepare ? 180000 : 60000 });
  // Match the historical full canvas even with the live HUD overlaid.
  await page.addStyleTag({ content: "#game-root{inset:0!important}" });
  const context = await page.evaluate(() => {
    const { app, town } = window.game;
    app.resize();
    const gl = app.renderer.gl;
    if (gl.drawingBufferWidth !== 1600 || gl.drawingBufferHeight !== 900) throw Error("Canvas size mismatch");
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    return {
      gpu: info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL),
      width: gl.drawingBufferWidth, height: gl.drawingBufferHeight, dpr: devicePixelRatio,
      seed: town.seed, weather: town.weather?.condition, season: town.season,
    };
  });
  return { page, errors, meta: {
    query, revision, build: dev ? "development" : "production", entry,
    browser: browser.version(), platform: process.platform, cpu: cpus()[0]?.model,
    ...context, recorded: new Date().toISOString(),
  } };
}
