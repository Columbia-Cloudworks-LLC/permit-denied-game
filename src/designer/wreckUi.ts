import { warnings } from '../wreck/plan';
import { pretty } from './parts';
import { title } from './documents';
import { panel, type Actions } from './panels';
import { brand, btn, el, icon, menu, row, toggled } from './ui';
import { inspector } from './wreckInspector';
import { tools, type WreckDesk } from './wreck';

export function modeSwitch(wreck: boolean, change: () => void) {
  const build = toggled(
    btn('Build', () => {
      if (wreck) change();
    }),
    !wreck,
  );
  build.setAttribute('aria-label', 'Build mode');
  const wrench = toggled(
    btn('Wreck', () => {
      if (!wreck) change();
    }),
    wreck,
  );
  wrench.id = 'mode-wreck';
  return row('wr-switch', build, wrench);
}
// Place authored cues above the observed damage. Dragging an event-relative cue
// changes its delay, preserving both the trigger and its links to other cues.
function cueLane(w: WreckDesk) {
  const lane = row('wr-lane');
  const rows: number[] = [];
  const observed = new Map(w.events.filter((m) => m.cue).map((m) => [m.cue, m.frame]));
  const scheduled = new Map<string, number>();
  for (const c of w.plan.cues) {
    const frame = observed.get(c.id) ?? (c.when === 'start' ? Math.max(1, c.delay) : undefined);
    if (frame !== undefined) scheduled.set(c.id, frame);
  }
  for (let n = 0; n < w.plan.cues.length; n++) {
    let changed = false;
    for (const c of w.plan.cues) {
      if (c.when !== 'after' || scheduled.has(c.id)) continue;
      const from = scheduled.get(c.after ?? '');
      if (from === undefined) continue;
      scheduled.set(c.id, from + c.delay);
      changed = true;
    }
    if (!changed) break;
  }
  const ordered = w.plan.cues
    .filter((c) => (scheduled.get(c.id) ?? Infinity) <= w.limit)
    .sort((a, b) => scheduled.get(a.id)! - scheduled.get(b.id)!);
  for (const c of ordered) {
    const frame = scheduled.get(c.id)!;
    const base = c.when === 'start' ? 0 : Math.max(0, frame - c.delay);
    const action = pretty(c.action);
    const label = c.id + ' · ' + action + ' · F' + frame;
    let moved = false,
      x = 0,
      destination = frame;
    const b = toggled(
      btn(
        '',
        () => {
          if (moved) {
            moved = false;
            return;
          }
          w.openCue(c);
          w.seek(frame);
        },
        'wr-key',
        '',
        label,
      ),
      w.cueId === c.id,
    );
    b.dataset.cue = c.id;
    const position = (n: number) => {
      b.style.left = (n / w.limit) * 100 + '%';
      b.dataset.frame = 'F' + n + ' · ' + action;
    };
    position(frame);
    let level = rows.findIndex((v) => ((frame - v) / w.limit) * window.innerWidth >= 23);
    if (level === -1) level = Math.min(2, rows.length);
    rows[level] = frame;
    b.style.top = level * 20 + 'px';
    b.onpointerdown = (e) => {
      if (e.button !== 0) return;
      moved = false;
      x = e.clientX;
      b.setPointerCapture(e.pointerId);
    };
    b.onpointermove = (e) => {
      if (!b.hasPointerCapture(e.pointerId)) return;
      if (!moved && Math.abs(e.clientX - x) < 3) return;
      moved = true;
      const delta = Math.round(((e.clientX - x) * w.limit) / lane.getBoundingClientRect().width);
      destination = Math.max(1, base, Math.min(w.limit, frame + delta));
      position(destination);
    };
    b.onpointercancel = () => {
      moved = false;
      position(frame);
    };
    b.onpointerup = () => {
      if (!moved || destination === frame) return;
      w.cueId = c.id;
      w.selected = c.target;
      w.setCue({ delay: destination - base });
    };
    lane.append(b);
  }
  lane.style.height = rows.length * 20 + 'px';
  return lane;
}
function transport(w: WreckDesk, footer: HTMLElement) {
  const scrub = el('input');
  scrub.type = 'range';
  scrub.min = '0';
  scrub.max = String(w.limit);
  scrub.step = '1';
  scrub.setAttribute('aria-label', 'Replay frame');
  const play = btn('', () => w.play(), 'accent ad-square', 'Play', 'Play');
  const back = btn('', () => w.seek(w.frame - 1), 'ad-square', 'BackFrame', 'Previous frame');
  const forward = btn('', () => w.seek(w.frame + 1), 'ad-square', 'NextFrame', 'Next frame');
  const reset = btn('', () => w.seek(0, true), 'ad-square', 'Repeat', 'Reset take');
  const count = el('output', 'wr-count'),
    message = el('span', 'wr-note');
  const marks = row('wr-marks');
  const track = row('wr-track', marks, scrub);
  const speed = menu('Playback speed', ['0.25', '0.5', '1'], String(w.rate), (n) => (w.rate = +n), ['¼×', '½×', '1×']);
  const length = menu(
    'Replay length',
    ['300', '600', '1800', '3600'],
    String(w.limit),
    (n) => {
      w.limit = +n;
      w.seek(Math.min(w.frame, w.limit));
      w.e.refresh();
    },
    ['5 sec', '10 sec', '30 sec', '1 min'],
  );
  const jump = menu('Jump to event', [''], '', () => {}, ['Events']);
  jump.onchange = () => {
    if (jump.value) w.jump(w.events[+jump.value]);
  };
  const onFrame = toggled(
    btn('Stay on frame', () => w.lock(false)),
    !w.follow,
  );
  const follow = toggled(
    btn('Follow break', () => w.lock(true)),
    w.follow,
  );
  const line = row(
    'wr-line wr-play',
    reset,
    back,
    play,
    forward,
    count,
    speed,
    length,
    message,
    row('wr-lock', onFrame, follow),
    jump,
  );
  footer.replaceChildren(line, track);
  let lane: HTMLElement | undefined;
  let last = '',
    stamp = '';
  let debounce = 0;
  scrub.oninput = () => {
    clearTimeout(debounce);
    if (w.e.draft.kind === 'vehicle' && scrub.valueAsNumber > 300) {
      if (w.playing) w.pause(false);
      debounce = window.setTimeout(() => {
        if (scrub.isConnected) w.seek(scrub.valueAsNumber);
      }, 60);
      return;
    }
    if (w.playing) w.pause(false);
    w.seek(scrub.valueAsNumber);
  };
  scrub.onchange = () => {
    if (debounce) {
      clearTimeout(debounce);
      debounce = 0;
      w.seek(scrub.valueAsNumber);
    }
    if (!w.busy) w.e.refresh();
  };
  w.update = () => {
    const label = w.recording ? 'Stop recording' : w.playing ? 'Pause' : 'Play';
    if (last !== label) {
      play.replaceChildren(icon(w.playing ? 'Pause' : 'Play'));
      play.title = label;
      play.setAttribute('aria-label', label);
      last = label;
    }
    scrub.disabled = w.recording || w.testing;
    back.disabled = w.frame === 0 || w.recording || w.testing;
    forward.disabled = w.frame === w.limit || w.recording || w.testing;
    if (!w.busy) scrub.value = String(w.frame);
    count.textContent = 'F ' + String(w.frame).padStart(3, '0') + ' / ' + w.limit;
    message.textContent = w.testing
      ? 'Testing ' + (w.photos.length + 1) + ' of 8'
      : w.busy
        ? 'Replaying…'
        : w.recording
          ? '● Recording · P pauses'
          : w.baseline
            ? w.reference
              ? 'Pinned settings'
              : 'Original destruction'
            : w.playing
              ? 'Playing'
              : w.parked
                ? 'Dozer parked'
                : w.inputs
                  ? 'Recorded drive'
                  : w.frame
                    ? 'Paused'
                    : 'Auto-ram · ' + pretty(w.aim.side);
    const key = w.events.length + '-' + w.limit + '-' + w.events.at(-1)?.frame + '-' + w.busy;
    if (stamp === key) return;
    stamp = key;
    if (!w.busy && w.pane === 'Sequence' && !w.playing && !w.baseline && !w.testing) {
      lane?.remove();
      lane = cueLane(w);
      if (lane.childElementCount) footer.insertBefore(lane, track);
    }
    jump.options.length = 1;
    marks.replaceChildren();
    const slots = new Set<number>();
    for (let i = 0; i < w.events.length; i++) {
      const m = w.events[i];
      if (m.frame > w.limit || (i >= 300 && !m.cue && m.target !== w.selected)) continue;
      const label =
        'F' +
        m.frame +
        ' · ' +
        (m.kind === 'cue' ? pretty(w.plan.cues.find((c) => c.id === m.cue)?.action ?? 'cue') : pretty(m.kind)) +
        ' · ' +
        w.name(m.target);
      jump.add(new Option(label, String(i)));
      const slot = Math.round((m.frame / w.limit) * 84);
      if (slots.has(slot)) continue;
      slots.add(slot);
      const b = btn('', () => w.jump(m), 'wr-mark wr-' + m.kind, '', label);
      if (w.e.draft.kind === 'vehicle')
        b.style.background = m.cue
          ? '#ff6359'
          : m.kind === 'hit'
            ? '#ffffff'
            : m.target.includes('wheel')
              ? '#61e6ef'
              : '#ffbc51';
      b.style.left = (m.frame / w.limit) * 100 + '%';
      marks.append(b);
    }
  };
  w.update();
}
function drive(w: WreckDesk) {
  const pad = row('wr-drive');
  for (const [key, name] of [
    ['a', '◀'],
    ['w', '▲'],
    ['s', '▼'],
    ['d', '▶'],
    [' ', 'Blade'],
  ]) {
    const b = btn(name, () => {});
    b.onpointerdown = (ev) => {
      ev.preventDefault();
      b.setPointerCapture(ev.pointerId);
      w.e.view.input.hold(key, true);
      b.classList.add('on');
    };
    b.onlostpointercapture =
      b.onpointercancel =
      b.onpointerup =
        () => {
          w.e.view.input.hold(key, false);
          b.classList.remove('on');
        };
    pad.append(b);
  }
  pad.append(btn('Stop', () => w.pause(), 'danger'));
  return pad;
}

export function renderWreck(
  w: WreckDesk,
  top: HTMLElement,
  ui: HTMLElement,
  footer: HTMLElement,
  status: HTMLElement,
  actions: Actions,
) {
  const e = w.e;
  const count = warnings(w.plan, new Set(w.parts.keys())).length;
  const checks = btn(
    count ? count + ' checks' : 'Checks',
    () => w.panel('Checks'),
    count ? 'ad-badge' : 'ad-compact',
    'Check',
    'Destruction checks',
  );
  const save = btn('Save', () => void e.publish(), 'ad-compact', 'Save', 'Save to catalog');
  save.setAttribute('aria-label', 'Save to catalog');
  const compare = toggled(
    btn(
      w.baseline ? 'Show edits' : 'Compare',
      () => w.compare(),
      'wr-compare',
      'Preview',
      w.reference ? 'Compare pinned settings' : 'Compare original destruction',
    ),
    w.baseline,
  );
  const name = el('strong', 'wr-title', title(e.draft));
  top.replaceChildren(
    brand(),
    name,
    status,
    row(
      'ad-edit-actions',
      btn('', () => e.undo(), 'ad-square', 'Undo', 'Undo'),
      btn('', () => e.undo(true), 'ad-square', 'Redo', 'Redo'),
    ),
    checks,
    btn('Export', () => e.toggle('Export'), 'ad-compact', 'Export'),
    save,
    compare,
    btn('Review', () => w.panel('Review'), 'accent', 'Components'),
  );
  const stage = ui.parentElement!;
  const scroll = ui.querySelector<HTMLElement>('.wr-inspector');
  const previous = scroll?.scrollTop ?? 0;
  const current = scroll?.dataset.pane;
  const nav = row(
    'ad-nav',
    btn('Parts', () => w.panel('Parts'), 'ad-compact', 'Components'),
    btn('Layers', () => e.toggle('Layers'), 'ad-compact', 'Layers'),
  );
  const cut = el('div', 'ad-step');
  const b = e.building;
  if (b) {
    const floors = Array.from({ length: b.floors }, (_, i) => String(i));
    cut.append(
      menu('Floor cutaway', ['-1', ...floors], e.view.view.maxFloor === 99 ? '-1' : String(e.floor), (n) => e.cut(+n), [
        'All floors',
        ...floors.map((n) => (+n ? 'Through F' + (+n + 1) : 'Ground only')),
      ]),
    );
  } else cut.append(btn('', () => e.view.fit(), 'ad-square', 'Frame', 'Frame asset'));
  const camera = row(
    'ad-camera',
    btn('', () => e.view.zoomBy(1.25), 'ad-square', 'Plus', 'Zoom in'),
    btn('', () => e.view.zoomBy(0.8), 'ad-square', 'Minus', 'Zoom out'),
    btn('', () => e.view.fit(), 'ad-square', 'Frame', 'Frame asset (G)'),
  );
  const dock = row('ad-dock wr-dock');
  for (const t of tools) {
    const tool = toggled(
      btn(t, () => w.choose(t), '', t === 'Inspect' ? 'Select' : t),
      t === w.tool,
    );
    tool.setAttribute('aria-label', t);
    tool.dataset.short =
      ({ Fracture: 'Split', Effects: 'FX', Sequence: 'Cues', Impact: 'Aim' } as Record<string, string>)[t] ?? t;
    dock.append(tool);
  }
  const side = e.drawer ? panel(e, actions) : inspector(w);
  if (side) side.dataset.pane = w.pane + w.cueId;
  stage.classList.toggle('wr-panel', !!side);
  ui.replaceChildren(
    nav,
    modeSwitch(true, () => w.exit()),
    cut,
    camera,
    w.recording ? drive(w) : dock,
  );
  if (w.baseline) ui.append(el('b', 'wr-before', (w.reference ? 'Pinned settings' : 'Original') + ' · same inputs'));
  if (side) {
    ui.append(side);
    if (side.dataset.pane === current) side.scrollTop = previous;
  }
  transport(w, footer);
}
