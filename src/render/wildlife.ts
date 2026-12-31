import type { Wildlife, Herd, Flare } from '../sim/wildlife';
import { species, type Species } from '../sim/habitat';
import { centre, range, type Point } from '../game/worksSites';
import './wildlife.css';

export const antlers =
  '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M13 16Q3 14 3 4m4 7 1-8m4 12 1-7M19 16Q29 14 29 4m-4 7-1-8m-4 12-1-7M10 21l-5-4 8 1 3-1 3 1 8-1-5 4-4 8h-4Z"/></svg>';

// Two symmetrical cuts through the same little linocut, different crown
// and muzzle for every silhouette.
function seal(k: Species) {
  const horn =
    k === 'moose'
      ? '<path d="M-6 6Q-17 7-25 1L-37-12l-2-19 7 11 1-17 5 16 5-14 1 14 6-9-1 12 6-5-2 12-6 3Z"/>'
      : k === 'muskox' || k === 'bison'
        ? '<path d="M0-4Q-15-11-20 4T-38-5Q-42 25-22 16L-6 3H0Z"/>'
        : k === 'gator'
          ? '<path d="M-8 3l-10-9-4 17 9 8-5-12z"/>'
          : k === 'boar'
            ? '<path d="M-6 23Q-23 19-26 9Q-24 30-6 29Z"/>'
            : '<path d="M-6 6Q-27 2-30-29L-34-11-38-24Q-36-3-25 0L-32 0-10 12Z"/><path d="M-20 0Q-27-19-18-37L-20-17-12-27-18-11-10-17-15-5-9 3Z"/>';
  const width = k === 'gator' ? 8 : k === 'muskox' || k === 'bison' ? 21 : 14;
  const side =
    horn + '<path d="M0 0L-' + width + ' 5l-11-3 8 10 5 3L-6 33H0Z"/><path fill="#17352b" d="M-11 11l8 3-2 4-5-3Z"/>';
  return (
    '<svg viewBox="-48 -44 96 92" aria-hidden="true"><circle r="41" fill="#163d33" stroke="#83bea3" stroke-width="1.5"/><path d="M-38-10h76M-40-4h80M-41 2h82M-40 8h80" stroke="#4c816d"/><g fill="#ffda89">' +
    side +
    '<g transform="scale(-1 1)">' +
    side +
    '</g></g><path fill="#24362f" d="M-6 24h12l-3 6h-6Z"/></svg>'
  );
}

type Mark = 'patrol' | 'main' | 'road' | 'custom';
const W = 530,
  H = 350;
function chart(g: Herd) {
  const center = { x: (g.anchor.x + g.center.x) * 0.5, y: (g.anchor.y + g.center.y) * 0.5 };
  const k = Math.min(12, 224 / Math.max(17, range(g.center, g.anchor)));
  // Match the playing view's compass. Remove foreshortening for aiming.
  const project = (p: Point) => ({
    x: W / 2 + (p.x - p.y - center.x + center.y) * k * 0.7071,
    y: H / 2 + (p.x + p.y - center.x - center.y) * k * 0.7071,
  });
  const reverse = (p: Point) => ({
    x: center.x + (p.x - W / 2 + p.y - H / 2) / (k * 1.4142),
    y: center.y + (p.y - H / 2 - p.x + W / 2) / (k * 1.4142),
  });
  return { k, project, reverse };
}
const fmt = (n: number) => n.toFixed(1);
function map(w: Wildlife, g: Herd, aim: Point, d: Point, valid: boolean) {
  const t = w.works.town;
  const { k, project, reverse } = chart(g);
  const xy = (q: Point) => {
    const p = project(q);
    return fmt(p.x) + ',' + fmt(p.y);
  };
  const path = (ps: Point[]) => ps.map(xy).join(' ');
  const start = project(g.center),
    end = project(aim);
  const dir = Math.atan2(end.y - start.y, end.x - start.x);
  const angle = (dir * 180) / Math.PI;
  const length = range(start, end);
  const track = valid ? '#fada72' : '#ff7659';
  const draw: string[] = [];
  draw.push(`<svg class="wl-plot" viewBox="0 0 ${W} ${H}" role="img" aria-label="Live crossing. Select open ground to set the herd's direction.">
 <defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M1 0v6" stroke="#9aab95" stroke-width="2" opacity=".28"/></pattern>
 <pattern id="grid" width="27" height="27" patternUnits="userSpaceOnUse"><path d="M0 27V0H27" stroke="#c1dcb6" opacity=".16" fill="none"/></pattern></defs>
 <rect width="530" height="350" fill="#23483b"/>`);
  // Shade ground outside this herd's connected crossing, including water.
  const tiles: string[] = [];
  for (let y = 0; y < H; y += 6) {
    let from = -1;
    for (let x = 0; x <= W + 6; x += 6) {
      if (x < W && !g.point(chartPoint(x, y))) {
        if (from < 0) from = x;
      } else if (from >= 0) {
        tiles.push('M' + from + ' ' + y + 'h' + (x - from) + 'v6H' + from + 'Z');
        from = -1;
      }
    }
  }
  function chartPoint(x: number, y: number) {
    return reverse({ x: x + 3, y: y + 3 });
  }
  draw.push('<path fill="#132d2a" d="' + tiles.join('') + '"/>');
  for (const road of t.network.segments) {
    if (road.layer || road.roadClass === 'driveway') continue;
    const ps = road.points;
    if (
      ps.every((p) => p.x < g.anchor.x - 65) ||
      ps.every((p) => p.x > g.anchor.x + 65) ||
      ps.every((p) => p.y < g.anchor.y - 65) ||
      ps.every((p) => p.y > g.anchor.y + 65)
    )
      continue;
    draw.push(
      `<polyline points="${path(ps)}" stroke="#526659" stroke-width="${fmt(k * road.width)}" fill="none"/><polyline points="${path(ps)}" stroke="#b0bb96" stroke-dasharray="9 7" stroke-width="1.4" fill="none"/>`
    );
  }
  for (const b of t.buildings) {
    if (b.fullyDown || b.retired || range(g.anchor, b) > 70) continue;
    const x = b.x + b.w * b.cellSize,
      y = b.y + b.d * b.cellSize;
    const points = path([b, { x, y: b.y }, { x, y }, { x: b.x, y }]);
    draw.push(
      `<polygon points="${points}" fill="#172c27" stroke="#91aa91"/><polygon points="${points}" fill="url(#hatch)"/>`
    );
  }
  draw.push('<rect width="530" height="350" fill="url(#grid)"/>');
  const v = w.patrol(g);
  for (const car of t.vehicles) {
    if (car.layer || car.afloat || range(g.anchor, car) > 55) continue;
    const x = xy(car),
      police = car === v || car.traffic?.role === 'police';
    draw.push(
      `<g transform="translate(${x}) rotate(${45 + (car.heading * 180) / Math.PI})"><rect x="-14" y="-7" width="28" height="14" rx="3" fill="${police ? '#fd7958' : '#9aada0'}" stroke="#192a25" stroke-width="2"/><path d="M6-5v10M-7-5v10" stroke="#1d3830" stroke-width="3"/>${police ? '<path d="M0-5v10" stroke="#fff4d4" stroke-width="4"/>' : ''}</g>`
    );
  }
  for (const s of w.works.sites)
    if (!s.water.broken)
      draw.push(
        `<g transform="translate(${xy(centre(s.water))})"><circle r="9" fill="#68d2ef" stroke="#143a34" stroke-width="2"/><path d="M-4 0h8M0-4v8" stroke="#174048" stroke-width="3"/></g>`
      );
  draw.push(`<g transform="translate(${xy(d)})"><rect x="-12" y="-12" width="24" height="24" rx="4" fill="#efb53d" stroke="#10221e" stroke-width="2"/><text y="5" text-anchor="middle" font-size="16" fill="#13271f">D</text></g>
 <g transform="translate(${xy(g.center)}) rotate(${angle})">
 <path d="M0-22L${fmt(length)} -38V38L0 22Z" fill="${track}" opacity=".13" stroke="${track}"/>
 <path d="M0 0H${fmt(length)}" stroke="${track}" stroke-width="3" stroke-dasharray="6 5"/>
 <path d="M-17-11L0 0-17 11" transform="translate(${Math.max(0, length - 22)} 0)" fill="none" stroke="${track}" stroke-width="5"/>
 <g transform="translate(-53 0)"><circle r="14" fill="#fc6f39" opacity=".47"/><circle r="7" fill="#ff844a" stroke="#ffe3bf" stroke-width="2"/></g></g>`);
  for (const p of g.animals) {
    draw.push(
      `<g transform="translate(${xy(p)}) rotate(${angle + 90})" fill="#aeffba" stroke="#102a21" stroke-width="1.6"><ellipse cx="-3.6" cy="0" rx="3.4" ry="6"/><ellipse cx="3.6" cy="0" rx="3.4" ry="6"/></g>`
    );
  }
  draw.push(`<g transform="translate(${xy(aim)})"><circle r="20" fill="none" stroke="${track}" stroke-width="2.5"/><path stroke="${track}" stroke-width="3" d="M-27 0h12M27 0H15M0-27v12M0 27V15"/></g>
 <g transform="translate(498 32)"><circle r="20" fill="#172d26"/><path d="M-12-11L-3 7 0 0 7-3Z" fill="#ffdc90"/><text x="4" y="12" fill="#fff4cd" font-size="12">N</text></g>
 <g transform="translate(16 326)" stroke="#eedfbe"><path d="M0-6v6h${k * 5}v-6" stroke-width="2" fill="none"/><text x="${k * 5 + 8}" y="3" stroke="none" fill="#f6f0d6" font-size="14">5 m</text></g></svg>`);
  return draw.join('');
}

export class CrossingMap {
  index = 0;
  private mark: Mark = 'patrol';
  private aim: Point = { x: 0, y: 0 };
  constructor(
    readonly wildlife: Wildlife,
    private driver: Point
  ) {}
  get group() {
    return this.wildlife.herds[this.index];
  }
  get order(): Flare {
    return { herd: this.index, x: this.aim.x, y: this.aim.y };
  }
  select(i?: number) {
    const wild = this.wildlife;
    this.index =
      i ??
      Math.max(
        0,
        wild.herds.findIndex((g) => g.drive?.cause === 'warden' && g.drive.age < 0)
      );
    if (i === undefined && wild.watching) this.index = wild.herds.indexOf(wild.watching);
    const g = this.group;
    const mark = wild.patrol(g) ? 'patrol' : wild.fixture(g) ? 'main' : 'road';
    this.pick(mark);
  }
  pick(m: Mark) {
    const g = this.group;
    this.mark = m;
    this.aim =
      (m === 'patrol' ? this.wildlife.patrol(g) : m === 'main' ? this.wildlife.fixture(g) : undefined) ?? g.anchor;
  }
  click(e: MouseEvent, svg: SVGSVGElement) {
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    this.aim = chart(this.group).reverse(pt.matrixTransform(ctm.inverse()));
    this.mark = 'custom';
  }
  draw(root: HTMLElement) {
    const find = (q: string) => root.querySelector<HTMLElement>(q)!;
    const g = this.group,
      w = this.wildlife,
      k = g.kind;
    const info = species[k],
      valid = w.can(g, this.aim);
    const running = !!g.drive && g.drive.age >= 0;
    const blocked = w.works.busy && (!running || g !== w.watching);
    const region = w.region.slice(3);
    find('.cw-tabs span').textContent = region + '  /  ' + (this.index + 1) + ' of ' + w.herds.length;
    find('.cw-sheet').innerHTML = map(w, g, this.aim, this.driver, valid);
    find('.cw-legend').innerHTML =
      '<span class="wl-key">● Herd</span><span>◆ Flare</span><span><i>✚</i> Main</span><span>▰ Patrol</span>';
    find('.wl-picks').innerHTML = w.herds
      .map(
        (h, i) =>
          '<button data-herd="' +
          i +
          '" aria-pressed="' +
          (i === this.index) +
          '">' +
          species[h.kind].name +
          '</button>'
      )
      .join('');
    find('.wl-name').innerHTML =
      seal(k) +
      '<div><small>' +
      g.animals.length +
      ' animals &nbsp; / &nbsp; ' +
      g.state +
      '</small><strong>' +
      info.name +
      '</strong></div>';
    for (const b of root.querySelectorAll<HTMLButtonElement>('[data-mark]')) {
      const m = b.dataset.mark;
      b.setAttribute('aria-pressed', String(m === this.mark));
      b.disabled = m === 'patrol' ? !w.patrol(g) : m === 'main' ? !w.fixture(g) : false;
    }
    find('.wl-order p').textContent = info.warning;
    const armed = w.wardens;
    find('.wl-tip').textContent = running
      ? 'Turn the herd mid-run. Tap a second mark to swing it back through traffic.'
      : g.drive?.cause === 'warden' && !running
        ? 'The warden is driving this herd at you. Place a flare to turn it.'
        : armed
          ? 'Wardens can turn a nearby herd on you. Trip the grid to silence the horn.'
          : 'Tap open ground or pick a target. A flare drops behind the herd. The aim stays fixed.';
    find('.wl-order .cw-awards').textContent = w.strikes
      ? w.strikes + ' patrol hits   /   ' + w.wrecks + ' wrecked   /   ' + w.walls + ' walls'
      : w.works.allowance <= 3
        ? 'Patrol hit +$850   /   Through the wall +8s'
        : 'Sandbox   /   Slam the blade to scatter a herd';
    const button = root.querySelector<HTMLButtonElement>('.wl-send')!;
    button.disabled = blocked || !valid || !w.flares;
    button.textContent = !w.flares
      ? 'Out of flares'
      : blocked
        ? 'Another crossing is live'
        : !valid
          ? 'Pick open ground'
          : (running
              ? 'Redirect herd'
              : this.mark === 'custom'
                ? 'Flare here'
                : this.mark === 'patrol'
                  ? 'Flare at patrol'
                  : this.mark === 'main'
                    ? 'Flare at main'
                    : 'Flare at crossing') +
            '   ·   ' +
            w.flares +
            ' left';
  }
}
export const controls = `<section hidden class="cw-order wl-order">
  <div class="wl-picks cw-crews"></div>
  <div class="wl-name cw-address"></div>
  <p></p>
  <div class="cw-trim wl-presets"><button data-mark="patrol">Patrol</button><button data-mark="main">Main</button><button data-mark="road">Crossing</button></div>
  <div class="wl-tip"></div>
  <div class="cw-awards"></div>
  <button type="button" class="wl-send"></button>
</section>`;
