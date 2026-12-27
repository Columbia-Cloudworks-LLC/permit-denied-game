import { pretty } from './parts';

const icons: Record<string, string> = {
  Fracture: 'M10 3H3v18h6l4-7-5-2 6-9h7v18h-8M8 12l-5 2m10 0 4-3 4 1',
  Debris: 'm4 3 9 2-3 6-7-2zM3 14l5-1 3 7-8 1zM13 15l7-8 1 12-5 1Z',
  Effects: 'm10 4 2 7 7 2-7 2-2 7-2-7-7-2 7-2zM19 2v6m-3-3h6M20 17v4m-2-2h4',
  Impact: 'M2 21l9-9M7 12h4v4M14 8l-1-6M17 10l5-5M18 13l4 2M6 3l4 5',
  Sequence: 'M2 7h20M2 17h20M7 4l3 3-3 3-3-3zM15 14l3 3-3 3-3-3z',
  BackFrame: 'M5 5v14M19 5 9 12l10 7Z',
  NextFrame: 'M19 5v14M5 5l10 7-10 7Z',
  Pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
  Building: 'M3 21V9l9-7 9 7v12H3ZM9 21v-8h6v8M2 10l10-8 10 8M16 5V3h3v5',
  Prop: 'm12 2 10 5v10l-10 5-10-5V7l10-5Zm0 20V12l10-5M2 7l10 5m-5-7.5 10 5',
  Landmark: 'M2 9h20L12 3 2 9ZM3 19h18M1 22h22M5 12v4m5-4v4m4-4v4m5-4v4',
  Vehicle:
    'M3 16H1V7h12v9H8m5-7h5l4 4v3h-2m-7 0h2M8 17.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm12 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
  Select: 'm4 3 16 9-7 1-3 7L4 3Zm9 10 7 8',
  Build: 'M3 5h18v14H3zM3 12h18M9 5v7m6 0v7',
  Paint: 'M4 3h14v7H4zM18 6h3v7l-9 2v6H9v-8l9-2',
  Erase: 'M11 20H7l-5-5L15 2l7 7-11 11Zm-5-9 7 7m-2 2h11',
  Supports: 'm2 9 10-6 10 6M4 10h16M6 10v10m12-10v10M4 20h16M7 10l5 6 5-6',
  Layers: 'm12 3 10 5-10 5L2 8l10-5ZM2 12l10 5 10-5M2 16l10 5 10-5',
  Components: 'M4 4h5v5H4zM14 4h6v5h-6zm0 11h6v5h-6zM6 9v9h5',
  Preview: 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',
  Frame: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M8 12h8m-4-4v8',
  Load: 'M3 4h7l2 3h9v13H3V4Zm0 6h18',
  Import: 'M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6',
  Export: 'M12 3v13m-5-5 5 5 5-5M4 16v5h16v-5',
  Clone: 'M9 9h12v12H9zM5 15H3V3h12v2',
  Save: 'M4 3h12l5 5v13H4zM8 3v6h8V3m-8 18v-8h9v8',
  Play: 'M6 3v18l15-9L6 3Z',
  Undo: 'M8 5 3 10l5 5M3 10h12a5 5 0 0 1 0 10h-4',
  Redo: 'm16 5 5 5-5 5m5-5H9a5 5 0 0 0 0 10h4',
  Rotate: 'M4 3v6h6M4 9a9 9 0 1 1-.5 6',
  Check: 'm4 12 5 5L20 6',
  Arrow: 'M3 12h17m-6-6 6 6-6 6',
  Close: 'M5 5l14 14M19 5 5 19',
  Plus: 'M4 12h16m-8 8V4',
  Minus: 'M4 12h16',
  Repeat: 'M3 11V6h17l-4-4m5 11v5H4l4 4',
  Search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
  Map: 'M3 5l6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15m6-12v15',
};
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') {
  const n = document.createElement(tag);
  n.className = cls;
  n.textContent = text;
  return n;
}
export function icon(name: string) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
    path = document.createElementNS(svg.namespaceURI, 'path');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', icons[name] ?? '');
  svg.append(path);
  return svg;
}
export function btn(text: string, click: () => void, cls = '', symbol = '', label = text) {
  const b = el('button', cls);
  b.type = 'button';
  b.title = label;
  b.onclick = click;
  if (symbol) b.append(icon(symbol));
  if (text) b.append(el('span', '', text));
  else b.setAttribute('aria-label', label);
  return b;
}
export function row(cls: string, ...items: (Node | string)[]) {
  const r = el('div', cls);
  r.append(...items);
  return r;
}
export function group(title: string, ...items: Node[]) {
  return row('ad-group', el('h3', '', title), ...items);
}
export function field(label: string, input: HTMLElement) {
  const l = el('label', 'ad-field');
  l.append(el('span', '', label), input);
  return l;
}
export function menu<T extends string>(
  label: string,
  values: readonly T[],
  current: string,
  onchange: (key: T) => void,
  labels?: string[],
) {
  const n = el('select');
  n.setAttribute('aria-label', label);
  n.title = label;
  values.forEach((v, i) => n.add(new Option(labels?.[i] ?? pretty(v), v)));
  n.value = current;
  n.onchange = () => onchange(n.value as T);
  return n;
}
export function toggled(b: HTMLButtonElement, on: boolean) {
  b.setAttribute('aria-pressed', String(on));
  return b;
}
export function heading(label: string, close: () => void) {
  return row('ad-heading', el('h2', '', label), btn('', close, 'ad-square', 'Close', 'Close'));
}
export function brand() {
  const a = el('a', 'ad-brand', 'PERMIT DENIED');
  a.href = '/';
  a.title = 'Back to game';
  return a;
}
export function tabs(map: () => void) {
  const m = btn('Map Editor', map, '', 'Map');
  m.id = 'open-map';
  const a = btn('Asset Editor', () => {}, 'on', 'Prop');
  a.id = 'mode-edit';
  a.setAttribute('aria-current', 'page');
  return row('ad-tabs', a, m);
}
export function filter(label: string, fn: (term: string) => void) {
  const s = el('input');
  s.type = 'search';
  s.placeholder = label;
  s.setAttribute('aria-label', label);
  s.oninput = () => fn(s.value.trim().toLowerCase());
  return s;
}
export function download(file: string, content: Blob | string) {
  const a = el('a');
  a.download = file;
  a.href = URL.createObjectURL(
    typeof content === 'string'
      ? new Blob([content], { type: file.endsWith('.json') ? 'application/json' : 'text/javascript' })
      : content,
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
