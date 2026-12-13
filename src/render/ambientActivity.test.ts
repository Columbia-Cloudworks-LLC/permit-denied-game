import { describe, expect, it } from "vitest";
import { ParticlePool } from "../fx/particles";
import { windHeading } from "../fx/seasonWeather";
import { blackout } from "../sim/fuse";
import { createBuildingFromArchetype } from "../structure/building";
import { createDozer } from "../vehicle/dozer";
import { spawnAsset } from "../world/catalog";
import { weatherPresetFor } from "../world/season";
import { createSurfaceGrid, SURFACE_ID } from "../world/terrain";
import { createTown } from "../world/town";
import { breeze } from "./ambientActivity";
import { WorldRenderer } from "./WorldRenderer";

/** Real cached building and prop commands. Set the visual phases so fan,
 * flag, resting flock and warm-weather irrigation all start together. */
function block() {
  const town = createTown({ seed: 19 });
  const tower = createBuildingFromArchetype("mid-rise-office-slab", "OFFICE", 4, 6);
  const house = createBuildingFromArchetype("ranch", "HOME", 20, 10);
  const diner = createBuildingFromArchetype("roadside-diner", "DINER", 3, 19);
  const bed = spawnAsset("foundation-bed", 21, 10 + house.d * house.cellSize + .1);
  house.lotId = bed.lotId = town.lots[0]!.id;
  for (const b of [tower, diner]) for (const f of b.rooftop) f.seed = 1;
  town.buildings = [tower, house, diner];
  town.props = [bed];
  town.vehicles = [];
  town.weather = weatherPresetFor("summer", "clear");
  const renderer = new WorldRenderer(), particles = new ParticlePool();
  renderer.zoom = 1;
  renderer.camY = 260;
  renderer.layout(1800, 1200, 0, 0);
  renderer.debug.terrain = false;
  const dozer = createDozer(33, 33, 0);
  const draw = (dt = .1) => renderer.draw(town, dozer, particles, [], dt);
  const dispose = () => {
    renderer.invalidate();
    renderer.root.destroy({ children: true, context: true });
    renderer.hudOverlay.destroy({ children: true, context: true });
  };
  return { town, tower, house, bed, renderer, particles, draw, dispose, ambient: renderer.ambient };
}

function fxPaint(renderer: WorldRenderer) {
  return JSON.stringify([...renderer["drawing"]["entries"]].filter(([key]) => key.startsWith("fx:"))
    .flatMap(([, entry]) => entry.graphic.context.instructions)
    .map(i => i.action === "texture" ? null : i.data.path.instructions));
}

describe("ambient activity", () => {
  it("reuses the weather heading and varies the gust with sky and time", () => {
    const town = createTown({ seed: 223 });
    const calm = breeze(town, 2);
    expect(calm.x).toBeCloseTo(Math.cos(windHeading(town.seed)));
    expect(calm.y).toBeCloseTo(Math.sin(windHeading(town.seed)));
    expect(calm.strength).not.toBe(breeze(town, 3).strength);
    town.weather = weatherPresetFor("summer", "storm");
    expect(breeze(town, 2).strength).toBeGreaterThan(calm.strength);
  });

  it("animates visible equipment through a static cache hit, without touching authoritative state", () => {
    const { renderer, tower, bed, draw, dispose, ambient } = block();
    try {
      const state = () => JSON.stringify([tower.visualRevision, tower.rooftop, tower.cells, bed]);
      const before = state();
      draw();
      expect(ambient.counts.fans).toBeGreaterThan(0);
      expect(ambient.counts.flags).toBe(1);
      expect(ambient.counts.flocks).toBe(1);
      expect(ambient.counts.steam).toBeGreaterThan(0);
      const cache = renderer["staticBuildingCmds"].get(tower)!;
      expect(cache).toBeDefined();
      const pose = fxPaint(renderer);
      draw();
      expect(renderer["staticBuildingCmds"].get(tower)).toBe(cache);
      expect(fxPaint(renderer)).not.toBe(pose);
      expect(state()).toBe(before);
      renderer.invalidate();
      draw();
      expect(fxPaint(renderer)).toBe(pose);
      renderer.debug.gear = false;
      draw();
      expect(ambient.counts).toMatchObject({ fans: 0, flags: 0, flocks: 0, steam: 0 });
      renderer.debug.gear = true;
      renderer.camX = 20000;
      draw();
      expect(Object.values(ambient.counts).every(n => !n)).toBe(true);
    } finally { dispose(); }
  });

  it("scatters a perched flock on structural damage and leaves no rotor or flag on a lost roof", () => {
    const { tower, town, draw, dispose, ambient } = block();
    try {
      // The diner has its own working fan. Isolate the damaged tower here.
      town.buildings = [tower];
      draw();
      expect(ambient.counts.flocks).toBe(1);
      for (const f of tower.rooftop) f.state = "gone";
      tower.visualRevision++;
      draw();
      expect(ambient.counts).toMatchObject({ fans: 0, flags: 0, flocks: 1 });
      draw(7.2);
      expect(ambient.counts.flocks).toBe(0);
      expect(ambient["flocks"]).toHaveLength(0);
    } finally { dispose(); }
  });

  it("cuts power to rooftop motors during a blackout while wind still moves the pennants", () => {
    const { town, draw, dispose, ambient } = block();
    try {
      ambient.mode = "stress";
      draw();
      expect(ambient.counts.fans).toBeGreaterThan(0);
      expect(blackout(town, 15, 15, 50)).toBeGreaterThan(0);
      draw();
      expect(ambient.counts).toMatchObject({ fans: 0, flags: 1, sprinklers: 0 });
    } finally { dispose(); }
  });

  it("stops sprinkler jets for rain, freezing ground, wrecked beds and retired properties", () => {
    const { town, bed, house, draw, dispose, ambient } = block();
    try {
      ambient.mode = "stress";
      draw();
      expect(ambient.counts.sprinklers).toBe(1);
      town.weather = weatherPresetFor("summer", "precip");
      draw();
      expect(ambient.counts.sprinklers).toBe(0);
      town.weather = weatherPresetFor("summer", "clear");
      town.frozen = true;
      draw();
      expect(ambient.counts.sprinklers).toBe(0);
      town.frozen = false;
      bed.broken = true;
      draw();
      expect(ambient.counts.sprinklers).toBe(0);
      bed.broken = false;
      house.retired = true;
      draw();
      expect(ambient.counts.sprinklers).toBe(0);
    } finally { dispose(); }
  });

  it("keeps water rings beneath roads, releases old effects on reset and gates detail", () => {
    const { town, renderer, draw, dispose, ambient } = block();
    try {
      renderer.debug.terrain = true;
      town.surface = createSurfaceGrid(0, 0, 40, 40, "water");
      ambient.mode = "stress";
      draw(5);
      expect(ambient.counts.aircraft).toBe(1);
      expect(ambient.counts.ripples).toBeGreaterThan(0);
      expect(ambient.counts.ripples).toBeLessThanOrEqual(12);
      expect(ambient.water.context.instructions.length).toBeGreaterThan(0);
      expect(renderer.root.getChildIndex(ambient.water)).toBeLessThan(renderer.root.getChildIndex(renderer["ground"]));
      town.frozen = true;
      draw();
      expect(ambient.counts.ripples).toBe(0);
      expect(ambient.water.context.instructions).toHaveLength(0);
      town.frozen = false;
      town.surface.surface.fill(SURFACE_ID.grass);
      town.surface.stampRevision++;
      draw();
      expect(ambient.counts.ripples).toBe(0);
      town.weatherDetail = "reduced";
      draw();
      expect(ambient.counts).toMatchObject({ flocks: 0, sprinklers: 0, ripples: 0, aircraft: 0, steam: 0 });
      town.weatherDetail = "on";
      ambient.mode = "off";
      draw();
      expect(Object.values(ambient.counts).every(n => !n)).toBe(true);
      renderer.invalidate();
      expect(ambient["town"]).toBeUndefined();
      expect(ambient["homes"].size).toBe(0);
      expect(ambient["sites"]).toHaveLength(0);
      expect(ambient["flocks"]).toHaveLength(0);
    } finally { dispose(); }
  });
});

it("lifts the birds for nearby dust without damaging their roof or retaining a departed flock", () => {
  const { particles, ambient, draw, dispose } = block();
  try {
    draw();
    const flock = ambient["flocks"][0]!;
    const lift = flock.lift;
    Object.assign(particles.items[0]!, { kind:"dust", x:flock.x+10, y:flock.y, z:0, alive:true, size:1, life:1, maxLife:1 });
    draw();
    expect(flock.lift).toBe(lift);
    particles.items[0]!.x = flock.x + 3;
    draw();
    expect(flock.lift).toBeLessThan(lift);
    draw(7.1);
    expect(ambient["flocks"]).not.toContain(flock);
  } finally { dispose(); }
});
