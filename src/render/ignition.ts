import { preserveEffects } from '../fx/fidelity';
import { Container, Graphics, type WebGLRenderer } from 'pixi.js';
import type { Encore } from '../fx/encore';
import { windHeading } from '../fx/seasonWeather';
import { OverviewMesh } from './overviewMesh';
import { stroke, flake, type EffectPen } from './effectPen';
import { FireMesh } from './fireMesh';
import { detonation, explode, noise as rand, Plume, RICH_BLASTS, SOURCE_LIMIT, victoryBlastBudget } from './blast';
import type { Town } from '../world/town';
import { buildingFire, rollSmoke, type EmitFire } from './structureFire';
import { cellPresent } from '../structure/types';
import { heightAt } from '../world/elevation';
import { worldToScreen } from '../world/iso';
import type { Dozer } from '../vehicle/dozer';

const { sin, cos, exp, min, max, abs } = Math;
const sat = (n: number) => min(1, max(0, n));
type Point = { x: number; y: number };
type Source = Point & {
  angle: number;
  seed: number;
  s: number;
  mode: Plume;
  t: number;
  wind: number;
  alpha: number;
  cover: number;
  shield?: Point;
  hue?: number;
};

function spray(g: EffectPen, { x, y, s, t, wind, mode, seed }: Source, count: number) {
  if (t < 0 || t > 1.5) return;
  const arc = mode === Plume.Arc,
    dust = mode === Plume.Dust;
  for (let i = 0; i < count; i++) {
    const k = i * 3.73 + seed,
      theta = i * 2.39996 + seed,
      dt = t - rand(k) * 0.13;
    const v = (2.28 + (arc || dust ? 3.31 : 6.8) * rand(k + 2)) * s,
      life = 0.48 + 0.88 * rand(k + 9);
    if (dt < 0 || dt > life) continue;
    const u = cos(theta) * v + s * wind * 3,
      w = sin(theta) * v * 0.42 - (0.4 + rand(k + 8) * (dust ? 1.85 : arc ? 4.8 : 7.2)) * s;
    const travel = (1 - exp(-1.92 * dt)) * 0.52;
    const alpha = sat(((life - dt) * 2) / life);
    const q = x + travel * u,
      h = y + travel * w + s * (2.56 * dt * dt - 0.097);
    const len = (0.0028 + 0.02 * rand(k + 5)) * exp(-dt * 1.92),
      vx = u * len,
      vy = w * len + dt * 5.12 * s * 0.023;
    const z = s * (0.0038 + 0.0107 * rand(k - 3));
    if (h > y + s * 0.43) continue;
    if (dust || (!arc && i % 4 === 0)) {
      const u1 = z * 2.2 * cos(k + dt * 17),
        v1 = z * 3 * sin(k + dt * 17);
      flake(g, [q - u1, h - v1, q + v1, h - u1, q + u1, h + v1, q - z, h + z], 0x372823, alpha);
      stroke(g, q, h, q + u1, h + v1, z * 0.77, dust ? 0xbc9b82 : 0xdc9155, alpha);
    } else {
      stroke(g, q - vx, h - vy, q, h, z * 2.25, arc ? 0x358fff : 0xff7712, alpha * 0.52);
      stroke(
        g,
        q - vx * 0.68,
        h - vy * 0.68,
        q,
        h,
        max(0.58, z * 1.44),
        arc ? 0xbdffff : dt < 0.48 ? 0xfffdd2 : 0xffc256,
        alpha,
      );
    }
  }
}

function embers(g: EffectPen, { x, y, s, t, wind, alpha, seed, angle }: Source, count: number) {
  const aDirection = angle * 0.54;
  for (let i = 0; i < count; i++) {
    const k = i * 17 + seed,
      u = (rand(k) + t * (0.43 + 0.57 * rand(k + 3))) % 1;
    const h = u * (0.94 + 2.64 * rand(k - 3)),
      a =
        x +
        s *
          ((rand(k - 7) - 0.5) * 1.3 +
            aDirection * (1 - exp(-3 * h)) +
            wind * h +
            0.17 * sin(t * 4 + k + u * 5)),
      b = y - s * h;
    stroke(
      g,
      a,
      b,
      a - s * 0.016 * cos(k + t),
      b + s * (0.022 + u * 0.044),
      max(0.61, s * 0.019),
      u > 0.59 ? 0xff7222 : 0xffe06e,
      sat(3.1 - 3.1 * u) * alpha,
    );
  }
}

// Carbon, hot fissures and a cooler ash fringe. The footprint is attached to
// the original wall plane or the ground even when the source itself moves.
function residue(g: Graphics, p: Point, s: number, age: number, side?: number, intensity = 1) {
  const k = p.x * 0.03 + p.y * 0.07;
  const fade = sat((120 - age) / 12) * intensity;
  // The exhaust fades into the pavement in broken lobes with a few
  // displaced chips. Decals on vertical walls retain their clipped shape.
  if (!side && s>14 && intensity>=.9) {
    for (let i=0;i<12;i++) {
      const a=k+i*2.4, u=cos(a),v=sin(a)*.5;
      const start=s*(.61+rand(k+i)*.37), end=s*(1.02+.48*rand(k-i));
      const x=p.x+u*start,y=p.y+v*start;
      g.poly([x+v*6,y-u*2,x-v*8,y+u*3,p.x+u*end,p.y+v*end])
        .fill({color:0x3a3029,alpha:fade*(.13+rand(i+k)*.19)});
      if (i%3) continue;
      const px=p.x+u*end, py=p.y+v*end;
      g.poly([px-2,py+1,px+3,py,px,py-2]).fill({color:0x271f1e,alpha:fade*.74});
      g.poly([px-2,py,px+1,py-2,px-2,py-2]).fill({color:0xaf8961,alpha:fade*.74});
    }
  }
  for (let j = 0; j < 3; j++) {
    const pts = [];
    for (let i = 0; i < 23; i++) {
      const a = (i * 6.283) / 23;
      const r = s * (0.79 + 0.38 * rand(k + i)) * (1.08 - j * 0.25);
      const u = cos(a) * r,
        v = sin(a) * r;
      pts.push(p.x + u, p.y + (side ? (side === 1 ? u : -u) * 0.5 - v * 0.64 : v * 0.45));
    }
    g.poly(pts).fill({ color: j ? 0x1f1919 : 0x68504b, alpha: (j ? 0.47 : 0.36) * fade });
  }
  if (age < 19)
    for (let i = 0; i < 7; i++) {
      const u = (rand(i + k) - 0.5) * s * 1.3,
        v = (rand(i + k + 81) - 0.5) * s * 0.55;
      g.moveTo(p.x + u, p.y + v)
        .lineTo(p.x + u + s * 0.073, p.y + v - s * 0.033)
        .stroke({
          color: i % 2 ? 0xffb932 : 0xe94e18,
          width: max(0.64, s * 0.022),
          alpha: (1 - age / 19) * (0.6 + 0.35 * sin(age * 5 + i * 4 + k)) * sat(intensity * 2),
        });
    }
}

/** A strafing pass scuffs material along its flight path. Feather the ends
 * over adjacent hits without inventing craters between separate salvos. */
function rake(g: Graphics, p: Point, s: number, age: number, bearing: number, snow: boolean, low: boolean) {
  const k = p.x * .163 - p.y * .137;
  const h = bearing + (rand(k) - .5)*.32;
  const dx = cos(h)-sin(h), dy = cos(h)+sin(h);
  const length = (.77 + rand(k+1)*.87) * s;
  const width = (.24 + rand(k+2)*.33) * s;
  const fade = sat((120-age)/12);
  const cut = (a:number,b:number) =>
    [p.x + dx*a*length - dy*b*width, p.y + .5*(dy*a*length + dx*b*width)];
  const skitter = rand(k+6)-.5;
  for (let j=0;j<3;j++) {
    const size = [1.6,1,.56][j];
    const points:number[] = [];
    for (let i=0; i<13; i++) {
      const theta=i*6.283/13;
      const a=cos(theta), b=sin(theta), taper=.52+.6*rand(k+23*j+i);
      const q=cut(size*a*taper+(j===0?.32:-.07),size*b*taper*(1-.37*a)+skitter);
      points.push(...q);
    }
    const color = j===0 ? (snow ? 0x8194a2 : 0x806245) : j===1 ? 0x423936 : 0x1f2022;
    g.poly(points).fill({color,alpha:fade*[.34,.46,.72][j]});
  }
  if (low) return;
  // Glints of exposed aggregate and ice to one side, displaced grit on the other.
  for (let i=0; i<7; i++) {
    const a = -.78 + rand(k+33+i)*2.56, b=(i%2?1:-1)*(.48+rand(k+80+i)*1.28)+skitter;
    const r=.046+rand(k+101+i)*.18;
    g.poly([...cut(a,b),...cut(a+r,b-.08),...cut(a+r*.26,b+.18)])
      .fill({color:i%3===1 ? snow?0xf3fdff:0xb6a180:0x453939, alpha:fade*.73});
  }
  if (age<8) {
    const [x,y]=cut(-.26,skitter),[u,v]=cut(.26,skitter+.17);
    g.moveTo(x,y).lineTo(u,v).stroke({width:max(.75,s*.06),color:0xff8834,
      alpha:sat(1-age*.125)*(.64+.24*sin(k+age*6))});
  }
}

// Canvas fallback follows the same positions, heat and timing as WebGL.
function paintPatch(
  g: Graphics,
  kind: Plume,
  x: number,
  y: number,
  s: number,
  heat: number,
  alpha: number,
  k: number,
  a: number,
) {
  const plume = kind === Plume.Billow || kind === Plume.Chaff;
  for (let j = 0; j < (plume ? 3 : 1); j++) {
    const pts = [];
    for (let i = 0; i < 24; i++) {
      const theta = (i * Math.PI) / 12;
      const r = s * (0.79 + 0.34 * rand(k + i)) * (1 - j * 0.25);
      const u = r * cos(theta),
        v = r * sin(theta) * (plume ? 1 : heat);
      pts.push(x + u * cos(a) - v * sin(a), y - v * cos(a) - u * sin(a) - j * s * 0.06);
    }
    const color =
      plume && heat + 0.16 * j > 0.57
        ? heat + 0.16 * j > 1.08
          ? 0xffdb62
          : 0xea5a13
        : kind === Plume.Skirt || kind === Plume.Chaff
          ? 0xb69370
          : j
            ? 0x544946
            : 0x2f292a;
    g.poly(pts).fill({ color, alpha: alpha * (plume ? 0.7 : 0.42) });
  }
}

// Used on renderers without a GLSL backend. Keep wind and ignition timing.
function painted(g: Graphics, src: Source) {
  const { x, y, s, t, wind, mode, alpha, seed, angle } = src;
  const dust = mode === Plume.Dust;
  if (mode === Plume.Haze || mode === Plume.Arc) return;
  const r = dust ? 1 - exp(-9 * t) : 1;
  for (let j = 0; j < 4; j++) {
    const pts = [];
    for (let i = 0; i < 26; i++) {
      const a = (i * 6.283) / 26,
        v = sin(a),
        u = cos(a);
      const edge =
        0.8 + 0.14 * sin(6 * a - (7 + rand(seed) * 4) * t + j + seed) + 0.095 * cos(13 * a + t * 5 + seed);
      const h = (dust ? 0.65 : 0.74 + rand(seed + 3) * 0.54) * (1 + v * edge) * (1.18 - j * 0.26) * r;
      pts.push(
        x +
          s *
            (u * r * edge * (1 - j * 0.22) * (dust ? 1.4 : 0.84) + h * wind + angle * 0.53 * (1 - exp(-4 * h))),
        y - h * s,
      );
    }
    const cold = mode === Plume.Steam || mode === Plume.Smoke;
    const color = dust
      ? 0xc9ad8e
      : mode === Plume.Steam
        ? 0xd7e6eb
        : cold
          ? 0x463b37
          : [0x392b29, 0xe7450f, 0xff9212, 0xfff197][j]!;
    g.poly(pts).fill({ color, alpha: alpha * (cold || dust ? 0.34 : 0.87) * (dust ? sat(2 - t) : 1) });
  }
}

export class Ignition {
  readonly root = new Container();
  readonly ground = new Graphics();
  private sparks = new Graphics();
  private trails?: OverviewMesh;
  private readonly machine = new Graphics();
  private machineMesh?: OverviewMesh;
  foreground = false;
  private reflection = new Graphics();
  private mesh?: FireMesh;
  active = false;
  constructor(gl: boolean) {
    this.root.addChild(this.reflection);
    if (gl) {
      this.mesh = new FireMesh();
      this.root.addChild(this.mesh.mesh);
      this.root.once('destroyed', () => this.mesh?.destroy());
    }
    this.root.addChild(this.machine, this.sparks);
    if (gl) {
      const front = this.machineMesh = new OverviewMesh();
      this.root.addChildAt(front.mesh, this.root.getChildIndex(this.machine));
      this.root.once('destroyed', () => front.destroy());
      const trails = (this.trails = new OverviewMesh());
      this.root.addChild(trails.mesh);
      this.root.once('destroyed', () => trails.destroy());
    }
  }

  // Preserve the draw order between the plume and its sparks. Reuse the
  // world face pipeline when a pool moves the machine into the foreground.
  drawMachine(gl: WebGLRenderer | undefined, run: (g: Graphics) => void) {
    if (gl && this.machineMesh?.draw(gl, [{ run }])) return;
    run(this.machine);
  }

  draw(
    town: Town,
    d: Dozer,
    show: Encore | undefined,
    zoom: number,
    left: number,
    top: number,
    w: number,
    h: number,
    enabled: boolean,
    engineTime?: number,
  ) {
    const fire = town.hazards;
    const rescue = town.countyWorks?.siege?.end;
    this.machine.clear();
    if (this.machineMesh) this.machineMesh.mesh.visible = false;
    // Only flag actual smoke or a nearby blast. A sortie in transit is
    // neither an occluder nor a reason to change street depth.
    this.foreground = false;
    this.sparks.clear();
    this.trails?.beginFaces();
    this.reflection.clear();
    this.ground.clear();
    this.active = false;
    if (!enabled || (!fire && !rescue && !show && engineTime === undefined)) {
      this.mesh?.submit();
      return;
    }
    if (show && !show.reduced && !show.failure && show.show !== 'Mile Zero') {
      const dusk = sat((show.age - 5.6) / 1.84);
      const dawn = sat((show.age - 10.12) / 1.32);
      const shade =
        show.show === 'Grid Down'
          ? 0.62
          : show.show === 'Storm Front'
            ? 0.56
            : ['American Dream', 'Fireworks', 'Full Clear'].includes(show.show)
              ? 0.62
              : show.show === 'Grand Finale' || show.show === 'Victory Lap'
                ? 0.16 + 0.43 * dusk*dusk*(3 - 2*dusk)
                : 0.16;
      const storm = show.show === 'Storm Front' || show.show === 'Grid Down';
      const cover = sat((show.age-.7) / (show.show === 'Grid Down' ? 7.5 : 3.9));
      const clear = sat((show.age-9.14) / 1.7);
      const veil = storm ? cover*cover*(3-2*cover) : cover;
      const lift = show.show === 'Grand Finale' || show.show === 'Victory Lap' ? .72 * dawn*dawn*(3 - 2*dawn)
        : storm ? .64 * clear*clear*(3-2*clear) : .55*clear;
      this.reflection.rect(left, top, w, h).fill({ color: 0x071128, alpha: shade * veil * (1-lift) });
    }
    const reduced = !preserveEffects && (town.weatherDetail !== 'on' || show?.reduced);
    const heading = windHeading(town.seed),
      wind = 0.165 * (cos(heading) - sin(heading));
    const driver = worldToScreen(d.x, d.y, (d.elev ?? 0) + 0.9);
    const grade = town.network.grade;
    const point = (x: number, y: number, z = 0) => worldToScreen(x, y, z + (grade ? heightAt(grade, x, y) : 0));
    const visible = (p: Point, s: number) =>
      p.x > left - s * 3 && p.x < left + w + s * 3 && p.y > top - s && p.y < top + h + s * 4;
    // Project the surviving guard rooms once per frame. The open legs
    // beneath them and the space above their roofs still admit smoke.
    const towers = town.countyWorks?.command?.base && !rescue
      ? town.props.filter(q => q.raidTower && !q.broken)
          .map(q => worldToScreen(q.x+q.w/2,q.y+q.d/2,q.elev+5.18))
      : undefined;
    const sources: Source[] = [];
    const add = (
      p: Point,
      s: number,
      t: number,
      mode: Plume,
      alpha = 1,
      lean = wind,
      mask = true,
      hue?: number,
      key?: number,
      angle = 0,
    ) => {
      if (alpha <= 0 || t < 0 || s * zoom < 1.5 || !visible(p, s)) return;
      // A close pass separates the low flames around the track belts. The
      // machine stays readable even when driving directly across a pool.
      const near = abs(driver.x - p.x) < s * 2 + 40;
      // Draw the actual track and blade silhouette between the fire and flying sparks.
      // Several overlapping fires can defeat an alpha fade on individual sources.
      if (!show && mask && near && driver.y > p.y - 3.25 * s - 29 && driver.y < p.y + 0.64 * s + 30)
        this.foreground = true;
      const cover = mask && near ? town.countyWorks ? .986 : .93 * sat((driver.y + 27 - p.y) / 18) : 0;
      if (mode === Plume.Fuel && cover > 0.1 && abs(driver.y - p.y) < s * 0.64) {
        const flow = (d.vx - d.vy) * 0.036;
        lean += Math.max(-0.29, Math.min(0.29, flow));
      }
      const seed = rand(key ?? p.x + p.y * 0.073 + mode * 9.13) * 31;
      const shield = mask && towers?.find(q => abs(q.x-p.x) < 60+s && p.y < q.y+50 && p.y > q.y-57-s);
      if (shield && !this.mesh && abs(p.y-shield.y) + .5*abs(p.x-shield.x) < 42) alpha *= .12;
      sources.push({ angle, seed, x: p.x, y: p.y, s, t, mode, alpha: sat(alpha), wind: lean,
        cover: shield ? -1 : cover, shield: shield || undefined, hue });
    };
    const heat = (p: Point, s: number, t: number, life: number, mode: Plume, key?: number) => {
      const power = sat(t * 4) * sat(life * 0.68);
      if (life < 1.5) add(p, s * 0.82, t, Plume.Smoke, sat(life * 1.8) * (1 - power));
      add(p, s * (0.62 + 0.38 * power), t, mode, power, wind, true, undefined, key);
    };
    if (engineTime !== undefined && !show) {
      const hood = worldToScreen(d.x - 0.62 * cos(d.heading), d.y - 0.62 * sin(d.heading), (d.elev ?? 0) + 1.2);
      add(hood, 18, engineTime, Plume.Oil, 0.84, wind, false);
    }
    if (fire) {
      const b = fire.burn;
      const spread = b.spread;
      if (spread) {
        for (const v of spread.heat.values()) {
          if (v.heat < 0.3 || v.heat >= 1) continue;
          const p = point(v.x, v.y, v.z),
            a = sat((v.heat - 0.3) * 1.4);
          if (!visible(p, 26)) continue;
          add(p, 11 + 6 * a, b.time + v.x, Plume.Smoke, 0.36 * a);
          this.sparks.ellipse(p.x, p.y, 4, 1.65).fill({ color: 0xff861f, alpha: a * 0.55 });
        }
        for (const e of spread.embers) {
          const arc = (time: number) => {
            const u = sat(time / e.flight);
            return point(
              e.x + (e.tx - e.x) * u,
              e.y + (e.ty - e.y) * u,
              0.21 + e.z * (1 - u) + 4.7 * u * (1 - u),
            );
          };
          const p = arc(e.age);
          if (!visible(p, 24)) continue;
          if (!reduced) {
            for (let i = 1; i <= 6; i++) {
              const q = arc(e.age - i * 0.029);
              this.sparks.circle(q.x, q.y, 2.3 - 0.25 * i).fill({ color: 0xff7b23, alpha: 0.82 - 0.12 * i });
            }
          }
          this.sparks
            .circle(p.x, p.y, 4.5)
            .fill({ color: 0xff5d16, alpha: 0.33 })
            .circle(p.x, p.y, 1.76)
            .fill(0xfff1ae);
        }
      }
      const emit: EmitFire = (p, size, t, mode, alpha, flow, key, side) =>
        add(p, size, t, mode, alpha, flow, true, undefined, key, side);
      // Several scars can share a single building on a large fire.
      const owners = new Map<number, Town['buildings'][number]>();
      for (const scar of b.scars) {
        const p = point(scar.x, scar.y, scar.z);
        if (!visible(p, scar.r * 25)) continue;
        if (scar.wall !== undefined) {
          const b = owners.get(scar.wall) ?? town.buildings.find((v) => v.id === scar.wall);
          if (b) owners.set(scar.wall, b);
          const idx = scar.cell;
          const live = idx && b?.grid[idx.floor]?.[idx.gx]?.[idx.gy];
          if (!b || b.retired || !live) continue;
          if (!scar.side) {
            const exposed = sat((scar.age - 0.68) * 1.7);
            if (exposed <= 0) continue;
            const clear = sat((Math.hypot(p.x - driver.x, (p.y - driver.y) * 1.6) - 34) / 30);
            residue(this.reflection, p, scar.r * 25, scar.age, undefined, 0.49 * exposed * clear);
            const seed = 17 * scar.x - scar.y * 2.1;
            if (rand(seed) > 0.6 && scar.age < 9) {
              const smolder = sat((9 - scar.age) * 0.44) * exposed;
              add(p, 26, scar.age, Plume.Smoke, 0.52 * smolder, wind, true, undefined, seed);
              if (!reduced) {
                rollSmoke(emit, p, scar.age, 0, seed, 19, 0.14, wind, 0.44 * smolder, true, true);
              }
            }
            continue;
          }
          if (!cellPresent(live)) continue;
        }
        if (scar.bearing !== undefined) {
          const snow = !!town.countyWorks?.siege?.battle || town.groundCondition === 'snow' ||
            (town.countyWorks?.command?.base?.id ?? 0) >= 5;
          rake(this.ground, p, scar.r * 22, scar.age, scar.bearing, snow, !!reduced);
        } else residue(scar.side ? this.reflection : this.ground, p, scar.r * 22, scar.age, scar.side);
        if (!scar.side && scar.r > 0.52 && scar.age < 5.5) {
          const k = scar.x * 0.93 + scar.y * 4.61;
          if (scar.r > 0.91 || rand(k) < 0.36) {
            const life = 2.3 + rand(k + 5) * 3.2;
            add(
              p,
              15 + scar.r * 11,
              scar.age,
              Plume.Smoke,
              0.68 * sat((life - scar.age) * 0.63),
              wind,
              true,
              undefined,
              k,
            );
          }
        }
      }
      if (!reduced) {
        // A flash throws the silhouettes of the nearest pieces away from the vent.
        // Only visit the visible fires closest to their peak intensity.
        for (const a of [
          ...b.fronts.filter((v) => v.kind !== 'steam' && v.kind !== 'impact' && v.age < 0.6),
          ...fire.pools,
        ].slice(0, 7)) {
          const src = point(a.x, a.y);
          const radius = 'size' in a ? a.size * 52 : a.r * 67;
          if (!visible(src, radius)) continue;
          const power = 'size' in a ? sat(1 - a.age / 0.6) : 0.29 * sat(a.t) * (0.89 + 0.11 * sin(14 * b.time));
          const light = 'kind' in a && a.kind === 'arc' ? 0x91edff : 0xffbe4c;
          let count = 0;
          const illuminate = (q: Point, half: number, lift: number) => {
            const dx = q.x - src.x,
              dy = q.y - src.y;
            const dist = Math.hypot(dx, dy * 1.6);
            if (dist < 2 || dist > radius || count >= 27) return;
            count++;
            const alpha = power * (1 - dist / radius);
            const nx = (-dy / dist) * half,
              ny = (dx / dist) * half * 0.45;
            const x = q.x + (dx / dist) * lift * 2.7,
              y = q.y + (dy / dist) * lift * 2.7;
            this.ground
              .poly([
                q.x - nx,
                q.y - ny,
                q.x + nx,
                q.y + ny,
                x + nx * 0.7,
                y + ny * 0.7,
                x - nx * 0.7,
                y - ny * 0.7,
              ])
              .fill({ color: 0x251132, alpha: alpha * 0.54 });
            const ax = q.x - (dx / dist) * half * 0.65,
              ay = q.y - (dy / dist) * half * 0.38;
            this.reflection
              .moveTo(ax - nx, ay - ny - lift * 0.51)
              .lineTo(ax + nx, ay + ny - lift * 0.51)
              .stroke({ color: light, alpha: sat(alpha * 2), width: Math.min(2.4, 0.5 + half * 0.17) });
          };
          illuminate(point(d.x, d.y, (d.elev ?? 0) - (grade ? heightAt(grade, d.x, d.y) : 0)), 23, 20);
          for (const r of town.rubble) {
            if (count >= 27) break;
            if (r.w > 0.39 && Math.abs(r.x - a.x) + Math.abs(r.y - a.y) < 11)
              illuminate(point(r.x, r.y, r.elev), r.w * 9, Math.max(3, r.thickness * 14));
          }
          for (const v of town.vehicles)
            if (Math.abs(v.x - a.x) + Math.abs(v.y - a.y) < 12) illuminate(point(v.x, v.y), 21, 16);
        }
      }
      for (const a of fire.fuses) {
        const p = point(a.x, a.y, 0.26);
        add(p, 12 + sat(1 - a.t) * 12, b.time, Plume.Timber, 0.84);
        add(p, 24, b.time, Plume.Steam, 0.31);
      }
      for (const a of fire.pools) {
        const p = point(a.x, a.y);
        const s = 24 * a.r,
          t = a.age ?? b.time;
        heat(p, s, t, a.t, Plume.Fuel);
        if (!reduced) {
          // Several smaller tongues draw from the same pool. Give them
          // separate positions, ages and heights, fixed for the life of the pool.
          const seed = p.x * 0.71 + p.y * 1.1;
          // During the blackout the eye also sees the warm bounce on brick
          // and pavement. Follow each live fire, even after the roof drops.
          if (show?.show === 'Grid Down') {
            const glow = .18 * sat(t * 2.8) * sat(a.t) * (.88 + .12 * sin(seed + 8 * t));
            add({ x: p.x, y: p.y - .44 * s }, s * 2.7, t, Plume.Haze, glow, 0, false, 0xff6824);
          }
          const count = 2 + Math.floor(rand(seed) * 3);
          for (let j = 0; j < count; j++) {
            const key = seed + 19 * j + 1;
            const dx = (j % 2 ? 1 : -1) * (0.32 + 0.59 * rand(key));
            const dy = 0.39 * rand(key + 3) - 0.16;
            heat(
              { x: p.x + s * dx, y: p.y + s * dy },
              s * (0.34 + 0.43 * rand(key + 8)),
              t - 0.18 * rand(key + 7),
              a.t,
              Plume.Timber,
              key,
            );
          }
          for (const q of a.path ?? []) heat(point(q.x, q.y), 17, t, a.t, Plume.Oil);
        }
      }
      buildingFire(town, fire, this.reflection, visible, emit, wind, !!reduced);
      for (const a of b.hot) {
        const mode =
          a.fuel === 'wet'
            ? Plume.Steam
            : a.fuel === 'rubber' || a.fuel === 'resin'
              ? Plume.Oil
              : a.fuel === 'meal' || a.fuel === 'grass'
                ? Plume.Straw
                : Plume.Timber;
        const p = point(a.x, a.y, a.z);
        if (a.fuel === 'hay' || (a.fuel === 'wood' && a.r >= 1)) {
          const key = a.body ?? a.x + a.y * 9.6;
          const power = sat(a.age * 3) * sat(a.life - a.age);
          add(p, a.r * (a.fuel === 'hay' ? 49 : 36), a.age, Plume.Crest, power, wind, true, undefined, key);
          rollSmoke(emit, p, a.age, 0, key, 23, 0, wind, power * 0.82, true, !!reduced);
          continue;
        }
        heat(p, a.r * 32, a.age, a.life - a.age, mode, a.body ?? a.vehicle);
      }
      for (const a of b.fronts) {
        const p = point(a.x, a.y, a.z);
        const s = a.size * 21,
          t = a.age + (rescue?.time ?? 0),
          lean = wind * 0.57 + (a.dx - a.dy) * 0.31;
        // Smoke already aloft keeps its trajectory when the fuel goes cold.
        const c = a.cooling;
        if (c)
          rollSmoke(
            emit,
            point(c.x, c.y, c.z),
            c.burned + t,
            t,
            c.key,
            23,
            0,
            wind,
            0.82 * sat(3.1 - t),
            true,
            !!reduced,
          );
        if (t > 2.4) continue;
        if (!rescue && !show && !d.fall && t < 1.5 &&
          (a.x-d.x)**2 + (a.y-d.y)**2 < (a.size+3)**2) this.foreground = true;
        if (a.kind === 'steam') {
          const power = sat(2.35 - t);
          add(p, max(21, s), t, Plume.Steam, power);
          // The front stops feeding steam after the initial contact. Detached vapour rises and disperses.
          rollSmoke(
            (q, r, age, m, alpha, _heat, k, turn) => emit(q, r, age, m, alpha, -1, k, turn),
            p,
            t,
            max(0, t - 0.71),
            a.x + a.y * 31.3,
            27,
            0.19,
            wind,
            power * 0.79,
            true,
            !!reduced,
          );

          continue;
        }
        if (a.kind === 'arc') {
          add(p, s, t, Plume.Arc);
          continue;
        }
        if (a.kind === 'impact' || a.kind === 'dust' || a.kind === 'implosion') {
          add(p, s, t, Plume.Dust, 0.73, lean);
          continue;
        }
        if (
          show &&
          !show.reduced &&
          show.bursts.some(
            (q) =>
              q.kind === 'blast' &&
              (q.fuseOrigin ? q.fuseOrigin.x === a.x && q.fuseOrigin.y === a.y :
                abs(q.x - p.x) < 4 && abs(q.y - p.y) < 25) &&
              abs(show.age - q.at - t) < 0.16,
          )
        )
          continue;
        const mode =
          a.kind === 'silo' || a.kind === 'flour'
            ? Plume.Powder
            : a.kind === 'engine' || a.kind === 'strafe'
              ? Plume.Motor
              : a.kind === 'meteor' || a.kind === 'breach'
                ? Plume.Meteor
                : a.kind === 'propane' || a.kind === 'cage' || a.kind === 'shell'
                  ? Plume.Flash
                  : Plume.Tank;
        if (a.kind === 'strafe') {
          // Vary plume width and age along the run. Keep the actual front
          // anchored at the contact even when the mushroom tops drift.
          const key = a.x * 6.12 + a.y * 9.81;
          const size = s * (.61 + rand(key) * .61);
          add(p, size, t * (.9 + rand(key+2)*.47), mode, 1, lean + (rand(key+4)-.5)*.57);
        } else add(p, s, t, mode, 1, lean);
      }
    }
    if (rescue) {
      // The settlement is already final. Animate the evacuation from its
      // own clock, sharing the normal fire mesh, driver mask and detail budget.
      for (let i = 0; i < 16; i++) {
        const age = rescue.time - 1.08 - i * 0.214;
        if (age < 0) break;
        if (age > 2.4) continue;
        // Keep the view through the opening. Shells walk around the
        // revetment in two batteries, never through the sling load.
        const radius = 6.8 + (i % 4) * 2.55;
        const angle = -Math.PI*.25 + (i%2 ? Math.PI : 0) + .91*sin(i*2.4);
        const p = worldToScreen(rescue.x + radius * cos(angle), rescue.y + radius * sin(angle), rescue.z + 0.3);
        const cross = Math.sign(p.x - driver.x);
        const peel = sat((rescue.time - 3.1) * .5);
        add(p, 51 + rand(i*8.4) * 24, age, i % 4 ? Plume.Flash : Plume.Tank,
          1 - .74*peel, wind + cross*(.28+.5*peel));
      }
    }
    if (show && !show.reduced) {
      const motor = show.failure;
      const hood = worldToScreen(d.x + 0.62 * cos(d.heading), d.y + 0.62 * sin(d.heading), (d.elev ?? 0) + 1.2);
      if (motor) {
        if (show.age < 2.5)
          add(hood, 45, show.age, Plume.Steam, sat(show.age * 1.8) * sat(2.5 - show.age), wind, false);
        if (show.age > 1.25)
          add(
            hood,
            47,
            show.age,
            show.age > 2.2 ? Plume.Smoke : Plume.Oil,
            sat((show.age - 1.25) * 2),
            wind,
            false,
          );
      }
      const flight = show.flight;
      if (flight?.strike && flight.sinceImpact >= 0 && flight.sinceImpact < 1.25) {
        const {x,y,hit} = flight.strike;
        const t=flight.sinceImpact;
        const edge=worldToScreen(x,y,hit.top);
        add(edge,70,t,Plume.Haze,0.72*exp(-6*t),0,false,0xff8d34);
        add(edge,52,t,Plume.Dust,sat((1.25-t)*1.2),wind,false);
      }
      for (const a of show.bursts) {
        const t = show.age - a.at,
          p = motor ? hood : a;
        if ((show.show === 'Storm Front' || show.show === 'Grid Down') && a.kind === 'arc' && t > -.09) {
          const charge = sat((t+.09) / .09);
          const dt = max(0,t);
          // A diffuse reflection comes up just ahead of the white core.
          // The hot spot cools into smoke while the next mast charges.
          if (t < .72)
            add({x:p.x,y:p.y-52}, show.show === 'Grid Down' ? 176 : 257, dt,
              Plume.Haze, (show.show === 'Grid Down' ? .255 : .42)*charge*charge*exp(-6.8*dt), 0, false, 0x729fff);
          if (t > 0) {
            const smoke = sat(t * 3.3) * (1 - sat((t - 3) / 2));
            if (smoke > 0) add(p, 46 + 17*sat(t), t, Plume.Smoke, .65*smoke, wind, false);
          }
        }
        if (t > 2.4) continue;
        if (a.kind === 'star') {
          // Let the coloured light build during the final three frames
          // of ascent. Keep the flash itself on its authored beat.
          if (t < -.05) continue;
          const rise = sat(1 + 20*t);
          add(
            { x: p.x, y: p.y - 162 * a.size },
            143 * a.size,
            Math.max(0, t),
            Plume.Haze,
            .49 * rise * rise * exp(-2.3 * Math.max(0, t)),
            0,
            false,
            a.hue,
          );
          continue;
        }
        if (t < 0) continue;
        if (a.kind === 'arc') {
          const local = show.show === 'Grid Down';
          add(p, motor ? 25 : local ? 74 : 96, t, Plume.Arc, local ? .74 : 1, wind, !motor);
        }
        else if (a.kind === 'dust') add(p, (motor ? 26 : 75) * a.size, t, Plume.Dust, 1, wind, !motor);
        else if (a.kind === 'blast') {
          const meteor = show.show === 'Meteor Shower';
          const s = (motor ? 37 : 68) * a.size;
          const mode = motor
            ? Plume.Motor
            : meteor
              ? Plume.Meteor
              : show.show === 'Gas Leak'
                ? Plume.Flash
                : Plume.Tank;
          add(p, s, t, mode, 1, meteor ? 0.44 : wind, !motor, undefined, a.x + a.y * 0.073 + a.at * 3.1);
        }
      }
    }
    this.active = sources.length > 0;
    const burst = (m: Plume) => m === Plume.Arc || detonation(m);
    const priority = (a: Source) =>
      a.s *
      (burst(a.mode)
        ? 5
        : a.mode === Plume.Window
          ? 2.65
          : a.mode === Plume.Crest
            ? 1.42
            : a.mode === Plume.Roll
              ? (reduced ? 1.62 : 0.94) * a.alpha
              : a.mode === Plume.Smoke
                ? 0.57
                : 1);
    const cap = reduced ? 36 : SOURCE_LIMIT;
    if (!preserveEffects && sources.length > cap) {
      sources.sort((a, b) => priority(b) - priority(a));
      sources.length = cap;
    }
    sources.sort((a, b) => a.y - b.y || Number(burst(a.mode)) - Number(burst(b.mode)));
    let budget = preserveEffects ? Infinity : town.weatherDetail === 'off' ? 0 : reduced ? 32 : 430;
    // Bound the work across crowded chain reactions. The newest impacts
    // get the full jet and dust treatment. Older ones retain the main billows.
    const blasts = sources.filter((a) => detonation(a.mode)).sort((a, b) => a.t - b.t);
    const detailed = show && !show.reduced ? victoryBlastBudget(blasts.length) : RICH_BLASTS;
    for (const a of sources) {
      const { x, y, s, t, mode, seed, shield = driver } = a;
      if (detonation(mode)) {
        const mesh = this.mesh;
        const low = !preserveEffects && (reduced || blasts.indexOf(a) >= detailed);
        explode(mode, t, a.wind, seed, low, (kind, dx, dy, r, heat, alpha, k, angle) => {
          if (mesh)
            mesh.add(
              x + dx * s,
              y - dy * s,
              r * s,
              t,
              kind,
              heat,
              alpha*a.alpha,
              k,
              shield.x,
              shield.y,
              a.cover,
              undefined,
              angle,
            );
          else paintPatch(this.sparks, kind, x + dx * s, y - dy * s, r * s, heat, alpha*a.alpha, k, angle);
        });
        if (t < 0.8) mesh?.add(x, y, s, t, Plume.Flash, a.wind, a.alpha, seed, shield.x, shield.y, a.cover);
      } else if (this.mesh)
        this.mesh.add(x, y, s, t, mode, a.wind, a.alpha, seed, shield.x, shield.y, a.cover, a.hue, a.angle);
      else if (mode === Plume.Roll) paintPatch(this.sparks, Plume.Billow, x, y, s, 0, a.alpha, seed, a.angle);
      else painted(this.sparks, a);
      if (mode === Plume.Roll) continue;
      if (budget <= 0) continue;
      if (burst(mode) || mode === Plume.Dust) {
        if (t > 1.4) continue;
        const n = min(
          budget,
          mode === Plume.Dust ? 13 : Math.ceil(min(219, s * (mode === Plume.Arc ? 1 : 2.45))),
        );
        spray(this.trails ?? this.sparks, a, n);
        budget -= n;
      } else if (mode !== Plume.Steam && mode !== Plume.Smoke && mode !== Plume.Haze) {
        const n = min(budget, Math.ceil(s * 0.26));
        embers(this.trails ?? this.sparks, a, n);
        budget -= n;
      }
    }
    this.trails?.endFaces();
    this.mesh?.submit();
  }
}
