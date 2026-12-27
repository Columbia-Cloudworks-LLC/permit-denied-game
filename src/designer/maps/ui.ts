import { roles } from '../../garage/design';
import { COVERS, PINS, TILE, centre } from '../../maps/document';
import { ZONES, builtins, stamp, place, placement, type Zone } from '../../maps/layout';
import { Editor, TOOLS, type Drawer } from './editor';
import { bindCanvas } from './canvas';
import { Pictures } from './pictures';
import { mountGallery } from './gallery';
import { filePanel, showHelp, viewPanel } from './workspace';

export function node<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') {
  const n = document.createElement(tag);
  n.className = cls;
  n.textContent = text;
  return n;
}
export function button(text: string, click: () => void, cls = '', title = '') {
  const b = node('button', cls, text);
  b.type = 'button';
  b.onclick = click;
  b.title = title || text;
  if (title && text.length === 1) b.setAttribute('aria-label', title);
  return b;
}
export function choice<T extends string>(options: readonly T[], value: T, change: (v: T) => void, label: string) {
  const s = node('select');
  s.title = label;
  s.setAttribute('aria-label', label);
  for (const x of options) {
    const o = node('option', '', pretty(x));
    o.value = x;
    s.append(o);
  }
  s.value = value;
  s.onchange = () => change(s.value as T);
  return s;
}
export function field(label: string, control: HTMLElement) {
  const wrap = node('label', 'me-field');
  wrap.append(node('span', '', label), control);
  return wrap;
}
export function pretty(x: string) {
  if (x === 'wash') return 'Cracked riverbed';
  if (x === 'fill') return 'Flood fill';
  return x.replaceAll('-', ' ').replace(/^./, (c) => c.toUpperCase());
}
const icons: Record<string, string> = {
  Select: 'M5 3l14 10-7 1-3 7z M13 15l5 6',
  Terrain: 'M3 15l9-5 9 5-9 5z M13 7l5-5 3 3-6 5 M14 10q-5-2-6 3 5 1 6-3',
  Height: 'M2 18l10 5 10-5 M2 13l10 5 10-5 M2 9l6-3 M16 6l6 3 M12 13V2 M8 6l4-4 4 4',
  Routes: 'M3 21L8 3 M21 21L16 3 M12 18v-3 M12 11V9 M12 5V3',
  Zone: 'M3 3h4v4H3z M11 3h10v10H11z M3 11h4v10H3z M11 17h10v4H11z',
  Assets: 'M3 10l8-7 9 6v12H3z M12 21V9l8 1 M6 21v-6h3v6 M16 14h1 M16 17h1',
  Pins: 'M20 10q0 5-8 12Q4 15 4 10a8 8 0 1 1 16 0 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  Erase: 'M3 14L15 2l7 7-11 12H9z M8 9l7 7 M11 21h10',
  Objects: 'M4 5h1m4 0h11M4 12h1m4 0h11M4 19h1m4 0h11',
  View: 'M2 12q10-15 20 0-10 15-20 0 M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  Undo: 'M8 4L2 10l6 6 M3 10h11q7 0 7 6v3',
  Redo: 'M16 4l6 6-6 6 M21 10H10q-7 0-7 6v3',
  Frame: 'M3 8V3h5 M16 3h5v5 M21 16v5h-5 M8 21H3v-5 M6 12l6-3 6 3-6 3z',
  Library: 'M3 4h4v16H3z M10 4h3v16h-3z M16 5l3-1 4 15-3 1z',
  Save: 'M4 3h13l4 4v14H3V3z M7 3v6h9V3 M7 21v-8h10v8',
  File: 'M3 19V5h7l2 3h9v11z',
  Export: 'M12 3v12 M7 10l5 5 5-5 M3 16v5h18v-5',
};
function icon(label: string, click: () => void, title = label) {
  const b = button('', click, 'me-icon', title);
  b.setAttribute('aria-label', label);
  b.innerHTML =
    '<svg width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="' +
    icons[label] +
    '"/></svg>';
  b.append(node('span', '', label));
  return b;
}
export function setDrawer(e: Editor, drawer: Drawer) {
  e.drawer = e.drawer === drawer ? '' : drawer;
  if (e.drawer !== 'inspector') e.selected = '';
  e.refresh();
  e.view.redrawOverlay();
}
function pill(e: Editor, bar: HTMLElement) {
  const update = () => {
    e.refresh();
    e.view.redrawOverlay();
  };
  const add = (name: string, action: () => void, title = '') =>
    bar.append(
      button(
        name,
        () => {
          action();
          update();
        },
        '',
        title,
      ),
    );
  if (e.tool === 'Capture') {
    add('Neighborhoods', () => e.showLibrary('neighborhood'));
    bar.append(node('span', 'me-instruction', 'Drag around a block'));
    add('Cancel', () => e.select());
  }
  if (e.tool === 'Stamp' && e.block) {
    add(e.block.name, () => e.showLibrary('neighborhood'), 'Choose neighborhood');
    add('↻ ' + e.turn * 90 + '°', () => e.rotate(), 'Rotate block (R)');
    add(e.repeat ? 'Repeat ✓' : 'Repeat', () => (e.repeat = !e.repeat), 'Keep placing neighborhoods');
    bar.append(button('Place', () => e.stampAt(), 'me-light'));
    add('×', () => e.select(), 'Cancel placement');
  }
  if (e.tool === 'Terrain') {
    bar.append(choice(COVERS, e.surface, (x) => (e.surface = x), 'Surface'));
  }
  if (e.tool === 'Height')
    bar.append(choice(['Raise', 'Lower', 'Flatten'] as const, e.sculpt, (x) => (e.sculpt = x), 'Sculpt'));
  if (e.tool === 'Terrain' || e.tool === 'Height') {
    bar.append(
      choice(
        e.tool === 'Terrain' ? (['round', 'square', 'fill'] as const) : (['round', 'square'] as const),
        e.shape,
        (x) => {
          e.shape = x;
          update();
        },
        'Shape',
      ),
    );
    if (e.shape !== 'fill') {
      add('−', () => (e.size = Math.max(1, e.size - 1)), 'Smaller brush');
      bar.append(node('strong', '', e.size + '×' + e.size));
      add('+', () => (e.size = Math.min(9, e.size + 1)), 'Larger brush');
    }
  }
  if (e.tool === 'Routes') bar.append(choice(['road', 'rail'] as const, e.route, (x) => (e.route = x), 'Draw route'));
  if (e.tool === 'Erase')
    bar.append(choice(['All', 'Props', 'Buildings', 'Roads'], e.filter, (x) => (e.filter = x), 'Erase only'));
  if (e.tool === 'Zone') bar.append(choice(Object.keys(ZONES) as Zone[], e.zone, (x) => (e.zone = x), 'District'));
  if (e.tool === 'Pins') {
    bar.append(
      choice(
        PINS,
        e.pin,
        (x) => {
          e.pin = x;
          update();
        },
        'Pin type',
      ),
    );
    if (e.pin === 'spawn' || e.pin === 'hazard') add('↻ ' + e.turn * 90 + '°', () => e.rotate(), 'Turn pin');
  }
  if (e.tool === 'Assets' && e.drawer !== 'catalog') {
    const asset = e.catalog.get(e.asset);
    add(asset?.name ?? 'Choose asset', () => setDrawer(e, 'catalog'));
    add('↻ ' + e.turn * 90 + '°', () => e.rotate(), 'Rotate (R)');
    add(e.lock ? 'Repeat ✓' : 'Repeat', () => (e.lock = !e.lock), 'Keep placing after a tap');
    if (asset?.prop) add(e.snap ? 'Snap ✓' : 'Free', () => (e.snap = !e.snap));
  }
  if (e.tool === 'Select' && e.piece && e.catalog.get(e.piece.assetId)?.prop)
    add(e.snap ? 'Snap ✓' : 'Free', () => (e.snap = !e.snap));
  if (e.tool === 'Select' && (e.piece || e.mark?.kind === 'spawn' || e.mark?.kind === 'hazard'))
    add('↻ Rotate', () => e.rotate());
  bar.hidden = !bar.childElementCount;
}
function inspector(e: Editor, body: HTMLElement) {
  const id = e.selected,
    o = e.piece,
    p = e.mark;
  if (!o && !p) return;
  const slider = (
    label: string,
    value: number,
    min: number,
    max: number,
    step: number,
    change: (n: number) => void,
    show = (v: number) => String(v),
  ) => {
    const input = node('input');
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(value);
    const f = field(label, input),
      out = node('output', '', show(value));
    f.prepend(out);
    input.oninput = () => (out.textContent = show(input.valueAsNumber));
    input.onchange = () => e.change(label, () => change(input.valueAsNumber));
    body.append(f);
  };
  if (o) {
    const a = e.catalog.get(o.assetId);
    body.append(
      node('small', 'me-mono', o.assetId),
      node('p', 'me-sub', o.w.toFixed(1) + ' × ' + o.d.toFixed(1) + '   ·   $' + e.scene.values.get(id) + ' salvage'),
    );
    body.append(
      button('Rotate 90°', () => e.rotate()),
      button('Pick up a copy', () => e.choose(o.assetId), '', 'Place another copy'),
    );
    if (a?.vehicle)
      body.append(
        field(
          'Traffic role',
          choice(
            roles,
            o.role ?? a.vehicle.garage?.design.role ?? 'parked',
            (role) =>
              e.change('traffic role', () => {
                e.doc.objects[id] = { ...o, role };
              }),
            'Traffic role',
          ),
        ),
      );
    if (a && a.variants > 1)
      slider(
        'Variant',
        o.variant ?? 0,
        0,
        a.variants - 1,
        1,
        (v) => (e.doc.objects[id] = { ...o, variant: v }),
        (v) => String(v + 1),
      );
    if (e.scene.buildings.has(id)) {
      slider(
        'Salvage',
        o.salvage ?? 1,
        0,
        3,
        0.1,
        (v) => (e.doc.objects[id] = { ...o, salvage: v }),
        (v) => v.toFixed(1) + '×',
      );
      slider(
        'Durability',
        o.strength ?? 1,
        0.5,
        2,
        0.5,
        (v) => (e.doc.objects[id] = { ...o, strength: v }),
        (v) => ['Light', 'Standard', 'Tough', 'Fortified'][v * 2 - 1] ?? v.toFixed(1) + '×',
      );
      const pins = Object.keys(e.doc.pins).filter((k) => e.doc.pins[k].target === id);
      const target = pins.find((k) => e.doc.pins[k].kind === 'demolish');
      body.append(
        button(
          target ? 'Remove demolition target' : 'Mark for demolition',
          () => {
            if (target)
              e.change('remove target', (d) => {
                delete d.pins[target];
              });
            else {
              e.pin = 'demolish';
              e.pinAt(centre(o), id);
            }
          },
          'me-light',
        ),
      );
      for (const k of pins) body.append(button('Edit ' + e.label(k).toLowerCase() + ' pin  →', () => e.select(k)));
    }
    body.append(
      button('Duplicate', () => {
        for (let radius = 1; radius < e.doc.size * TILE; radius++) {
          for (const [dx, dy] of [
            [1, 0],
            [0, 1],
            [-1, 0],
            [0, -1],
          ]) {
            if (!a) return;
            const at = centre(o),
              copy = { ...o, ...stamp(a, { x: at.x + dx * radius, y: at.y + dy * radius }, o.turn) };
            if (placement(e.layout, copy).blocked) continue;
            const newId = e.id('item');
            if (
              e.change('duplicate', (d) => {
                place(d, e.layout, newId, copy);
              })
            ) {
              e.select(newId, true);
              return;
            }
          }
        }
        e.message('No open space nearby.');
      }),
    );
  }
  if (p) {
    if (p.target) body.append(button(e.label(p.target) + '  →', () => e.select(p.target!)));
    if (p.kind === 'demolish')
      slider(
        'Destruction',
        p.threshold ?? 90,
        1,
        100,
        1,
        (v) => (p.threshold = v),
        (v) => v + '%',
      );
    if (p.kind === 'demolish' || p.kind === 'protect')
      slider(
        p.kind === 'protect' ? 'Fine' : 'Bonus',
        p.amount ?? 0,
        0,
        5000,
        50,
        (v) => (p.amount = v),
        (v) => '$' + v,
      );
    if (p.kind === 'spawn' || p.kind === 'hazard')
      body.append(button('↻ Facing ' + (p.turn ?? 0) * 90 + '°', () => e.rotate()));
    if (p.kind === 'hazard')
      body.append(
        field(
          'Spawn',
          choice(
            ['police', 'security', 'fuel'] as const,
            p.unit ?? 'police',
            (x) => e.change('hazard type', () => (p.unit = x)),
            'Hazard type',
          ),
        ),
      );
    if (!['spawn', 'hazard'].includes(p.kind)) {
      const text = node('textarea');
      text.value = p.text ?? '';
      text.maxLength = 400;
      text.rows = 3;
      text.onchange = () => e.change('edit note', () => (p.text = text.value));
      body.append(field('Contract text', text));
    }
  }
  if (p?.kind !== 'spawn') body.append(button('Delete', () => e.remove(), 'me-delete'));
}
function drawerList(e: Editor, body: HTMLElement, pictures: Pictures) {
  const assets = e.drawer === 'catalog',
    input = node('input'),
    list = node('div', 'me-list' + (assets ? ' me-cards' : ''));
  input.type = 'search';
  input.placeholder = assets ? 'Search buildings, props…' : 'Find by name or ID…';
  input.setAttribute('aria-label', input.placeholder);
  const groups = assets
    ? ['All', 'Buildings', 'Props', 'Vehicles', 'Custom']
    : ['All', 'Buildings', 'Props', 'Objectives'];
  let group = 'All';
  let disconnect: (() => void) | undefined;
  const render = () => {
    disconnect?.();
    list.replaceChildren();
    const query = input.value.toLowerCase().split(/\s+/);
    const match = (s: string) => query.every((q) => s.toLowerCase().includes(q));
    if (assets) {
      const values = [...e.catalog.values()].sort(
        (a, b) => Number(builtins.get(a.id) === a) - Number(builtins.get(b.id) === b) || a.name.localeCompare(b.name),
      );
      for (const a of values) {
        if (group === 'Custom' && a === builtins.get(a.id)) continue;
        if (
          (group === 'Buildings' && !a.archetype) ||
          (group === 'Props' && !a.prop) ||
          (group === 'Vehicles' && !a.vehicle)
        )
          continue;
        if (!match([a.name, a.id, a.category, a.archetype?.kind ?? ''].join(' '))) continue;
        const card = button(a.name, () => e.choose(a.id), 'me-card', a.id);
        card.draggable = true;
        card.ondragstart = (event) => {
          event.dataTransfer?.setData('application/x-pd-asset', a.id);
          e.asset = a.id;
          e.turn = 0;
          e.drawer = '';
          e.tool = 'Assets';
          e.selected = '';
        };
        card.ondragend = (event) => {
          if (event.dataTransfer?.dropEffect === 'none' && e.tool === 'Assets') e.drawer = 'catalog';
          e.refresh();
        };
        const art = node('canvas');
        art.width = 210;
        art.height = 122;
        art.dataset.art = a.id;
        card.prepend(art);
        list.append(card);
      }
      disconnect = pictures.observe(list);
    } else {
      for (const id of [...Object.keys(e.doc.pins), ...Object.keys(e.layout.objects)]) {
        const p = e.doc.pins[id],
          b = e.scene.buildings.has(id);
        if ((group === 'Objectives' && !p) || (group === 'Buildings' && !b) || (group === 'Props' && (b || p)))
          continue;
        const label = e.label(id) + (p?.target ? ' · ' + e.label(p.target) : '');
        if (!match(label + ' ' + id + ' ' + (e.layout.objects[id]?.assetId ?? ''))) continue;
        const row = button(label, () => e.select(id, true), 'me-row');
        row.append(node('small', '', id));
        list.append(row);
      }
    }
    if (!list.childElementCount) list.append(node('p', 'me-sub', 'No matches. Try another name or group.'));
  };
  input.oninput = render;
  body.append(
    input,
    choice(
      groups,
      group,
      (x) => {
        group = x;
        render();
      },
      'Category',
    ),
    list,
  );
  render();
  return () => disconnect?.();
}

export function mount(e: Editor, root: HTMLElement, back: () => void) {
  const pictures = new Pictures(e);
  const cancel = bindCanvas(e, pictures);
  mountGallery(e, root, cancel);
  const header = node('div', 'me-top'),
    rail = node('div', 'me-rail'),
    bar = node('div', 'me-pill'),
    view = node('div', 'me-view'),
    panel = node('aside', 'me-drawer'),
    foot = node('div', 'me-foot'),
    notice = node('div', 'me-notice');
  const stage = e.view.host;
  const title = button('', () => setDrawer(e, 'rules'), 'me-town', 'Level rules');
  const save = icon('Save', () => e.saveMap(), 'Save map (Ctrl+S)');
  const badge = button('', () => setDrawer(e, 'issues'), 'me-badge');
  const status = node('span', 'me-save', 'Ready');
  notice.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const undo = icon('Undo', () => e.undo(), 'Undo (Ctrl+Z)'),
    redo = icon('Redo', () => e.undo(true), 'Redo (Ctrl+Y)');
  const brand = node('a', 'me-brand', 'PERMIT DENIED');
  brand.href = '/';
  const tabs = node('div', 'me-tabs');
  tabs.append(
    button('Asset Editor', () => {
      cancel();
      e.suspend();
      back();
    }),
    button('Map Editor', () => e.select(), 'on'),
  );
  header.append(
    brand,
    tabs,
    title,
    icon('Library', () => e.showLibrary()),
    save,
    icon('File', () => setDrawer(e, 'file')),
    icon('Export', () => setDrawer(e, 'export')),
    button(
      '▶  Test Smash',
      () => {
        cancel();
        e.play();
      },
      'me-play',
    ),
  );
  const tools = TOOLS.map((t) =>
    icon(t, () => {
      cancel();
      e.mode(t);
    }),
  );
  rail.append(...tools);
  const zoom = (f: number) => e.view.zoomAt({ x: stage.clientWidth / 2, y: stage.clientHeight / 2 }, f);
  view.append(
    icon('Objects', () => setDrawer(e, 'objects')),
    icon('View', () => setDrawer(e, 'view')),
    icon('Frame', () => e.view.fit(), 'Frame town (G)'),
    button('−', () => zoom(0.8), '', 'Zoom out'),
    button('+', () => zoom(1.25), '', 'Zoom in'),
  );
  const meter = button('', () => setDrawer(e, 'issues'), 'me-meter'),
    hint = node('span', 'me-hint');
  foot.append(
    undo,
    redo,
    hint,
    status,
    meter,
    badge,
    button('?', () => setDrawer(e, 'help'), 'me-help', 'Help and shortcuts'),
  );
  root.prepend(header);
  stage.append(rail, bar, view, panel, notice);
  root.append(foot);
  let timer = 0,
    cleanup: (() => void) | undefined;
  e.saved = (t) => {
    status.textContent = t;
    status.title = t;
    status.toggleAttribute('data-error', t.startsWith('Save failed'));
    status.dataset.short = t.startsWith('Save failed')
      ? 'Save failed'
      : t === 'Saved to library'
        ? 'Saved'
        : t.startsWith('Saving')
          ? 'Saving…'
          : t;
    if (t.startsWith('Save failed')) e.message(t);
  };
  e.message = (text) => {
    notice.textContent = text;
    notice.hidden = !text;
    clearTimeout(timer);
    if (!text) return;
    timer = window.setTimeout(() => (notice.hidden = true), 3400);
  };
  notice.hidden = true;
  e.refresh = () => {
    const leavingTest = root.classList.contains('running');
    root.classList.toggle('running', e.playing);
    if (e.playing || leavingTest) return;
    cleanup?.();
    cleanup = undefined;
    title.textContent = e.doc.name + '  ▾';
    title.setAttribute('aria-label', e.doc.name + ' · Level rules');
    save.classList.toggle('ml-changed', e.changed);
    save.title =
      (e.link ? 'Update named save' : 'Save to My Maps') + ' (Ctrl+S)' + (e.changed ? ' · New edits in draft' : '');
    tools.forEach((b, i) => b.setAttribute('aria-pressed', String(e.tool === TOOLS[i])));
    const { issues, cells, bodies, load } = e.diagnostic;
    meter.textContent =
      (load > 1 ? 'Heavy' : load > 0.6 ? 'Busy' : 'Light') + '  ·  ' + cells.toLocaleString() + ' blocks';
    meter.title = cells + ' destructible blocks, ' + bodies + ' bodies, ' + e.scene.town.props.length + ' props';
    meter.dataset.level = load > 1 ? 'red' : load > 0.6 ? 'yellow' : 'green';
    meter.dataset.short = load > 1 ? 'Heavy' : load > 0.6 ? 'Busy' : 'Light';
    badge.textContent = issues.length
      ? '⚠ ' + issues.length + (issues.length === 1 ? ' check' : ' checks')
      : '✓ Checks';
    badge.classList.toggle('warn', issues.length > 0);
    undo.disabled = !e.history.undoLabel;
    redo.disabled = !e.history.redoLabel;
    undo.title = 'Undo ' + (e.history.undoLabel ?? '');
    redo.title = 'Redo ' + (e.history.redoLabel ?? '');
    hint.textContent = {
      Capture: 'Drag to capture terrain, routes and whole objects · Escape cancels',
      Stamp: 'Click to place · R rotates · One Undo removes the whole block',
      Select: 'Select or drag an object  ·  Space + drag to pan  ·  Scroll to zoom',
      Terrain: 'Drag to paint  ·  One stroke, one undo',
      Height: 'Drag to sculpt  ·  Shift to flatten',
      Routes: 'Drag a route  ·  Cross water to build a bridge',
      Zone: 'Drag a rectangle to fill vacant lots',
      Assets: 'Tap to place  ·  R to turn  ·  Shift to repeat',
      Pins: 'Drop a pin on the map or a building',
      Erase: 'Drag to erase the chosen type',
    }[e.tool];
    bar.replaceChildren();
    pill(e, bar);
    panel.replaceChildren();
    panel.hidden = !e.drawer;
    if (!e.drawer) return;
    const names: Record<Drawer, string> = {
      catalog: 'Assets',
      objects: 'Objects',
      inspector: e.label(e.selected),
      rules: 'Level rules',
      file: 'Maps',
      issues: 'Playability',
      recover: 'Resume editing?',
      view: 'View',
      help: 'Quick guide',
      export: 'Export map',
      new: 'New map',
      '': '',
    };
    const heading = node('div', 'me-heading');
    heading.append(
      node('h2', '', names[e.drawer]),
      button(
        '×',
        () => {
          if (e.drawer === 'recover') e.recovery = undefined;
          e.select();
        },
        '',
        'Close',
      ),
    );
    const body = node('div', 'me-body');
    panel.append(heading, body);
    if (e.drawer === 'inspector') inspector(e, body);
    else if (e.drawer === 'catalog' || e.drawer === 'objects') cleanup = drawerList(e, body, pictures);
    else if (e.drawer === 'view') viewPanel(e, body);
    else if (e.drawer === 'help') showHelp(body);
    else if (e.drawer === 'issues') {
      body.append(
        node('p', 'me-sub', meter.title),
        node('strong', '', '$' + e.scene.total.toLocaleString() + ' available salvage'),
      );
      if (!issues.length) body.append(node('p', 'me-sub', 'Spawn, routes and cash target look good.'));
      for (const issue of issues)
        body.append(
          button(
            issue.text,
            () => {
              e.reach = !!issue.reach;
              if (issue.at) {
                setDrawer(e, 'issues');
                e.view.focus(issue.at);
              } else setDrawer(e, 'rules');
            },
            'me-warn',
          ),
        );
      body.append(
        button(e.reach ? 'Hide drivable area' : 'Show drivable area', () => {
          e.reach = !e.reach;
          setDrawer(e, 'issues');
        }),
      );
    } else filePanel(e, body);
  };
  e.refresh();
  e.view.fit();
}
