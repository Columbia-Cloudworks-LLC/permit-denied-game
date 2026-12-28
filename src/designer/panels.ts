import { FLOOR_Z } from '../game/constants';
import { blockColors, type Block } from '../structure/blockPlan';
import { MONUMENT_FIGURES, MONUMENT_FALLS } from '../structure/monument';
import { CLIMATE_IDS } from '../world/climate';
import { SEASONS } from '../world/season';
import { DAMAGE_LABELS, DAMAGE_STAGES } from './damage';
import { btn, download, el, field, filter, group, heading, menu, row, toggled } from './ui';
import { Desk, root } from './desk';
import {
  categories,
  category,
  newAsset,
  newProp,
  props,
  readAsset,
  readSubject,
  resize,
  source,
  title,
  writeAsset,
  type Source,
} from './documents';
import { constructionIds, nextDraftId } from './package';
import { VEHICLE_BODIES } from './schema';
import { painted, materials, structure, pretty, type Swatch } from './parts';
import { captureThumbnail } from './thumbnail';
import { authoringSnippet } from './exporter';

export interface Actions {
  home: () => void;
  browse: (local: boolean) => void;
  pick: () => void;
  map: () => void;
  copy: (id: string) => void;
}
const rangeLabels = ['Fragile', 'Light', 'Regular', 'Strong', 'Fortress'];
function number(name: string, value: number, fn: (n: number) => void, min = 1, max = 64, step = 1) {
  const n = el('input');
  Object.assign(n, { type: 'number', value, min, max, step });
  n.onchange = () => {
    if (!n.value || !n.checkValidity()) {
      n.value = String(value);
      return;
    }
    fn(n.valueAsNumber);
    n.value = String(value);
  };
  return field(name, n);
}
function text(name: string, value: string, fn: (s: string) => void) {
  const n = el('input');
  n.type = 'text';
  n.value = value;
  n.maxLength = 80;
  n.onchange = () => {
    if (n.value.trim()) fn(n.value.trim());
    else n.value = value;
  };
  n.onkeydown = (e) => {
    if (e.key === 'Enter') n.blur();
  };
  return field(name, n);
}
function toggle(label: string, on: boolean, fn: (v: boolean) => void) {
  const n = el('input');
  n.type = 'checkbox';
  n.checked = on;
  n.onchange = () => fn(n.checked);
  return field(label, n);
}
function slider(e: Desk, name: string, value: number, fn: (n: number) => void, sturdy = false) {
  const n = el('input'),
    out = el('output');
  Object.assign(n, {
    type: 'range',
    min: sturdy ? 1 : 0,
    max: sturdy ? 5 : Math.max(200, value),
    step: 1,
    value,
  });
  n.setAttribute('aria-label', name);
  const update = () => (out.textContent = sturdy ? rangeLabels[n.valueAsNumber - 1] : '$' + n.value);
  update();
  n.oninput = () => {
    update();
    fn(n.valueAsNumber);
  };
  n.onchange = () => e.commit();
  n.onpointercancel = () => {
    e.history.cancel();
    e.restore();
  };
  return row('ad-range', row('ad-heading', el('span', '', name), out), n);
}
function color(value: number, fn: (n: number) => void, label = 'Facade color') {
  const n = el('input');
  n.type = 'color';
  n.title = label;
  n.setAttribute('aria-label', label);
  n.value = '#' + value.toString(16).padStart(6, '0');
  n.onchange = () => fn(parseInt(n.value.slice(1), 16));
  return n;
}
export function swatches(e: Desk, p?: Block) {
  const panel = row('ad-swatches');
  for (const k of Object.keys(materials) as Swatch[]) {
    if (k === 'paint') continue;
    const b = btn(
      '',
      () => {
        if (p) e.change(painted(p, k, e.color));
        else {
          e.swatch = k;
          e.refresh();
        }
      },
      'ad-dot',
      '',
      materials[k],
    );
    const shade = k === 'hazard' ? 0xed8b30 : blockColors[k];
    b.style.backgroundColor = '#' + shade.toString(16).padStart(6, '0');
    b.dataset.swatch = k;
    panel.append(toggled(b, k === (p ? (p.hazard ? 'hazard' : p.material) : e.swatch)));
  }
  const c = color(p?.color ?? e.color, (v) => {
    if (p) e.change({ ...p, color: v });
    else {
      e.color = v;
      e.swatch = 'paint';
      e.refresh();
    }
  });
  if ((!p && e.swatch === 'paint') || p?.color !== undefined) c.className = 'on';
  panel.append(c);
  return panel;
}

function component(e: Desk) {
  const { p, label } = e.part!,
    panel = el('aside', 'ad-panel ad-inspector');
  const change = (v: Partial<Block>, live = false) => e.change({ ...p, ...v }, live);
  panel.append(
    heading(label, () => e.select('')),
    el(
      'small',
      '',
      'Floor ' +
        (p.floor + 1) +
        ' · ' +
        pretty(p.material) +
        ' · ' +
        p.w.toFixed(2).replace(/\.00$/, '') +
        ' × ' +
        p.d.toFixed(2).replace(/\.00$/, ''),
    ),
  );
  if (structure(p)) {
    const thick = p.kind === 'roof' || p.kind === 'slab';
    panel.append(
      group('Material', swatches(e, p)),
      number(
        thick ? 'Thickness' : 'Height',
        p.height ?? FLOOR_Z,
        (n) => change({ height: n }),
        0.05,
        thick ? 0.6 : FLOOR_Z,
        thick ? 0.01 : 0.05,
      ),
      number(
        'Floor',
        p.floor + 1,
        (n) => {
          change({ floor: n - 1 });
          if (e.part?.p.floor === n - 1) e.cut(n - 1);
        },
        1,
        64,
      ),
      slider(e, 'Sturdiness', p.strength, (n) => change({ strength: n }, true), true),
      toggle('Load-bearing', p.bearing, (v) => change({ bearing: v })),
    );
  }
  if (p.kind === 'sign') {
    panel.append(
      text('Lettering', p.text ?? 'OPEN', (s) =>
        change({
          text: s
            .toUpperCase()
            .replace(/[^A-Z0-9 ]/g, '')
            .slice(0, 16),
        }),
      ),
      field(
        'Panel color',
        color(p.color ?? 0xffbf4a, (n) => change({ color: n }), 'Panel color'),
      ),
    );
  }
  if (p.kind === 'unit')
    panel.append(
      field(
        'Weight',
        menu('Weight', ['light', 'heavy', 'crushing'], p.weight!, (weight) => change({ weight }), [
          'Light · tears off',
          'Heavy · drops',
          'Crushing',
        ]),
      ),
      el(
        'small',
        '',
        p.weight === 'crushing'
          ? 'Can punch through multiple floors.'
          : p.weight === 'heavy'
            ? 'Drops onto the floor below.'
            : 'Breaks away with the roof.',
      ),
    );
  if (p.kind !== 'sign') panel.append(slider(e, 'Salvage value', p.cash, (n) => change({ cash: n }, true)));
  const buttons = row(
    'ad-actions',
    btn('Rotate', () => e.rotate(), '', 'Rotate'),
    btn('Duplicate', () => e.duplicate(), '', 'Clone'),
  );
  panel.append(
    buttons,
    btn('Delete', () => e.remove(), 'danger', 'Erase'),
  );
  return panel;
}
function editRoot(e: Desk, a: Actions) {
  const d = e.draft,
    s = source(d),
    cat = category(d),
    panel = el('aside', 'ad-panel ad-inspector');
  const set = (key: string, value: unknown, live = false) => e.edit((entry) => (entry[key] = value), live);
  const kind = menu('Category', categories, cat, (k) => {
    if (k === cat) return;
    const next = newAsset(k, d.id);
    if (k === 'Building' && cat === 'Landmark') e.edit((s) => delete s.monument);
    else if (k === 'Landmark' && cat === 'Building') {
      e.edit((s) => {
        s.monument = source(next).monument;
        s.roof = 'flat';
      });
    } else {
      const accept = () => {
        e.apply({ ...next, extensions: d.extensions }, root);
        e.cut(-1);
      };
      const notice = row(
        'ad-group',
        el('p', '', 'Changing to ' + k + ' starts its template. Undo brings this design back.'),
        btn('Use ' + k, accept, 'accent'),
        btn('Cancel', () => e.refresh()),
      );
      panel.replaceChildren(notice);
    }
  });
  panel.append(
    heading('Asset settings', () => e.select('')),
    text('Asset name', title(d), (name) => set(d.kind === 'building' ? 'label' : 'name', name)),
    field('Category', kind),
  );
  if (d.kind === 'building') {
    const dims = (next: Partial<Source>) =>
      e.edit((x) => resize(x, next.w ?? x.w!, next.d ?? x.d!, next.floors ?? x.floors!));
    panel.append(
      group(
        'Footprint',
        number('Width', s.w!, (v) => dims({ w: v })),
        number('Depth', s.d!, (v) => dims({ d: v })),
        number('Floors', s.floors!, (v) => dims({ floors: v })),
      ),
    );
    if (s.blockPlan) {
      const o = s.blockPlan.origin;
      panel.append(
        row(
          'ad-origin',
          ...(['x', 'y'] as const).map((axis) =>
            number(
              'Origin ' + axis.toUpperCase(),
              o?.[axis] ?? 0,
              (n) =>
                e.edit((s) => {
                  s.blockPlan!.origin = { x: o?.x ?? 0, y: o?.y ?? 0, [axis]: n };
                }),
              0,
              axis === 'x' ? s.w : s.d,
              0.5,
            ),
          ),
        ),
      );
    }
    const m = s.monument as
      { figure: string; fall?: string; height: number; color: number; bonus: number } | undefined;
    if (m) {
      const edit = (v: object, live = false) => set('monument', { ...m, ...v }, live);
      panel.append(
        group(
          'Monument',
          field(
            'Figure',
            menu('Figure', MONUMENT_FIGURES, m.figure, (figure) => edit({ figure })),
          ),
          field(
            'Fall',
            menu('Fall', MONUMENT_FALLS, m.fall ?? 'topple', (fall) => edit({ fall })),
          ),
          number('Height', m.height, (height) => edit({ height }), 2, 48, 0.5),
          field(
            'Finish',
            color(m.color, (color) => edit({ color }), 'Finish'),
          ),
          slider(e, 'Bonus', m.bonus, (bonus) => edit({ bonus }, true)),
        ),
      );
    } else if (s.sections || s.footprint?.some((f) => f.some((r) => r.includes('#')))) {
      panel.append(
        group(
          'Exterior',
          field(
            'Construction',
            menu('Construction', constructionIds(d), String(s.construction), (x) => set('construction', x)),
          ),
          field(
            'Roof style',
            menu('Roof style', ['gable', 'flat', 'shed', 'sawtooth'], String(s.roof), (x) => set('roof', x)),
          ),
          field(
            'Wall color',
            color(Number(s.wallColor ?? 0xdabba2), (n) => set('wallColor', n), 'Wall color'),
          ),
        ),
      );
    }
  } else {
    if (d.kind === 'prop') {
      panel.append(
        field(
          'Shape',
          menu(
            'Shape',
            Array.from(new Set([String(s.base), ...props.map((p) => p.id)])),
            String(s.base),
            (v) => {
              const shape = source(newProp(v, d.id));
              e.edit((s) =>
                Object.assign(s, { base: v, width: shape.width, depth: shape.depth, height: shape.height }),
              );
            },
          ),
        ),
        field(
          'Color',
          color(Number(s.color ?? 0x86bab0), (n) => set('color', n), 'Color'),
        ),
        slider(e, 'Sturdiness', Number(s.strength), (n) => set('strength', n, true), true),
      );
    } else {
      const paints = s.paints as number[];
      panel.append(
        field(
          'Body',
          menu('Body', VEHICLE_BODIES, String(s.body), (v) => set('body', v)),
        ),
        field(
          'Paint',
          row(
            'ad-actions',
            ...paints.map((c, i) =>
              color(
                c,
                (n) => {
                  const copy = paints.slice();
                  copy[i] = n;
                  set('paints', copy);
                  e.view.update({ variant: i });
                },
                'Paint ' + (i + 1),
              ),
            ),
          ),
        ),
        toggle('Light bar', !!s.lightbar, (v) => set('lightbar', v)),
        toggle('Crushable', Boolean(s.crushable ?? Number(s.mass) <= 5), (v) => set('crushable', v)),
      );
    }
    panel.append(
      group(
        'Size',
        ...(d.kind === 'vehicle' ? ['length', 'width', 'height'] : ['width', 'depth', 'height']).map((k) =>
          number(pretty(k), Number(s[k]), (n) => set(k, n), 0.1, 40, 0.01),
        ),
      ),
      slider(e, 'Salvage value', Number(s.cash), (n) => set('cash', n, true)),
      btn('Rotate', () => e.rotate(), '', 'Rotate'),
    );
  }
  const raw = el('details'),
    area = el('textarea');
  area.spellcheck = false;
  area.setAttribute('aria-label', 'Asset JSON');
  area.value = writeAsset(d);
  const error = el('div', 'ad-problem');
  raw.append(
    el('summary', '', 'Raw JSON'),
    area,
    btn(
      'Apply JSON',
      () => {
        try {
          const next = readAsset(area.value);
          if (next.id !== d.id) throw Error('To change the ID choose Save a copy.');
          e.apply(next, root);
        } catch (err) {
          error.textContent = String(err);
        }
      },
      'accent',
    ),
    error,
  );
  const copy = el('details'),
    id = el('input');
  id.type = 'text';
  id.setAttribute('aria-label', 'Copy ID');
  id.id = 'clone-id';
  id.value = nextDraftId('copy');
  const button = btn('Create copy', () => a.copy(id.value), '', 'Clone');
  button.id = 'clone-draft';
  copy.append(el('summary', '', 'Save a copy'), id, button);
  panel.append(copy, raw);
  return panel;
}
function tree(e: Desk, panel: HTMLElement) {
  const list = el('div', 'ad-tree');
  const show = (term: string) => {
    list.replaceChildren(btn(title(e.draft), () => e.select(root), '', 'Prop'));
    const groups = new Map<string, HTMLElement>();
    const ordered = [...e.parts].sort((a, b) => a.p.floor - b.p.floor || a.p.kind.localeCompare(b.p.kind));
    for (const { p, label, room } of ordered) {
      const name =
        label +
        ' · ' +
        (p.x + 1).toFixed(1).replace(/\.0$/, '') +
        ', ' +
        (p.y + 1).toFixed(1).replace(/\.0$/, '');
      const key = 'Floor ' + (p.floor + 1) + ' / ' + (room ?? pretty(p.kind));
      if (![key, p.id, name, p.material, p.kind].join(' ').toLowerCase().includes(term)) continue;
      let section = groups.get(key);
      if (!section) {
        section = el('details');
        (section as HTMLDetailsElement).open =
          !!term || e.parts.length < 65 || (p.floor === e.floor && p.kind !== 'slab');
        section.append(el('summary', '', key));
        groups.set(key, section);
        list.append(section);
      }
      const item = btn(name, () => e.select(p.id, true), e.selected === p.id ? 'on' : '');
      item.title = p.id + ' · ' + p.material;
      section.append(item);
    }
  };
  const search = filter('Search parts, rooms or materials', show);
  panel.append(search, list);
  show('');
}
export function panel(e: Desk, a: Actions) {
  const tab = e.drawer,
    v = e.view.view;
  if (!tab) return e.selected === root ? editRoot(e, a) : e.part ? component(e) : undefined;
  const p = el('aside', 'ad-panel');
  p.append(heading(tab, () => e.toggle(tab)));
  if (tab === 'Components') tree(e, p);
  if (tab === 'Checks') {
    for (const item of e.issues) p.append(btn(item.label, () => e.select(item.id, true), 'ad-warning'));
    if (!e.issues.length) p.append(el('p', '', 'No issues found.'));
  }
  if (tab === 'Layers') {
    const update = () => {
      e.view.render();
      e.refresh();
    };
    p.append(
      toggle('Footprint grid', e.grid, (on) => {
        e.grid = on;
        update();
      }),
    );
    if (e.building) {
      p.append(
        toggle('Roofs & chimneys', v.roofs, (on) => {
          v.roofs = on;
          update();
        }),
      );
      const names = {
        walls: 'Walls & partitions',
        floors: 'Floor slabs',
        contents: 'Interior contents',
        gear: 'Rooftop equipment',
        details: 'Attached details',
        debris: 'Rubble',
        effects: 'Effects',
      };
      for (const key of Object.keys(names) as (keyof typeof names)[])
        p.append(
          toggle(names[key], v.layers[key], (on) => {
            v.layers[key] = on;
            update();
          }),
        );
      p.append(
        toggle('Room boundaries', v.overlays.rooms, (on) => {
          v.overlays.rooms = on;
          update();
        }),
      );
    }
    p.append(
      toggle('Collision outlines', v.overlays.collision, (on) => {
        v.overlays.collision = on;
        update();
      }),
    );
    if (e.draft.kind === 'vehicle')
      p.append(
        toggle('Show part mounts', v.parts, (on) => {
          v.parts = on;
          update();
        }),
      );
  }
  if (tab === 'Preview') {
    const update = (change: Parameters<typeof e.view.update>[0]) => {
      e.view.update(change);
      e.index();
      e.refresh();
    };
    p.append(
      field(
        'Season',
        menu('Season', SEASONS, v.season, (season) =>
          update({ season, climateId: v.climateId || 'temperate' }),
        ),
      ),
      field(
        'Climate',
        menu('Climate', ['', ...CLIMATE_IDS], v.climateId, (climateId) => update({ climateId }), [
          'As designed',
          ...CLIMATE_IDS.map(pretty),
        ]),
      ),
      field(
        'Damage',
        menu(
          'Damage',
          DAMAGE_STAGES,
          v.damage,
          (damage) => update({ damage, extraSteps: 0 }),
          DAMAGE_STAGES.map((k) => DAMAGE_LABELS[k]),
        ),
      ),
      btn('Advance ½ second', () => update({ extraSteps: v.extraSteps + 30 })),
      btn('Restore intact', () => update({ damage: 'intact', extraSteps: 0 })),
    );
    if (e.draft.kind === 'vehicle')
      p.append(
        toggled(
          btn('Alternate paint', () => update({ variant: 1 - v.variant })),
          !!v.variant,
        ),
      );
  }
  if (tab === 'Export') {
    const d = e.draft;
    p.append(
      btn(
        'Download JSON',
        () => {
          readSubject(d);
          download(d.id + '.asset.json', writeAsset(d));
        },
        'accent',
        'Export',
      ),
      btn(
        'Author script',
        () => {
          try {
            readSubject(d);
            download('author-' + d.id + '.mjs', authoringSnippet(d));
          } catch (err) {
            e.toast(String(err));
          }
        },
        '',
        'Export',
      ),
      btn(
        'Thumbnail PNG',
        async () => {
          try {
            download(d.id + '.png', await captureThumbnail(readSubject(d)));
          } catch (err) {
            e.toast(String(err));
          }
        },
        '',
        'Export',
      ),
      el('p', '', 'The JSON contains all package files. Import it to keep editing on another device.'),
    );
  }
  if (tab === 'File') {
    const use = btn(
      'Use in Map',
      async () => {
        if (await e.publish()) a.map();
      },
      'accent',
      'Map',
    );
    use.id = 'save-to-map';
    p.append(
      use,
      btn('Open Map Editor', a.map, '', 'Map'),
      btn('New asset', a.home, '', 'Plus'),
      btn('Clone built-in asset', () => a.browse(false), '', 'Clone'),
      btn('My assets', () => a.browse(true), '', 'Load'),
      btn('Import JSON', a.pick, '', 'Import'),
      btn('Save a copy', () => a.copy(nextDraftId('copy')), '', 'Clone'),
      btn('Export', () => e.toggle('Export'), '', 'Export'),
      btn('Help', () => e.toggle('Help')),
    );
  }
  if (tab === 'Help') {
    for (const [key, label] of [
      [
        'Choose Build',
        'Tap to place. Drag to grow a wall, slab, room or roof. Use Repeat or hold Shift to stamp.',
      ],
      ['Select', 'Tap a part to change it. Drag to move. Tap the asset name for its size and JSON.'],
      ['Floors', 'Step up to build higher. Choose a cutaway or hide the roof to furnish a room.'],
      ['Supports', 'Mint shows bearing parts. Red needs support. Test Smash starts with a fresh copy.'],
      ['Move the camera', 'Pinch or scroll to zoom. Pan with two fingers, middle drag or Space and drag.'],
      ['Keyboard', 'R rotates. G frames. Ctrl+Z undoes, Ctrl+Y redoes. Ctrl+S saves. Escape goes back.'],
    ])
      p.append(group(key, el('p', '', label)));
  }
  return p;
}
