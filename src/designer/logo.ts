import DOMPurify from 'dompurify';

// Keep a deliberately small, static subset. No references, filters, scripts,
// embedded images, external fonts, style sheets or animation survive import.
const shapes = ['svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'title', 'desc'];
const attributes = [
  'viewBox',
  'xmlns',
  'width',
  'height',
  'd',
  'points',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'rx',
  'ry',
  'r',
  'cx',
  'cy',
  'fill',
  'fill-rule',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'opacity',
  'transform',
];
const bad = () => new Error('Use a static SVG with simple shapes or a PNG up to 4 megapixels.');
export function cleanSvg(text: string) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const root = doc.documentElement;
  if (
    doc.doctype ||
    root.localName !== 'svg' ||
    root.namespaceURI !== 'http://www.w3.org/2000/svg' ||
    doc.querySelector('parsererror')
  )
    throw bad();
  let total = 0;
  function check(node: Element, depth: number) {
    if (
      ++total > 4000 ||
      depth > 32 ||
      !shapes.includes(node.localName) ||
      node.namespaceURI !== root.namespaceURI
    )
      throw bad();
    for (const attr of node.attributes) {
      if (!attributes.includes(attr.name) || attr.value.length > 65536) throw bad();
      if (
        (attr.name === 'fill' || attr.name === 'stroke') &&
        !/^(?:none|currentColor|#[a-f0-9]{3,8}|[a-z]{1,24}|rgba?\([0-9.,% ]+\))$/i.test(attr.value)
      )
        throw bad();
    }
    for (const child of node.children) check(child, depth + 1);
  }
  check(root, 1);
  if (!root.hasAttribute('viewBox')) {
    const w = parseFloat(root.getAttribute('width') ?? ''),
      h = parseFloat(root.getAttribute('height') ?? '');
    if (!(w > 0 && h > 0 && w * h <= 4000000)) throw bad();
    root.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
  }
  root.setAttribute('width', '128');
  root.setAttribute('height', '128');
  return DOMPurify.sanitize(new XMLSerializer().serializeToString(root), {
    ALLOWED_TAGS: shapes,
    ALLOWED_ATTR: attributes,
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  });
}
export async function logo(file: File) {
  if (file.size > 2 * 1024 * 1024) throw Error('Choose a logo up to 2 MB.');
  let img: ImageBitmap | HTMLImageElement;
  if (file.type === 'image/svg+xml') {
    const svg = cleanSvg(await file.text());
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    try {
      img = new Image();
      img.src = url;
      await img.decode();
    } finally {
      URL.revokeObjectURL(url);
    }
  } else {
    if (file.type !== 'image/png' || file.size < 33) throw bad();
    const buf = new DataView(await file.slice(0, 24).arrayBuffer()),
      w = buf.getUint32(16),
      h = buf.getUint32(20);
    if (
      buf.getUint32(0) !== 0x89504e47 ||
      buf.getUint32(4) !== 0x0d0a1a0a ||
      buf.getUint32(12) !== 0x49484452 ||
      w * h > 4000000 ||
      Math.max(w, h) > 8192
    )
      throw bad();
    img = await createImageBitmap(file);
  }
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const k = 128 / Math.max(img.width, img.height);
  canvas
    .getContext('2d')!
    .drawImage(img, (128 - img.width * k) / 2, (128 - img.height * k) / 2, img.width * k, img.height * k);
  if (img instanceof ImageBitmap) img.close();
  return canvas.toDataURL('image/png');
}
