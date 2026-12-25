import type { Building, Prop } from '../structure/types';
import type { Dozer, DriveInput } from '../vehicle/dozer';
import { dozerSpeed } from '../vehicle/dozer';
import type { Town } from '../world/town';
import { playableBounds } from '../world/survey';
import { terrainTraversalAt, movementBlocked } from '../world/terrainFeatures';
import { spawnPointClear } from '../world/rural';
import { clamp } from '../game/math';
import { DivineRun, sum, type Act, type Strike, type Volley } from '../game/divineRun';
import { retributionFor, type DivineSave, type Speaker } from '../game/retribution';
import { gags, offended, punishment, type Line } from '../game/divineDialogue';

interface Point {
  x: number;
  y: number;
}
interface Frog extends Point {
  born: number;
  size: number;
  angle: number;
}
export const CARPET_RADIUS = 2.15;
export const CARPET_FRINGE = 1.05;

export const offset = (p: Point, angle: number, forward: number, side = 0): Point => ({
  x: p.x + forward * Math.cos(angle) - side * Math.sin(angle),
  y: p.y + forward * Math.sin(angle) + side * Math.cos(angle),
});
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const sideOf = (p: Point, q: Point, h: number) => (p.y - q.y) * Math.cos(h) - (p.x - q.x) * Math.sin(h);
const clear = (town: Town, p: Point, radius: number) => {
  const bounds = playableBounds(town);
  return (
    p.x > bounds.minX + radius &&
    p.y > bounds.minY + radius &&
    p.x < bounds.maxX - radius &&
    p.y < bounds.maxY - radius &&
    !movementBlocked(terrainTraversalAt(town.features, p.x, p.y, town.surface)) &&
    spawnPointClear(town.buildings, town.props, p.x, p.y, radius) &&
    !town.vehicles?.some((v) => !v.deckId && distance(v, p) < 1 + radius)
  );
};

// Look for open pavement in front of the moving rig. No teleport through a
// building, water, a cliff or a blocked street. Motion still runs through stepWorld.
function lane(town: Town, d: Dozer) {
  const heading = d.heading + ((d.throttle ?? 0) < 0 ? Math.PI : 0);
  const reach = clamp(4 + dozerSpeed(d) * 0.8, 5, 11);
  for (const turn of [0, 0.38, -0.38, 0.85, -0.85, Math.PI, 1.57, -1.57, 2.36, -2.36]) {
    const angle = heading + turn;
    let last: Point | undefined;
    for (let i = 2; i <= reach; i++) {
      const p = offset(d, angle, i);
      if (!clear(town, p, 0.65)) break;
      last = p;
    }
    if (last && distance(d, last) >= 3) return { spot: last, angle };
  }
  // A hemmed-in dozer is the only guaranteed reachable surface in the lane.
  // The carpet's separate swept-path check still governs any boost.
  return { spot: { x: d.x, y: d.y }, angle: heading };
}

export function frontage(b: Building, p: Point) {
  return { x: clamp(p.x, b.x, b.x + b.w * b.cellSize), y: clamp(p.y, b.y, b.y + b.d * b.cellSize) };
}

function chooseBuilding(t: Town, d: Dozer, avoid: Set<Building>, lift: boolean) {
  let closest: Building | undefined;
  let best = 18;
  for (const b of t.buildings) {
    if (
      b.fullyDown ||
      b.retired ||
      b.commandHq ||
      b.ownShell ||
      b.campaignLandmark ||
      b.cityLandmark ||
      avoid.has(b) ||
      b.monument ||
      b.elevatedTank ||
      b.silos ||
      b.coreCollapse ||
      b.floors > 4
    )
      continue;
    const at = frontage(b, d);
    const gap = distance(at, d);
    if (
      gap < (lift ? 2.4 : 0.15) ||
      gap >= best ||
      (lift &&
        (b.cells.some((c) => c.state !== 'intact') ||
          b.w * b.d > 200 ||
          t.vehicles?.some((v) => !v.deckId && distance(frontage(b, v), v) < 0.4)))
    )
      continue;
    const score = gap - Math.cos(Math.atan2(at.y - d.y, at.x - d.x) - d.heading) * 2;
    if (score < best) {
      best = score;
      closest = b;
    }
  }
  return closest;
}

export class Encounter {
  age = 0;
  length = 10;
  stage = 0;
  cooldown = 0;
  buildup = 0;
  slick = 0;
  boost = 0;
  held = 0;
  angle: number;
  spot: Point;
  /** World-space handoff to the beam, recorded on the actual steering tick. */
  guided?: Point & { at: number; heading: number };
  /** Previous facade for the guardian's flight to the next one. */
  departure?: Point;
  start: Point;
  target?: Building;
  hydrant?: Prop;
  frogs: Frog[] = [];
  spots: Point[] = [];
  hint: string;
  kind: Act;
  constructor(
    readonly strike: Strike,
    town: Town,
    d: Dozer,
    avoid: Set<Building>,
  ) {
    const { spot, angle } = lane(town, d);
    this.kind = strike.act;
    this.hint = gags[this.kind][1];
    this.spot = spot;
    this.start = { x: d.x, y: d.y };
    this.angle = angle;
    switch (this.kind) {
      case 'frog':
        this.frogs.push({ ...spot, size: 1, born: 0, angle });
        break;
      case 'cheek':
      case 'angel':
      case 'rapture': {
        this.target = chooseBuilding(town, d, avoid, this.kind === 'rapture');
        if (this.target) this.spot = frontage(this.target, d);
        else if (this.kind === 'rapture') this.hint = 'Dodge the beam';
        else this.hint = this.kind === 'cheek' ? 'Back into the next wall' : 'Switch walls after the first hit';
        break;
      }
      case 'wine': {
        let best = 12;
        for (const p of town.props)
          if (!p.broken && p.assetId === 'fire-hydrant' && distance(d, p) < best) {
            this.hydrant = p;
            best = distance(d, p);
          }
        if (this.hydrant)
          this.spot = { x: this.hydrant.x + this.hydrant.w / 2, y: this.hydrant.y + this.hydrant.d / 2 };
        break;
      }
      case 'rest':
        this.spots = [-1.6, 0, 1.6].map((side) => offset(spot, angle, 0, side));
        break;
      case 'wishes':
        this.spots = [-2.6, 0, 2.6].map((side) => offset(spot, angle, 0, side));
        break;
      case 'alarms':
        this.angle = (Math.round((angle * 2) / Math.PI) * Math.PI) / 2;
        break;
      case 'intervention':
        this.spot = offset(d, angle, Math.min(5, distance(d, spot)));
        break;
      case 'crescent':
        this.length = 8;
        break;
    }
  }
  get lift() {
    if (this.kind !== 'rapture' || !this.target) return 0;
    const u = clamp(Math.min((this.age - 1.7) * 1.92, (this.length - this.age) * 1.3), 0, 1);
    return 3.4 * u * u * (3 - 2 * u);
  }
  get wish() {
    return this.kind === 'wishes' ? this.stage : 0;
  }
  get rideHeight() {
    return this.kind === 'carpet' && this.stage === 1 && this.boost > 0
      ? 1.9 * Math.sin((this.boost * Math.PI) / 0.85)
      : 0;
  }
}

/** All timings, interactions and rewards belong to the simulation. Rendering
 * a paused town or looking away from a gag cannot change its outcome. */
export class Retribution {
  readonly run: DivineRun;
  active?: Encounter;
  line?: Line;
  lineTime = 0;
  notice?: Line;
  miracle = '';
  noticeTime = 0;
  extras?: Volley;
  shake = 0;
  refund = 0;
  sound?: Speaker | 'trio' | 'split' | 'bell';
  private readonly earned: Volley = { Jesus: 0, Yahweh: 0, Allah: 0 };
  private awarding = false;
  private lastWord = '';
  private delayed?: Line;
  private readonly avoid: Set<Building>;
  private firstDamage = false;
  private warned = false;
  private time = 0;

  constructor(
    save: DivineSave | undefined,
    readonly town: Town,
    readonly origin: string,
    sandbox: boolean,
    required: Building[],
    private readonly persist?: (save: DivineSave) => void,
  ) {
    this.run = new DivineRun(save, town.seed, sandbox);
    this.avoid = new Set(required);
    const sacred = required.find((b) => retributionFor(b.archetypeId));
    if (sacred) {
      this.notice = {
        speaker: retributionFor(sacred.archetypeId)!,
        origin,
        text: sacred.name + ' · +1 retribution on demolition',
      };
      this.noticeTime = 3.6;
    }
  }

  down(b: Building) {
    if (this.active?.kind === 'guilt') this.active.buildup = Math.min(5, this.active.buildup + 1);
    const speaker = retributionFor(b.archetypeId);
    if (!speaker) return;
    const p = this.run.earn(speaker, this.origin);
    this.persist?.(this.run.snapshot());
    const burst = this.noticeTime > 0 && this.awarding;
    this.awarding = true;
    this.earned[speaker]++;
    this.notice = undefined;
    this.miracle = '';
    this.noticeTime = 3;
    if (burst) return;
    const line = offended(p, b.archetypeId === 'painted-church');
    if (this.active || this.lineTime > 1) this.delayed = line;
    else this.say(line);
  }

  private say(line: Line, duration = 3.6) {
    this.line = line;
    this.lineTime = duration;
    this.sound = line.speaker;
  }

  private reply(text: string, speaker?: Speaker) {
    const p = this.active!.strike.point;
    this.say({ speaker: speaker ?? p.speaker, text, origin: p.origin }, 2.8);
  }

  private little(extras: Volley) {
    this.notice = undefined;
    this.awarding = false;
    this.extras = extras;
    this.shake = 2.5;
    this.miracle = sum(extras) + ' little miracle' + (sum(extras) === 1 ? '' : 's');
    this.noticeTime = 2.5;
  }

  win() {
    // The Painted Church can be the very last objective. Keep a reaction that
    // the driver would otherwise lose to the victory animation.
    const line = this.delayed ?? (this.awarding && this.noticeTime > 1.5 ? this.line : undefined);
    if (line) this.lastWord = '\n' + line.speaker + '  ·  “' + line.text + '”';
    const save = this.run.win((v) => this.little(v));
    this.active = undefined;
    this.line = undefined;
    this.lineTime = this.noticeTime = this.shake = 0;
    this.sound = undefined;
    this.delayed = undefined;
    return save;
  }

  // A forecast follows the current driving line. Never lock a moving
  // vehicle into a stale or obstructed location when the strike begins.
  forecast(d: Dozer) {
    const strike = this.run.preview;
    if (strike) return new Encounter(strike, this.town, d, this.avoid);
  }

  get warning() {
    return this.run.warning;
  }
  balance() {
    const v = this.run.counts();
    if (!this.run.hasPoints) return;
    return (
      'Divine Retribution · Jesus ' +
      v.Jesus +
      ' · Yahweh ' +
      v.Yahweh +
      ' · Allah ' +
      v.Allah +
      (this.run.used ? ' · ' + this.run.used + ' pending a win' : '')
    );
  }

  summary() {
    const n = sum(this.run.counts()) + (this.run.won ? 0 : this.run.used);
    if (!n && !this.run.cleared) return;
    const balance = n + (n === 1 ? ' remains' : ' remain');
    const points = Object.entries(this.earned)
      .filter(([, count]) => count)
      .map(([name, count]) => name + ' +' + count)
      .join(' · ');
    const earned = points ? '\n' + points : '';
    if (!this.run.won) return 'Divine Retribution · ' + balance + ' · No points cleared' + earned;
    return (
      'Divine Retribution · ' +
      this.run.cleared +
      ' cleared · ' +
      balance +
      (this.run.quick ? ' · ' + this.run.quick + ' little miracle' + (this.run.quick === 1 ? '' : 's') : '') +
      earned +
      this.lastWord
    );
  }
  get rise() {
    return this.active?.rideHeight ?? 0;
  }
  lift(b: Building) {
    return this.active?.target === b ? this.active.lift : 0;
  }
  get armored() {
    return this.active?.wish === 2;
  }

  begin(strike: Strike, d: Dozer) {
    this.active = new Encounter(strike, this.town, d, this.avoid);
    const line = punishment(strike.point, strike.act, this.origin);
    if (strike.act === 'rapture' && !this.active.target) line.text = 'I can save you. Hang on. How much do you weigh?';
    this.say(line, strike.act === 'intervention' ? 1.9 : 3.6);
    if (sum(strike.extras)) this.little(strike.extras);
  }

  /** Preserve gross objective progress. Only this run's unbanked cut is at risk. */
  salvage(amount: number, bonus: number) {
    const e = this.active;
    if (!e || amount <= 0) return amount;
    if (e.wish === 3) {
      e.held += amount * 0.25;
      const extra = Math.floor(e.held);
      e.held -= extra;
      return amount + extra;
    }
    if (e.stage !== 0 || (e.kind !== 'tithe' && e.kind !== 'interest')) return amount;
    const held = e.kind === 'tithe' ? amount * 0.1 : Math.min(amount, bonus);
    const before = Math.floor(e.held);
    e.held += held;
    return amount - (Math.floor(e.held) - before);
  }

  private recover(e: Encounter) {
    this.refund += Math.floor(e.held);
    e.stage = 1;
    e.hint = 'Recovered $' + Math.floor(e.held);
    e.length = Math.min(e.length, e.age + 1.8);
    this.sound = 'bell';
  }

  /** Only reached on physical contacts, including rear bumper rams. */
  contact(b: Building, d: Dozer, x: number, y: number, rear: boolean) {
    const e = this.active;
    if (!e) return 1;
    const protectedTarget = this.avoid.has(b) || b.campaignLandmark || b.commandHq;
    if (e.kind === 'crescent') return distance(e.spot, { x, y }) < 4 ? 2 : 1;
    if (e.kind === 'interest' && e.stage === 0 && distance(e.spot, { x, y }) < 2) this.recover(e);
    if (protectedTarget) return 1;
    if (e.kind === 'rapture' && e.target === b) {
      if (e.lift > 0) {
        this.reject(d, e);
        return 0;
      }
      e.target = undefined;
      e.stage = 1;
      e.length = e.age + 1.5;
      this.reply('Well, I tried.');
    }
    if (e.kind === 'cheek' || e.kind === 'angel') {
      e.target ??= b;
      if (e.kind === 'angel' && b !== e.target && e.cooldown <= 0) {
        e.departure = e.spot;
        e.target = b;
        e.cooldown = 2;
        this.reply('He’s trying to save the building. Give him a second.');
        return 1;
      }
      if (e.target !== b) return 1;
      if (e.kind === 'angel') return 0.28;
      if (rear) {
        if (!e.stage) this.reply('Oh. You meant THOSE cheeks.');
        e.stage = 1;
        return 5;
      }
      this.reject(d, e);
      return 0;
    }
    return 1;
  }

  private reject(d: Dozer, e: Encounter) {
    if (e.cooldown > 0) return;
    e.cooldown = 1.1;
    d.vx = -Math.cos(d.heading) * 4.5;
    d.vy = -Math.sin(d.heading) * 4.5;
    d.pitchVel += 0.8;
    d.lastImpact = 0.3;
    this.reply(
      e.kind === 'cheek'
        ? 'I said TURN.'
        : e.target
          ? 'The building gets in. You know what you did.'
          : 'I’m going to need a bigger cloud.',
    );
  }

  step(d: Dozer, input: DriveInput, dt: number, unsafe: boolean, hit: boolean) {
    this.time += dt;
    this.noticeTime = Math.max(0, this.noticeTime - dt);
    if (this.line && (this.lineTime -= dt) <= 0) this.line = undefined;
    const strike = this.run.step(unsafe || !!d.fall || !!d.deckId, hit && !this.firstDamage);
    if (hit) this.firstDamage = true;
    if (this.warning && !this.warned) {
      this.sound = this.warning === 'intervention' ? 'trio' : this.run.speaker;
      this.warned = true;
    }
    if (strike) {
      this.warned = false;
      this.begin(strike, d);
    }
    if (!this.active && !this.line && this.delayed) {
      this.say(this.delayed);
      this.delayed = undefined;
    }
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * (Math.abs(input.steer) > 0.75 ? 6 : 1));
      input.topSpeed = (input.topSpeed ?? 8.6) * 0.9;
      d.rollVel += Math.sin(this.time * 19) * dt * 2.2;
    }
    const e = this.active;
    if (!e) return;
    e.age += dt;
    e.cooldown = Math.max(0, e.cooldown - dt);
    e.boost = Math.max(0, e.boost - dt);
    e.slick = Math.max(0, e.slick - dt);
    this.apply(e, d, input, dt);
    if (e.slick > 0) {
      input.grip = Math.max(0.12, (input.grip ?? 1) * 0.22);
      d.vx -= Math.sin(d.heading) * dt * 5;
      d.vy += Math.cos(d.heading) * dt * 5;
    }
    if (e.age >= Math.min(10, e.length)) this.active = undefined;
  }

  private apply(e: Encounter, d: Dozer, input: DriveInput, dt: number) {
    const nose = offset(d, d.heading, 1.55);
    const gap = Math.min(distance(nose, e.spot), distance(d, e.spot));
    const slow = (factor: number) => {
      input.topSpeed = (input.topSpeed ?? 8.6) * factor;
      input.turnMul = (input.turnMul ?? 1) * Math.max(0.55, factor);
      input.accel = (input.accel ?? 14.8) * factor;
    };
    switch (e.kind) {
      case 'frog': {
        for (let i = e.frogs.length - 1; i >= 0; i--) {
          const f = e.frogs[i];
          const t = e.age - f.born;
          if (f.size < 1 && t < 0.48) {
            const hop = offset(f, f.angle, dt * (f.size > 0.4 ? 6 : 2));
            f.x = hop.x;
            f.y = hop.y;
          }
          if (f.size === 0 || t < 0.38 || Math.min(distance(f, d), distance(f, nose)) > f.size + 0.76) continue;
          const count = f.size === 1 ? 12 : f.size > 0.4 ? 2 : 0;
          f.size = 0;
          f.born = e.age;
          e.slick = 1.8;
          if (count === 12) {
            this.reply('Oh, good. A plague. I was doing so well.');
            e.stage = 1;
            e.hint = 'Avoid the slime';
          }
          this.sound = 'split';
          for (let j = 0; j < count; j++)
            e.frogs.push({
              x: f.x,
              y: f.y,
              angle: f.angle + (j * 2 * Math.PI) / count,
              size: count === 12 ? 0.45 : 0.24,
              born: e.age,
            });
        }
        e.frogs = e.frogs.filter((f) => f.size || e.age - f.born < 3);
        if (e.frogs.some((f) => !f.size && distance(f, d) < 1.3)) e.slick = Math.max(e.slick, 0.65);
        if (!e.stage && e.age > 3 && distance(d, e.start) > 6 && gap > 3) {
          e.stage = 2;
          this.reply('I parted a sea. You went around a frog. We both have our gifts.');
        }
        break;
      }
      case 'rapture':
        if (e.target && (e.target.fullyDown || e.target.retired || e.target.cells.some((c) => c.state !== 'intact'))) {
          e.target = undefined;
          e.stage = 1;
          e.length = e.age + 1.5;
          this.reply('Well, I tried.');
        }
        if (!e.stage && e.age > 1.7 && gap < 1.9) this.reject(d, e);
        break;
      case 'cheek':
      case 'angel':
        if (e.target && (e.target.fullyDown || e.target.retired)) e.target = undefined;
        if (e.target) e.spot = frontage(e.target, d);
        break;
      case 'wine':
        if (!e.stage && (e.hydrant?.broken || gap < 1.8 || e.age > 3)) {
          e.stage = 1;
          if (gap > 5) e.spot = offset(d, d.heading, 2.5);
          e.spots = [-1, 0, 1].map((j) => offset(e.spot, e.angle, j * 1.8, j * 0.6));
        }
        if (e.spots.some((s) => distance(s, d) < 2.1)) {
          e.slick = 1.4;
          if (e.stage === 1) {
            this.reply('That was a very good year.');
            e.stage = 2;
          }
        }
        break;
      case 'tithe':
        if (!e.stage) {
          e.spot = offset(e.start, e.angle, 4 + Math.cos(e.age * 1.7), Math.sin(e.age * 1.45) * 1.8);
          if (gap < 1.45) this.recover(e);
          else e.hint = 'Catch the plate · $' + Math.floor(e.held) + ' held';
        }
        break;
      case 'salt':
        e.buildup = clamp(e.buildup + (input.throttle < -0.25 ? dt : input.throttle > 0.25 ? -dt * 2 : 0), 0, 1.5);
        if (e.buildup > 0.55) {
          slow(0.5);
          d.vx *= 1 - dt * 2;
          d.vy *= 1 - dt * 2;
          if (!e.stage) {
            e.stage = 1;
            this.reply('You looked back. I’m afraid I’ve set a precedent.');
          }
        }
        break;
      case 'desert':
        // The real objective stays intact. Driving through a mirage costs traction.
        e.angle += dt * 2;
        if (gap < 1.35 && !e.cooldown) {
          e.slick = 1.25;
          e.cooldown = 2;
          e.spot = offset(d, d.heading, 6);
          this.reply('Recalculating. I may have done this before.');
        }
        break;
      case 'rest':
        if (e.spots.some((p) => distance(p, d) < 2.2)) {
          if (Math.abs(input.throttle) > 0.15) {
            e.cooldown = 1.5;
            slow(0.45);
          } else if (!e.stage) {
            d.heat = Math.max(0, d.heat - 12);
            e.stage = 1;
            e.length = e.age + 1.5;
            this.reply('Even the engine gets a day off.');
          }
        }
        if (e.cooldown > 0) slow(0.75);
        break;
      case 'guilt':
        if (gap < 1.6 && !e.stage) {
          e.stage = 1;
          e.length = e.age + 1.5;
          this.reply('See? Was that so hard?');
        }
        if (!e.stage) {
          slow(0.92 - e.buildup * 0.08);
          e.hint = 'Hit the phone · ' + Math.round(8 + e.buildup * 8) + '% slower';
        }
        break;
      case 'carpet':
        if (!e.stage && gap < CARPET_RADIUS) {
          const edge = Math.abs(sideOf(d, e.spot, e.angle)) > CARPET_FRINGE;
          e.stage = edge ? 2 : 1;
          e.boost = edge ? 1.1 : 0.85;
          e.hint = edge ? 'Fringe boost' : 'Hold on!';
          this.reply(edge ? 'Oh, that was beautiful. I’m still furious.' : 'I’m the Most Merciful. The carpet isn’t.');
          e.length = Math.min(10, e.age + 3.2);
          if (!edge) {
            // Check a short flight down this street, then let the existing swept
            // hull physics handle every intervening contact and the landing.
            let reach = 0;
            if (!d.deckId && !d.fall)
              for (let i = 1; i <= 7; i++) {
                if (!clear(this.town, offset(d, d.heading, i), 1.12)) break;
                reach = i;
              }
            e.buildup = reach;
            if (reach < 3) {
              e.stage = 3;
              e.boost = 0.35;
            }
          }
        }
        if (e.boost > 0 && !d.fall && !d.deckId) {
          if (e.stage === 2) input.boost = { speed: Math.max(13, (input.topSpeed ?? 8.6) * 1.4), turn: 0.85 };
          else input.boost = { speed: e.stage === 3 ? 3 : e.buildup / 0.85, turn: 0.16 };
        }
        break;
      case 'wishes':
        if (!e.stage) {
          const pick = e.spots.findIndex((p) => distance(nose, p) < 1.5);
          if (pick >= 0 || e.age >= 2.8) {
            const side = sideOf(d, e.start, e.angle);
            e.stage = pick >= 0 ? pick + 1 : side < -0.7 ? 1 : side > 0.7 ? 3 : 2;
            e.hint = ['', 'Speed · no brakes', 'Armor · heavy tracks', 'Cash +25% · extra weight'][e.stage];
            this.reply(
              [
                '',
                'You wished for speed. Brakes cost extra.',
                'Solid as a rock. About as quick, too.',
                'I paid you in loose change.',
              ][e.stage],
            );
          }
        }
        if (e.wish === 1) input.boost = { speed: Math.max(11, (input.topSpeed ?? 8.6) * 1.28), turn: 0.82 };
        if (e.wish === 2) slow(0.55);
        if (e.wish === 3) slow(0.74);
        break;
      case 'interest':
        if (!e.stage) {
          if (distance(nose, e.spot) < 1.4 && (d.throttle ?? 0) > 0) {
            const p = offset(d, d.heading, 2.3);
            if (this.town.buildings.some((b) => !b.retired && !b.fullyDown && distance(frontage(b, p), p) < 0.7))
              this.recover(e);
            else if (clear(this.town, p, 0.45)) e.spot = p;
          }
          if (!e.stage) e.hint = 'Push copper into a wall · $' + Math.floor(e.held) + ' held';
        }
        break;
      case 'alarms':
        if (e.age >= (e.stage + 1) * 1.95 && e.stage < 5) {
          const good = Math.cos(d.heading - e.angle) > 0.7 && Math.abs(input.throttle) < 0.2;
          d.heat = good ? Math.max(0, d.heat - 10) : Math.min(Math.max(94, d.heat), d.heat + 3);
          e.buildup = good ? 1 : -1;
          e.cooldown = 0.6;
          this.sound = 'bell';
          e.stage++;
          e.angle += Math.PI / 2;
        }
        if (e.cooldown && e.buildup < 0) slow(0.68);
        e.hint = e.cooldown
          ? e.buildup > 0
            ? 'On time · cooled'
            : 'Late · engine sputter'
          : 'Face the arrow and coast · ' + Math.min(5, e.stage + 1) + '/5';
        break;
      case 'crescent':
        e.spot = offset(d, d.heading, 2 + Math.sin(e.age * 1.4) * 2, Math.sin(e.age * 2) * 3);
        if (e.age > 7 && !e.stage) {
          e.length = 10;
          e.stage = 1;
          this.reply('Wait. Somebody in another time zone hasn’t seen it yet.');
        }
        e.hint = 'Moonlit walls · double damage · ' + Math.ceil(e.length - e.age) + 's';
        break;
      case 'intervention':
        if (!e.stage && e.age > 2) {
          e.stage = 1;
          this.reply('Should I call off the frog?', 'Yahweh');
        }
        if (e.stage === 1 && e.age > 4) {
          e.stage = 2;
          this.reply('Bit late. He’s airborne.', 'Allah');
        }
        if (e.stage < 3 && gap < 2.1 && !e.buildup) {
          e.guided = { ...nose, at: e.age, heading: d.heading };
          e.buildup = 1;
          e.hint = 'Frog lined up · stand clear';
        }
        if (e.stage === 2 && e.age > 6 && e.buildup) {
          e.stage = 3;
          e.length = e.age + 2.5;
          e.hint = 'One frog saved · engine cooled';
          this.reply('At least I saved somebody.', 'Jesus');
          this.sound = 'trio';
          d.heat = Math.max(0, d.heat - 10);
        }
        if (e.age > 6 && !e.buildup) {
          if (e.stage === 2) {
            e.stage = 4;
            e.spot = offset(d, d.heading, 2.7);
            e.hint = 'Missed the beam · avoid the slime';
          }
          if (gap < 1.9) {
            e.slick = 1.3;
            slow(0.8);
          }
        }
        break;
    }
  }
}
