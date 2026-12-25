import { centre, type Box } from '../../maps/document';
import type { Layer, Mark, Operation } from './compare';
import { HEIGHT, WIDTH, outline, project, sheet, type View } from './historyView';
import { button, node } from './ui';

const ink: Record<Operation, string> = { added: '#60f3a7', removed: '#ff897d', changed: '#ffd05e' };
const symbols: Record<Operation, string> = { added: '+', removed: '−', changed: '◆' };
export const layers: Layer[] = ['terrain', 'objects', 'pins'];
export function legend() {
  const row = node('div', 'vh-key');
  for (const op of ['added', 'removed', 'changed'] as const) {
    const text = node('span', '', op[0].toUpperCase() + op.slice(1));
    const mark = node('b', '', symbols[op]);
    mark.style.background = ink[op];
    mark.setAttribute('aria-hidden', 'true');
    text.prepend(mark);
    row.append(text);
  }
  return row;
}

export function overlayControls(redraw: () => void) {
  const root = node('div', 'vh-layers');
  const visible = new Set(layers);
  let on = true;
  const group = node('div', 'vh-filters');
  const toggle = button(
    'Show changes',
    () => {
      on = !on;
      update();
      redraw();
    },
    'vh-toggle',
  );
  const key = legend();
  for (const layer of layers) {
    const check = node('input');
    check.type = 'checkbox';
    check.checked = true;
    check.onchange = () => {
      if (check.checked) visible.add(layer);
      else visible.delete(layer);
      if (!visible.size) {
        on = false;
        for (const input of group.querySelectorAll('input')) input.checked = true;
        layers.forEach((l) => visible.add(l));
      }
      update();
      redraw();
    };
    const label = node('label');
    label.append(check, layer[0].toUpperCase() + layer.slice(1));
    group.append(label);
  }
  function update() {
    toggle.setAttribute('aria-pressed', String(on));
    group.hidden = key.hidden = !on;
  }
  root.append(toggle, group, key);
  update();
  return {
    root,
    visible,
    get on() {
      return on;
    },
  };
}

// Draw in precisely the units used to capture each image. Clip both overlay canvases with the slider.
export function changesCanvas(view: View, marks: Mark[], side: 'before' | 'after', visible = new Set(layers)) {
  const { canvas, ctx } = sheet('vh-ink ' + side);
  canvas.setAttribute('aria-hidden', 'true');
  const badges = new Set<string>();
  for (const mark of marks) {
    const site = mark[side];
    if (!site || !visible.has(mark.layer)) continue;
    const color = ink[mark.action];
    const at = centre(site);
    const { x, y } = project(view, at.x, at.y, site.z);
    if (mark.layer !== 'pins') {
      const shape = outline(view, site, site.z);
      const terrain = mark.layer === 'terrain';
      ctx.fillStyle = color + (terrain ? '63' : '78');
      ctx.fill(shape);
      ctx.strokeStyle = terrain ? color + 'ab' : '#0a211dcd';
      ctx.lineWidth = terrain ? 0.75 : 4;
      ctx.stroke(shape);
      if (terrain) continue;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.4;
      if (mark.action === 'removed') ctx.setLineDash([5, 2]);
      ctx.stroke(shape);
      ctx.setLineDash([]);
    }
    const pin = mark.layer === 'pins';
    const radius = pin ? 8 : 9.5;
    const cy = pin ? Math.max(11, y - 26) : y;
    const location = x + ',' + y;
    if (!pin) badges.add(location);
    if (pin) {
      ctx.beginPath();
      ctx.moveTo(x, y - (badges.has(location) ? 10 : 1));
      ctx.lineTo(x, cy);
      ctx.strokeStyle = '#0b211d';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.beginPath();
    if (pin) ctx.arc(x, cy, radius, 0, Math.PI * 2);
    else ctx.roundRect(x - radius, cy - radius, 2 * radius, 2 * radius, 4.5);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#0b211d';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = '#10231e';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = mark.action === 'changed' ? '800 11px system-ui' : '900 16px system-ui';
    ctx.fillText(symbols[mark.action], x, cy - 0.4);
  }
  return canvas;
}

export function shade(ctx: CanvasRenderingContext2D, view: View, rect: Box, dark = false) {
  const selection = outline(view, rect);
  const mask = new Path2D(selection);
  mask.rect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = dark ? '#09171480' : '#081b1855';
  ctx.fill(mask, 'evenodd');
  ctx.strokeStyle = '#0b211ee0';
  ctx.lineWidth = 4;
  ctx.stroke(selection);
  ctx.strokeStyle = '#fff8e5';
  ctx.lineWidth = 1.8;
  ctx.stroke(selection);
  for (const [x, y] of [
    [rect.x, rect.y],
    [rect.x + rect.w, rect.y],
    [rect.x, rect.y + rect.d],
    [rect.x + rect.w, rect.y + rect.d],
  ]) {
    const p = project(view, x, y);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = '#ffcd64';
    ctx.fill();
    ctx.strokeStyle = '#142924';
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }
}

export function areaCanvas(view: View, rect: Box) {
  const { canvas, ctx } = sheet('vh-ink');
  shade(ctx, view, rect);
  return canvas;
}
