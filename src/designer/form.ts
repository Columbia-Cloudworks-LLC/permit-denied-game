import { defaultFor, enumOptions, toggleFootprintCell, type Field, type ObjectField } from './schema';

/** What the form needs from the page around it. */
export interface FormContext {
  /** The file's parsed JSON: the form edits it in place. */
  root: Record<string, unknown>;
  /** Called after every edit. `structural` asks for the form to be drawn again. */
  commit(structural: boolean): void;
  /** Options for an enum that depend on the draft (construction ids), by field path. */
  options?(path: string): readonly string[] | undefined;
  /** Open sections and list rows, so a redraw keeps the author's place. */
  memory: Map<string, string>;
  /** The compiled footprint of a sectioned package, shown read-only. */
  resolvedFootprint?: readonly (readonly string[])[];
}

type Getter = () => unknown;
type Setter = (value: unknown) => void;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function button(label: string, title: string, onClick: () => void, className = 'mini'): HTMLButtonElement {
  const node = el('button', className, label);
  node.type = 'button';
  node.title = title;
  node.onclick = event => { event.preventDefault(); event.stopPropagation(); onClick(); };
  return node;
}

const hex = (value: unknown): string => `#${(Number(value) >>> 0 & 0xffffff).toString(16).padStart(6, '0')}`;

/** Draw the whole form for one file. Top-level fields are filed under their collapsible groups. */
export function renderForm(host: HTMLElement, schema: ObjectField, ctx: FormContext): void {
  const scroll = host.scrollTop;
  host.replaceChildren();
  const groups = new Map<string, HTMLElement>();
  for (const [key, field] of Object.entries(schema.fields)) {
    const name = field.group ?? 'Fields';
    let body = groups.get(name);
    if (!body) {
      const section = el('details', 'fgroup');
      section.open = ctx.memory.get(`group:${name}`) !== 'closed';
      section.ontoggle = () => ctx.memory.set(`group:${name}`, section.open ? 'open' : 'closed');
      section.append(el('summary', '', name));
      body = el('div', 'fbody');
      section.append(body);
      host.append(section);
      groups.set(name, body);
    }
    body.append(fieldRow(key, field, key, ctx.root, ctx));
  }
  host.scrollTop = scroll;
}

/** One labelled row for a key of `owner`, with add/remove for an optional field. */
function fieldRow(key: string, field: Field, path: string, owner: Record<string, unknown>, ctx: FormContext): HTMLElement {
  const present = key in owner && owner[key] !== undefined;
  const block = field.type === 'object' || field.type === 'list' || field.type === 'footprint' || field.type === 'json';
  const row = el('div', block ? 'frow block' : 'frow');
  const label = el('span', 'fkey', field.label ?? key);
  if (field.help) { label.title = field.help; label.classList.add('has-help'); }
  const head = el('div', 'fhead');
  head.append(label);
  row.append(head);
  if (!present) {
    // A sectioned package compiles its footprint; show it instead of offering a second one.
    if (field.type === 'footprint' && ctx.resolvedFootprint && owner.sections) {
      row.append(footprintGrid(ctx.resolvedFootprint, ctx, undefined));
      return row;
    }
    row.classList.add('absent');
    head.append(button('+ add', `Add ${key}`, () => { owner[key] = defaultFor(field); ctx.commit(true); }));
    return row;
  }
  if (field.optional) head.append(button('×', `Remove ${key}`, () => { delete owner[key]; ctx.commit(true); }, 'mini danger'));
  const node = control(field, path, () => owner[key], value => { owner[key] = value; }, ctx);
  (block ? row : head).append(node);
  return row;
}

/** Whether a value has the shape its structured control walks. Anything else is edited as JSON. */
function fits(field: Field, value: unknown): boolean {
  const strings = (list: unknown): boolean => Array.isArray(list) && list.every(item => typeof item === 'string');
  switch (field.type) {
    case 'object': return !!value && typeof value === 'object' && !Array.isArray(value);
    case 'list': return Array.isArray(value);
    case 'tags': return value === undefined || strings(value);
    case 'footprint': return Array.isArray(value) && value.length > 0 && value.every(strings);
    default: return true;
  }
}

// A file can be valid JSON and still hold the wrong kind of value (a null where a list belongs).
// The validation list reports it; this keeps the form drawable and the value correctable in place.
function control(field: Field, path: string, get: Getter, set: Setter, ctx: FormContext): HTMLElement {
  const shown: Field = fits(field, get()) ? field : { label: field.label, structural: true, type: 'json' };
  return typedControl(shown, path, get, set, ctx);
}

function typedControl(field: Field, path: string, get: Getter, set: Setter, ctx: FormContext): HTMLElement {
  const done = () => ctx.commit(!!field.structural);
  switch (field.type) {
    case 'string': {
      const input = el('input');
      input.type = 'text';
      input.value = String(get() ?? '');
      input.spellcheck = false;
      input.oninput = () => { set(input.value); done(); };
      return input;
    }
    case 'number': {
      const input = el('input');
      input.type = 'number';
      if (field.min !== undefined) input.min = String(field.min);
      if (field.max !== undefined) input.max = String(field.max);
      input.step = String(field.step ?? (field.int ? 1 : 'any'));
      input.value = String(get() ?? '');
      const apply = () => {
        const value = field.int ? Math.round(Number(input.value)) : Number(input.value);
        if (input.value === '' || !Number.isFinite(value)) return;
        set(value);
        done();
      };
      // A structural number redraws the form, so it commits when the edit is finished, not per keystroke.
      if (field.structural) input.onchange = apply; else input.oninput = apply;
      return input;
    }
    case 'boolean': {
      const input = el('input');
      input.type = 'checkbox';
      input.checked = !!get();
      input.onchange = () => { set(input.checked); done(); };
      return input;
    }
    case 'enum': {
      const select = el('select');
      const current = String(get() ?? '');
      const options = [...(ctx.options?.(path) ?? enumOptions(field))];
      if (!options.includes(current)) options.unshift(current);
      for (const option of options) select.append(new Option(option, option));
      select.value = current;
      select.onchange = () => { set(field.numeric ? Number(select.value) : select.value); done(); };
      return select;
    }
    case 'color': {
      const wrap = el('span', 'fcolor');
      const swatch = el('input'), code = el('input');
      swatch.type = 'color';
      code.type = 'text';
      code.spellcheck = false;
      swatch.value = code.value = hex(get());
      swatch.oninput = () => { code.value = swatch.value; set(parseInt(swatch.value.slice(1), 16)); done(); };
      code.onchange = () => {
        if (!/^#?[0-9a-f]{6}$/i.test(code.value.trim())) { code.value = swatch.value; return; }
        swatch.value = code.value = `#${code.value.trim().replace('#', '').toLowerCase()}`;
        set(parseInt(swatch.value.slice(1), 16));
        done();
      };
      wrap.append(swatch, code);
      return wrap;
    }
    case 'tags': {
      const input = el('input');
      input.type = 'text';
      input.spellcheck = false;
      input.placeholder = 'comma, separated';
      input.value = (get() as string[] | undefined ?? []).join(', ');
      input.onchange = () => { set(input.value.split(',').map(tag => tag.trim()).filter(Boolean)); done(); };
      return input;
    }
    case 'json': {
      const area = el('textarea', 'fjson');
      area.spellcheck = false;
      area.rows = 5;
      area.value = JSON.stringify(get(), null, 2) ?? '';
      area.onchange = () => {
        try { set(JSON.parse(area.value)); area.removeAttribute('aria-invalid'); done(); }
        catch { area.setAttribute('aria-invalid', 'true'); }
      };
      return area;
    }
    case 'footprint':
      return footprintGrid(get() as string[][], ctx, set);
    case 'object': {
      const body = el('div', 'fobject');
      const owner = get() as Record<string, unknown>;
      for (const [key, child] of Object.entries(field.fields)) body.append(fieldRow(key, child, `${path}.${key}`, owner, ctx));
      return body;
    }
    case 'list':
      return listControl(field, path, get, ctx);
  }
}

function listControl(field: Extract<Field, { type: 'list' }>, path: string, get: Getter, ctx: FormContext): HTMLElement {
  const items = get() as unknown[];
  const wrap = el('div', 'flist');
  const scalar = field.item.type !== 'object';
  items.forEach((item, index) => {
    const itemPath = `${path}[${index}]`;
    const title = field.title?.(item, index) ?? String(index);
    const remove = button('×', 'Remove', () => { items.splice(index, 1); ctx.commit(true); }, 'mini danger');
    const copy = button('⧉', 'Duplicate', () => { items.splice(index + 1, 0, uniqueCopy(item, items)); ctx.commit(true); });
    if (scalar) {
      const row = el('div', 'fitem scalar');
      row.append(el('span', 'fkey', title), control(field.item, itemPath, () => items[index], value => { items[index] = value; }, ctx));
      if (!field.fixed) row.append(remove);
      wrap.append(row);
      return;
    }
    const row = el('details', 'fitem');
    const summary = el('summary');
    summary.append(el('span', 'ftitle', title));
    if (!field.fixed) summary.append(copy, remove);
    row.append(summary);
    // Item bodies are drawn when opened: a tower's room list is hundreds of rows.
    const fill = () => { if (row.childElementCount === 1) row.append(control(field.item, itemPath, () => items[index], value => { items[index] = value; }, ctx)); };
    row.ontoggle = () => { if (row.open) { fill(); ctx.memory.set(`item:${itemPath}`, 'open'); } else ctx.memory.delete(`item:${itemPath}`); };
    if (ctx.memory.get(`item:${itemPath}`) === 'open') { fill(); row.open = true; }
    wrap.append(row);
  });
  if (!field.fixed) {
    wrap.append(button(`+ add (${items.length})`, 'Add an entry', () => {
      items.push(uniqueCopy(defaultFor(field.item), items, 'new'));
      ctx.memory.set(`item:${path}[${items.length - 1}]`, 'open');
      ctx.commit(true);
    }, 'mini add'));
  }
  return wrap;
}

/** A copy whose `id`, if it has one, does not collide with its siblings. */
function uniqueCopy(item: unknown, siblings: readonly unknown[], stem?: string): unknown {
  const copy = structuredClone(item);
  if (!copy || typeof copy !== 'object' || Array.isArray(copy) || !('id' in copy)) return copy;
  const record = copy as { id: string };
  const taken = new Set(siblings.map(other => (other as { id?: string } | null)?.id));
  const base = stem ?? String(record.id).replace(/-\d+$/, '');
  let n = siblings.length + 1;
  while (taken.has(`${base}-${n}`)) n++;
  record.id = `${base}-${n}`;
  return copy;
}

interface PlanMarks { supports: { x: number; y: number; weight: number }[]; columns: { x: number; y: number }[]; doors: { x: number; y: number }[] }

function planMarks(root: Record<string, unknown>): PlanMarks {
  const core = root.coreCollapse as { supports?: PlanMarks['supports'] } | undefined;
  const columns = [root.canopy, root.openDecks].flatMap(set => (set as { columns?: PlanMarks['columns'] } | undefined)?.columns ?? []);
  const doors = ((root.openings as { cell?: { x: number; y: number } }[] | undefined) ?? []).flatMap(opening => opening.cell ? [opening.cell] : []);
  return { supports: core?.supports ?? [], columns, doors };
}

/**
 * The footprint as a clickable plan, one floor at a time. Click toggles a cell (when the package
 * owns its footprint); right-click on the ground floor toggles a core-collapse support.
 */
function footprintGrid(footprint: readonly (readonly string[])[], ctx: FormContext, set: Setter | undefined): HTMLElement {
  const wrap = el('div', 'fplan');
  const floors = footprint.length, depth = footprint[0]?.length ?? 0, width = footprint[0]?.[0]?.length ?? 0;
  if (!floors || !depth || !width) { wrap.append(el('p', 'fnote', 'Set width, depth and floors to draw the plan.')); return wrap; }
  const floor = Math.min(floors - 1, Number(ctx.memory.get('plan:floor') ?? 0));
  const tabs = el('div', 'fplan-floors');
  for (let f = 0; f < floors; f++) {
    const tab = button(String(f), `Floor ${f}`, () => { ctx.memory.set('plan:floor', String(f)); ctx.commit(true); }, f === floor ? 'mini on' : 'mini');
    tabs.append(tab);
  }
  const marks = planMarks(ctx.root);
  const core = ctx.root.coreCollapse as { supports: PlanMarks['supports'] } | undefined;
  const grid = el('div', 'fplan-grid');
  grid.style.gridTemplateColumns = `repeat(${width}, 1fr)`;
  grid.style.maxWidth = `${Math.min(420, width * 18)}px`;
  for (let y = 0; y < depth; y++) for (let x = 0; x < width; x++) {
    const cell = el('button', footprint[floor]![y]![x] === '#' ? 'on' : '');
    cell.type = 'button';
    const support = floor === 0 && marks.supports.find(point => point.x === x && point.y === y);
    if (support) { cell.classList.add('support'); cell.textContent = '●'; }
    else if (floor === 0 && marks.columns.some(point => point.x === x && point.y === y)) { cell.classList.add('column'); cell.textContent = '○'; }
    else if (floor === 0 && marks.doors.some(point => point.x === x && point.y === y)) { cell.classList.add('door'); cell.textContent = '▾'; }
    cell.title = `${x},${y}${support ? ` · core support, weight ${support.weight}` : ''}`;
    if (set) cell.onclick = () => { set(toggleFootprintCell(footprint, floor, x, y)); ctx.commit(true); };
    else cell.disabled = !core;
    cell.oncontextmenu = event => {
      event.preventDefault();
      if (!core || floor !== 0) return;
      const at = core.supports.findIndex(point => point.x === x && point.y === y);
      if (at >= 0) core.supports.splice(at, 1); else core.supports.push({ x, y, weight: 1 });
      ctx.commit(true);
    };
    grid.append(cell);
  }
  const occupied = footprint[floor]!.reduce((n, row) => n + [...row].filter(c => c === '#').length, 0);
  const note = `${width}×${depth} · floor ${floor}: ${occupied} cells${set ? '' : ' · compiled from sections'}${core ? ` · ${core.supports.length} core supports (right-click a ground cell)` : ''}`;
  wrap.append(tabs, grid, el('p', 'fnote', note));
  return wrap;
}
