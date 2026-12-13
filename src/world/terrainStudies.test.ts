import { destroyProp } from "../sim/assets";
import { spawnAsset } from "./catalog";
import { describe, expect, it, vi } from "vitest";
import { WorldRenderer } from "../render/WorldRenderer";
import { SIM_DT } from "../game/constants";
import { campaignLevelById } from "../game/campaign";
import { ParticlePool } from "../fx/particles";
import { stepWorld } from "../sim/worldSim";
import { addDebrisBody } from "../sim/debris";
import { createDozer, stepDozer } from "../vehicle/dozer";
import { createVehicle } from "../vehicle/runtime";
import { boxContact, stepVehicleWorld, vehicleBoxes } from "../vehicle/world";
import { biomeById } from "./biomes";
import { climateById } from "./climate";
import { validateTown } from "./districts";
import { createRelief, heightAt, sculpt } from "./elevation";
import { regionalLevel } from "./regionalPlacement";
import { samplePolyline, roadSurfaceAt } from "./roads";
import { surfaceAt } from "./terrain";
import { fitStudy, studies, terrainPlacement } from "./terrainStudies";
import { createTown } from "./town";

function generate(name: string, seed = 43179) {
  const study = studies[name], regional = terrainPlacement(study);
  const campaign = regionalLevel(campaignLevelById(name === "farmland" ? "county" : "suburb"), regional);
  const t = createTown({ seed, district:"d30", campaign, regional, season:"summer",
    biome:biomeById(study.biomeId), climate:climateById(study.climateId) });
  fitStudy(t, study);
  return t;
}

describe("playable terrain studies", () => {
  it.each(Object.keys(studies))("%s fits the same mesh under pads, roots and public roads", name => {
    const start = performance.now(), t = generate(name), f = t.network.grade!;
    expect(performance.now() - start).toBeLessThan(5000);
    expect(t.diagnostic.ok).toBe(true);
    expect(validateTown(t).issues).toEqual([]);
    expect(f.high-f.low).toBeGreaterThan(4);
    let steepest = 0, rise = -Infinity, padError = 0, rootError = 0;
    for (let k = f.cols+1; k < f.height.length; k++) if (k%f.cols)
      rise = Math.max(rise, f.height[k] - f.height[k - f.cols - 1]);
    expect(rise).toBeLessThan(22/14);
    for (const b of t.buildings) {
      for (const x of [b.x,b.x+b.w*b.cellSize]) for (const y of [b.y,b.y+b.d*b.cellSize])
        padError = Math.max(padError,Math.abs(b.elev-heightAt(f,x,y)));
    }
    for (const p of t.props) rootError = Math.max(rootError,
      Math.abs(p.elev-heightAt(f,p.x+p.w/2,p.y+p.d/2)));
    expect(padError).toBeLessThan(1e-5);
    expect(rootError).toBeLessThan(1e-5);
    for (const s of t.network.segments) if (!s.layer && s.roadClass !== "driveway") {
      let p = s.points[0], z = heightAt(f,p.x,p.y);
      for (let i=1; i<=120; i++) {
        const q = samplePolyline(s.points,i/120), next = heightAt(f,q.x,q.y);
        if (i===60) expect(roadSurfaceAt(t.network,q.x,q.y,0).elev).toBeCloseTo(next);
        steepest = Math.max(steepest,Math.abs(next-z)/Math.max(.00001,Math.hypot(q.x-p.x,q.y-p.y)));
        p=q; z=next;
      }
    }
    expect(steepest).toBeLessThan(.141);
    if (name === "bluff") {
      let water = 0, highest = 0;
      for (let x=f.ox+.5; x<f.ox+f.cols-1; x++)
        for (let y=f.oy+.5; y<f.oy+f.rows-1; y++) if (surfaceAt(t.surface!,x,y)==="water") {
          water++;
          highest = Math.max(highest,Math.abs(heightAt(f,x,y)));
        }
      expect(water).toBeGreaterThan(500);
      expect(highest).toBe(0);
    }
  });

  it.each([43179, 22367, 43180])("keeps short steep driveways traversable on survey %i", seed => {
    const town = generate("urban", seed), f = town.network.grade!;
    let drives = 0, steepest = 0;
    for (const s of town.network.segments) {
      if (s.roadClass !== "driveway") continue;
      drives++;
      let p = s.points[0];
      for (let i = 1; i <= 120; i++) {
        const q = samplePolyline(s.points, i / 120);
        const distance = Math.hypot(q.x - p.x, q.y - p.y);
        if (distance > 1e-5) steepest = Math.max(steepest,
          Math.abs(heightAt(f, q.x, q.y) - heightAt(f, p.x, p.y)) / distance);
        p = q;
      }
    }
    expect(drives).toBeGreaterThan(0);
    expect(steepest).toBeLessThan(.5);
  });

  it("replaces just the affected terrain mesh and preserves the rest of the view", () => {
    const t = generate("farmland"), f = t.network.grade!, d = createDozer(9,9,0);
    const r = new WorldRenderer(), fx = new ParticlePool();
    try {
      r.layout(960,540,0,0);
      r.draw(t,d,fx,[]);
      const bytes = r.stats.terrainUploadBytes;
      expect(bytes).toBeGreaterThan(0);
      r.draw(t,d,fx,[]);
      expect(r.stats.terrainChunksRebuilt).toBe(0);
      const x = f.ox + 8, y = f.oy + 8;
      expect(sculpt(f,x,y,1,.2)).toBe(true);
      r.draw(t,d,fx,[]);
      expect(r.stats.terrainChunksRebuilt).toBe(1);
      expect(r.stats.terrainUploadBytes).toBeLessThan(bytes/10);
      expect(r.stats.roadQuadsRebuilt).toBe(0);
      r.draw(t,d,fx,[]);
      expect(r.stats.terrainUploadBytes).toBe(0);
    } finally {
      r.invalidate();
      r.root.destroy({children:true});
    }
  });

  it("bounds speculative terrain work and covers a jump before drawing", () => {
    const town = generate("hollywood"), fx = new ParticlePool(), r = new WorldRenderer();
    const dozer = createDozer(77, 97, 0);
    const draw = (dt = 1 / 60) => {
      r.draw(town, dozer, fx, [], dt);
      return r.stats.terrainChunksRebuilt;
    };
    try {
      r.zoom = 1;
      r.camX = -440;
      r.camY = 1832;
      r.layout(1600, 900, 0, 0);
      expect(draw()).toBeGreaterThan(0);
      const cold = r.terrainActivity().preparedRelief;
      for (let i = 0; i < 5; i++) expect(draw(1 / 25)).toBe(0);
      for (let i = 0; i < 62; i++) expect(draw()).toBeLessThanOrEqual(1);
      const extra = r.terrainActivity().preparedRelief - cold;
      expect(extra).toBeGreaterThan(0);
      expect(extra).toBeLessThanOrEqual(20);
      expect(draw()).toBe(0);

      r.zoom = .42;
      r.camX = 330;
      r.camY = 580;
      r.layout(1600, 900, 0, 0);
      expect(draw()).toBeGreaterThan(1);
      const slots = r["terrainLayer"].children;
      expect(slots.filter(c => c.visible && c.children.length >= 3)).toHaveLength(r.terrainActivity().visibleRelief);
      r.invalidate(8);
      expect(r["terrainLayer"].children).toHaveLength(0);
    } finally {
      r.invalidate();
      r.root.destroy({children:true, context:true});
      r.hudOverlay.destroy({children:true, context:true});
    }
  });

  it("keeps the player's tracks on the survey at all four road exits", () => {
    const t = generate("urban"), f = t.network.grade!, fx = new ParticlePool();
    for (const [x, y, angle] of [[1,72,Math.PI], [72,1,-Math.PI/2], [143,72,0], [72,143,Math.PI/2]]) {
      const d = createDozer(x,y,angle);
      for (let i = 0; i < 60; i++) {
        stepDozer(d, {throttle:1,steer:0,blade:false}, SIM_DT);
        stepWorld(t,d,fx,SIM_DT);
      }
      expect(Math.min(d.x-f.ox, d.y-f.oy, f.ox+f.cols-1-d.x, f.oy+f.rows-1-d.y)).toBeGreaterThanOrEqual(.91);
      expect(d.elev).toBeCloseTo(heightAt(f,d.x,d.y));
    }
  });

  it("repeats the survey and responds to the seed", () => {
    const a = generate("hollywood").network.grade!, b = generate("hollywood").network.grade!;
    expect(Buffer.from(a.height.buffer).equals(Buffer.from(b.height.buffer))).toBe(true);
    expect(Buffer.from(a.grade.buffer).equals(Buffer.from(b.grade.buffer))).toBe(true);
    expect(generate("hollywood",43180).network.grade!.natural[900]).not.toBe(a.natural[900]);
  });

  it("drives from the basin over the gravel bend to the transmitter", () => {
    const t = generate("hollywood"), fx = new ParticlePool();
    const d = createDozer(t.spawnX, t.spawnY, t.spawnHeading);
    const approach = [[77,88],[78.5,79],[80,70.4],[75,61.6]];
    const route = [...approach,...studies.hollywood.trail!];
    let next = 0;
    for (let i=0; i<30/SIM_DT && next<route.length; i++) {
      const [x,y] = route[next];
      const paved = next < approach.length;
      if (Math.hypot(x-d.x, y-d.y) < (paved ? 3.4 : next<6 ? 1.9 : 1.28)) {
        next++;
        continue;
      }
      const diff = Math.atan2(y-d.y,x-d.x)-d.heading;
      const turn = Math.atan2(Math.sin(diff), Math.cos(diff));
      const steer = Math.max(-1,Math.min(1,turn*2.45));
      const throttle = (paved ? .77 : .86) * Math.max(.17,1-Math.abs(turn)*.57);
      stepDozer(d,{throttle,steer,blade:!paved},SIM_DT);
      stepWorld(t,d,fx,SIM_DT);
    }
    expect(next).toBe(route.length);
    expect(d.elev).toBeGreaterThan(24);
  }, 15000);

  it("climbs the drive, demolishes the facade and deposits rubble without regrading the site", () => {
    const t = generate("hollywood"), f = t.network.grade!, before = f.revision;
    const d = createDozer(67.3,87,-Math.PI/2), fx = new ParticlePool();
    const initial = heightAt(f,d.x,d.y);
    let maxStep = 0, prev = initial;
    for (let i=0;i<390;i++) {
      stepDozer(d,{throttle:1,steer:0,blade:true},SIM_DT);
      stepWorld(t,d,fx,SIM_DT);
      maxStep = Math.max(maxStep, Math.abs(d.elev!-prev));
      prev = d.elev!;
    }
    expect(maxStep).toBeLessThan(.2);
    expect(d.elev!).toBeGreaterThan(initial+.9);
    expect(t.buildings[0].cells.some(c=>c.hp<=0)).toBe(true);
    expect(t.rubble.some(r=>r.elev<1 && heightAt(f,r.x,r.y)>5)).toBe(true);
    expect(f.revision).toBe(before);
  }, 15000);

  it("keeps catalog fragments relative to the surveyed ground", () => {
    const t = createTown();
    t.terrain = t.network.grade = createRelief(0, 0, 64, 64, () => 10);
    const sign = spawnAsset("billboard", 12, 12);
    sign.elev = 10;
    t.props = [sign];
    t.rubble = [];
    destroyProp(t, sign, new ParticlePool(), [], 11, 12);
    expect(t.rubble.length).toBeGreaterThan(0);
    for (const piece of t.rubble) expect(piece.elev).toBe(0);
  });

  it("emits collision sparks at the same local height on raised ground", () => {
    function impact(height: number) {
      const t = createTown(), fx = new ParticlePool(), driver = createDozer(2, 2, 0);
      t.props = [];
      t.buildings = [];
      t.roadCar = null;
      t.terrain = t.network.grade = createRelief(0, 0, 64, 64, () => height);
      const wreck = createVehicle("car", 14, 10), car = createVehicle("car", 11.5, 10);
      wreck.status = "wreck";
      wreck.sleeping = true;
      car.sleeping = false;
      car.vx = 6;
      car.elev = wreck.elev = height;
      t.vehicles = [wreck, car];
      const burst = vi.spyOn(fx, "burst");
      for (let i = 0; i < 90 && !burst.mock.calls.length; i++) stepVehicleWorld(t, driver, fx, [], SIM_DT);
      const hit = burst.mock.calls.find(([kind]) => kind === "metal");
      expect(hit).toBeDefined();
      return hit![3];
    }
    expect(impact(10)).toBeCloseTo(impact(0));
  });

  it("separates collisions by elevation, seats road vehicles, and nudges fragments downhill", () => {
    const t = createTown();
    t.props=[]; t.buildings=[]; t.features=[]; t.roadCar=null;
    const f = t.terrain = t.network.grade = createRelief(0,0,64,64,x=>4+x*.4);
    const v = createVehicle("car",16,16), d = createDozer(21,16,0), fx = new ParticlePool();
    v.sleeping=false;
    t.vehicles=[v];
    for (let i=0;i<10;i++) stepVehicleWorld(t,d,fx,[],SIM_DT);
    expect(v.elev).toBeCloseTo(heightAt(f,v.x,v.y));
    expect(v.pitch).toBeGreaterThan(.06);
    const box = vehicleBoxes(v)[0];
    expect(boxContact(box,{...box,z:0})).toBeFalsy();
    expect(boxContact(box,{...box})).toBeTruthy();
    const r = addDebrisBody(t,{x:12,y:15,w:.45,d:.32,material:"brick",layer:"fragment",vx:-.3});
    stepWorld(t,d,fx,SIM_DT);
    expect(r.vx).toBeLessThan(-.3);
    expect(r.x).toBeLessThan(12);
  });
});
