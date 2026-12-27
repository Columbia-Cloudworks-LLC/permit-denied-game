import {
  bearings,
  effects,
  triggers,
  actions,
  seams,
  swatches,
  finishes,
  stays,
  sides,
  speeds,
  warnings,
  type Action,
  type Cue,
  type Preset,
  type Rule,
} from '../wreck/plan';
import { level, whole } from '../wreck/targets';
import { pretty } from './parts';
import { btn, el, field, group, heading, menu, row, toggled } from './ui';
import { crashInspector } from './crashLab';
import { makeCue, presetRules, type WreckDesk } from './wreck';

const names: Record<Action, string> = {
  dust: 'Dust plume',
  sparks: 'Sparks',
  smoke: 'Smoke',
  scorch: 'Scorch mark',
  blast: 'Fuel blast',
  spill: 'Water spill',
  weaken: 'Weaken',
  lean: 'Lean',
  break: 'Break',
  drop: 'Collapse',
};
const when = ['First impact', 'Part hit', 'Part breaks', 'Part falls', 'After cue', 'From start'];
const seamNames = ['Natural', 'Weak seam', 'Hinge', 'Weld'];
const materials = ['Glass shards', 'Brick chunks', 'Splinters', 'Steel scrap', 'Concrete', 'Ash'];
const help = (s: string) => el('small', '', s);
const libraryKey = 'pd-wreck-presets-v1';
const number = (value: number) => Number(value.toFixed(2));
function slider(
  w: WreckDesk,
  name: string,
  value: number,
  min: number,
  max: number,
  step: number,
  save: (n: number) => void,
  unit = '×',
) {
  const n = el('input'),
    read = el('output');
  n.type = 'range';
  n.min = String(min);
  n.max = String(max);
  n.step = String(step);
  n.value = String(value);
  n.setAttribute('aria-label', name);
  const update = () => (read.textContent = number(n.valueAsNumber) + unit);
  let timer = 0;
  n.oninput = () => {
    update();
    clearTimeout(timer);
    if (name !== 'Offset')
      timer = window.setTimeout(() => {
        if (n.isConnected) w.audition(() => save(n.valueAsNumber));
      }, 55);
  };
  n.onchange = () => {
    clearTimeout(timer);
    save(n.valueAsNumber);
  };
  update();
  return row('wr-slider', row('wr-line', el('span', '', name), read), n);
}
function tint(value: string | undefined, save: (v?: string) => void) {
  const c = el('input');
  c.type = 'color';
  c.value = value ?? '#d5bd98';
  c.setAttribute('aria-label', 'Tint');
  c.onchange = () => save(c.value);
  return row(
    'wr-line',
    field('Tint', c),
    btn('Use default', () => save()),
  );
}
function picker(w: WreckDesk, id: string, label: string, set: (id: string) => void) {
  const ids = w.ids;
  if (!ids.includes(id)) ids.unshift(id);
  return field(
    label,
    menu(
      label,
      ids,
      id,
      set,
      ids.map((k) => (!k ? 'Pick a part…' : w.parts.has(k) ? w.name(k) : 'Missing · ' + k)),
    ),
  );
}
function selectTarget(w: WreckDesk) {
  return picker(w, w.selected || (['Sequence', 'Effects', 'Inspect'].includes(w.tool) ? whole : ''), 'Target', (id) => {
    w.selected = id;
    w.cueId = '';
    w.e.refresh();
  });
}
function bearing(value: Rule['direction'], save: (d: NonNullable<Rule['direction']>) => void) {
  return field(
    'Direction',
    menu('Direction', bearings, value ?? 'south', save, ['↙ South', '↖ West', '↗ North', '↘ East']),
  );
}
function savedPresets(w: WreckDesk) {
  let local: Preset[] = [];
  try {
    const list = JSON.parse(localStorage.getItem(libraryKey) ?? '[]');
    if (Array.isArray(list)) local = list.filter((p) => typeof p?.name === 'string' && p.rule);
  } catch {}
  return [...new Map([...local, ...(w.plan.presets ?? [])].map((p) => [p.name, p])).values()].slice(-32);
}
function presets(w: WreckDesk) {
  const target = w.chosen;
  const saved = savedPresets(w);
  const select = menu(
    'Preset',
    ['', ...Object.keys(presetRules), ...saved.map((_, i) => 'custom-' + i)],
    '',
    (key) => {
      if (!key) return;
      const user = key.startsWith('custom-') ? saved[Number(key.slice(7))] : undefined;
      const rule = user?.rule ?? presetRules[key];
      const effect =
        user?.effect ??
        (key === 'Burst' ? 'blast' : key === 'Buckle' ? 'sparks' : key === 'Crumble' ? 'dust' : undefined);
      w.edit((p) => {
        p.rules = p.rules.filter((r) => r.target !== target);
        p.rules.push({ ...rule, target });
        p.cues = p.cues.filter((c) => c.id !== 'preset-' + target);
        if (effect) {
          const c = makeCue(p, target, effect);
          c.id = 'preset-' + target;
          if (user?.stamp) {
            const { delay, direction, scale, linger, tint, punch, offset } = user.stamp;
            Object.assign(c, { delay, direction, scale, linger, tint, punch, offset });
          }
        }
      });
    },
    ['Apply preset…', ...Object.keys(presetRules), ...saved.map((p) => p.name)],
  );
  const box = el('details', 'wr-preset'),
    input = el('input');
  input.placeholder = 'Preset name';
  input.maxLength = 45;
  input.setAttribute('aria-label', 'Preset name');
  box.append(
    el('summary', '', 'Save as reusable preset'),
    input,
    btn(
      'Save preset',
      () => {
        const name = input.value.trim();
        if (!name) {
          input.focus();
          return;
        }
        const effect = w.plan.cues.find(
          (c) => c.target === target && c.when === 'break' && effects.some((a) => a === c.action),
        );
        const preset: Preset = { name, rule: w.rule ?? { target }, effect: effect?.action };
        if (effect) {
          const { delay, direction, scale, linger, tint, punch, offset } = effect;
          preset.stamp = { delay, direction, scale, linger, tint, punch, offset };
        }
        w.edit((p) => {
          p.presets = [...(p.presets ?? []).filter((a) => a.name !== name), preset].slice(-32);
        });
        try {
          localStorage.setItem(
            libraryKey,
            JSON.stringify([...saved.filter((a) => a.name !== name), preset].slice(-32)),
          );
        } catch {
          w.e.toast('Preset saved with this asset only.');
        }
      },
      '',
      'Save',
    ),
  );
  return group('Presets', select, box);
}
function fracture(w: WreckDesk, p: HTMLElement) {
  const r = w.rule;
  p.append(
    help('Paint across parts to apply the selected seam. Each stroke is one undo.'),
    field(
      'Seam',
      menu(
        'Seam',
        seams,
        r?.seam ?? w.seam,
        (s) => {
          w.seam = s;
          if (w.selected) w.patch({ seam: s });
          else w.e.refresh();
        },
        seamNames,
      ),
    ),
  );
  if (w.e.building)
    p.append(
      toggled(
        btn('One wall cell at a time', () => {
          w.perCell = !w.perCell;
          w.e.refresh();
        }),
        w.perCell,
      ),
    );
  if (!w.selected) return;
  if ((r?.seam ?? w.seam) === 'hinge') p.append(bearing(r?.direction, (d) => w.patch({ direction: d })));
  p.append(
    slider(w, 'Break strength', r?.strength ?? 1, 0.2, 3, 0.05, (strength) => w.patch({ strength })),
    help('Weak seams let go earlier. Hinges direct the fall. Welds resist the hit.'),
    btn('Clear fracture', () => w.patch({ seam: undefined, direction: undefined, strength: undefined })),
    presets(w),
  );
}
function debris(w: WreckDesk, p: HTMLElement) {
  const r = w.rule;
  const palette = row('wr-palette');
  swatches.forEach((m, i) => {
    const b = toggled(
      btn(materials[i], () => {
        w.swatch = m;
        if (w.selected) w.patch({ debris: m });
        else w.e.refresh();
      }),
      m === (r?.debris ?? w.swatch),
    );
    b.prepend(el('i', 'wr-chip wr-' + m));
    palette.append(b);
  });
  p.append(help('Paint a part to change the fragments it leaves.'), palette);
  if (!w.selected) return;
  const pick = (v: Partial<Rule>) => w.patch({ debris: r?.debris ?? w.swatch, ...v });
  p.append(
    slider(w, 'Chunk size', r?.size ?? 1, 0.25, 2, 0.05, (size) => pick({ size })),
    slider(w, 'Scatter', r?.scatter ?? 1, 0, 3, 0.1, (scatter) => pick({ scatter })),
    field(
      'Rubble',
      menu('Rubble', stays, r?.stay ?? 'normal', (stay) => pick({ stay }), [
        'Light fragments',
        'Standard pile',
        'Heavy & pushable',
      ]),
    ),
    tint(r?.tint, (tint) => pick({ tint })),
    group(
      'Aftermath',
      menu('Aftermath', finishes, r?.finish ?? 'normal', (finish) => w.patch({ finish }), [
        'Natural',
        'Cracked foundation',
        'Scorch mark',
        'Twisted metal',
        'Wrecked machinery',
        'Material pile',
      ]),
    ),
    help('Rubble and piles change what the dozer can push. Marks only change the surface.'),
    presets(w),
  );
}
function cueEditor(w: WreckDesk, c: Cue) {
  const set = (v: Partial<Cue>) => w.setCue(v);
  const types = actions.filter((k) => k !== 'lean' || w.e.building || k === c.action);
  const controls = group(
    'Edit ' + c.id,
    field(
      'Action',
      menu(
        'Action',
        types,
        c.action,
        (action) => set({ action }),
        types.map((a) => names[a]),
      ),
    ),
    picker(w, c.target, 'Target', (target) => {
      w.selected = target;
      set({ target });
    }),
    field(
      'When',
      menu(
        'When',
        triggers,
        c.when,
        (when) => set({ when, after: when === 'after' ? w.plan.cues.find((a) => a.id !== c.id)?.id : undefined }),
        when,
      ),
    ),
  );
  if (c.when === 'after') {
    const others = w.plan.cues.filter((a) => a.id !== c.id);
    controls.append(
      field(
        'Earlier cue',
        menu(
          'Earlier cue',
          ['', ...others.map((a) => a.id)],
          c.after ?? '',
          (after) => set({ after: after || undefined }),
          ['Pick cue…', ...others.map((a) => a.id + ' · ' + names[a.action])],
        ),
      ),
    );
  } else if (c.when !== 'start' && c.when !== 'impact')
    controls.append(picker(w, c.source, 'Source', (source) => set({ source })));
  const frame = el('input');
  frame.type = 'number';
  frame.min = '0';
  frame.max = '3600';
  frame.step = '1';
  frame.value = String(c.delay);
  frame.setAttribute('aria-label', 'Cue frames');
  frame.onchange = () => set({ delay: Math.max(0, Math.min(3600, Math.round(frame.valueAsNumber || 0))) });
  controls.append(
    field(c.when === 'start' ? 'At frame' : 'Delay in frames', frame),
    row(
      'wr-line',
      help((c.delay / 60).toFixed(2) + ' seconds'),
      btn('Use playhead', () => set({ when: 'start', delay: Math.max(1, w.frame) })),
    ),
  );
  if (['lean', 'drop', 'break', 'spill', 'blast'].includes(c.action))
    controls.append(bearing(c.direction, (direction) => set({ direction })));
  if (c.action === 'lean' || effects.some((k) => k === c.action)) {
    controls.append(
      slider(w, c.action === 'lean' ? 'Lean angle' : 'Scale', c.scale ?? 1, 0.25, 3, 0.05, (scale) => set({ scale })),
    );
    if (c.action === 'lean' || ['dust', 'sparks', 'smoke'].includes(c.action))
      controls.append(
        slider(w, c.action === 'lean' ? 'Lean duration' : 'Linger', c.linger ?? 1, 0.25, 3, 0.05, (linger) =>
          set({ linger }),
        ),
      );
    if (['dust', 'sparks', 'smoke'].includes(c.action)) controls.append(tint(c.tint, (tint) => set({ tint })));
    if (c.action !== 'lean') {
      controls.append(slider(w, 'Impact punch', c.punch ?? 0, 0, 6, 1, (punch) => set({ punch }), ''));
      if (w.replay.lot.bay.asset.vehicle?.garage)
        controls.append(
          slider(w, 'Damage trigger', c.minDamage ?? 0, 0, 1, 0.05, (minDamage) => set({ minDamage }), ''),
          slider(w, 'Camera shake', c.shake ?? 0, 0, 1, 0.05, (shake) => set({ shake }), ''),
        );
      const offsets = el('details', 'wr-preset');
      offsets.append(el('summary', '', 'Position on part'));
      ['Across', 'Depth', 'Height'].forEach((text, i) => {
        const offset: [number, number, number] = [...(c.offset ?? [0, 0, 0])];
        offsets.append(
          slider(
            w,
            text,
            offset[i],
            -6,
            6,
            0.05,
            (n) => {
              offset[i] = n;
              set({ offset });
            },
            ' m',
          ),
        );
      });
      controls.append(offsets);
    }
  }
  if (c.when === 'start')
    controls.append(
      help('Timed from the start of the run, including on playable maps. The first simulation step is frame 1.'),
    );
  if (c.action === 'blast' || c.action === 'spill') controls.append(help('Affects gameplay and nearby objects.'));
  if (c.action === 'lean')
    controls.append(help('Leans the building toward this side. Add a collapse cue to bring it down.'));
  controls.append(
    btn('Done editing cue', () => {
      w.cueId = '';
      w.e.refresh();
    }),
    btn('Add next cue', () => w.addCue('dust', c.id), '', 'Plus'),
    btn(
      'Remove cue',
      () =>
        w.edit((p) => {
          p.cues = p.cues.filter((a) => a.id !== c.id);
          w.cueId = '';
        }),
      'danger',
    ),
  );
  return controls;
}
function sequence(w: WreckDesk, p: HTMLElement) {
  if (w.tool === 'Effects') {
    p.append(
      field(
        'Stamp',
        menu(
          'Stamp',
          effects,
          w.effect,
          (a) => {
            w.effect = a;
            w.cueId = '';
            w.e.refresh();
          },
          effects.map((a) => names[a]),
        ),
      ),
      help('Tap a part to place an effect. Its trigger and timing can be edited below.'),
      btn('Add to target', () => w.addCue(w.effect), '', 'Plus'),
    );
  } else {
    const types = actions.filter((k) => k !== 'lean' || w.e.building);
    const action = menu(
      'New cue',
      types,
      'drop',
      () => {},
      types.map((a) => names[a]),
    );
    if (w.plan.cues.length)
      p.append(help('Drag a diamond to retime a cue. Run once to see cues that depend on a hit.'));
    p.append(
      toggled(
        btn('Park dozer', () => w.park()),
        w.parked,
      ),
    );
    if (w.parked)
      p.append(help('Only timed cues and their consequences will play. The dozer stays parked for this preview.'));
    p.append(
      group(
        'New cue',
        action,
        row(
          'wr-line',
          btn('On impact', () => w.addCue(action.value as Action, undefined, false, undefined, true), '', 'Impact'),
          btn('At frame', () => w.addCue(action.value as Action, undefined, true), '', 'Sequence'),
        ),
      ),
    );
    if (w.e.building)
      p.append(
        btn(
          'Stage a collapse',
          () => {
            w.edit((plan) => {
              const a = makeCue(plan, whole, 'lean');
              a.direction = 'south';
              if (w.parked) {
                a.when = 'start';
                a.delay = Math.max(1, w.frame);
              }
              w.selected = whole;
              const floors = Array.from({ length: w.e.building!.floors }, (_, i) => i).reverse();
              let last = a;
              for (const i of floors) {
                if (!w.parts.has(level(i))) continue;
                last = makeCue(plan, level(i), 'drop', last === a ? 32 : 14, last.id);
              }
              makeCue(plan, whole, 'dust', 4, last.id);
              w.cueId = a.id;
            });
          },
          '',
          'Landmark',
        ),
      );
  }
  if (w.cue) p.append(cueEditor(w, w.cue));
  const list = group('Cues · ' + w.plan.cues.length);
  for (const c of w.plan.cues) {
    const at = w.events.find((m) => m.cue === c.id);
    const label =
      c.when === 'start'
        ? 'Frame ' + c.delay
        : (c.when === 'after' ? (c.after ?? 'Pick cue') : when[triggers.indexOf(c.when)]) +
          (c.delay ? ' +' + c.delay : '');
    const b = toggled(
      btn(c.id + ' · ' + names[c.action], () => w.openCue(c), 'wr-card'),
      c.id === w.cueId,
    );
    b.append(help(w.name(c.target) + ' · ' + label));
    const entry = row('wr-line', b);
    if (at) entry.append(btn('F' + at.frame, () => w.jump(at)));
    list.append(entry);
  }
  if (!w.plan.cues.length)
    list.append(help('Use first impact for a reactive sequence, or place actions on exact frames.'));
  p.append(list);
}
function impact(w: WreckDesk, p: HTMLElement) {
  const a = w.aim;
  p.append(
    help('Drag on the lot to aim the dozer, or choose an approach.'),
    field(
      'Approach',
      menu('Approach', sides, a.side, (side) => w.setAim({ side })),
    ),
    slider(w, 'Offset', a.offset, -1, 1, 0.05, (offset) => w.setAim({ offset }), ''),
    field(
      'Speed',
      menu('Speed', speeds, a.speed, (speed) => w.setAim({ speed }), ['Crawl', 'Cruise', 'Full ram', 'JATO boost']),
    ),
    toggled(
      btn(a.blade ? 'Blade down' : 'Blade up', () => w.setAim({ blade: !a.blade })),
      a.blade,
    ),
    btn(
      'Auto-ram',
      () => {
        w.setAim({});
        w.play();
      },
      'accent',
      'Play',
    ),
    btn(
      'Save default hit',
      () =>
        w.edit((p) => {
          p.preview = { ...a };
        }),
      '',
      'Save',
    ),
    field(
      'Duration',
      menu(
        'Test duration',
        ['300', '600', '1800', '3600'],
        String(w.limit),
        (n) => {
          w.limit = +n;
          w.seek(Math.min(w.frame, w.limit));
          w.e.refresh();
        },
        ['5 sec', '10 sec', '30 sec', '1 min'],
      ),
    ),
    group(
      'Manual drive',
      btn('Record drive', () => w.play(true), '', 'Vehicle'),
      help('Drive with WASD or arrows. Hold Space for the blade. Pause to keep this take.'),
    ),
    help('The approach is saved with this asset for preview only. Recorded inputs last for this session.'),
  );
  if (w.inputs)
    p.append(
      btn('Replay drive · ' + w.inputs.length + ' frames', () => {
        w.parked = false;
        w.seek(0, true);
        w.play();
      }),
    );
}
function review(w: WreckDesk, p: HTMLElement) {
  p.append(
    row(
      'wr-line',
      btn(w.reference ? 'Clear reference' : 'Pin current settings', () => w.toggleReference(), '', 'Preview'),
    ),
    help(
      w.reference
        ? 'Compare replays your pinned settings with the same driving inputs.'
        : 'Pin a version here to compare it with your next edits.',
    ),
  );
  p.append(
    btn(
      w.testing ? 'Cancel tests' : 'Test all 8 directions',
      () => (w.testing ? w.pause() : w.stress()),
      'accent',
      'Impact',
    ),
    help('Each run uses a fresh copy and the same speed, offset and blade. Select a result to load that hit.'),
  );
  const grid = row('wr-gallery');
  for (const photo of w.photos) {
    const img = el('img');
    img.src = photo.url;
    img.alt = pretty(photo.side) + ' after ' + photo.frame + ' frames';
    const b = btn(pretty(photo.side), () => w.restorePhoto(photo), 'wr-card');
    b.prepend(img);
    b.append(help(photo.hit ? photo.broken + ' broken' : 'Missed'));
    grid.append(b);
  }
  const history = el('div', 'wr-history');
  p.append(grid, history);
  w.refreshEvents = () =>
    history.replaceChildren(
      group(
        'Event history',
        ...w.events
          .slice(0, 80)
          .map((m) =>
            btn('F' + m.frame + ' · ' + pretty(m.kind) + ' · ' + w.name(m.target), () => w.jump(m), 'wr-wrap'),
          ),
      ),
    );
  w.refreshEvents();
}
function why(w: WreckDesk, p: HTMLElement) {
  const target = w.chosen;
  const events = w.events.filter(
    (m) => (target === whole || m.target === target || m.part === target) && m.frame <= w.frame,
  );
  const list = group('What happened?');
  for (const m of events.slice(-12)) {
    const cue = w.plan.cues.find((c) => c.id === m.cue);
    const label = cue ? names[cue.action] : pretty(m.kind);
    const b = btn('F' + m.frame + ' · ' + label, () => w.jump(m), 'wr-card');
    if (m.source)
      b.append(
        help((m.cue ? 'From ' : m.source.startsWith('cue-') ? 'Directed by ' : 'Lost support · ') + w.name(m.source)),
      );
    if (!m.source && target === whole) b.append(help(w.name(m.target)));
    list.append(b);
  }
  if (!events.length) list.append(help('No recorded damage here yet. Run a test or select another part.'));
  p.append(list);
}
export function inspector(w: WreckDesk) {
  w.refreshEvents = () => {};
  if (!w.pane) return;
  const p = el('aside', 'wr-inspector');
  const head = w.pane === 'Sequence' ? 'Choreography' : w.pane === 'Review' ? 'Test results' : w.pane;
  p.append(heading(head, () => w.panel(w.pane)));
  crashInspector(w, p);
  if (w.pane === 'Checks') {
    const issues = warnings(w.plan, new Set(w.parts.keys()));
    for (const message of issues) p.append(el('p', '', message));
    if (!issues.length) p.append(help('All destruction targets and cue links are valid.'));
    if (issues.length)
      p.append(
        btn('Remove missing targets', () =>
          w.edit((plan) => {
            plan.rules = plan.rules.filter((r) => w.parts.has(r.target));
            plan.cues = plan.cues.filter((c) => w.parts.has(c.target));
          }),
        ),
      );
  } else if (w.pane === 'Impact') impact(w, p);
  else if (w.pane === 'Review') review(w, p);
  else if (w.pane === 'Erase') {
    p.append(
      help('Erase only destruction layers. Building parts and manually timed collapse cues stay intact.'),
      field(
        'Layer',
        menu(
          'Layer',
          ['all', 'fracture', 'debris', 'effects'] as const,
          w.erase,
          (t) => {
            w.erase = t;
            w.e.refresh();
          },
          ['All paint & FX', 'Fractures', 'Debris & aftermath', 'Effects'],
        ),
      ),
    );
  } else if (w.pane === 'Parts') {
    const filter = el('input');
    filter.placeholder = 'Find a part…';
    filter.setAttribute('aria-label', 'Find a part');
    const list = group('Asset parts');
    const update = () => {
      list.replaceChildren();
      for (const id of w.ids
        .filter((id) => w.name(id).toLowerCase().includes(filter.value.toLowerCase()))
        .slice(0, 150))
        list.append(
          btn(
            w.name(id),
            () => {
              w.tool = 'Inspect';
              w.select(id);
            },
            'wr-wrap',
          ),
        );
    };
    filter.oninput = update;
    update();
    p.append(filter, list);
  } else {
    if (w.parts.size && (!w.cue || !['Sequence', 'Effects'].includes(w.pane))) p.append(selectTarget(w));
    if (w.selected && w.parts.get(w.selected)?.every((n) => n.tile && n.floor === 0))
      p.append(help('The foundation stays on the ground. Use an effect cue to add a scorch mark.'));
    if (w.pane === 'Fracture' && !w.replay.lot.bay.asset.vehicle?.garage) fracture(w, p);
    if (w.pane === 'Debris') debris(w, p);
    if (w.pane === 'Sequence' || w.pane === 'Effects') sequence(w, p);
    if (w.pane === 'Inspect') {
      p.append(row('wr-line', ...(['Fracture', 'Debris', 'Effects'] as const).map((k) => btn(k, () => w.choose(k)))));
      const history = el('div', 'wr-history');
      p.append(history);
      w.refreshEvents = () => {
        history.replaceChildren();
        why(w, history);
      };
      w.refreshEvents();
      p.append(presets(w));
    }
  }
  return p;
}
