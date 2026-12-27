import type { Vinyl } from './design';

// Six by eight sign-painter capitals. Build these paths locally so fleet numbers
// and lettering have the same proportions on desktop, mobile and offline.
const glyphs: Record<string, string> = {
  A: 'M0 8 2 0H4L6 8 M1 5H5',
  B: 'M0 0H4L6 1V3L4 4H0V0 M4 4L6 5V7L4 8H0V4',
  C: 'M6 1.5 4.5 0H1.5L0 1.5V6.5L1.5 8H4.5L6 6.5',
  D: 'M0 0H4L6 2V6L4 8H0Z',
  E: 'M6 0H0V8H6M0 4H4.5',
  F: 'M6 0H0V8M0 4H4.5',
  G: 'M6 1.5 4.5 0H1.5L0 1.5V6.5L1.5 8H6V4H3.5',
  H: 'M0 0V8M0 4H6M6 0V8',
  I: 'M1 0H5M3 0V8M1 8H5',
  J: 'M2 0H6V6.5L4.5 8H1.5L0 6.5V5.5',
  K: 'M0 0V8M6 0 0 5M2.4 3 6 8',
  L: 'M0 0V8H6',
  M: 'M0 8V0L3 4.5 6 0V8',
  N: 'M0 8V0L6 8V0',
  O: 'M1.5 0H4.5L6 1.5V6.5L4.5 8H1.5L0 6.5V1.5Z',
  P: 'M0 8V0H4.5L6 1.5V3L4.5 4.5H0',
  Q: 'M1.5 0H4.5L6 1.5V6.5L4.5 8H1.5L0 6.5V1.5Z M3.8 5.8 6.2 8.2',
  R: 'M0 8V0H4.5L6 1.5V3L4.5 4.5H0 M3 4.5 6 8',
  S: 'M6 1 5 0H1L0 1V3L1 4H5L6 5V7L5 8H1L0 7',
  T: 'M0 0H6M3 0V8',
  U: 'M0 0V6.5L1.5 8H4.5L6 6.5V0',
  V: 'M0 0 2.5 8H3.5L6 0',
  W: 'M0 0V8L3 4 6 8V0',
  X: 'M0 0 6 8M0 8 6 0',
  Y: 'M0 0 3 4 6 0 M3 4V8',
  Z: 'M0 0H6L0 8H6',
  '0': 'M1.5 0H4.5L6 1.5V6.5L4.5 8H1.5L0 6.5V1.5Z M1 7 5 1',
  '1': 'M1 2 3.5 0V8M1 8H6',
  '2': 'M0 1 1 0H5L6 1V3L0 7V8H6',
  '3': 'M0 0H6L3 4H5L6 5V7L5 8H0',
  '4': 'M5 8V0H4L0 5V5.5H6',
  '5': 'M6 0H0V4H5L6 5V7L5 8H0',
  '6': 'M5 0H2L0 2V7L1 8H5L6 7V5L5 4H0',
  '7': 'M0 1V0H6L2 8',
  '8': 'M1 0H5L6 1V3L5 4H1L0 3V1ZM1 4L0 5V7L1 8H5L6 7V5L5 4',
  '9': 'M1 8H4L6 6V1L5 0H1L0 1V3L1 4H6',
  '-': 'M1 4H5',
  '/': 'M0 8 6 0',
  '.': 'M3 7.8V8',
  '!': 'M3 0V4.8M3 7.8V8',
  '#': 'M2 0 1 8M5 0 4 8M0 2.5H6M0 5.5H6',
  ' ': '',
};
const cache = new Map<string, Path2D>();
export function lettering(c: CanvasRenderingContext2D, l: Vinyl, word: string, w: number, h: number) {
  if (!word || ![...word].every((ch) => Object.hasOwn(glyphs, ch))) return false;
  const varsity = l.font === 'derby-varsity',
    municipal = l.font === 'municipal',
    stencil = l.font === 'stencil';
  const advance = municipal ? 8.6 : 9.5,
    width = word.length * advance;
  const scale = (w * l.scale) / width,
    weight = municipal ? 1.28 : varsity ? 2.25 : 1.9;
  c.save();
  c.scale(scale, Math.min(scale * (municipal ? 1.15 : 1.32), h / 12));
  c.lineJoin = municipal ? 'round' : 'bevel';
  c.lineCap = municipal ? 'round' : 'square';
  for (let i = 0; i < word.length; i++) {
    const ch = word[i];
    let path = cache.get(ch);
    if (!path) {
      path = new Path2D(glyphs[ch]);
      cache.set(ch, path);
    }
    const x = (i + 0.5) * advance - width / 2,
      r = x / width;
    c.save();
    c.translate(x, l.arc * r * r * width);
    c.rotate(Math.atan(2 * l.arc * r));
    if (varsity) c.transform(1, 0, -0.18, 1, 0, 0);
    c.translate(-3, -4);
    if (stencil && 'ABDOPQR0689'.includes(ch)) {
      c.beginPath();
      c.rect(-2, -2, 4.5, 12);
      c.rect(3.5, -2, 4.5, 12);
      c.clip();
    }
    if (l.outline) {
      c.strokeStyle = l.outline;
      c.lineWidth = weight + 1.15;
      c.stroke(path);
    }
    c.strokeStyle = c.fillStyle;
    c.lineWidth = weight;
    c.stroke(path);
    c.restore();
  }
  c.restore();
  return true;
}
