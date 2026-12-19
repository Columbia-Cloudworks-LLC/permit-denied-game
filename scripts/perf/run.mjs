import { parseArgs } from "node:util";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { launch, openGame } from "./launch.mjs";
import { scenes, scenario } from "./scenes.mjs";
import { setup } from "./setup.mjs";
import { sample } from "./sample.mjs";
import { restarts } from "./restarts.mjs";
import { summary } from "./metrics.mjs";

const strings = "port revision out seconds warmup fixed seed county country season weather daylight zoom camera traffic parked props variant cycles ticks repeat ambient preset";
const flags = "dev edge plain diagnostic historical capture film natural list noPerimeterArt prepareOnly";
const { values, positionals } = parseArgs({ allowPositionals: true, options: Object.fromEntries([
  ...strings.split(" ").map(k => [k, { type: "string" }]),
  ...flags.split(" ").map(k => [k, { type: "boolean" }]),
]) });
if (values.list) { console.table(scenes); process.exit(0); }
const { dev, edge, plain, diagnostic, historical, film } = values;
const fixed = number("fixed", 0);
if (film && !fixed) throw Error("--film requires --fixed");
if (values.prepareOnly && (!fixed || film || values.capture || diagnostic)) throw Error("--prepareOnly requires --fixed without capture, film or GPU diagnostics");
if (plain && diagnostic) throw Error("Use only one instrumentation mode");
function number(k, fallback) {
  if (values[k] == null) return fallback;
  const v = Number(values[k]);
  if (!Number.isFinite(v) || v <= 0 || (!["zoom", "traffic", "seconds", "seed"].includes(k) && !Number.isInteger(v))) {
    if (k === "seed" && v === 0) return 0;
    throw Error("Invalid --" + k);
  }
  return v;
}
const revision = values.revision ?? execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const origin = "http://127.0.0.1:" + number("port", dev ? 5173 : 4173);
const out = resolve(values.out ?? "artifacts/perf");
const options = {
  origin, revision, dev: !!dev, plain: !!plain, historical: !!historical, diagnostic: !!diagnostic, fixed,
  warmup: number("warmup", 25), seconds: number("seconds", 20), film: !!film,
  ticks: number("ticks", 720), cycles: number("cycles", 10), gc: !values.natural, variant: values.variant ?? "full",
};
const overrides = values.noPerimeterArt ? { noPerimeterArt: true } : {};
if (values.traffic && values.preset) throw Error("Choose a multiplier or a preset");
for (const key of ["seed", "traffic", "parked", "props", "zoom"]) if (values[key] != null) overrides[key] = number(key);
for (const key of ["county", "country", "daylight", "season", "weather", "ambient", "preset"]) if (values[key]) overrides[key] = values[key];
if (values.camera) {
  overrides.camera = values.camera.split(",").map(Number);
  if (overrides.camera.length !== 3 || !overrides.camera.every(Number.isFinite)) throw Error("Camera must be x,y,z");
}
const queue = (positionals.length ? positionals : ["dense", "chicago"]).map(id => scenario(id, overrides));
await mkdir(out, { recursive: true });
const browser = await launch(edge);
try {
  for (let n = 1; n <= number("repeat", 1); n++) for (const scene of queue) {
    const { id } = scene;
    const prefix = join(out, id + (n === 1 ? "" : "-" + n));
    const run = await openGame(browser, options, scene.query);
    const { page, meta, errors } = run;
    try {
      if (id === "restarts") {
        if (!dev) throw Error("Reset replay requires --dev");
        await restarts(run, options, prefix + ".json");
        continue;
      }
      const config = { ...options, scene, prepareOnly: !!values.prepareOnly };
      const workload = await page.evaluate(setup, config);
      let result = await page.evaluate(sample, config);
      if (film) {
        await mkdir(prefix, { recursive: true });
        for (let i = 0; i < fixed; i += 3) {
          await page.evaluate(count => { for (let k = 0; k < count; k++) window.film.step(1000 / 60); }, Math.min(3, fixed - i));
          await page.screenshot({ path: join(prefix, String(i / 3).padStart(5, "0") + ".png") });
        }
        result = await page.evaluate(() => window.film.finish());
      }
      if (values.capture) await page.screenshot({ path: prefix + ".png" });
      const digest = createHash("sha256").update(JSON.stringify(result.state)).digest("hex");
      const stats = summary(result);
      console.log(id, stats.fps?.toFixed(2) ?? "fixed", stats.p95, stats.frame.cpu.toFixed(2), result.ticks,
        result.state.broken.length, result.vehicleDamage, result.targets, digest.slice(0, 12));
      await writeFile(prefix + ".json", JSON.stringify({ meta, config, workload, stats, digest, ...result, errors }));
      if (errors.length) throw Error(errors.join("\n"));
      if (fixed && !plain && result.ticks !== fixed) throw Error("Fixed step mismatch " + result.ticks);
    } finally { await page.close(); }
  }
} finally { await browser.close(); }
