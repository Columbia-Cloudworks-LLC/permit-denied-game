import { btn, el, field, group, heading, menu, row, toggled } from './ui';
import { pretty } from './parts';
import { stockCopy, source, readSubject, stock } from './documents';
import { type Desk } from './desk';
import { WreckDesk } from './wreck';
import { registerVehicle } from './smash';
import { addPackage, get, save } from './maps/storage';
import { captureThumbnail } from './thumbnail';
import { garage, design, uid, shapeTools, paintTools, fleetCar, type GarageTools } from './garageTools';
import {
  put,
  mount,
  parts,
  colorHex,
  morphKeys,
  baseMorph,
  edges,
  sockets,
  aligns,
  flashes,
  eras,
  era,
  fleets,
  livery,
  derby,
  roles,
  layer,
  other,
  finishes,
  fonts,
  panels,
  symmetries,
  stamps,
  validateGarage,
  type Garage,
  type Panel,
  type Morph,
  type Socket,
  type Vinyl,
} from '../garage/design';
import { detailColors, hasAxles } from '../garage/specialAssembly';
import { factoryPaint, specialModels } from '../garage/specialModels';
import { panelOf } from '../garage/paint';
import { prepareLogo } from '../garage/livery';

const label = (s: string) => pretty(s.replace(/([a-z])([A-Z])/g, '$1 $2'));
const wrap = (...items: Node[]) => row('vg-wrap', ...items);
export function slider(
  name: string,
  v: number,
  low: number,
  high: number,
  change: (n: number, live: boolean) => void,
  step = 0.01,
) {
  const n = el('input');
  n.type = 'range';
  n.min = String(low);
  n.max = String(high);
  n.step = String(step);
  n.value = String(v);
  const out = el('output', '', String(+v.toFixed(2)));
  n.setAttribute('aria-label', name);
  n.oninput = () => {
    out.textContent = n.value;
    change(+n.value, true);
  };
  n.onchange = () => change(+n.value, false);
  return field(name, row('vg-slide', n, out));
}
function input(name: string, value: string, change: (s: string) => void, length = 64) {
  const n = el('input');
  n.maxLength = length;
  n.value = value;
  n.onchange = () => change(n.value);
  n.setAttribute('aria-label', name);
  n.onkeydown = (e) => {
    if (e.key === 'Enter') n.blur();
  };
  return field(name, n);
}
const palette = ['#182633', '#f2edda', '#efb847', '#c73328', '#244969', '#387265', '#9ca99a', '#69294f'];
function swatches(color: string, change: (s: string) => void) {
  const c = el('input');
  c.type = 'color';
  c.value = color;
  c.onchange = () => change(c.value);
  c.setAttribute('aria-label', 'Custom color');
  return row(
    'vg-colors',
    ...palette.map((x) => {
      const b = toggled(
        btn('', () => change(x), '', '', x),
        x === color,
      );
      b.style.background = x;
      return b;
    }),
    c,
  );
}
function clearDetails(g: Garage) {
  for (const key of Object.keys(g.panels)) if (key.startsWith('ink-')) delete g.panels[key];
}

function details(t: GarageTools, p: HTMLElement) {
  const { g } = t;
  const spec = specialModels.get(t.d.modelId ?? '');
  if (!spec) return;
  const version = g.style ?? 0;
  const original = colorHex(factoryPaint(spec, version));
  if (spec.styles) {
    const versions = spec.styles.map((_, i) => String(i));
    const choose = (v: string) =>
      t.edit((next) => {
        if (next.panels.body.color === original) next.panels.body.color = colorHex(factoryPaint(spec, +v));
        next.style = +v;
      });
    p.append(
      group(
        'Configuration',
        field('Version', menu('Version', versions, String(version), choose, spec.styles)),
      ),
    );
  }
  const colors = detailColors(spec, version);
  const materials = colors.map((hex, i) => {
    const key = 'ink-' + hex.slice(1);
    const input = el('input');
    input.type = 'color';
    input.value = g.panels[key]?.color ?? hex;
    input.setAttribute('aria-label', 'Detail color ' + (i + 1));
    input.title = hex + ' → ' + input.value;
    input.onchange = () =>
      t.edit((d) => {
        if (input.value === hex) delete d.panels[key];
        else d.panels[key] = { color: input.value, finish: 'gloss' };
      });
    const chip = el('label', 'vg-chip');
    chip.style.backgroundColor = hex;
    chip.append(input);
    return chip;
  });
  p.append(
    group(
      'Body paint',
      swatches(g.panels.body.color, (x) => t.edit((d) => (d.panels.body.color = x))),
    ),
    group(
      'Detail colors',
      el('small', '', 'Pick a color to repaint matching parts. The left edge shows the original.'),
      row('vg-details', ...materials),
      btn('Reset body and details', () =>
        t.edit((d) => {
          d.panels.body.color = original;
          clearDetails(d);
        }),
      ),
    ),
  );
}

function fleet(t: GarageTools, p: HTMLElement) {
  const { g, e } = t;
  const set = (s: string) => t.edit((d) => (d.unit = s));
  p.append(
    group(
      'Fleet designer',
      input('Fleet', g.fleet, (x) => t.edit((d) => (d.fleet = x))),
      input('Unit', g.unit, set, 8),
      field(
        'Map role',
        menu('Map role', roles, g.role, (r) => t.edit((d) => (d.role = r))),
      ),
      wrap(
        ...Object.keys(fleets).map((n) => btn(n, () => t.edit((d) => livery(d, n as keyof typeof fleets)))),
      ),
      btn('Convert to derby', () => t.edit(derby), 'accent', 'Impact'),
      el('small', '', 'Derby adds armor, a plow, a cage, stripped windows, welded doors and race paint.'),
    ),
    group(
      'Shared paint kit',
      el(
        'small',
        '',
        'Units use {unit} in text. Apply this paint, lettering and vinyl to any other vehicle.',
      ),
      wrap(
        btn('Save kit', async () => {
          try {
            await save('fleet-paint', g);
            e.toast('Paint kit saved in this browser');
          } catch {
            e.toast('Could not save kit');
          }
        }),
        btn('Apply kit', async () => {
          try {
            const k = validateGarage(await get('fleet-paint'));
            t.edit((d) =>
              Object.assign(d, { panels: k.panels, layers: k.layers, fleet: k.fleet, groups: k.groups }),
            );
          } catch {
            e.toast('Save a paint kit first');
          }
        }),
      ),
    ),
  );
  const ids = stock.filter((s) => s.group === 'vehicles');
  const pick = menu(
    'Fleet model',
    ids.map((a) => a.id),
    t.d.modelId ?? 'pickup',
    () => {},
    ids.map((a) => a.label),
  );
  const count = menu('Copies', ['1', '2', '3', '4', '5', '6'], '1', () => {});
  const add = btn(
    'Add numbered copies',
    async () => {
      const start = Number.parseInt(g.unit, 10) || 0,
        n = +count.value;
      add.disabled = true;
      let done = 0;
      try {
        for (let k = 1; k <= n; k++) {
          const next = String(start + k).padStart(g.unit.length, '0');
          const draft = fleetCar(pick.value, g, next, t.d.modelId),
            s = readSubject(draft);
          await addPackage(draft, await captureThumbnail(s));
          done++;
        }
        e.toast('Saved ' + done + ' numbered vehicles to the map catalog');
      } catch (err) {
        e.toast('Saved ' + done + ' copies. ' + String(err));
      } finally {
        add.disabled = false;
      }
    },
    'accent',
    'Clone',
  );
  p.append(group('Build a fleet', field('Model', pick), field('Copies', count), add));
}
function contour(t: GarageTools, p: HTMLElement) {
  const { g, e } = t;
  const models = stock.filter((item) => item.group === 'vehicles');
  const keys = morphKeys.filter((k) => k !== 'wheelbaseScale' || hasAxles(t.d.modelId)),
    key = t.selected as Morph;
  if (keys.includes(key)) keys.unshift(...keys.splice(keys.indexOf(key), 1));
  p.append(
    group(
      'Era',
      wrap(...Object.keys(eras).map((n) => btn(n, () => t.edit((d) => era(d, n as keyof typeof eras))))),
    ),
    group(
      'Proportions',
      ...keys.map((k) =>
        slider(label(k), g.morphs[k], 0.7, 1.35, (v, live) => t.edit((d) => (d.morphs[k] = v), live)),
      ),
      btn('Reset proportions', () => t.edit((d) => Object.assign(d.morphs, baseMorph))),
    ),
    group(
      'Change body',
      menu(
        'Change body',
        models.map((v) => v.id),
        t.d.modelId ?? '',
        (id) => {
          if (id === t.d.modelId) return;
          const base = source(stockCopy(id, e.draft.id));
          e.edit((s) => {
            const name = s.name;
            delete s.lightbar;
            delete s.crushable;
            Object.assign(s, base, { name });
            const next = design(s);
            delete next.style;
            clearDetails(next);
            // Preserve the user's kit. Only the stock fittings follow a change of chassis.
            if (!base.lightbar)
              next.hardpoints = next.hardpoints.filter((a) => a.socket !== 'roof' || a.part !== 'led-bar');
            if (base.lightbar && !next.hardpoints.some((a) => a.socket === 'roof')) put(next, mount('roof'));
            if (base.steering === 'tracks' || base.family === 'boat' || !hasAxles(id))
              next.hardpoints = next.hardpoints.filter((a) => a.socket !== 'axles');
            else if (!next.hardpoints.some((a) => a.socket === 'axles')) put(next, mount('axles'));
          });
          e.view.fit();
        },
        models.map((v) => v.label),
      ),
    ),
  );
}
function mounts(t: GarageTools, p: HTMLElement) {
  const g = t.g,
    slot = t.selected as Socket,
    m = g.hardpoints.find((a) => a.socket === slot);
  if (t.inspector === 'Mount' && m) {
    const set = (patch: Partial<typeof m>, live = false) => t.bolt({ ...m, ...patch }, live);
    p.append(
      group(
        label(slot),
        field(
          'Part',
          menu('Part', parts[slot], m.part, (part) => set({ part })),
        ),
        field(
          'Align',
          menu('Align', aligns, m.align, (align) => set({ align })),
        ),
        slider('Size', m.scale, 0.8, 1.25, (scale, b) => set({ scale }, b)),
        slider('Across', m.u, 0, 1, (u, b) => set({ u }, b)),
        slider('Along', m.v, 0, 1, (v, b) => set({ v }, b)),
        slider('Lift', m.offset, -0.15, 0.15, (offset, b) => set({ offset }, b)),
        swatches(m.color, (color) => set({ color })),
      ),
    );
    if (/led|beacon|rotators|lights/.test(m.part))
      p.append(
        field(
          'Flash',
          menu('Flash', flashes, m.flash, (flash) => set({ flash })),
        ),
      );
    if (other(slot))
      p.append(
        toggled(
          btn('Pair opposite side', () => set({ pair: !m.pair })),
          m.pair,
        ),
      );
    p.append(
      btn('Remove part', () => t.remove(), 'danger', 'Erase'),
      btn('All parts', () => t.open('Parts')),
    );
    return;
  }
  p.append(
    el('small', '', 'Select a part and tap a green socket, or tap any amber socket to fit its first option.'),
  );
  for (const s of sockets) {
    if (s === 'axles' && !hasAxles(t.d.modelId)) continue;
    if (s === 'right' || s === 'bed-right' || s === 'skirt-right') continue;
    p.append(
      group(
        label(s),
        wrap(
          ...parts[s].map((x) =>
            toggled(
              btn(label(x), () => {
                t.accessory = t.accessory === x ? '' : x;
                t.e.refresh();
              }),
              t.accessory === x,
            ),
          ),
        ),
      ),
    );
  }
}
async function upload(t: GarageTools, file: File) {
  try {
    const { logo } = await import('./logo');
    const image = await logo(file);
    await prepareLogo(image);
    t.add(layer('logo', t.flat ?? 'left', uid(), { image, symmetry: t.symmetry }));
  } catch (err) {
    t.e.toast(String(err));
  }
}
function vinyl(t: GarageTools, p: HTMLElement, l: Vinyl) {
  const { g } = t;
  const patch = (k: keyof Vinyl) => (v: number, live: boolean) => t.patch({ [k]: v }, live);
  if (l.kind === 'text')
    p.append(
      group(
        'Lettering',
        input('Text', l.text, (text) => t.patch({ text })),
        field(
          'Style',
          menu('Style', fonts, l.font, (font) => t.patch({ font })),
        ),
        slider('Arc', l.arc, -1, 1, patch('arc')),
        toggled(
          btn('Outline', () => t.patch({ outline: l.outline ? '' : '#14242c' })),
          !!l.outline,
        ),
      ),
    );
  if (l.kind === 'decal' || l.kind === 'wear')
    p.append(
      field(
        'Stamp',
        menu('Stamp', l.kind === 'decal' ? stamps.slice(0, -4) : stamps.slice(-4), l.stamp, (stamp) =>
          t.patch({ stamp }),
        ),
      ),
    );
  p.append(
    group(
      label(l.kind),
      field(
        'Panel',
        menu('Panel', panels, l.panel, (panel) => t.patch({ panel })),
      ),
      swatches(l.color, (color) => t.patch({ color })),
      field(
        'Finish',
        menu('Layer finish', finishes.slice(0, 6), l.finish, (finish) => t.patch({ finish })),
      ),
      field(
        'Symmetry',
        menu('Symmetry', symmetries, l.symmetry, (symmetry) => t.patch({ symmetry })),
      ),
      slider('Size', l.scale, 0.005, 2, patch('scale'), 0.005),
      slider('Rotation', l.angle, -180, 180, patch('angle'), 1),
      slider(l.kind === 'wear' ? 'Wear intensity' : 'Opacity', l.opacity, 0, 1, patch('opacity')),
      slider('Across', l.u, 0, 1, patch('u')),
      slider('Down', l.v, 0, 1, patch('v')),
      wrap(
        toggled(
          btn(l.kind === 'text' ? 'Mirror-read banner' : 'Flip', () => t.patch({ reverse: !l.reverse })),
          l.reverse,
        ),
        btn('Copy', () => t.add({ ...l, id: uid() })),
        btn('Remove', () => t.remove(), 'danger'),
        ...(l.kind === 'wear'
          ? [
              btn(
                'Clear all wear',
                () => {
                  t.selected = t.inspector = '';
                  t.edit((d) => {
                    d.layers = d.layers.filter((x) => x.kind !== 'wear');
                  });
                },
                'danger',
              ),
            ]
          : []),
      ),
    ),
  );
  const reorder = (n: number) =>
    t.edit((d) => {
      const i = d.layers.findIndex((x) => x.id === l.id),
        j = i + n;
      if (j >= 0 && j < d.layers.length) [d.layers[i], d.layers[j]] = [d.layers[j], d.layers[i]];
    });
  p.append(
    group(
      'Vinyl group',
      wrap(
        btn('Raise', () => reorder(1)),
        btn('Lower', () => reorder(-1)),
      ),
      input('Group', l.group, (group) => t.patch({ group, cutout: !!group && l.cutout })),
      toggled(
        btn('Cut out group', () =>
          l.group ? t.patch({ cutout: !l.cutout }) : t.e.toast('Name a group first'),
        ),
        l.cutout,
      ),
      btn('Save group', () => {
        if (!l.group) return t.e.toast('Enter a group name first');
        t.edit((d) => {
          d.groups = g.groups.filter((x) => x.name !== l.group);
          d.groups.push({ name: l.group, layers: d.layers.filter((x) => x.group === l.group) });
        });
      }),
      btn('All layers', () => t.open('Layers')),
    ),
  );
}
function layers(t: GarageTools, p: HTMLElement) {
  const g = t.g;
  const file = el('input');
  file.type = 'file';
  file.accept = 'image/png,image/svg+xml';
  file.hidden = true;
  file.onchange = () => {
    if (file.files?.[0]) void upload(t, file.files[0]);
  };
  p.append(
    file,
    btn('Import logo · PNG / SVG', () => file.click(), '', 'Import'),
    group(
      'Panels',
      wrap(
        ...[
          'body',
          ...panels,
          'glass',
          ...(hasAxles(t.d.modelId) ? ['rims'] : []),
          'trim',
          ...(t.d.garage?.special ? [] : ['bumper-front', 'bumper-rear']),
        ].map((s) => btn(label(s), () => t.open('Panel', s))),
      ),
    ),
    group(
      'Vinyl · front to back',
      ...g.layers
        .slice()
        .reverse()
        .map((l) =>
          btn((l.kind === 'text' ? l.text : label(l.kind)) + ' · ' + label(l.panel), () =>
            t.open('Layer', l.id),
          ),
        ),
    ),
  );
  if (g.groups.length)
    p.append(
      group(
        'Saved groups',
        ...g.groups.map((h) =>
          btn('Place ' + h.name, () =>
            t.edit((d) => {
              const group = h.name.slice(0, 45) + '-' + uid();
              for (const l of h.layers) d.layers.push({ ...l, id: uid(), group });
            }),
          ),
        ),
      ),
    );
}
function inspector(t: GarageTools) {
  if (!t.inspector) return;
  const p = el('aside', 'ad-panel ad-inspector vg-panel'),
    { g, selected: k } = t;
  p.append(heading(t.inspector, () => t.open()));
  if (t.inspector === 'Fleet') fleet(t, p);
  else if (t.inspector === 'Details') details(t, p);
  else if (t.inspector === 'Contour') contour(t, p);
  else if (t.inspector === 'Profile') {
    const key = k as keyof Garage['edges'];
    p.append(
      group(
        label(k),
        ...edges.map((x) =>
          toggled(
            btn(label(x), () => t.edit((d) => (d.edges[key] = x))),
            g.edges[key] === x,
          ),
        ),
      ),
    );
  } else if (t.inspector === 'Components' || t.inspector === 'Part') {
    const list = t.d.parts.map((part, i) =>
      btn(label(part.id), () => {
        const m = t.d.garage?.mounts[i];
        if (m) t.open('Mount', m.socket);
        else t.open('Part', part.id);
      }),
    );
    if (k) {
      const part = t.d.parts.find((x) => x.id === k);
      if (part)
        p.append(
          group(
            label(k),
            el('small', '', part.role + ' · mounted on ' + (part.parent ?? 'chassis')),
            btn('Edit paint', () => {
              t.mode = 'Paint';
              t.tool = 'Select';
              t.open('Panel', panelOf(k) ?? k);
            }),
          ),
        );
    }
    p.append(group('Assembly', ...list));
  } else if (t.inspector === 'Layer' && t.vinyl) vinyl(t, p, t.vinyl);
  else if (t.inspector === 'Layers' || t.inspector === 'Layer') layers(t, p);
  else if (t.inspector === 'Panel') {
    const paint = g.panels[k] ?? g.panels.body;
    p.append(
      group(
        label(k),
        swatches(paint.color, (x) => {
          t.ink = x;
          t.fill(k);
        }),
        field(
          'Finish',
          menu('Finish', finishes, paint.finish, (finish) =>
            t.edit((d) => (d.panels[k] = { ...paint, finish })),
          ),
        ),
        btn('Reset paint', () =>
          t.edit((d) => {
            if (k === 'body') {
              const spec = specialModels.get(t.d.modelId ?? '');
              const original = spec
                ? factoryPaint(spec, d.style ?? 0)
                : (source(t.e.draft).paints as number[])[0];
              d.panels.body = { color: colorHex(original), finish: 'gloss' };
            } else if (k === 'glass') d.panels.glass = { color: '#34586b', finish: 'smoked' };
            else delete d.panels[k];
          }),
        ),
        btn('All panels', () => t.open('Layers')),
      ),
    );
  } else mounts(t, p);
  return p;
}
export function modes(e: Desk) {
  const t = garage(e);
  return row(
    'wr-switch vg-switch',
    ...(['Shape', 'Paint', 'Wreck'] as const).map((mode) => {
      const b = toggled(
        btn(mode, () => {
          if (mode === 'Wreck') {
            if (!e.wreck) {
              t.cancel();
              new WreckDesk(e);
            }
            return;
          }
          if (t.mode !== mode) {
            t.mode = mode;
            t.tool = mode === 'Shape' ? 'Sculpt' : 'Select';
            t.inspector = '';
            t.accessory = '';
            t.selected = '';
            t.flat = undefined;
          }
          if (e.wreck) {
            e.wreck.exit();
            registerVehicle(t.d);
          }
          e.view.render();
          t.explode();
          e.refresh();
        }),
        (e.wreck ? 'Wreck' : t.mode) === mode,
      );
      b.id = 'mode-' + mode.toLowerCase();
      return b;
    }),
  );
}
function complexity(t: GarageTools) {
  const g = t.g,
    fx = (source(t.e.draft).destruction as { cues?: unknown[] })?.cues?.length ?? 0;
  const ratio = Math.max(g.hardpoints.length / 16, g.layers.length / 64, fx / 8);
  const meter = el(
    'span',
    'vg-meter',
    g.hardpoints.length + '/16 parts · ' + g.layers.length + '/64 layers · ' + fx + '/8 FX',
  );
  meter.style.color = ratio >= 1 ? '#ff8274' : ratio >= 0.75 ? '#ffd279' : '#96e9c0';
  return meter;
}
function paintToolsBar(t: GarageTools) {
  const { e } = t;
  const flat = menu(
    'Paint view',
    ['iso', ...panels],
    t.flat ?? 'iso',
    (s) => {
      t.flat = s === 'iso' ? undefined : (s as Panel);
      e.refresh();
    },
    ['Isometric', 'Top', 'Left', 'Right', 'Front', 'Rear'],
  );
  const side = btn(
    label(t.symmetry),
    () => {
      t.symmetry = symmetries[(symmetries.indexOf(t.symmetry) + 1) % 3];
      e.refresh();
    },
    '',
    '',
    'Mirror mode',
  );
  const r = row('ad-context vg-context', flat, side);
  if (t.tool === 'Erase')
    r.append(
      menu('Erase filter', ['all', 'strokes', 'decal', 'text', 'wear'], t.filter, (v) => (t.filter = v), [
        'All paint',
        'Strokes',
        'Decals and logos',
        'Text',
        'Wear',
      ]),
    );
  if (t.tool === 'Brush' || t.tool === 'Stripe')
    r.append(
      menu(
        'Stroke width',
        ['.03', '.085', '.18', '.35'],
        String(t.width).replace(/^0/, ''),
        (v) => (t.width = +v),
        ['Fine', 'Medium', 'Bold', 'Wide'],
      ),
    );
  if (t.tool === 'Decal' || t.tool === 'Wear') {
    const wear = t.tool === 'Wear';
    r.append(
      menu('Stamp', wear ? stamps.slice(-4) : stamps.slice(0, -4), wear ? t.wear : t.stamp, (v) => {
        if (wear) t.wear = v;
        else t.stamp = v;
      }),
    );
  }
  if (t.tool !== 'Select' && t.tool !== 'Erase')
    r.append(
      swatches(t.ink, (x) => {
        t.ink = x;
        e.refresh();
      }),
    );
  return r;
}
export function renderGarage(
  e: Desk,
  tools: HTMLElement,
  footer: HTMLElement,
  status: HTMLElement,
  drawer: HTMLElement | undefined,
  scroll: number,
) {
  const t = garage(e),
    shape = t.mode === 'Shape',
    p = drawer ?? inspector(t);
  t.startLights(tools);
  tools.parentElement!.classList.toggle('ad-open', !!p);
  const nav = row(
    'ad-nav',
    btn(shape ? 'Parts' : 'Layers', () => t.open(shape ? 'Components' : 'Layers'), '', 'Layers'),
    btn('Fleet', () => t.open('Fleet'), '', 'Clone'),
  );
  if (e.view.lot?.bay.asset.vehicle?.garage?.special) nav.append(btn('Details', () => t.open('Details')));
  const dock = row(
    'ad-dock',
    ...(shape ? shapeTools : paintTools).map((tool) =>
      toggled(
        btn(tool, () => t.choose(tool)),
        t.tool === tool,
      ),
    ),
  );
  if (shape)
    dock.append(
      btn('Era', () => t.open('Contour')),
      btn('Derby', () => t.edit(derby)),
    );
  const bottom = row('ad-bottom vg-bottom');
  if (!shape) bottom.append(paintToolsBar(t));
  bottom.append(dock);
  const left = row(
    'vg-turn',
    btn('‹', () => t.turn(-1), '', '', 'Rotate left (Q)'),
    el('span', '', String(e.view.view.facing * 4 + 1) + ' / 16'),
    btn('›', () => t.turn(1), '', '', 'Rotate right (E)'),
  );
  const cam = row(
    'ad-camera',
    btn('', () => e.view.zoomBy(1.25), 'ad-square', 'Plus', 'Zoom in'),
    btn('', () => e.view.zoomBy(0.8), 'ad-square', 'Minus', 'Zoom out'),
    btn('', () => e.view.fit(), 'ad-square', 'Frame', 'Frame asset (G)'),
  );
  const mini = row('vg-mini');
  if (t.pip) {
    const c = el('canvas');
    c.width = c.height = 128;
    c.style.filter = t.gray ? 'grayscale(1)' : '';
    mini.append(
      c,
      toggled(
        btn('Grayscale', () => {
          t.gray = !t.gray;
          e.refresh();
        }),
        t.gray,
      ),
    );
  }
  mini.append(
    btn(t.pip ? 'Hide' : 'Town scale', () => {
      t.pip = !t.pip;
      e.refresh();
    }),
  );
  tools.append(nav, modes(e), bottom, left, cam, mini);
  if (p) {
    tools.append(p);
    p.scrollTop = scroll;
  }
  const hint = shape
    ? (
        {
          Sculpt: 'Drag a cyan handle to reshape both sides',
          Mounts: 'Tap an amber socket to fit equipment',
          Edges: 'Tap a corner to cycle profiles',
          Explode: 'Select a separated part to inspect it',
          Erase: 'Sweep fitted sockets to remove equipment',
        } as Record<string, string>
      )[t.tool]
    : 'Paint directly or choose a flat view · Shift locks a straight stroke';
  footer.replaceChildren(complexity(t), el('span', 'ad-hint', hint), el('span', 'ad-flex'), status);
  e.status();
  e.redraw();
}
