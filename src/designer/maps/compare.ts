import { canonicalJSON, centre, indexAt, type Box, type MapFile, type Tile } from '../../maps/document';
import { resolveLayout, tileBox, type Layout } from '../../maps/layout';

export type Operation = 'added' | 'removed' | 'changed';
export type Layer = 'terrain' | 'objects' | 'pins';
export interface Site extends Box {
  z: number;
}
export interface Mark {
  id: string;
  layer: Layer;
  action: Operation;
  before?: Site;
  after?: Site;
}
function site(layout: Layout, box: Box): Site {
  return { x: box.x, y: box.y, w: box.w, d: box.d, z: layout.tiles[indexAt(centre(box))]?.height ?? 0 };
}
function routeChange(a?: Tile, b?: Tile): Operation {
  const roads = Number(!!b?.road) - Number(!!a?.road);
  const rails = Number(!!b?.rail) - Number(!!a?.rail);
  if ((a?.cover ?? 'grass') === (b?.cover ?? 'grass') && (a?.height ?? 0) === (b?.height ?? 0)) {
    if (roads + rails > 0) return 'added';
    if (roads + rails < 0) return 'removed';
  }
  return 'changed';
}

function keys(a: object, b: object) {
  return new Set([...Object.keys(a), ...Object.keys(b)]);
}
function differences<T>(a: Record<string, T>, b: Record<string, T>, visit: (id: string, action: Operation) => void) {
  const delta = { added: 0, removed: 0, changed: 0 };
  for (const id of keys(a, b)) {
    let action: Operation;
    if (!Object.hasOwn(a, id)) action = 'added';
    else if (!Object.hasOwn(b, id)) action = 'removed';
    else if (canonicalJSON(a[id]) !== canonicalJSON(b[id])) action = 'changed';
    else continue;
    delta[action]++;
    visit(id, action);
  }
  return delta;
}
function surface(t?: Tile) {
  return [t?.cover ?? 'grass', t?.height ?? 0, !!t?.road, !!t?.rail].join('/');
}
const titles: Record<string, string> = {
  mode: 'Mode',
  seconds: 'Clock',
  cash: 'Target',
  tier: 'Dozer tier',
  weather: 'Weather',
  biome: 'Theme',
  season: 'Season',
};
function value(key: string, n: unknown) {
  if (key === 'cash') return '$' + Number(n).toLocaleString();
  if (key === 'seconds') return n + 's';
  if (n === 'challenge') return 'Time Challenge';
  const text = String(n).replaceAll('-', ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Compare the actual generated lots and roads, including overrides on top of a base seed. */
export function compareMaps(a: MapFile, b: MapFile) {
  const before = resolveLayout(a),
    after = resolveLayout(b);
  const marks: Mark[] = [];
  for (const id of keys(before.tiles, after.tiles)) {
    const old = before.tiles[id],
      next = after.tiles[id];
    if (surface(old) === surface(next)) continue;
    const box = tileBox(id);
    const action = routeChange(old, next);
    marks.push({
      id,
      layer: 'terrain',
      action,
      before: action !== 'added' ? site(before, box) : undefined,
      after: action !== 'removed' ? site(after, box) : undefined,
    });
  }
  const tiles = marks.length;
  const rules: string[] = [];
  for (const [key, title] of Object.entries(titles)) {
    const k = key as keyof MapFile['rules'];
    if (a.rules[k] !== b.rules[k]) rules.push(title + ' ' + value(key, a.rules[k]) + ' → ' + value(key, b.rules[k]));
  }
  const packages = new Set<string>();
  const assets = differences(a.assets ?? {}, b.assets ?? {}, (id) => packages.add(id));
  const objectMark = (id: string, action: Operation) => {
    const old = before.objects[id],
      next = after.objects[id];
    marks.push({ layer: 'objects', id, action, before: old && site(before, old), after: next && site(after, next) });
  };
  const objects = differences(before.objects, after.objects, objectMark);
  // A changed definition can alter a building even if its placement didn't change.
  if (packages.size) {
    const marked = new Set(marks.filter((m) => m.layer === 'objects').map((m) => m.id));
    for (const [id, o] of Object.entries(after.objects))
      if (packages.has(o.assetId) && !marked.has(id)) objectMark(id, 'changed');
  }
  const pins = differences(a.pins, b.pins, (id, action) => {
    const point = (doc: MapFile, layout: Layout) => {
      const pin = doc.pins[id];
      if (!pin) return;
      const attached = pin.target && layout.objects[pin.target];
      return site(layout, { ...(attached ? centre(attached) : pin), w: 0, d: 0 });
    };
    marks.push({ id, layer: 'pins', action, before: point(a, before), after: point(b, after) });
  });
  const summary: string[] = [];
  if (a.size !== b.size) summary.push('Grid ' + a.size + '² → ' + b.size + '²');
  if (a.baseSeed !== b.baseSeed) summary.push('Town seed changed');
  if (tiles) summary.push(tiles.toLocaleString() + ' tile' + (tiles === 1 ? '' : 's') + ' changed');
  for (const [name, delta] of [
    ['object', objects],
    ['pin', pins],
    ['package', assets],
  ] as const) {
    for (const action of ['added', 'removed', 'changed'] as const) {
      const count = delta[action];
      if (count) summary.push(count.toLocaleString() + ' ' + name + (count === 1 ? '' : 's') + ' ' + action);
    }
  }
  summary.push(...rules);
  if (a.name !== b.name) summary.push('Name changed');
  if (!summary.length)
    summary.push(canonicalJSON(a) === canonicalJSON(b) ? 'Identical maps' : 'Only map data or overrides changed');
  return { tiles, objects, pins, assets, rules, summary, marks };
}
