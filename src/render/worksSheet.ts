import { centre, offset, range, type Point } from '../game/worksSites';
import { cross, type CountyWorks, type WorkOrder } from '../game/countyWorks';
import { SURFACE_ID } from '../world/terrain';
import { vehicleDefinition } from '../vehicle/definitions';

const ink = '#0e201e',
  amber = '#ffc24a',
  pale = '#f9efd2',
  aqua = '#69d4fb',
  copper = '#ff895f';
const f = (x: number) => Math.round(x * 10) / 10;

/** North-up survey, built only when the operator changes the selection.
 * The county view and the enlarged street sheet use the same live poses. */
export function streetSheet(w: CountyWorks, order: WorkOrder, driver: Point, wide: boolean) {
  const town = w.town,
    s = w.sites[order.site];
  const span = Math.max((town.maxX - town.minX) / 1.32, town.maxY - town.minY);
  const focus = wide
    ? { x: (town.maxX + town.minX) / 2, y: (town.maxY + town.minY) / 2 }
    : offset(offset(s, cross(s), s.reach * 0.38), s.heading, -2.25);
  const scale = wide ? 352 / span : 374 / Math.max(21, s.reach + 13);
  const out: string[] = [];
  const coord = (p: Point) => ({ x: f(268 + (p.x - focus.x) * scale), y: f(201 + (p.y - focus.y) * scale) });
  const point = (p: Point) => {
    const a = coord(p);
    return a.x + ' ' + a.y;
  };
  const rect = (p: Point, x: number, y: number, col: string, edges: string) => {
    const a = coord(p);
    if (a.x > 536 || a.x + x * scale < 0 || a.y > 402 || a.y + y * scale < 0) return;
    out.push(
      `<rect x="${a.x}" y="${a.y}" width="${f(x * scale)}" height="${f(y * scale)}" fill="${col}" stroke="${edges}"/>`
    );
  };
  const path = (d: string, color: string, width: number, dash = '') =>
    out.push(
      `<path d="${d}" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash || 'none'}" fill="none" stroke-linejoin="round"/>`
    );
  const text = (x: number, y: number, label: string, c: string, size = 14) =>
    out.push(
      `<text x="${x}" y="${y}" text-anchor="middle" fill="${c}" font-family="monospace" font-weight="bold" font-size="${size}">${label}</text>`
    );
  const pin = (p: Point, n: string, color: string, r = 13, dy = 0) => {
    const a = coord(p);
    out.push(`<circle cx="${a.x}" cy="${a.y + dy}" r="${r}" fill="${color}" stroke="${ink}" stroke-width="3"/>`);
    text(a.x, a.y + dy + 5, n, ink);
  };
  const { surface: g } = town;
  const map: string[] = [];
  if (wide && g)
    for (let row = 0; row < g.rows; row++)
      for (let i = 0; i < g.cols; i++) {
        if (g.surface[row * g.cols + i] !== SURFACE_ID.water) continue;
        const start = i;
        while (i + 1 < g.cols && g.surface[row * g.cols + i + 1] === SURFACE_ID.water) i++;
        const a = coord({ x: g.ox + start * g.cell, y: g.oy + row * g.cell });
        map.push('M' + a.x + ' ' + a.y + 'h' + f((i - start + 1) * scale * g.cell));
      }
  if (map.length) path(map.join(''), '#224f57', scale * g.cell + 0.25);
  const road: [string, number][] = [];
  for (const seg of town.network.segments) {
    if (seg.supportLost) continue;
    const points = seg.points.map(coord);
    if (
      !points.length ||
      points.every((q) => q.x < -130) ||
      points.every((q) => q.x > 666) ||
      points.every((q) => q.y < -130) ||
      points.every((q) => q.y > 532)
    )
      continue;
    const d = points
      .map((p, i) => (!i || seg.cuts?.some((c) => i > c.first && i <= c.end) ? 'M' : 'L') + p.x + ' ' + p.y)
      .join('');
    road.push([d, Math.max(1.5, f(seg.width * scale))]);
  }
  for (const [d, width] of road) path(d, '#50605a', width + 1.6);
  for (const [d, width] of road) path(d, '#25302e', width);
  if (!wide) for (const [d] of road) path(d, '#7a866d', 1.3, '10 9');
  for (const b of town.buildings) {
    if (b.retired || b.fullyDown) continue;
    const highlight = b === s.target;
    rect(
      b,
      b.w * b.cellSize,
      b.d * b.cellSize,
      highlight ? 'url(#pw-hatch)' : '#394a43',
      highlight ? amber : '#587269'
    );
  }
  if (!wide) {
    for (const p of town.props) if (!p.broken && range(p, focus) < 26) rect(p, p.w, p.d, '#435f53', '#597669');
    if (order.onPatrol || s.armed) path('M' + point(s) + 'L' + point(offset(s, cross(s), -4.8)), aqua, 6, '7 4');
    const axle = offset(s, s.heading, -1.65);
    if (order.service === 'sweep') path('M' + point(s.plow) + 'L' + point(axle), amber, 3, '6 5');
    if (order.service === 'trip') {
      const z = coord(centre(s.power));
      for (const r of [43, 88, 143, 192])
        out.push(
          `<circle cx="${z.x}" cy="${z.y}" r="${r}" stroke="${copper}" stroke-width="1.5" opacity=".6" stroke-dasharray="6 4" fill="none"/>`
        );
    } else {
      const ang = cross(s) + (order.service === 'sweep' ? order.trim * 0.44 : 0);
      const far = offset(s, ang, s.reach + 1.55);
      const start = order.service === 'sweep' ? s : centre(s.water);
      const d = 'M' + point(start) + 'L' + point(far);
      const color = order.service === 'sweep' ? amber : aqua;
      path(d, ink, 8);
      path(d, color, 4, '8 5');
      const tip = offset(far, ang, -0.88);
      path(
        'M' +
          point(offset(tip, ang + Math.PI / 2, 0.53)) +
          'L' +
          point(far) +
          'L' +
          point(offset(tip, ang - Math.PI / 2, 0.53)),
        color,
        4
      );
    }
  }
  for (const v of town.vehicles) {
    if (wide && v.traffic?.role !== 'police') continue;
    const q = coord(v);
    if (q.x < -54 || q.y < -54 || q.x > 590 || q.y > 456) continue;
    const def = vehicleDefinition(v.definitionId);
    const l = f(Math.max(4, def.length * v.scale * scale)),
      h = f(Math.max(3, def.width * v.scale * scale));
    const c = v === s.load ? '#f55333' : v === s.plow ? amber : v.traffic?.role === 'police' ? '#e97468' : '#889788';
    out.push(
      `<g transform="translate(${q.x} ${q.y}) rotate(${f((v.heading * 180) / Math.PI)})"><rect x="${-l / 2}" y="${-h / 2}" width="${l}" height="${h}" rx="3" fill="${c}" stroke="${ink}" stroke-width="1.5"/><rect x="${-l * 0.28}" y="${-h * 0.37}" width="${l * 0.44}" height="${h * 0.74}" rx="1" fill="${ink}" opacity=".58"/></g>`
    );
  }
  const a = w.detail;
  const source = a?.lead ?? a?.standby;
  if (source) {
    if (a?.lock) {
      path('M' + point(source) + 'L' + point(a.lock), copper, 2, '5 3');
      pin(a.lock, '!', copper, 10, -16);
    }
    pin(source, '!', copper, 11);
  }
  pin(driver, 'D', '#b5ebae', 12);
  if (!wide) {
    if (a?.tag === s) pin(s.load, '!', copper, 11, -20);
    if (!s.water.broken) pin(centre(s.water), 'W', aqua, 10);
    if (!s.power.broken) pin(centre(s.power), 'ϟ', copper, 10);
    pin(s.plow, String(s.number), amber, 15, -32);
    const q = coord(offset(s, cross(s), s.reach + 2.52));
    text(q.x, q.y, 'WALL', pale, 13);
  } else {
    // Spread nearby labels in screen space, leaving leader lines at the true coordinates.
    const used: Point[] = [coord(driver)];
    for (const site of w.sites) {
      const p = coord(site),
        c = site === s ? amber : pale;
      const at = { ...p };
      for (let i = 1; used.some((v) => range(v, at) < 35) && i <= 45; i++) {
        at.y = p.y + Math.sin(i * 2.4) * Math.sqrt(i) * 14;
        at.x = p.x + Math.cos(i * 2.4) * Math.sqrt(i) * 14;
        if (at.y < 20 || at.y > 382 || at.x < 20 || at.x > 516) Object.assign(at, p);
      }
      used.push(at);
      if (a?.tag === site)
        out.push(
          '<circle cx="' + at.x + '" cy="' + at.y + '" r="21" stroke="' + copper + '" stroke-width="3" fill="none"/>'
        );
      out.push(
        `<g data-site="${site.number - 14}" style="cursor:pointer"><path stroke="${c}" stroke-width="2" d="M${p.x} ${p.y}L${at.x} ${at.y}"/><circle cx="${at.x}" cy="${at.y}" r="16" fill="${c}" stroke="${ink}" stroke-width="3"/>`
      );
      text(at.x, at.y + 5, String(site.number), ink, 15);
      out.push('</g>');
    }
  }
  return `<svg viewBox="0 0 536 402" aria-label="Street plan" xmlns="http://www.w3.org/2000/svg">
  <defs><pattern id="pw-hatch" width="9" height="9" patternUnits="userSpaceOnUse"><rect width="9" height="9" fill="#604b2d"/><path d="M-2 2L2 -2M0 9L9 0M7 11L11 7" stroke="#956b33" stroke-width="2"/></pattern></defs>
  ${out.join('')}
  <path d="M502 42l8 -24 8 24 -8 -5Z" fill="#ededd6"/><text x="510" y="58" fill="#ededd6" text-anchor="middle" font-size="13" font-weight="bold">N</text>
  </svg>`;
}
