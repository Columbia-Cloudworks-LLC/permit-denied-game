import type { frontage } from './frontage';
import type { Works } from './works';
import type { ParticlePool } from '../../fx/particles';
import { destroyProp } from '../../sim/assets';
import { spawnFixtureFrags } from '../../sim/worldSim';
import { addDebrisBody } from '../../sim/debris';
import { applyCellDamage } from '../../structure/building';
import { applyFixtureDamage } from '../../structure/interior';
import { cellPresent, type Building, type Prop, type WorldEvent } from '../../structure/types';
import type { Dozer } from '../../vehicle/dozer';
import type { Town } from '../town';
import type { Community } from './clearwater';
import type { Department, Equipment, Station } from './annex';
import { hot, silver, stand, supply, steel } from './art';
import { box } from '../../render/uraniumSigns';
import { Soundscape } from './sound';
import { CloudRecord } from './record';
import { createCloudHud } from './status';

const messages: Record<Department, string> = {
  print: 'CONTENT FARM · The internet is now three pages shorter.',
  art: 'COMMONS · The originals are back in circulation.',
  jobs: 'HUMAN REPLACEMENT · The chairs have walked out.',
  call: 'CUSTOMER SERVICE · Your call is no longer important to us.',
  truth: 'TRUTH REFINERY · The spin cycle has stopped.',
  data: 'PERSONALIZATION · We have lost track of you.',
  permit: 'APPEAL GRANTED · Demolition permit APPROVED. Retroactively.',
};
const sites = new WeakMap<Town, Campus>();
const down = (b: Building) => b.retired || b.fullyDown || b.collapseBonusPaid;

export function dispatch(t: Town) {
  return sites.get(t)!;
}

function bank(b: Building) {
  // Order the shutdown along each cooling loop, then upstairs.
  const racks = b.fixtures
    .filter((f) => f.placementId.includes('rack'))
    .sort((a, c) => a.floor - c.floor || a.y - c.y || a.x - c.x);
  const supports = b.cells
    .filter((c) => c.floor === b.floors - 1 && (c.gy === 0 || c.gy === b.d - 1))
    .sort((a, c) => a.gx - c.gx || a.gy - c.gy);
  return {
    b,
    racks,
    supports,
    heat: 0,
    cut: -1,
    domino: -1,
    broken: 0,
    count: 0,
    failed: 0,
    coast: 1,
    rotor: 0,
    seen: new Set<number>(),
    row: [] as typeof racks,
  };
}
export type Hall = ReturnType<typeof bank>;

export class Campus {
  readonly sound = new Soundscape();
  readonly record: CloudRecord;
  readonly hud = createCloudHud(
    () => this.output(),
    () => this.report(),
  );
  readonly halls: Hall[];
  readonly tower: Building;
  readonly generators: Prop[];
  readonly bays: Prop[];
  readonly total: number;
  readonly station: Record<Department, Station>;
  readonly water;
  readonly coolant;
  readonly fuel;
  readonly gas;
  readonly homes;
  clock = 0;
  blackout = -1;
  backup = -1;
  silence = -1;
  answer = -1;
  irrigation = -1;
  spray = -1;
  returning = 0;
  rupture?: { x: number; y: number };
  private budded = false;
  private green = false;
  survey?: Prop;
  private readonly delivered = new Set<string>();
  private readonly notices: (readonly [() => boolean, string])[];
  private bulletinAt = 0;
  private beachOpen = false;
  private blackoutCause = '';
  private drySeconds = 0;

  constructor(
    readonly town: Town,
    readonly yard: Equipment,
    readonly community: Community,
    readonly works: Works,
    readonly entrance: ReturnType<typeof frontage>,
  ) {
    this.halls = town.buildings
      .filter((b) => b.archetypeId === 'cloud-factory' || b.archetypeId === 'data-hall')
      .map(bank);
    this.record = new CloudRecord(town.buildings, down);
    this.total = this.halls.reduce((n, h) => n + h.racks.length, 0);
    this.tower = town.buildings.find((b) => b.monument?.definition.figure === 'cooling-tower')!;
    this.gas = town.buildings.find((b) => b.archetypeId === 'ccgt-hall')!;
    this.generators = town.props.filter((p) => p.assetId === 'backup-generator');
    this.bays = town.props.filter((p) => p.assetId === 'switchyard-bay');
    this.homes = town.buildings.filter(
      (b) =>
        b.name === 'LAST HOLDOUT' ||
        [
          'cottage',
          'ranch',
          'manufactured-home',
          'side-by-side-duplex',
          'roadside-diner',
          'bakery',
          'elementary-school',
          'sawtooth-factory',
          'corner-shop',
        ].includes(b.archetypeId),
    );
    this.station = Object.fromEntries(yard.stations.map((s) => [s.kind, s])) as Record<Department, Station>;
    [this.water, this.coolant, this.fuel] = town.planGimmicks!;
    this.water.customSurface = true;
    this.notices = [
      [() => true, 'THE CLOUD · Your feedback has been forwarded to the bulldozer.'],
      [() => this.answer >= 0, 'SURVEY · One response recorded. Five tons.'],
      [() => this.station.permit.age >= 0, messages.permit],
      [
        () => this.survey !== undefined && this.answer < 0,
        'ONE LAST QUESTION · Visit the battery kiosk by the south gate.',
      ],
      [() => this.output() === 0, 'THE CLOUD IS OFFLINE · Listen to Clearwater.'],
      [
        () => this.entrance.roadWall.broken && this.entrance.closedRoad.every((p) => p.broken),
        'CLEARWATER · County road reopened.',
      ],
      [() => this.water.fired, 'CLEARWATER · Water returned to its original owners.'],
      [() => this.tower.monument?.phase === 'falling', 'NET ZERO · Now measured in storeys.'],
      [() => this.coolant.fired && this.silence < 0, 'COOLANT LEAK · Fans at maximum. Roof supports failing.'],
      [() => this.blackoutCause === 'gas', 'GAS PLANT · The temporary power supply has expired.'],
      [
        () => this.blackoutCause === 'grid' && this.silence < 0,
        'SWITCHYARD · Travelling blackout. Standby power failing.',
      ],
      [
        () =>
          this.halls.some((h) => h.broken >= 5 && h.heat > 0) &&
          !this.water.fired &&
          !this.coolant.fired &&
          this.silence < 0,
        'RACKS DOWN · Cooling loop ruptured. Watch the roof.',
      ],
      [
        () => this.bays.filter((p) => p.broken).length === 2 && this.output() > 0,
        'GRID UNSTABLE · One more switch bay will take the campus offline.',
      ],
      [() => this.fuel.fired && this.silence < 0, 'BACKUP POWER · Now running on optimism.'],
      ...yard.stations.map((s) => [() => s.age >= 0, messages[s.kind]] as const),
      [() => yard.ethics.broken, 'ETHICS COMMITTEE · Meeting adjourned.'],
      [
        () => this.clock > 12 && this.output() > 0 && this.bays.every((p) => !p.broken),
        'Follow the overhead mains north to the lake or hit three switch bays.',
      ],
      [
        () => this.silence > 8 && this.homes.some((h) => h.archetypeId === 'bakery' && !down(h)),
        'MAIN STREET · The market is back. Ruth has pies.',
      ],
      [
        () => this.clock > 28 && this.silence < 0 && this.station.permit.age < 0,
        'PERMIT DENIED · File an appeal at County Processing, east of the pump house.',
      ],
    ];
    for (const house of this.homes) house.powerOut = true;
    sites.set(town, this);
    town.stepSite = (d, dt, p, e) => this.step(d, dt, p, e);
  }

  live(h: Hall) {
    return down(h.b) || h.b.powerOut ? 0 : h.racks.reduce((n, r) => n + Number(!r.broken), 0);
  }
  output() {
    return Math.round((100 * this.halls.reduce((sum, h) => sum + this.live(h), 0)) / this.total);
  }
  get watching() {
    return this.silence < 0 && this.station.data.age < 0 && !this.station.data.host.powerOut;
  }
  get drawingWater() {
    return this.silence < 0 && !this.water.fired && this.tower.monument!.phase === 'standing' && !this.tower.powerOut;
  }
  get emergency() {
    return this.backup >= 0 && this.backup < 7 && this.silence < 0;
  }
  /** A pause is a natural time to read the local paper. No extra gauges cover the playfield. */
  report(): [string, string][] {
    const count = this.yard.cameras.filter((p) => !p.broken).length;
    const live = this.output();
    return [
      ['Slop output', live + '%'],
      ['Water extraction', this.drawingWater ? Math.ceil(live * 0.42) + ' ML/day' : 'Stopped'],
      ['Machine noise', Math.round(this.halls.reduce((n, h) => n + h.coast * 25, 0)) + '%'],
      ['Cameras online', String(this.watching ? count : 0) + ' / ' + this.yard.cameras.length],
      ['Auto denials', this.station.permit.age >= 0 ? 'APPROVED' : this.silence >= 0 ? '0/sec' : '360/sec'],
      ['Local artists credited', this.station.art.age >= 0 || !live ? '3 / 3' : '0 / 3'],
      ['Reservoir', Math.round(8 + 92 * this.water.level) + '%'],
      ['Corporate optimism', '100%'],
    ];
  }
  listen(audio: Parameters<Soundscape['update']>[0], dozer: Dozer) {
    this.sound.update(audio, this, dozer);
  }

  stop() {
    this.record.destroy();
    this.sound.stop();
  }

  next() {
    for (const [ready, text] of this.notices)
      if (!this.delivered.has(text) && ready()) {
        this.delivered.add(text);
        return text;
      }
  }
  /** Prioritise unique discoveries over the repeating dispatch chatter. */
  bulletin() {
    if (this.clock < this.bulletinAt) return;
    const text = this.next();
    if (text) this.bulletinAt = this.clock + 2.9;
    return text;
  }

  private spill(station: Station, particles: ParticlePool, events: WorldEvent[]) {
    const { kind, x, y } = station;
    station.age = 0;
    this.bulletinAt = 0;
    particles.burst(kind === 'jobs' ? 'metal' : 'wood', x, y, 1, 0.6);
    if (kind === 'art') for (const frame of this.yard.gallery) frame.p.drawSiteProp = frame.art;
    if (kind === 'jobs' || kind === 'art' || kind === 'print') {
      for (let i = 0; i < 10; i++) {
        const dir = i * 2.4;
        addDebrisBody(this.town, {
          x,
          y,
          w: 0.62,
          d: 0.43,
          layer: 'fragment',
          material: kind === 'jobs' ? 'metal' : 'wood',
          shape: 'panel',
          elev: 1.35,
          tint: kind === 'print' ? 0xfff4cc : kind === 'jobs' ? steel : [hot, supply, 0xefb624][i % 3],
          vx: Math.cos(dir) * 5,
          vy: Math.sin(dir) * 4 + 2,
          vz: 2 + (i % 4),
          omega: 6 - i,
          thickness: 0.07,
        });
      }
    }
    events.push({ kind: 'snap', x, y, z: 1, mag: 0.7 });
  }

  private trip(h: Hall, particles: ParticlePool, events: WorldEvent[]) {
    const b = h.b;
    if (!b.powerOut) {
      b.powerOut = true;
      b.visualRevision++;
      this.town.visualRevision++;
      particles.arcSparks(b.x + 2, b.y + 2, 2, 1.2);
      events.push({ kind: 'spark', x: b.x + 2, y: b.y + 2, z: 2, mag: 1.1 });
    }
  }

  private breakRack(h: Hall, index: number, particles: ParticlePool, events: WorldEvent[]) {
    const f = h.racks[index];
    if (!f || f.broken || down(h.b)) return 0;
    const hit = applyFixtureDamage(h.b, f, f.hp + 1, 0, 1, particles, events);
    spawnFixtureFrags(this.town, hit.frags, Math.min(96, this.town.rubble.length + 2));
    h.b.collisionDirty = true;
    particles.arcSparks(f.x, f.y, 0.65, 0.55);
    return hit.cash;
  }

  /** An isolated breach tips the next racks in its own aisle. Interrupting the feed
   * overheats one hall. Cutting the lake intake or tower affects all four in sequence. */
  private stepHall(h: Hall, i: number, dt: number, particles: ParticlePool, events: WorldEvent[]) {
    let cash = 0;
    const { b, racks } = h;
    if (this.blackout >= 0 && this.blackout > 1.1 + i * 1.16) this.trip(h, particles, events);
    if (b.powerOut && h.cut < 0) h.cut = 0;
    if (h.cut >= 0) h.cut += dt;
    const dry = this.drySeconds > i * 2.7;
    // A single floor has four cabinets per aisle. A fifth crush crosses the shared cooling return.
    const local = (b.campaignLandmark && this.coolant.fired) || h.broken >= 5;
    if ((dry || local) && !b.powerOut && !down(b)) {
      // Engage each cooling loop once. A subsequent loss of lake water can't delay a local failure.
      if (!h.heat && local) h.heat = 1.2;
      h.heat += dt;
      const stage = h.heat;
      if (stage >= 0.5 && this.backup < 0) this.backup = 0;
      if (stage > 2.5 && h.failed < racks.length && (h.failed + 1) * 0.145 < stage - 2.5) {
        cash += this.breakRack(h, h.failed++, particles, events);
      }
      if (stage > 4 && h.count < h.supports.length && h.count * 0.18 < stage - 4) {
        const c = h.supports[h.count++];
        if (cellPresent(c)) cash += applyCellDamage(b, c, c.hp + 12, 0, 1, particles, events);
        particles.burst(
          'steam',
          b.x + (c.gx + 0.5) * b.cellSize,
          b.y + (c.gy + 0.5) * b.cellSize,
          b.floors * 2.35,
          1.1,
        );
      }
      if (stage > 9) this.trip(h, particles, events);
    }
    const broken = racks.reduce((total, f) => total + Number(f.broken), 0);
    if (h.domino < 0 && h.heat === 0 && !b.powerOut && broken > h.broken && !down(b)) {
      const struck = racks.find((f) => f.broken && !h.seen.has(f.id));
      if (struck) {
        h.domino = 0;
        h.row = racks
          .filter((f) => !f.broken && f.floor === struck.floor && Math.abs(f.x - struck.x) < 0.45)
          .sort((a, c) => Math.abs(a.y - struck.y) - Math.abs(c.y - struck.y))
          .slice(0, 3);
      }
    }
    if (h.domino >= 0) {
      h.domino += dt;
      if (h.domino > 0.24) {
        const f = h.row.shift();
        if (f) cash += this.breakRack(h, racks.indexOf(f), particles, events);
        h.domino = h.row.length ? 0 : -1;
      }
    }
    for (const f of racks) if (f.broken) h.seen.add(f.id);
    h.broken = h.seen.size;
    const running = this.live(h) > 0;
    if (!running && !down(b) && !b.powerOut && h.heat === 0) this.trip(h, particles, events);
    h.coast = Math.max(0, Math.min(1, h.coast + (running ? dt : -dt * 0.47)));
    h.rotor += h.coast * dt * (h.heat ? 2.2 : 1);
    b.fanClock = h.coast ? h.rotor : undefined;
    return cash;
  }

  private step(dozer: Dozer, dt: number, particles: ParticlePool, events: WorldEvent[]) {
    this.clock += dt;
    if (this.output() <= 50 || this.water.level > 0.96) this.returning += dt;
    this.record.step(dt);
    let cash = 0;
    this.works.shell.steam(dt, this.drawingWater);
    cash += this.works.step(dt, particles, events, (b) => {
      const hall = this.halls.find((h) => h.b === b);
      if (hall && !down(b)) this.trip(hall, particles, events);
    });
    if (this.irrigation < 0 && this.entrance.sprinkler.broken) {
      this.irrigation = 0;
      particles.burst('steam', 51.43, 101.96, 0.3, 1.1);
    }
    if (this.irrigation >= 0) this.irrigation += dt;
    if (!this.beachOpen && (this.water.level >= 0.48 || this.irrigation >= 0.7)) {
      this.beachOpen = true;
      this.community.reopenBeach();
    }
    if (
      this.blackout < 0 &&
      (this.bays.filter((p) => p.broken).length >= 3 || down(this.gas) || this.works.towers[0].foot.broken)
    ) {
      this.blackout = 0;
      this.blackoutCause = down(this.gas) ? 'gas' : 'grid';
    }
    if (this.blackout >= 0) {
      this.blackout += dt;
      if (this.backup < 0) this.backup = 0;
    }
    if (this.backup >= 0) this.backup += dt;
    for (const s of this.yard.spans)
      if (!s.down && (s.a.broken || s.b.broken)) {
        s.down = true;
        const x = s.x + s.w / 2,
          y = s.y + s.d / 2;
        for (const offset of [-0.36, 0.36])
          addDebrisBody(this.town, {
            x: x + (s.d ? offset : 0),
            y: y + (s.w ? offset : 0),
            w: s.w || 0.36,
            d: s.d || 0.36,
            material: 'metal',
            layer: 'remnant',
            shape: 'beam',
            elev: 5,
            tint: offset > 0 ? 0x397772 : silver,
            thickness: 0.32,
            vz: -1,
            omega: offset,
          });
        particles.burst('steam', x, y, 4, 1.6);
        events.push({ kind: 'snap', x, y, z: 4, mag: 1.4 });
        const valve = s.y < 36 ? this.water.triggers[0] : this.coolant.triggers[0];
        if (!valve.broken) cash += destroyProp(this.town, valve, particles, events, x, y);
      }
    for (const { host, canopy } of this.community.storefronts) {
      if (!canopy.broken && down(host)) cash += destroyProp(this.town, canopy, particles, events, dozer.x, dozer.y);
    }
    for (const s of this.yard.stations) {
      if (s.age >= 0) s.age += dt;
      else if (s.machine.broken || down(s.host) || s.host.fixtures.some((f) => f.broken)) {
        cash += destroyProp(this.town, s.machine, particles, events, dozer.x, dozer.y);
        this.spill(s, particles, events);
      }
    }
    if (!this.rupture && (this.coolant.fired || this.water.fired)) {
      const p = (this.coolant.fired ? this.coolant : this.water).triggers.find((p) => p.broken);
      this.rupture = p ? { x: p.x + p.w / 2, y: p.y + p.d / 2 } : { x: 65, y: 12 };
      this.spray = 0;
    }
    if (this.rupture) this.spray += dt;
    if (this.water.fired || this.tower.monument!.phase === 'falling' || this.tower.monument!.phase === 'gone')
      this.drySeconds += dt;
    for (let i = 0; i < this.halls.length; i++) cash += this.stepHall(this.halls[i], i, dt, particles, events);
    const out = this.output();
    if (!this.water.fired && out > 0) {
      // Reduced demand leaves a trickle in the river even if the intake is intact.
      const target = out <= 25 ? 0.8 : out <= 50 ? 0.52 : out <= 75 ? 0.16 : 0;
      this.water.level = Math.max(this.water.level, Math.min(target, this.water.level + dt * 0.12));
    }
    if (!this.entrance.pools[1].broken && down(this.yard.office))
      cash += destroyProp(this.town, this.entrance.pools[1], particles, events, 49, 98);
    if (!this.budded && out <= 50) {
      this.budded = true;
      for (const p of this.entrance.townside.stressed)
        if (!p.broken && p.crown && p.crown.drought === 'dry') delete p.crown.drought;
    }
    if (!this.green && out <= 25) {
      this.green = true;
      for (const p of this.entrance.townside.stressed) if (!p.broken && p.crown) delete p.crown.drought;
    }
    if (out === 0) {
      if (this.silence < 0) {
        this.silence = 0;
        this.community.reopenTown();
        for (const frame of this.yard.gallery) frame.p.drawSiteProp = frame.art;
        this.bulletinAt = 0;
        for (const h of this.halls) this.trip(h, particles, events);
        this.town.visualRevision++;
        this.tower.powerOut = true;
        this.tower.visualRevision++;
        for (const s of this.yard.stations) {
          s.host.powerOut = true;
          s.host.visualRevision++;
        }
        for (const b of this.homes) {
          b.powerOut = false;
          b.visualRevision++;
        }
        if (!this.water.fired) cash += destroyProp(this.town, this.water.triggers[0], particles, events, 63, 12);
      }
      this.silence += dt;
      if (this.silence > 4 && !this.survey) {
        this.survey = stand(this.town, 'vending', 81, 99, 2.6, 1.4, (g, p) =>
          box(g, p.x, p.y, 0, p.w, p.d, 0.17, steel),
        );
        this.survey.hp = this.survey.maxHp = 4;
        particles.burst('steam', 81, 99, 0.25, 0.5);
      }
      if (this.answer >= 0) this.answer += dt;
      else if (this.survey?.broken) {
        this.answer = 0;
        this.bulletinAt = 0;
      }
    }
    return cash;
  }
}
