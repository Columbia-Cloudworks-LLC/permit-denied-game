import { test } from "node:test";
import assert from "node:assert/strict";
import { instrumentBoot } from "./perf/launch.mjs";
import { summary } from "./perf/metrics.mjs";
import { scenario } from "./perf/scenes.mjs";
import { setup } from "./perf/setup.mjs";

test("lab timing distinguishes fixed workloads and real rAF deadlines", () => {
  const frames = [16.67, 33.34, 50, 100, 101].map((interval, i) => ({ interval, cpu: 3, ...(i ? { gpu: 2 } : {}) }));
  const stats = summary({ frames, elapsedMs: 301.01, population: [] });
  assert.equal(stats.fps, 5000 / 301.01);
  assert.equal(stats.p50, 50);
  assert.equal(stats.worst, 101);
  assert.equal(stats.p99, 101);
  assert.deepEqual(stats.above, [4, 3, 2, 1]);
  assert.equal(stats.frame.cpu, 3);
  assert.equal(stats.frame.gpu, 2);
  assert.equal(stats.gpuSamples, 4);
  const fixed = summary({ frames: [{ cpu: 4 }], elapsedMs: null, population: [] });
  assert.equal(fixed.fps, null);
  assert.equal(fixed.p95, null);
  assert.equal(fixed.above, null);
  assert.equal(fixed.gpuSamples, 0);
});

test("lab boot interception requires a unique known entry", () => {
  assert.match(instrumentBoot("void boot()", true), /app.stop/);
  const dev = 'if (lab) { isolateLab(); initPrivacy(); void boot(); } else { initPrivacy(); void boot(); }';
  assert.equal(instrumentBoot(dev, true).split("app.stop").length, 2);
  assert.throws(() => instrumentBoot(dev + dev, true));
  const boot = 'if(!e)throw new Error("Missing #game-root or #hud-root");const t=new G;return await t.start(i,e),t}';
  assert.match(instrumentBoot(boot, false), /t\.app\.stop\(\),window.game=t}/);
  assert.throws(() => instrumentBoot("void reboot()", true));
  assert.throws(() => instrumentBoot(boot + boot, false));
});

test("county, seed and route overrides stay isolated across benchmark runs", () => {
  const a = scenario("canopy", { county: "ON4", country: "CA", seed: 0, zoom: 2.5 });
  const b = scenario("canopy");
  const params = new URLSearchParams(a.query);
  assert.equal(params.get("region"), "CA-ON");
  assert.equal(params.get("seed"), "0");
  assert.equal(b.zoom, 1.65);
  assert.equal(b.county, "WI4");
  assert.equal(b.seed, undefined);
  assert.throws(() => scenario("dense", { county: "WI9" }));
  assert.throws(() => scenario("missing"));
});

test("rush hour uses a real Sandbox link and raw demand tests stay separate", () => {
  const preset = scenario("traffic", { preset: "deserted" });
  assert.equal(preset.traffic, undefined);
  assert.equal(new URLSearchParams(preset.query).get("traffic"), "deserted");
  assert.equal(scenario("rush", { traffic: 1.25 }).preset, undefined);
  assert.equal(scenario("rush").preset, "rush");
  assert.throws(() => scenario("traffic", { preset: "bogus" }));
  assert.equal(scenario("bridge").disturbance, "pier");
  assert.equal(scenario("detour").disturbance, "piles");
  assert.equal(scenario("tower").towers, 1);
});

test("the double closure checks both crossings and only removes its own deposit", async t => {
  const samples = [{ x: 48, y: 28, lane: "east", height: .85 }, { x: 80, y: 28, lane: "west", height: .2 }];
  const traffic = { samples, laneBlocked: new Set(["east", "west"]), config: {}, exits: [] };
  const owners = [];
  const pile = { addMass() {}, removeOwner(owner) { owners.push(owner); } };
  const town = { traffic, pile, lots: [], buildings: [], props: [], vehicles: [] };
  globalThis.window = { game: { town, dozer: { x: 0, y: 0 } } };
  t.after(() => { delete globalThis.window; });
  await setup({ scene: scenario("detour"), dev: true });
  const { trigger, restore, restoreAt } = window.lab;
  assert.equal(restoreAt, 17);
  trigger();
  assert.throws(restore, /each test junction/);
  samples[1].height = .9;
  traffic.laneBlocked.delete("west");
  assert.throws(restore, /each test junction/);
  traffic.laneBlocked.add("west");
  restore();
  assert.deepEqual(owners, ["lab-closure", "lab-closure", "lab-closure"]);
});

test("Chicago tower runs land and equip the replacement dozer before timing", async t => {
  const stock = scenario("chicagoTower"), max = scenario("chicagoTowerMax");
  assert.deepEqual(stock.start, max.start);
  assert.equal(stock.query, max.query);
  assert.equal(stock.blade, max.blade);
  assert.equal(stock.maxCore, undefined);
  const coreUpgrades = { drivetrain: 0, hydraulics: 0, armor: 0 };
  const calls = [];
  globalThis.window = { game: {
    career: { profile: { coreUpgrades } },
    town: { lots: [], buildings: [], props: [], vehicles: [] },
    renderer: { airlift: { landForRecording() { calls.push("land"); } } },
    reset(mode) {
      assert.deepEqual(Object.values(coreUpgrades), [10, 10, 10]);
      calls.push(mode);
      this.loadout = { bladeWidthMul: 1.4 };
    },
    lookAtWorld(x, y) { this.dozer = { x, y }; },
    applyLoadout() { Object.assign(this.dozer, this.loadout); },
  } };
  t.after(() => { delete globalThis.window; });
  const workload = await setup({ scene: max });
  assert.deepEqual(calls, ["same", "land"]);
  assert.deepEqual(workload.start, max.start.slice(0, 2));
  assert.equal(window.game.dozer.bladeWidthMul, 1.4);
  assert.equal(workload.loadout.bladeWidthMul, 1.4);
});
