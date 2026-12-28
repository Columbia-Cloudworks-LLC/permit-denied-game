import { Rectangle, Texture, type Graphics } from 'pixi.js';
import { lettering } from './lettering';
import { panels, type Garage, type Pair, type Vinyl, type Panel } from './design';

export const size: Record<Panel, [number, number, number, number]> = {
  left: [1, 1, 510, 123],
  right: [1, 127, 510, 123],
  roof: [1, 253, 188, 256],
  hood: [192, 253, 157, 256],
  rear: [352, 253, 158, 256],
};
export function opposite(p: Panel) {
  return p === 'left' ? 'right' : p === 'right' ? 'left' : p;
}
export function visibleOn(l: Vinyl, p: Panel) {
  return l.panel === p || (l.symmetry !== 'single' && opposite(p) === l.panel);
}
export function flipShape(l: Vinyl, p: Panel) {
  return (
    p !== l.panel &&
    (l.symmetry === 'mirror' || l.kind === 'brush' || l.kind === 'stripe' || l.kind === 'wear')
  );
}
/** Strip redundant points once on commit. A bounded stack avoids recursion on imported strokes. */
export function simplify(points: Pair[], epsilon = 0.004) {
  if (points.length < 3) return points;
  const keep = new Set([0, points.length - 1]),
    stack = [[0, points.length - 1]];
  while (stack.length && keep.size < 256) {
    const [start, end] = stack.pop()!,
      a = points[start],
      b = points[end],
      dx = b[0] - a[0],
      dy = b[1] - a[1];
    let best = epsilon,
      pick = -1;
    for (let i = start + 1; i < end; i++) {
      const x = points[i][0] - a[0],
        y = points[i][1] - a[1],
        t = Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy || 1)));
      const dist = Math.hypot(x - dx * t, y - dy * t);
      if (dist > best) {
        best = dist;
        pick = i;
      }
    }
    if (pick > 0) {
      keep.add(pick);
      stack.push([start, pick], [pick, end]);
    }
  }
  return [...keep].sort((a, b) => a - b).map((i) => points[i]);
}
type C = CanvasRenderingContext2D;
function stroke(c: C, points: Pair[], w: number, h: number) {
  if (!points.length) return;
  const p = points.map(([x, y]) => [x * w, y * h]);
  c.beginPath();
  c.moveTo(p[0][0], p[0][1]);
  if (p.length === 1) c.lineTo(p[0][0] + 0.1, p[0][1]);
  const delta = (a: number[], b: number[]) =>
    Math.max(0.001, Math.sqrt(Math.hypot(a[0] - b[0], a[1] - b[1])));
  for (let i = 1; i < p.length; i++) {
    const b = p[i - 1],
      a = p[i - 2] ?? b,
      d = p[i],
      e = p[i + 1] ?? d;
    const u = delta(a, b),
      v = delta(b, d),
      t = delta(d, e);
    const left = (k: number) =>
      b[k] + (v / 3) * ((b[k] - a[k]) / u - (d[k] - a[k]) / (u + v) + (d[k] - b[k]) / v);
    const right = (k: number) =>
      d[k] - (v / 3) * ((d[k] - b[k]) / v - (e[k] - b[k]) / (v + t) + (e[k] - d[k]) / t);
    c.bezierCurveTo(left(0), left(1), right(0), right(1), d[0], d[1]);
  }
  c.stroke();
}
const logos = new Map<string, HTMLImageElement>();
export async function prepareLogo(image: string) {
  if (logos.has(image)) return;
  const img = new Image();
  img.src = image;
  await img.decode();
  if (img.width !== 128 || img.height !== 128) throw Error('Logo must be a 128 px PNG.');
  if (logos.size >= 64) logos.delete(logos.keys().next().value!);
  logos.set(image, img);
}
function emblem(c: C, l: Vinyl) {
  if (l.kind === 'logo') {
    const img = logos.get(l.image!);
    if (img) c.drawImage(img, -0.5, -0.5, 1, 1);
    return;
  }
  if (l.kind === 'wear') {
    let seed = 117;
    const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
    for (let i = 0; i < 125; i++)
      c.fillRect(
        rand() - 0.5,
        (rand() - 0.5) * 0.37,
        l.stamp === 'scrape' ? 0.24 : rand() * 0.06,
        l.stamp === 'fade' ? 0.15 : rand() * 0.04,
      );
    return;
  }
  if (l.stamp === 'checks') {
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 4; j++) if ((i + j) % 2) c.fillRect(i / 6 - 0.5, j / 6 - 0.33, 1 / 6, 1 / 6);
  } else if (l.stamp === 'county-seal') {
    c.beginPath();
    c.arc(0, 0, 0.45, 0, Math.PI * 2);
    c.lineWidth = 0.07;
    c.stroke();
    c.beginPath();
    c.arc(0, 0, 0.32, 0, Math.PI * 2);
    c.fill();
  } else if (l.stamp === 'star') {
    c.beginPath();
    for (let i = 0; i < 12; i++) {
      const r = i % 2 ? 0.28 : 0.49;
      c.lineTo(Math.sin((i * Math.PI) / 6) * r, -Math.cos((i * Math.PI) / 6) * r);
    }
    c.closePath();
    c.fill();
    c.strokeStyle = '#e5b54c';
    c.lineWidth = 0.055;
    c.stroke();
    c.beginPath();
    c.arc(0, 0, 0.15, 0, Math.PI * 2);
    c.stroke();
  } else {
    const path = {
      shield: 'M-.43-.4H.43V0Q.4.35 0 .5Q-.4.35-.43 0Z',
      hazard: 'M0-.5L.5.38H-.5Z M-.04.12H.04V-.22H-.04Z M-.04.18V.27H.04V.18Z',
      flames: 'M-.5.36Q-.51-.12-.1-.44L-.24-.04Q.1-.34.5-.38L.15-.09L.42.04Q-.14-.02-.5.36',
      bolt: 'M-.02-.5L-.37.09H-.05L-.24.5L.42-.14H.06L.3-.5Z',
      parcel: 'M-.46-.21L0-.45L.47-.21V.26L0 .5L-.46.26Z',
      stripe: 'M-.5-.13H.5V.13H-.5Z',
    };
    c.fill(new Path2D(path[l.stamp as keyof typeof path] ?? path.stripe), 'evenodd');
  }
}
export function drawLayer(c: C, l: Vinyl, p: Panel, g: Garage, w: number, h: number) {
  c.save();
  c.globalAlpha = l.opacity;
  c.globalCompositeOperation = l.cutout ? 'destination-out' : 'source-over';
  c.lineJoin = c.lineCap = 'round';
  c.fillStyle = c.strokeStyle = l.color;
  if (l.finish === 'chrome' || l.finish === 'metallic' || l.finish === 'reflective') {
    const gradient = c.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, l.color);
    gradient.addColorStop(0.44, l.finish === 'chrome' ? '#ffffff' : l.color + '99');
    gradient.addColorStop(0.54, '#fffcdf');
    gradient.addColorStop(0.68, l.color);
    c.fillStyle = c.strokeStyle = gradient;
  }
  const mirror = l.panel !== p;
  c.translate((mirror ? 1 - l.u : l.u) * w, l.v * h);
  c.rotate(((mirror ? -1 : 1) * l.angle * Math.PI) / 180);
  if (flipShape(l, p) !== l.reverse) c.scale(-1, 1);
  if (l.kind === 'stripe' || l.kind === 'brush') {
    c.lineWidth = Math.max(0.8, l.scale * Math.min(w, h));
    c.translate(-w / 2, -h / 2);
    stroke(c, l.points, w, h);
  } else if (l.kind === 'text') {
    const word = l.text.replaceAll('{unit}', g.unit).slice(0, 64);
    if (lettering(c, l, word, w, h)) {
      c.restore();
      return;
    }
    // Preserve mixed case and scripts outside the bundled capitals.
    const f = {
      'police-block': '900 84px Arial, sans-serif',
      municipal: '700 84px sans-serif',
      'derby-varsity': '900 italic 84px Georgia, serif',
      stencil: 'bold 84px monospace',
    }[l.font];
    c.font = f;
    c.textBaseline = 'middle';
    c.textAlign = 'center';
    const tw = Math.max(c.measureText(word).width, 1),
      scale = (w * l.scale) / tw;
    c.scale(scale, Math.min(scale * 1.24, h / 110));
    const letter = (s: string) => {
      if (l.outline) {
        c.strokeStyle = l.outline;
        c.lineWidth = 9;
        c.strokeText(s, 0, 0);
      }
      c.fillText(s, 0, 0);
    };
    if (!l.arc) letter(word);
    else {
      let x = -tw / 2;
      for (const ch of word) {
        const ww = c.measureText(ch).width,
          r = (x + ww / 2) / tw;
        c.save();
        c.translate(x + ww / 2, l.arc * r * r * tw);
        c.rotate(Math.atan(2 * l.arc * r));
        letter(ch);
        c.restore();
        x += ww;
      }
    }
  } else {
    const scale = l.scale * w;
    c.scale(scale, scale);
    emblem(c, l);
  }
  c.restore();
}
export function panelPaint(c: C, g: Garage, p: Panel, w: number, h: number, overlay = false) {
  const paint = g.panels[p] ?? g.panels.body;
  if (!overlay) {
    c.fillStyle = paint.color;
    c.fillRect(0, 0, w, h);
  }
  const scratch = document.createElement('canvas');
  scratch.width = w;
  scratch.height = h;
  const ctx = scratch.getContext('2d')!,
    used = new Set<string>();
  for (const l of g.layers) {
    if (!visibleOn(l, p) || used.has(l.group)) continue;
    if (!l.group) {
      if (!l.cutout) drawLayer(c, l, p, g, w, h);
      continue;
    }
    used.add(l.group);
    ctx.clearRect(0, 0, w, h);
    for (const child of g.layers)
      if (l.group === child.group && visibleOn(child, p)) drawLayer(ctx, child, p, g, w, h);
    c.drawImage(scratch, 0, 0);
  }
  if (overlay) return;
  const gloss = c.createLinearGradient(0, 0, 0, h);
  const shine =
    paint.finish === 'chrome'
      ? 0.67
      : paint.finish === 'metallic'
        ? 0.37
        : paint.finish === 'gloss'
          ? 0.19
          : paint.finish === 'reflective'
            ? 0.46
            : 0.04;
  gloss.addColorStop(0, 'rgba(240,252,255,' + shine + ')');
  gloss.addColorStop(0.45, 'rgba(216,249,255,.02)');
  gloss.addColorStop(0.86, 'rgba(0,12,30,.14)');
  gloss.addColorStop(1, 'rgba(0,12,30,.26)');
  c.fillStyle = gloss;
  c.fillRect(0, 0, w, h);
}
export function bake(g: Garage) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  for (const p of panels) {
    const [x, y, w, h] = size[p];
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    ctx.clearRect(0, 0, w, h);
    panelPaint(ctx, g, p, w, h, !g.panels[p]);
    ctx.restore();
  }
  const base = Texture.from(canvas, true);
  const missing = g.layers.filter((l) => l.image && !logos.has(l.image));
  if (missing.length)
    void Promise.all(missing.map((l) => prepareLogo(l.image!)))
      .then(() => {
        if (base.destroyed) return;
        for (const p of panels) {
          const [x, y, w, h] = size[p];
          ctx.save();
          ctx.translate(x, y);
          ctx.beginPath();
          ctx.rect(0, 0, w, h);
          ctx.clip();
          ctx.clearRect(0, 0, w, h);
          panelPaint(ctx, g, p, w, h, !g.panels[p]);
          ctx.restore();
        }
        base.source.update();
      })
      .catch(() => {
        /* A malformed PNG must never break rendering of the rest of the car. */
      });
  const frames = {} as Record<Panel, Texture>;
  for (const p of panels) frames[p] = new Texture({ source: base.source, frame: new Rectangle(...size[p]) });
  return { base, frames, canvas, users: 0 };
}
type Bake = ReturnType<typeof bake>;
const cache = new WeakMap<Garage, Bake>();
const owners = new WeakMap<Graphics, Bake>();
const obsolete = new Set<Bake>();
let scheduled = false;
function dispose() {
  scheduled = false;
  let count = 0;
  for (const item of obsolete) {
    obsolete.delete(item);
    if (item.users) continue;
    for (const p of panels) item.frames[p].destroy(false);
    item.base.destroy(true);
    if (++count === 5) break;
  }
  if (obsolete.size) {
    scheduled = true;
    requestAnimationFrame(dispose);
  }
}
function release(graphics: Graphics) {
  const old = owners.get(graphics);
  if (!old) return;
  owners.delete(graphics);
  if (--old.users === 0) {
    obsolete.add(old);
    if (!scheduled) {
      scheduled = true;
      requestAnimationFrame(dispose);
    }
  }
}
export function atlas(graphics: Graphics, g: Garage) {
  let item = cache.get(g);
  if (!item || item.base.destroyed) {
    item = bake(g);
    cache.set(g, item);
  }
  const old = owners.get(graphics);
  if (old !== item) {
    if (!old) graphics.once('destroyed', () => release(graphics));
    else release(graphics);
    owners.set(graphics, item);
    item.users++;
  }
  return item.frames;
}
