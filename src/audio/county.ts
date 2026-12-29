import { FIREBALL } from '../game/constants';
import type { Building, RoofSection } from '../structure/types';
import type { Town } from '../world/town';
import type { VehicleState } from '../vehicle/types';
import type { Dozer } from '../vehicle/dozer';
import { distance, middle, space, type Point } from './acoustics';
import { Mixer, unit } from './mix';

const powered = new Set([
  'rtu',
  'rtu-large',
  'cooling-tower',
  'condenser-bank',
  'chiller',
  'split-condenser',
  'swamp-cooler',
  'exhaust-hood',
]);
const coast = /seattle|honolulu|vancouver|san-francisco|halifax|miami|santa-monica|san-diego/;
const cities = /chicago|new-york|manhattan|brooklyn|toronto|washington-dc/;

export class County {
  walls: Building[] = [];
  private sagging = new WeakSet<RoofSection>();
  private nextScan = 0;
  private nextLife = 0;
  private nextWeather = 0;
  private nextHorn = 0;
  private nextDog = 0;
  private nextCoast = 0;
  private nextFerry = 0;
  private nextCrackle = 0;
  private nextAir = 0;
  private nextHazard = 0;
  private centre?: Point;
  private motor?: Building;
  private house?: Building;
  private density = 0;
  private summer = false;
  private coastal = false;
  private metro = false;
  private readonly m: Mixer;
  constructor(
    m: Mixer,
    readonly town: Town,
    city: string,
    private campus: boolean,
  ) {
    this.m = m;
    this.coastal = coast.test(city) || town.climate.id === 'tropical-island';
    this.metro = cities.test(city) || town.campaignLevel === 'city-downtown';
    this.summer = town.look === 'summer' || /austin|houston|porvenir/.test(city) || !!town.home;
    this.nextDog = m.now + 6.25;
    this.nextLife = m.now + 0.47;
    this.nextCoast = m.now + 3;
    this.nextFerry = m.now + 11;
    this.nextWeather = m.now + 5;
  }

  // Scan buildings only on a camera move or at low frequency. Never traverse cells.
  private scan(ear: Point) {
    const now = this.m.now;
    if (now < this.nextScan && this.centre && distance(ear, this.centre) < 7) return;
    this.nextScan = now + 0.7;
    this.centre = ear;
    this.walls = [];
    this.motor = this.house = undefined;
    let motorDist = 31,
      houseDist = 28,
      storeys = 0;
    for (const b of this.town.buildings) {
      if (
        b.retired ||
        b.fullyDown ||
        b.x > ear.x + 48 ||
        b.x + b.w * b.cellSize < ear.x - 48 ||
        b.y > ear.y + 48 ||
        b.y + b.d * b.cellSize < ear.y - 48
      )
        continue;
      this.walls.push(b);
      const d = distance(ear, middle(b));
      if (d > 34) continue;
      storeys += Math.min(b.floors, 5);
      if (d < houseDist && b.kind === 'house') {
        this.house = b;
        houseDist = d;
      }
      if (
        !b.powerOut &&
        d < motorDist &&
        b.rooftop.some((f) => f.state === 'mounted' && powered.has(f.kind))
      ) {
        this.motor = b;
        motorDist = d;
      }
    }
    this.density = unit(storeys / 30);
  }

  private hazards(ear: Point, zoom: number, driver: Dozer) {
    const m = this.m,
      t = this.town,
      h = t.hazards;
    if (m.now < this.nextHazard) return;
    this.nextHazard = m.now + 0.11;
    let fire: Point | undefined, water: Point | undefined, loose: Point | undefined;
    let heat = 0,
      wash = 0,
      flow = 0,
      fuse = Infinity;
    function burning(p: Point, size: number) {
      const strength = size / (1 + distance(ear, p) * 0.06);
      if (strength > heat) {
        heat = strength;
        fire = p;
      }
    }
    if (h) {
      for (const p of h.pools) burning(p, p.r);
      for (const p of h.burn.hot) if (p.fuel !== 'wet') burning(p, p.r);
      for (const f of h.fires) burning(f.building, 1.4);
      for (const f of h.fuses) if (distance(driver, f) < 22) fuse = Math.min(fuse, f.t);
      if (
        h.burn.fronts.some((p) => p.kind === 'steam' && p.age < 0.5 && distance(ear, p) < 22) &&
        m.gate('steam', 0.46)
      )
        m.play('vent', 'world', 0.6, 0.65);
    }
    if (t.water) {
      for (const p of t.water.sources) {
        const v = t.water.surge / (1 + distance(ear, p) * 0.05);
        if (v > wash) {
          wash = v;
          water = p;
        }
      }
      if (t.water.wake * 0.36 > wash) {
        wash = t.water.wake * 0.36;
        water = driver;
      }
    }
    if (t.loose)
      for (const p of t.loose.sources) {
        const v = 1 / (1 + distance(ear, p) * 0.05);
        if (v > flow) {
          flow = v;
          loose = p;
        }
      }
    const at = (p?: Point) => p && space(ear, p, zoom, this.walls, 18);
    m.bed('flame', 'fire', 'world', unit(heat) * 0.82, 0.85 + unit(heat) * 0.18, at(fire));
    if (fire && m.now > this.nextCrackle) {
      this.nextCrackle = m.now + 0.6 + Math.random() * 1.8;
      m.play('wood', 'world', 0.24 * unit(heat), 1.4 + Math.random(), at(fire));
    }
    m.bed('surge', 'water', 'world', unit(wash) * 0.74, 0.67 + unit(wash) * 0.36, at(water));
    m.bed('wake', 'pour', 'world', unit(wash) * 0.56, 1.16, at(water));
    m.bed('grain', 'grain', 'world', flow * 0.62, 0.86, at(loose));
    const burn = unit(1 - fuse / FIREBALL.fuse);
    m.bed('warning', 'rain', 'wreck', burn * 0.8, 0.86 + burn * 1.35);
  }

  step(ear: Point, d: Dozer, zoom: number, night: boolean, spotter?: Point) {
    const m = this.m,
      t = this.town,
      now = m.now;
    this.scan(ear);
    this.hazards(ear, zoom, d);
    const at = (p: Point, range?: number) => space(ear, p, zoom, this.walls, range);
    if (now >= this.nextAir) {
      this.nextAir = now + 0.15;
      for (const b of this.walls) {
        if (b.fullyDown || b.retired || distance(middle(b), ear) > 24 || b.roofs.length === 0) continue;
        for (const r of b.roofs) {
          if (r.state !== 'sagging' || this.sagging.has(r)) continue;
          this.sagging.add(r);
          if (m.gate('groan', 1.3))
            m.play(r.material === 'wood' ? 'creak' : 'girder', 'wreck', 0.86, 0.86, at(middle(b)));
        }
      }
    }
    const detail = t.weatherDetail === 'off' ? 0 : t.weatherDetail === 'reduced' ? 0.4 : 1;
    const kind = t.weather.kind;
    const rain = detail * (kind === 'rain' ? 0.4 : kind === 'downpour' ? 0.92 : 0);
    m.bed('rain', 'rain', 'world', rain, kind === 'rain' ? 0.88 : 1.08);
    m.bed(
      'wind',
      'air',
      'world',
      0.042 + detail * (kind === 'dust' ? 0.57 : kind === 'flurries' ? 0.2 : kind === 'leaves' ? 0.12 : 0.02),
      kind === 'dust' ? 0.54 : kind === 'flurries' ? 0.68 : 1.17,
    );
    if (rain && kind === 'downpour' && now > this.nextWeather) {
      this.nextWeather = now + 13 + Math.random() * 25;
      m.play('thunder', 'world', 0.65 * detail, 0.74 + Math.random() * 0.28);
    }
    const outdoors = (1 - rain) * (1 - this.density * 0.69) * (t.look === 'winter' ? 0.19 : 1);
    m.bed(
      'bugs',
      'summer',
      'world',
      this.summer && !this.campus ? outdoors * (night ? 0.145 : 0.042) : 0,
      0.75 + 0.06 * Math.sin(now * 0.47),
    );
    if (!this.campus && !night && outdoors > 0.18 && now > this.nextLife) {
      this.nextLife = now + 7 + Math.random() * 15;
      m.play(
        'bird',
        'world',
        outdoors * 0.29,
        0.88 + Math.random() * 0.32,
        at({ x: ear.x + Math.random() * 20 - 10, y: ear.y + 3 }),
      );
    }
    if (this.house && !this.house.fullyDown && now > this.nextDog) {
      this.nextDog = now + 27 + Math.random() * 33;
      m.play('dog', 'world', 0.49, 0.82 + Math.random() * 0.27, at(middle(this.house), 22));
    }
    const motor = this.motor;
    const poweredOn =
      !this.campus &&
      motor &&
      !motor.powerOut &&
      !motor.fullyDown &&
      motor.rooftop.some((f) => f.state === 'mounted' && powered.has(f.kind));
    m.bed(
      'plant',
      'fan',
      'world',
      poweredOn ? 0.33 : 0,
      motor?.kind === 'industrial' ? 0.72 : 1.08,
      motor && at(middle(motor), 10),
    );
    let police: VehicleState | undefined, car: VehicleState | undefined, ferry: VehicleState | undefined;
    let train: VehicleState | undefined;
    let siren = 70,
      nearest = 60,
      berth = 95,
      count = 0;
    for (const v of t.vehicles) {
      if (v.status !== 'operational' || (!v.traffic && !v.afloat && !v.rail)) continue;
      const r = distance(ear, v);
      if (v.rail && r < 46 && Math.hypot(v.vx, v.vy) > 0.45) train = v;
      if (v.afloat && r < berth) {
        berth = r;
        ferry = v;
      }
      if (v.traffic?.role === 'police') {
        // A parked roadblock should not mask approaching responders.
        if (v.traffic.mode !== 'hold' && r < siren) {
          police = v;
          siren = r;
        }
      } else if (!v.afloat && r < 60) {
        if (Math.abs(v.vx) + Math.abs(v.vy) > 0.45) count++;
        if (r < nearest) {
          car = v;
          nearest = r;
        }
      }
    }
    const road = car && at(car, 22);
    m.bed('rail', 'shoe', 'traffic', train ? 0.64 : 0, 1.34, train && at(train, 24));
    m.bed(
      'traffic',
      'traffic',
      'traffic',
      count ? 0.12 + 0.24 * unit(count / 6) + (this.metro ? 0.21 : 0) : 0,
      car ? 0.73 + unit(Math.hypot(car.vx, car.vy) / 14) * 0.48 : 1,
      road,
    );
    m.bed(
      'siren',
      'siren',
      'traffic',
      police ? 0.68 : 0,
      police && /state|patrol|interceptor/.test(police.definitionId) ? 1.17 : 0.98,
      police && at(police, 26),
    );
    if (
      car?.traffic &&
      nearest < 16 &&
      (car.traffic.delayed || car.routeStatus === 'blocked') &&
      now > this.nextHorn
    ) {
      this.nextHorn = now + 8 + Math.random() * 9;
      m.play('horn', 'traffic', 0.46, 0.8 + Math.random() * 0.32, road);
    }
    const rider = t.authority?.mounted?.riders.find(
      (p) => distance(ear, p) < 27 && Math.hypot(p.vx, p.vy) > 1,
    );
    m.bed(
      'rider',
      'hooves',
      'traffic',
      rider ? 0.8 : 0,
      rider ? 0.78 + unit(Math.hypot(rider.vx, rider.vy) / 10) * 0.74 : 1,
      rider && at(rider),
    );
    // Follow the rendered aircraft on its approach and departure as well as
    // during the orbit. The two layers give the rotor its beat and its airflow.
    const orbit = spotter && { ...space(ear, spotter, zoom, [], 26), cutoff: 790 };
    m.bed('rotor', 'shoe', 'traffic', spotter ? 0.48 : 0, 1.42, orbit);
    m.bed('rotorAir', 'fan', 'traffic', spotter ? 0.25 : 0, 0.63, orbit);
    if ((this.coastal || ferry) && now > this.nextCoast) {
      this.nextCoast = now + 18 + Math.random() * 16;
      m.play('gulls', 'world', 0.31, 0.94, ferry && at(ferry, 44));
    }
    if (ferry && now > this.nextFerry) {
      this.nextFerry = now + 39 + Math.random() * 22;
      m.play('ferry', 'world', 0.48, 0.92, at(ferry, 58));
    }
  }
}
