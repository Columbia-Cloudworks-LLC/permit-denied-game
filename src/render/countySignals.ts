import type { Dozer } from '../vehicle/dozer';
import { forecastEntrance, lanePoints, policeActive } from '../vehicle/traffic';
import { waveStrength } from '../game/authority';
import { spawnPointClear } from '../world/rural';
import { skylineHidesDozer } from './occlusion';
import type { Graphics } from 'pixi.js';
import type { MapObjectives } from '../game/objectives';
import { cellPresent, cellWorldBox, type Building } from '../structure/types';
import type { Town } from '../world/town';
import { roadSurfaceAt } from '../world/roads';
import { heightAt } from '../world/elevation';
import { depthKey, worldToScreen } from '../world/iso';
import type { DivineCommand } from './divineDraw';

const ink = 0x28292b,
  yellow = 0xffbd23,
  ivory = 0xfff2cd,
  red = 0xb32c26;
type Point = { x: number; y: number };
function bar(g: Graphics, x: number, y: number, u: number, v: number, color: number, width: number) {
  g.moveTo(x, y).lineTo(u, v).stroke({ color, width });
}

function flag(g: Graphics, x: number, y: number, h: number, civic: boolean, lean = 0) {
  const u = x + lean,
    v = y - h,
    w = h * 0.58;
  bar(g, x, y, u, v - 2, ink, 4);
  bar(g, x, y, u, v - 2, ivory, 1.6);
  g.poly([u, v, u + w, v + w * 0.17, u + w * 0.68, v + w * 0.36, u + w, v + w * 0.57, u, v + w * 0.51])
    .fill(civic ? red : yellow)
    .stroke({ color: ink, width: 1.4 });
  bar(g, u, v, u + w, v + w * .17, ivory, 2.4);
  bar(g, u + w * 0.16, v + w * 0.1, u + w * 0.4, v + w * 0.43, civic ? ivory : ink, w * 0.1);
  bar(g, u + w * 0.4, v + w * 0.12, u + w * 0.16, v + w * 0.4, civic ? ivory : ink, w * 0.1);
  if (civic)
    g.circle(u, v - 3, 3)
      .fill(yellow)
      .stroke({ color: ink, width: 1 });
}

function barricade(g: Graphics, x: number, y: number) {
  for (const i of [-1, 1]) {
    bar(g, x + i * 16, y + 8 * i, x + i * 16, y + 8 * i - 17, ink, 4);
    bar(g, x - 12 * i, y - 6 * i - 1, x + 12 * i, y + 6 * i - 24, ink, 6);
    bar(g, x - 12 * i, y - 6 * i - 1, x + 12 * i, y + 6 * i - 24, yellow, 3);
  }
  bar(g, x - 21, y - 20, x + 21, y + 1, ink, 8);
  for (let i = -2; i <= 2; i++) bar(g, x + i * 8 - 2, y + i * 4 - 8, x + i * 8 + 2, y + i * 4 - 12, ivory, 4);
}

function trailer(g: Graphics, { x, y }: Point, load: number) {
  g.ellipse(x, y, 40, 14).fill({ color: ink, alpha: 0.32 });

  g.poly([x - 34, y - 19, x - 18, y - 27, x + 34, y - 1, x + 18, y + 7]).fill(ink);
  for (let i = 0; i < Math.floor(load * 20); i++) {
    const u = x + ((i % 5) - 2) * 10,
      v = y + ((i % 5) - 2) * 5 - 12 - Math.floor(i / 5) * 5;
    g.rect(u - 6, v - 4, 13, 8)
      .fill([steel, 0x99452e, ivory][i % 3])
      .stroke({ color: ink, width: 1 });
  }
  g.poly([x - 34, y - 24, x + 18, y + 2, x + 18, y + 13, x - 34, y - 13])
    .fill(yellow)
    .stroke({ color: ink, width: 2 });
  for (const i of [-1, 1]) {
    const u = x - 9 + i * 13,
      v = y + 1 + i * 6.5;
    g.circle(u, v, 7).fill(ink).circle(u, v, 3).fill(steel);
    bar(g, u - 5, v - 12, u + 4, v - 7, ivory, 2);
  }
  bar(g, x - 34, y - 24, x + 18, y + 2, steel, 2);
  bar(g, x + 18, y + 11, x + 34, y + (load >= 1 ? -13 : 17), ink, 6);
  bar(g, x + 18, y + 11, x + 34, y + (load >= 1 ? -13 : 17), yellow, 3);
}
const steel = 0x8396a3;

// A swiveling survey pennant on the cab carries the same cross as the site mast.
// Point to the next site and carry one brass tab per outstanding demolition.
function surveyVane(driver: Dozer, site: Building, remaining: number, submit: (cmd: DivineCommand) => void) {
  let dx = site.x + site.w * site.cellSize / 2 - driver.x;
  let dy = site.y + site.d * site.cellSize / 2 - driver.y;
  // A breached shell can have a completely empty center. At the site,
  // keep the pennant on the nearest surviving section at street level.
  const reach = Math.hypot(site.w, site.d) * site.cellSize / 2 + 5;
  if (Math.hypot(dx, dy) < reach && site.cells.some(c => !c.floor && !cellPresent(c))) {
    let nearest = Infinity;
    for (const cell of site.cells) {
      if (cell.floor || !cellPresent(cell)) continue;
      const box = cellWorldBox(site, cell);
      const x = box.x + box.w / 2 - driver.x, y = box.y + box.d / 2 - driver.y;
      const distance = x * x + y * y;
      if (distance >= nearest) continue;
      nearest = distance;
      dx = x;
      dy = y;
    }
    if (nearest === Infinity) return;
  }
  if (Math.hypot(dx, dy) < 0.3) return;
  const foot = worldToScreen(driver.x, driver.y, (driver.elev ?? 0) + 1.25);
  const angle = Math.atan2(dy, dx);
  const tip = worldToScreen(Math.cos(angle), Math.sin(angle));
  const x = foot.x, y = foot.y - 54;
  const u = x + tip.x, v = y + tip.y;
  submit({
    key: 'county:vane', mobile: true, depth: 1e6 + 0.5,
    run(g) {
      bar(g, x, foot.y, x, y, ink, 5);
      bar(g, x, foot.y, x, y, steel, 2);
      // Stack tabs in four rows below the swinging arm. Match the rack tally,
      // including compound jobs where a single task covers several sites.
      for (let i = 0; i < remaining; i++) {
        const left = x - 3 + Math.floor(i / 4) * 9;
        const base = foot.y - 5 - (i % 4) * 7;
        bar(g, left, base, left + 7, base, ink, 6);
        bar(g, left, base, left + 7, base, yellow, 4);
        bar(g, left, base - 1, left + 7, base - 1, ivory, 1.5);
      }
      bar(g, x - tip.x * .4, y - tip.y * .4, u, v, ink, 5);
      bar(g, x - tip.x * .4, y - tip.y * .4, u, v, ivory, 2);
      g.circle(x, y, 4).fill(steel).stroke({color: ink, width: 2});
      const a = Math.atan2(tip.y, tip.x), c = Math.cos(a), s = Math.sin(a);
      g.poly([u + c * 14, v + s * 14, u - 8*c - 8*s, v - 8*s + 8*c, u - 8*c + 8*s, v - 8*s - 8*c])
        .fill(yellow).stroke({ color: ink, width: 3 });
      bar(g, u - 8*c - 8*s, v - 8*s + 8*c, u + 14*c, v + 14*s, ivory, 2.5);
      bar(g, u - 2*c - 3, v - 2*s - 3, u - 2*c + 3, v - 2*s + 3, ink, 1.6);
      bar(g, u - 2*c + 3, v - 2*s - 3, u - 2*c - 3, v - 2*s + 3, ink, 1.6);
    },
  });
}

// Pick an open, visible patch once, before any demolition changes the skyline.
const lowered = new WeakMap<Building, number>();
const yards = new WeakMap<Town, Point>();
function staging(town: Town) {
  const cached = yards.get(town);
  if (cached) return cached;
  let spot = { x: town.spawnX + 2.5, y: town.spawnY };
  outer: for (const radius of [5, 7, 9, 3.5])
    // Try the open side of the approach before the near side of the exhibit.
    for (const i of [10, 11, 9, 0, 1, 2, 3, 4, 5, 6, 7, 8]) {
      const x = town.spawnX + radius * Math.cos((i * Math.PI) / 6);
      const y = town.spawnY + radius * Math.sin((i * Math.PI) / 6);
      if (x < town.minX + 2 || x > town.maxX - 2 || y < town.minY + 2 || y > town.maxY - 2) continue;
      // Leave the driving line and the rig's projected silhouette clear.
      if (Math.abs(x - y - (town.spawnX - town.spawnY)) < 3.5) continue;
      const statue = town.exhibit?.statue;
      if (statue && Math.abs(x - y - (statue.x - statue.y)) < 9 && x + y < statue.x + statue.y + 7) continue;
      if (roadSurfaceAt(town.network, x, y).on) continue;
      if (!spawnPointClear(town.buildings, town.props, x, y, 1.4)) continue;
      const pose = { x, y, heading: 0, elev: town.network.grade ? heightAt(town.network.grade, x, y) : 0 };
      if (town.buildings.some((b) => skylineHidesDozer(pose, b))) continue;
      spot = { x, y };
      break outer;
    }
  yards.set(town, spot);
  return spot;
}

// All fittings share the depth sorter with the street. No edge clamping or camera-space labels.
export function submitCounty(
  town: Town,
  list: MapObjectives | undefined,
  driver: Dozer,
  submit: (cmd: DivineCommand) => void,
  visible: (x: number, y: number) => boolean,
  notice?: Point & { broken: boolean; elev: number },
) {
  const time = driver.motorTime;
  let id = 0;
  const place = (x: number, y: number, z: number, paint: (g: Graphics, p: Point) => void, offset = 0) => {
    if (!visible(x, y)) return;
    const p = worldToScreen(x, y, z);
    submit({ key: 'county:' + id++, depth: depthKey(x, y, 1) + 3 + offset, mobile: true, run: (g) => paint(g, p) });
  };
  const ground = (x: number, y: number) => (town.network.grade ? heightAt(town.network.grade, x, y) : 0);
  const front = (b: Building) => [b.x + b.w * b.cellSize + 0.52, b.y + b.d * b.cellSize + 0.52, b.elev] as const;
  if (list) {
    const sites = new Map<Building, { done: boolean; lean: boolean }>();
    const add = (b: Building, done: boolean, lean = false) => {
      const previous = sites.get(b);
      sites.set(b, { done: done && (previous?.done ?? true), lean: lean || !!previous?.lean });
    };
    for (const task of list.required) {
      if (task.parts?.length) for (const part of task.parts) add(part.building, part.done);
      else if (task.target) add(task.target, task.done, task.settling);
    }
    const next = list.required.find(t => !t.done && !t.settling && (t.target || t.parts?.length));
    const site = next?.parts?.find(part => !part.done)?.building ?? next?.target;
    const run = list.arcade;
    if (run.job === 'shutdown' || run.job === 'deposit' || run.job === 'water') {
      for (const b of run.targets) add(b, b.fullyDown || !!b.retired);
    }
    let remaining = 0;
    for (const [b, status] of sites) {
      if (!status.done) remaining++;
      const civic =
        list.ceremonial &&
        (b.campaignLandmark ||
          run.job === 'finale' ||
          list.required.some((t) => t.parts?.some((p) => p.building === b)));
      const cow = town.exhibit?.kind === 'cow' && run.job === 'big' && run.targets[0] === b;
      if (status.done && !lowered.has(b)) lowered.set(b, time);
      const falling = Math.min(1, Math.max(0, (time - (lowered.get(b) ?? time)) / 0.55));
      // Set the mast on the apron beside the sign, away from the front post.
      const [fx, fy, fz] = front(b);
      place(
        fx + (cow ? 1.55 : 0),
        fy - (cow ? 3.05 : 0),
        fz,
        (g, { x, y }) => {
          if (status.done && falling < 1) {
            flag(g, x, y, Math.max(10, (civic ? 90 : 66) * (1 - falling * falling)), !!civic, falling * 32);
            return;
          }
          if (status.done) {
            // The same crossed cloth lies flat at the end of the broken pole.
            bar(g, x - 24, y - 12, x + 17, y + 8, ink, 5);
            bar(g, x - 24, y - 12, x + 17, y + 8, ivory, 2);
            g.poly([x + 17, y + 8, x + 43, y - 3, x + 37, y + 7, x + 44, y + 12, x + 28, y + 14])
              .fill(civic ? red : yellow)
              .stroke({ color: ink, width: 2 });
            bar(g, x + 25, y + 6, x + 34, y + 10, ink, 2);
            bar(g, x + 25, y + 10, x + 34, y + 5, ink, 2);
            if (civic) for (let i = 0; i < 3; i++) bar(g, x - 12 + i * 9, y + 5, x - 3 + i * 9, y - 1, ivory, 5);
            return;
          }
          const lean = status.lean || b.fullyDown;
          flag(g, x, y, lean ? 32 : civic ? 90 : 66, !!civic, lean ? 28 : 0);
          if (cow && !lean) {
            // One lens per outstanding strike. A fallen statue alone does not clear the job.
            bar(g, x - 21, y - 32, x + 21, y - 32, ink, 16);
            for (let i = 0; i < 3; i++) {
              const u = x + 14 * (i - 1),
                lit = i < 3 - run.supports;
              g.circle(u, y - 32, 5.7).fill(lit ? 0xff8e19 : 0x494845);
              if (lit) g.circle(u, y - 32, 3.6).fill(0xfffbd6);
              else bar(g, u - 3, y - 32, u + 3, y - 32, ink, 2);
            }
          }
          if (civic) {
            flag(g, x - 39, y - 19, 52, true);
            for (let i = 0; i < 5; i++)
              g.poly([x - 39 + i * 8, y - 48, x - 31 + i * 8, y - 44, x - 35 + i * 8, y - 36]).fill(
                i % 2 ? ivory : red,
              );
          }
          barricade(g, x, y);
        },
        cow ? 4100 : 0,
      );
    }
    // An overtime contract accepts any property, with a fixed number still owed.
    if (run.job === 'overtime' && !list.required.some((t) => t.parts)) {
      remaining =
        Math.max(0, run.approachCount - run.structures) +
        list.required.filter((task) => !task.done && task.target && !run.targets.includes(task.target)).length;
    }
    if (site && !site.retired && !site.fullyDown) surveyVane(driver, site, remaining, submit);
    const { x: sx, y: sy } = staging(town);
    place(sx, sy, ground(sx, sy), (g, p) => {
      if (list.salvageGoal) trailer(g, p, Math.min(1, list.salvage / list.salvageGoal));
      if (!remaining) return;
      // Group the tally on one ballasted rack. Individual site masts stand alone.
      const base = p.y - (list.salvageGoal ? 10 : 0);
      const half = Math.max(20, remaining * 11);
      if (!list.salvageGoal) {
        g.ellipse(p.x, base + 2, half + 6, 7).fill({ color: ink, alpha: 0.3 });
        for (const side of [-1, 1]) {
          const foot = p.x + side * (half - 6);
          bar(g, foot - 7, base + 3, foot + 7, base + 3, ink, 5);
          bar(g, foot, base + 3, foot, base - 10, steel, 5);
        }
      }
      bar(g, p.x - half, base - 7, p.x + half, base - 7, ink, 9);
      bar(g, p.x - half + 1, base - 8, p.x + half - 1, base - 8, steel, 4);
      for (let i = 0; i < remaining; i++) {
        flag(g, p.x + (i - (remaining - 1) / 2) * 22 - 6, base - 9, 35, list.ceremonial);
      }
    });
    const mark = (p: Point & { elev: number; broken: boolean }) => {
      if (!p.broken) place(p.x, p.y, p.elev, (g, q) => flag(g, q.x, q.y, 32, false));
    };
    if (notice) mark(notice);
    if (run.job === 'water')
      for (const prop of town.props) if (prop.waterFixture === 'notice' && prop !== notice) mark(prop);
    if (run.job === 'big' && run.targets[0] && !run.ready) {
      const b = run.targets[0];
      // The exhibit shell is batched at its front corner. Keep fittings on
      // that same depth plane so the shell cannot paint over its own posts.
      const fitting = (x: number, y: number, paint: (g: Graphics, p: Point) => void) =>
        place(...front(b), (g) => paint(g, worldToScreen(x, y, b.elev)));
      if (town.exhibit?.kind === 'cow' && run.supports < 3) {
        // Any of the remaining columns count. Never move a marker from
        // one intact post to another simply because a different post broke.
        for (const cell of b.cells) {
          if (!cellPresent(cell)) continue;
          const box = cellWorldBox(b, cell);
          const x = box.x + box.w / 2,
            y = box.y + box.d / 2;
          place(
            x,
            y,
            b.elev,
            (g, p) => {
              g.ellipse(p.x, p.y, 14, 6).fill({ color: ink, alpha: 0.43 });
              bar(g, p.x, p.y, p.x, p.y - 26, ink, 14);
              for (let i = 0; i < 3; i++) bar(g, p.x - 6, p.y - i * 8 - 2, p.x + 6, p.y - i * 8 - 8, yellow, 4);
              bar(g, p.x - 9, p.y - 26, p.x + 9, p.y - 26, ink, 6);
              bar(g, p.x - 8, p.y - 27, p.x + 8, p.y - 27, ivory, 3);
              // While the deck stands, its fascia must occlude the back columns.
            },
            town.exhibit.ages[0] < 0
              ? 0
              : depthKey(b.x + b.w * b.cellSize, b.y + b.d * b.cellSize) - depthKey(x, y) + 1650,
          );
        }
      } else if (town.exhibit?.kind === 'grain') {
        for (const bin of b.silos ?? []) {
          const { gx, gy, diameter } = bin.definition;
          const x = b.x + (gx + diameter * 0.86) * b.cellSize,
            y = b.y + (gy + diameter * 0.86) * b.cellSize;
          if (!town.exhibit.discovered) fitting(x, y, (g, p) => barricade(g, p.x, p.y));
          else if (!town.exhibit.pushed)
            fitting(x, y, (g, p) => {
              for (let i = 0; i < 3; i++) bar(g, p.x - 18, p.y + i * 8, p.x + 18, p.y + i * 8 + 18, yellow, 4);
            });
        }
      } else if (!town.exhibit) {
        place(b.x + (b.w * b.cellSize) / 2, b.y + b.d * b.cellSize, b.elev, (g, p) => barricade(g, p.x, p.y));
      }
    }
  }
  const a = town.authority;
  const traffic = town.traffic;
  if (a && traffic) {
    const relief = a.relief === 'pending' && a.level !== 'offline' ? a.reliefT : Infinity;
    const eta = Math.min(relief, a.waveT / (1 + 0.35 * Math.min(4, Math.floor((a.overtime ?? 0) / 30))));
    const strength = waveStrength(
      a.profile,
      a.level,
      a.level !== 'offline' && (a.relief === 'arrived' || relief <= eta),
    );
    if (traffic.policeQueued || (eta < 3 && strength.waveSize && policeActive(town) < strength.maxActive)) {
      const gate = forecastEntrance(town, traffic, driver);
      const road = gate && lanePoints(town.network, gate.inbound);
      if (road && road.length > 2) {
        const at = road[2],
          next = road[Math.min(8, road.length - 1)];
        const angle = Math.atan2(next.y - at.y, next.x - at.x);
        const reach = 4 + 4 * (1 - Math.min(1, Math.max(0, eta) / 3));
        // Reflections on the approach-facing side of the cab remain visible away from the boundary.
        const bearing = Math.atan2(at.y - driver.y, at.x - driver.x);
        const lamp = worldToScreen(
          driver.x + 0.68 * Math.cos(bearing),
          driver.y + 0.68 * Math.sin(bearing),
          (driver.elev ?? 0) + 1.45,
        );
        // Keep both colors visible between flashes, even with the gate off camera.
        const flash = Math.sin(time * 13);
        const blue = 0x268aff, scarlet = 0xff3026;
        submit({
          key: 'county:reflection',
          depth: 1e6 + 2,
          mobile: true,
          run: (g) => {
            for (const side of [-1, 1]) {
              const color = side > 0 ? blue : scarlet;
              const x = lamp.x + side * 8, y = lamp.y + side * 2;
              const intensity = 0.5 + side * flash * 0.5;
              g.ellipse(x, y, 13 + intensity * 7, 9).fill({ color, alpha: 0.22 + intensity * 0.24 });
              g.ellipse(x, y, 8, 5).fill(color).stroke({ color: ivory, width: 1.5 });
              g.ellipse(x, y, 6, 2).fill({ color: ivory, alpha: .25 + .75 * intensity });
            }
          },
        });
        place(at.x, at.y, ground(at.x, at.y), (g, p) => {
          for (const side of [-1, 1]) {
            const glow = flash * side > 0;
            const u = at.x + Math.cos(angle) * reach - side * Math.sin(angle) * 0.7;
            const v = at.y + Math.sin(angle) * reach + side * Math.cos(angle) * 0.7;
            const q = worldToScreen(u, v, ground(u, v));
            const hue = side > 0 ? 0x429aff : 0xff4435;
            g.poly([p.x, p.y, q.x - 25, q.y, q.x, q.y + 13, q.x + 25, q.y, q.x, q.y - 13]).fill({
              color: glow ? hue : ivory,
              alpha: glow ? 0.36 : 0.12,
            });
            g.ellipse(q.x, q.y, 26, 13).fill({ color: hue, alpha: glow ? 0.42 : 0.08 });
            g.circle(p.x + side * 12, p.y - 6, 8).fill({ color: 0xe8cf9f, alpha: 0.35 });
          }
        });
      }
    }
  }
  if (a?.hq)
    place(...front(a.hq), (g, { x, y }) => {
      const down = a.level === 'offline',
        slow = a.level === 'degraded';
      const u = x + (down ? 39 : 0),
        v = y - (down ? 4 : slow ? 34 : 58);
      bar(g, x, y, u, v, ink, 6);
      bar(g, x, y, u, v, steel, 3);
      const sweep = down ? 12 : 15 * Math.cos(time * (slow ? 1.5 : 4));
      bar(g, u - sweep, v - 3, u + sweep, v + 3, ink, 7);
      bar(g, u - sweep, v - 3, u + sweep, v + 3, ivory, 3);
      if (!down) {
        const on = Math.sin(time * (a.waveT < 3 ? 15 : slow ? 2 : 6)) > 0;
        g.circle(u, v - 7, 10)
          .fill({ color: red, alpha: on ? 0.38 : 0.08 })
          .circle(u, v - 7, 5)
          .fill(on ? 0xff4b32 : red);
      }
      if (a.relief !== 'none') {
        const open = a.relief === 'arrived' && !down;
        bar(g, x, y - 8, x + (open ? 0 : 38), y + (open ? -43 : 11), ink, 6);
        for (let i = 0; i < 4; i++) {
          const lit = !down && (open || a.reliefT <= (a.profile.relief ?? 0) * (1 - i / 4));
          g.rect(x + 6 + i * 9, y - 20 + i * 4, 8, 7)
            .fill(lit ? ivory : ink)
            .stroke({ color: ink, width: 1 });
        }
      }
    });
}
