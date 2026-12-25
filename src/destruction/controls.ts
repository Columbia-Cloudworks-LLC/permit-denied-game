import { version } from '../../package.json';
import { reviewCuts } from './review';
import { lotStatus } from '../designer/damage';
import { CLIMATE_IDS } from '../world/climate';
import { SEASONS, type SeasonId } from '../world/season';
import { catalog, Studio, type Replay, type Scope } from './studio';
import { original, type Setting, type Step } from './run';
import { health, sides, type Target, type Side } from './targets';

const el = (id: string) => document.getElementById(id)!;
const input = (id: string) => el(id) as HTMLInputElement;
const select = (id: string) => el(id) as HTMLSelectElement;
const button = (id: string) => el(id) as HTMLButtonElement;
const label = (id: string, value: string) => { el(id).textContent = value; };
const show = (id: string, visible: boolean) => { el(id).hidden = !visible; };
const title = (name: string) => name.toLowerCase().replace(/(^|[ -])\w/g, letter => letter.toUpperCase());
const cap = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const read = (id: string) => cap(Number(input(id).value), Number(input(id).min), Number(input(id).max));
const decimal = (n: number) => String(Math.round(n * 10) / 10);
const hash = (r: Replay) => '#' + encodeURIComponent(JSON.stringify(r));
const buildButton = (value: string, click: () => void) => {
  const b = document.createElement('button');
  b.textContent = value;
  b.onclick = click;
  return b;
};

function save(name: string, url: string) {
  const a = document.createElement('a');
  a.download = name;
  a.href = url;
  a.click();
}

export function setup(s: Studio) {
  const { view } = s;
  const host = el('viewport'), layers = el('layers') as HTMLDetailsElement;
  let playing = false, lastTime = 0, timer = 0;
  const isPass = () => select('mode').value === 'pass';
  const switches: Record<string, HTMLInputElement> = {};
  const cells = new Map<number, HTMLButtonElement>();

  function message(text: string) {
    label('message', text);
    show('message', true);
    clearTimeout(timer);
    timer = window.setTimeout(() => show('message', false), 3300);
  }

  function filter(current?: string) {
    const words = input('search').value.trim().toLowerCase().split(/\s+/);
    const cat = select('category').value;
    const list = catalog.filter(a => (!cat || a.id.startsWith(cat + ':')) &&
      words.every(w => [a.id, a.name, a.category, a.material, a.destruction].join(' ').toLowerCase().includes(w)));
    const picker = select('asset');
    picker.replaceChildren(...list.map(a => new Option(title(a.name) + ' · ' + a.id.split(':')[1], a.id)));
    if (current && list.some(a => a.id === current)) picker.value = current;
    label('number', `${list.length} / ${catalog.length}`);
    button('next').disabled = button('prev').disabled = !list.length;
    if (!list.length) picker.add(new Option('No matching assets', ''));
  }

  function drawPlan() {
    const { target, run } = s;
    const plan = el('plan');
    const b = 'b' in target ? target.b : undefined;
    const grid = !!b && !run.asset.fixture;
    plan.hidden = !grid;
    show('size', grid);
    show('scopes', target.kind === 'cell' && !isPass());
    plan.replaceChildren();
    cells.clear();
    if (!b || !grid) return;
    label('size', `${b.w} × ${b.d}`);
    const unit = Math.max(5, Math.min(21, Math.floor((plan.clientWidth + 2) / b.w) - 2,
      Math.floor((window.innerHeight > 850 ? 145 : 112) / b.d) - 2));
    plan.style.gridTemplateColumns = `repeat(${b.w}, ${unit}px)`;
    plan.style.gridAutoRows = unit + 'px';
    const map = new Map(run.all.flatMap(t => t.kind === 'cell' && t.b === b ? [[t.c, t] as const] : []));
    for (let y = 0; y < b.d; y++) for (let x = 0; x < b.w; x++) {
      const t = map.get(b.grid[0][x][y]);
      if (!t) { plan.append(document.createElement('i')); continue; }
      const entry = document.createElement('button');
      entry.setAttribute('aria-label', t.label);
      entry.onclick = event => choose(t.index, event.shiftKey);
      entry.onpointerenter = () => mark(t);
      entry.onpointerleave = () => mark();
      cells.set(t.index, entry);
      plan.append(entry);
    }
  }

  function mark(hover?: Target) {
    const layer = el('markers');
    layer.replaceChildren();
    function add(t: Target, hover = false) {
      const p = view.project(t), m = document.createElement('i');
      m.style.left = p.x + 'px';
      m.style.top = p.y + 'px';
      if (hover) m.className = 'hover';
      layer.append(m);
    }
    if (s.markers) for (const i of s.selection) add(s.run.all[i]);
    if (hover) add(hover, true);
  }

  function status() {
    const { run, target: t } = s;
    const hp = health(t);
    const mat = t.kind === 'cell' ? t.c.material : t.kind === 'part' ? 'part' : t.kind === 'prop' ? t.p.material : t.f.material;
    label('state', `${t.label} · ${hp.state}`);
    label('hp', t.kind === 'part' ? `Part damage ${decimal(100 - hp.hp)}%` : `${title(mat)}  ${decimal(hp.hp)} / ${decimal(hp.max)} HP`);
    label('cladding', hp.skinMax ? `Cladding  ${decimal(hp.skin)} / ${decimal(hp.skinMax)} HP` : '');
    for (const [i, b] of cells) {
      const piece = run.all[i], v = health(piece);
      b.className = (v.hp <= 0 || v.state === 'gone' || v.state === 'falling') ? 'out' :
        v.state === 'cracked' ? 'cracked' : v.hp < v.max || v.skin < v.skinMax ? 'hurt' : '';
      b.classList.toggle('active', s.selection.includes(i));
      b.title = `${piece.label} · ${v.state} · ${decimal(v.hp)} HP`;
    }
    input('time').value = String(run.time);
    label('clock', `${run.time} / ${run.end}`);
    label('fps', `${(run.time / 60).toFixed(2)} s · 60 Hz`);
    const { total, standing, notes } = lotStatus(run.lot);
    label('summary', [total && `${standing}/${total} cells standing`, ...notes, `${run.lot.town.rubble.length} debris bodies`].filter(Boolean).join('  ·  '));
    button('dec').disabled = run.time === 0;
    button('undo').disabled = !run.steps.length;
    button('forward').disabled = button('reverse').disabled = !run.driving;
    button('play').disabled = !run.end;
    const n = s.strip.filter(m => m.frame <= run.time).length - 1;
    Array.from(el('strip').children).forEach((b, i) => b.classList.toggle('active', i === n));
    mark();
  }

  function draw(cold = false) {
    s.draw(cold);
    status();
  }

  function updateTarget() {
    select('target').value = String(s.index);
    select('side').value = s.side;
    drawPlan();
    for (const b of document.querySelectorAll<HTMLButtonElement>('[data-scope]'))
      b.setAttribute('aria-pressed', String(b.dataset.scope === s.scope));
    label('count', isPass() ? '1 aim point' : s.selection.length === 1 ? '1 piece' : s.selection.length + ' pieces');
    show('skin', s.selection.some(i => health(s.run.all[i]).skinMax > 0));
    label('hint', isPass() ? 'Aim at a piece. The full blade can hit neighbors.' :
      s.target.kind === 'cell' ? 'Shift-click to combine pieces. South is at the bottom.' :
      s.target.kind === 'part' ? 'A contact can affect several overlapping parts.' :
      s.target.kind === 'prop' && s.run.asset.prop?.immovable ? 'Fixed scenery resists damage.' : 'Choose a target to inspect its response.');
    label('force', s.target.kind === 'part' ? decimal(read('power') / 4) : read('power') + '%');
    label('forceLabel', s.target.kind === 'part' ? 'Impulse' : 'Load');
    label('hit', isPass() ? 'Run pass' : input('scan').checked ? 'Start hits' : 'Hit selection');
    status();
  }

  // Scan independent pieces at the same instant without carrying the previous hole into the next trial.
  function preview() {
    if (input('scan').checked) {
      pause();
      const frame = s.run.time;
      s.series(action(), 0);
      s.run.seek(Math.min(frame, s.run.end));
      s.draw();
      strip();
    }
    updateTarget();
  }

  function choose(index: number, combine = false) {
    if (combine && !isPass() && s.selection.includes(index) && s.selection.length > 1) {
      s.selection = s.selection.filter(i => i !== index);
      s.index = s.selection[0];
      s.scope = 'custom';
    } else if (combine && !isPass() && s.target.kind === 'cell' && s.run.all[index].kind === 'cell') {
      s.select(index, 'custom', s.side);
    } else s.select(index, s.scope === 'custom' || isPass() ? 'piece' : s.scope);
    preview();
  }

  function strip() {
    const holder = el('strip');
    holder.replaceChildren(...s.strip.map(m => {
      const b = buildButton('', () => jump(m.frame));
      const img = document.createElement('img'), span = document.createElement('span');
      img.src = m.image;
      img.alt = '';
      span.textContent = m.title;
      b.title = 'Frame ' + m.frame;
      b.append(img, span);
      return b;
    }));
    holder.scrollLeft = holder.scrollWidth;
    input('time').max = String(s.run.end);
    status();
  }

  function pause() {
    playing = false;
    label('play', '▶  Play');
  }
  function jump(time: number) {
    pause();
    s.run.seek(cap(time, 0, s.run.end));
    draw();
  }

  function tick(now: number) {
    if (!playing) return;
    const step = 1000 / (60 * Number(select('speed').value));
    const n = Math.min(8, Math.floor((now - lastTime) / step));
    if (n > 0) {
      lastTime += n * step;
      s.run.seek(Math.min(s.run.end, s.run.time + n));
      draw();
    }
    if (s.run.time === s.run.end) pause();
    else requestAnimationFrame(tick);
  }

  function play() {
    if (playing || !s.run.end) return pause();
    if (s.run.time === s.run.end) jump(0);
    playing = true;
    label('play', 'Ⅱ  Pause');
    lastTime = performance.now();
    requestAnimationFrame(tick);
  }

  function mode() {
    show('machine', isPass());
    el('preview').lastChild!.textContent = isPass() ? ' Preview four passes on each selection' : ' Preview four hits on each selection';
    show('direct', !isPass());
    label('series', isPass() ? '4 passes' : '4 hits');
    if (isPass()) s.select(s.index, 'piece', s.side);
    updateTarget();
  }

  function sync() {
    pause();
    const { asset: a, setting } = s.run;
    select('asset').value = a.id;
    label('tag', a.id.replace(':', '  /  '));
    label('name', title(a.name));
    label('subtitle', [a.archetype && `${a.archetype.floors}F`, a.material, a.destruction,
      `${s.run.all.length} targets`].filter(Boolean).join(' · '));
    show('variants', a.variants > 1);
    select('variant').replaceChildren(...Array.from({ length: a.variants }, (_, i) => new Option(String(i + 1), String(i))));
    select('variant').value = String(setting.variant);
    select('climate').value = setting.climate;
    select('season').value = setting.season;
    select('season').disabled = !setting.climate;
    show('dress', !!s.run.lot.town.buildings.length);
    const floors = Math.max(1, ...s.run.lot.town.buildings.map(b => b.floors));
    select('floor').replaceChildren(new Option('All', '99'), ...Array.from({ length: floors }, (_, i) =>
      new Option(i ? String(i + 1) : 'Ground', String(i))));
    select('target').replaceChildren(...s.run.all.map(t => new Option(t.label, String(t.index))));
    for (const key in switches) switches[key].checked = key === 'markers' ? s.markers : key === 'player' ?
      view.player : Boolean(view.layers[key as keyof typeof view.layers]);
    select('floor').value = String(view.layers.maxFloor);
    el('cut').classList.toggle('active', view.layers.maxFloor === 0 && !view.layers.roofs);
    mode();
    strip();
  }

  function open(id: string, setting: Setting = original, demo = false) {
    if (!id) return;
    pause();
    const frame = s.run?.time ?? 100;
    s.load(id, setting);
    if (demo) {
      s.select(s.index, 'section');
      s.series(s.hit(25));
      s.run.seek(100);
      s.draw();
    } else if (input('scan').checked) {
      s.series(action(), 0);
      s.run.seek(Math.min(frame, s.run.end));
      s.draw();
    } else s.record([]);
    sync();
  }
  function go(index: number) {
    const picker = select('asset'), n = picker.length;
    if (n) open(picker.options[(index + n) % n].value);
  }

  function approachStep(): Extract<Step, { kind: 'pass' }> {
    return { kind: 'pass', index: s.index, side: s.side, frames: Math.round(read('ticks')),
      offset: read('offset'), blade: input('blade').checked };
  }
  function action(): Step {
    return isPass() ? approachStep() : s.hit(read('power'));
  }
  function append(step: Step, series = false) {
    pause();
    const fresh = input('scan').checked && (step.kind === 'hit' || step.kind === 'pass');
    const from = fresh ? 0 : s.run.time;
    if (!series) input('scan').checked = false;
    if (series) s.series(step, from);
    else s.record([step], from);
    strip();
    updateTarget();
    if (series || step.kind === 'pass') { jump(from); play(); }
  }

  label('version', 'v' + version);
  filter();
  select('side').replaceChildren(...sides.map(side => new Option('From ' + side, side)));
  select('climate').replaceChildren(new Option('As authored', ''), ...CLIMATE_IDS.map(id => new Option(title(id), id)));
  select('season').replaceChildren(...SEASONS.map(id => new Option(title(id), id)));
  for (const id of ['variant', 'climate', 'season']) {
    el(id).onchange = () => {
      const { asset, steps, time } = s.run;
      const setting = { variant: Number(select('variant').value), climate: select('climate').value,
        season: select('season').value as SeasonId };
      s.restore({ ...s.replay(), id: asset.id, steps, time, setting });
      sync();
    };
  }
  input('search').oninput = () => filter(s.run.asset.id);
  input('search').onkeydown = e => { if (e.key === 'Enter') open(select('asset').value); };
  input('search').onchange = () => {
    if (select('asset').value !== s.run.asset.id) open(select('asset').value);
  };
  select('category').onchange = () => { input('search').value = ''; filter(); go(0); };
  select('asset').onchange = () => open(select('asset').value);
  el('prev').onclick = () => go(select('asset').selectedIndex - 1);
  el('next').onclick = () => go(select('asset').selectedIndex + 1);
  select('target').onchange = () => choose(Number(select('target').value));
  el('back').onclick = () => choose((s.index + s.run.all.length - 1) % s.run.all.length);
  el('ahead').onclick = () => choose((s.index + 1) % s.run.all.length);
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-scope]')) b.onclick = () => {
    s.select(s.index, b.dataset.scope as Scope, s.side);
    preview();
    mark(s.target);
  };
  select('side').onchange = () => { s.select(s.index, s.scope, select('side').value as Side); preview(); };
  input('scan').onchange = preview;
  select('mode').onchange = () => { mode(); preview(); };
  for (const id of ['ticks', 'blade', 'offset', 'power']) el(id).onchange = preview;
  input('power').oninput = updateTarget;
  el('hit').onclick = () => append(action());
  el('series').onclick = () => append(action(), true);
  el('skin').onclick = () => append(s.hit('skin'));
  el('forward').onclick = () => append({ kind: 'drive', throttle: 1, blade: input('blade').checked, frames: 15, steer: 0 });
  el('reverse').onclick = () => append({ kind: 'drive', throttle: -1, blade: false, frames: 60, steer: 0 });
  el('wait').onclick = () => append({ kind: 'wait', frames: 60 });
  el('settle').onclick = () => append({ kind: 'wait', frames: 300 });
  el('reset').onclick = () => { input('scan').checked = false; pause(); s.record([], 0); strip(); updateTarget(); };
  el('undo').onclick = () => {
    pause();
    input('scan').checked = false;
    const steps = s.run.steps.slice(0, -1);
    s.record(steps, 0);
    strip();
    updateTarget();
  };
  el('dec').onclick = () => jump(s.run.time - 1);
  el('inc').onclick = () => {
    if (s.run.time === s.run.end) append({ kind: 'wait', frames: 1 });
    else jump(s.run.time + 1);
  };
  el('play').onclick = play;
  input('time').oninput = () => jump(Number(input('time').value));
  let prior: number | undefined;
  el('compare').onpointerdown = e => {
    el('compare').setPointerCapture(e.pointerId);
    prior = s.run.time;
    jump(0);
  };
  el('compare').onlostpointercapture = () => {
    if (prior !== undefined) jump(prior);
    prior = undefined;
  };
  el('plus').onclick = () => { view.zoom(view.camera.scale * 1.25); draw(true); };
  el('minus').onclick = () => { view.zoom(view.camera.scale / 1.25); draw(true); };
  el('focus').onclick = () => { view.focus(s.target); draw(true); mark(s.target); };
  el('fit').onclick = () => { view.camera = { x: 0, y: 0, scale: 1 }; draw(true); };
  function floor() {
    view.layers.maxFloor = Number(select('floor').value);
    el('cut').classList.toggle('active', view.layers.maxFloor === 0 && !view.layers.roofs);
    draw(true);
  }
  select('floor').onchange = floor;
  el('cut').onclick = () => {
    const cut = el('cut').classList.contains('active');
    select('floor').value = cut ? '99' : '0';
    switches.roofs.checked = view.layers.roofs = cut;
    floor();
  };
  const toggles = { markers: 'Target markers', player: 'Dozer & cutaway', roofs: 'Roof', walls: 'Walls', floors: 'Floors',
    details: 'Attachments', gear: 'Roof equipment', contents: 'Contents', debris: 'Debris', effects: 'Dust & effects',
    reveal: 'Reveal interior', collision: 'Collision boxes', supports: 'Supports', overview: 'Overview' };
  for (const key of Object.keys(toggles) as (keyof typeof toggles)[]) {
    const l = document.createElement('label');
    const box = switches[key] = document.createElement('input');
    box.type = 'checkbox';
    box.onchange = () => {
      if (key === 'markers') s.markers = box.checked;
      else if (key === 'player') view.player = box.checked;
      else view.layers[key] = box.checked;
      floor();
    };
    l.append(toggles[key], box);
    el('switches').append(l);
  }

  let drag: { x: number; y: number; ox: number; oy: number; moved: boolean } | undefined;
  const pick = (e: PointerEvent) => {
    const box = host.getBoundingClientRect();
    return view.pick(s.run.all, e.clientX - box.x, e.clientY - box.y);
  };
  host.onpointerdown = e => {
    layers.open = false;
    host.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, ox: view.camera.x, oy: view.camera.y, moved: false };
  };
  host.onpointermove = e => {
    if (!drag) return mark(pick(e));
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 3) drag.moved = true;
    if (!drag.moved) return;
    view.camera.x = drag.ox - dx / view.world.zoom;
    view.camera.y = drag.oy - dy / view.world.zoom;
    draw();
  };
  host.onpointerleave = () => mark();
  host.onpointercancel = () => { drag = undefined; };
  host.onpointerup = e => {
    const t = pick(e);
    if (drag && !drag.moved && t) choose(t.index, e.shiftKey);
    drag = undefined;
  };
  host.onwheel = e => {
    e.preventDefault();
    const r = host.getBoundingClientRect();
    view.zoom(view.camera.scale * Math.exp(-e.deltaY * .0015), e.clientX - r.left, e.clientY - r.top);
    draw(true);
  };
  window.addEventListener('keydown', e => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.ctrlKey || e.metaKey ||
        document.querySelector('dialog[open]')) return;
    const key = ({ ' ': 'play', ArrowLeft: 'dec', ArrowRight: 'inc', '[': 'back', ']': 'ahead' } as Record<string, string>)[e.key];
    if (key) { e.preventDefault(); el(key).click(); }
  });

  // Manual passes retain actual throttle/steering changes for rewind and sharing.
  const held = new Set<string>();
  let driveAt = 0;
  function stopDrive() {
    if (!held.size) return;
    held.clear();
    s.bookmark('Drive');
    strip();
  }
  function drive(now: number) {
    if (!held.size) return;
    const frames = Math.min(6, Math.floor((now - driveAt) * .06));
    if (frames > 0) {
      const throttle = Number(held.has('w')) - Number(held.has('s'));
      const steer = Number(held.has('d')) - Number(held.has('a'));
      const blade = input('blade').checked;
      const last = s.run.steps.at(-1);
      if (last?.kind === 'drive' && last.throttle === throttle && last.steer === steer && last.blade === blade) {
        last.frames += frames;
        s.run.seek(s.run.end);
      } else s.run.append({ kind: 'drive', frames, throttle, steer, blade });
      driveAt += frames / .06;
      input('time').max = String(s.run.end);
      draw();
    }
    requestAnimationFrame(drive);
  }
  window.addEventListener('keydown', e => {
    const key = e.key.toLowerCase();
    if (!isPass() || e.metaKey || e.ctrlKey || e.altKey || e.repeat || !/^[wasd]$/.test(key) ||
        e.target instanceof HTMLInputElement || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    if (!held.size) {
      pause();
      input('scan').checked = false;
      s.record(s.run.driving ? [] : [{ ...approachStep(), frames: 1 }]);
      driveAt = performance.now();
      requestAnimationFrame(drive);
    }
    held.add(key);
  });
  window.addEventListener('keyup', e => {
    if (held.has(e.key.toLowerCase()) && held.size === 1) stopDrive();
    else held.delete(e.key.toLowerCase());
  });
  window.addEventListener('blur', stopDrive);
  window.addEventListener('pointerdown', stopDrive, true);
  function restore(r: Replay) {
    input('scan').checked = false;
    input('search').value = select('category').value = '';
    filter(r.id);
    s.restore(r);
    const impact = [...r.steps].reverse().find(step => step.kind === 'pass' || step.kind === 'hit');
    select('mode').value = impact?.kind === 'pass' ? 'pass' : 'hit';
    if (impact?.kind === 'pass') {
      input('ticks').value = String(impact.frames);
      input('offset').value = String(impact.offset);
      input('blade').checked = impact.blade;
    } else if (impact?.kind === 'hit' && impact.force !== 'skin') input('power').value = String(impact.force);
    sync();
    if (r.version !== version) message('This replay was recorded on v' + r.version + '. Verify the target before comparing.');
  }

  el('browse').onclick = () => {
    pause();
    reviewCuts(s, action(), restore);
  };

  const storageKey = 'pd-destruction-notes-v1';
  type Note = { title: string; replay: Replay };
  let notes: Note[] = [];
  try { notes = JSON.parse(localStorage.getItem(storageKey) ?? '[]'); } catch { /* File URLs may lack storage. */ }
  function list() {
    show('flags', !!notes.length);
    label('flags', 'Notes (' + notes.length + ')');
    el('entries').replaceChildren(...notes.map(n => buildButton(`${n.replay.id} · f${n.replay.time} — ${n.title}`, () => {
      (el('notes') as HTMLDialogElement).close();
      restore(n.replay);
    })));
  }
  list();
  el('save').onclick = () => save(`${s.run.asset.id.replace(':', '-')}-f${s.run.time}.png`, view.app.canvas.toDataURL());
  el('copy').onclick = async () => {
    const replay = s.replay(), url = location.href.split('#')[0] + hash(replay);
    try { await navigator.clipboard.writeText(url); message('Replay link copied for this copy of the inspector.'); }
    catch { window.prompt('Copy replay link', url); }
  };
  el('flag').onclick = () => {
    pause();
    const note = window.prompt('What looks wrong in this frame?', '');
    if (note === null) return;
    notes.push({ title: note || s.target.label, replay: s.replay() });
    list();
    try { localStorage.setItem(storageKey, JSON.stringify(notes)); message('Saved to Notes on this device.'); }
    catch { message('Saved for this session. Export your notes before closing.'); }
  };
  el('flags').onclick = () => (el('notes') as HTMLDialogElement).showModal();
  el('export').onclick = () => save('destruction-review.json', 'data:application/json;charset=utf-8,' +
    encodeURIComponent(JSON.stringify(notes, null, 2)));

  function start() {
    if (location.hash.length > 1) {
      try { restore(JSON.parse(decodeURIComponent(location.hash.slice(1)))); return; }
      catch { message('Could not load that replay. Showing the bakery sample.'); }
    }
    input('scan').checked = true;
    open('building:bakery', original, true);
  }
  window.addEventListener('hashchange', start);
  start();
  show('loading', false);
  new ResizeObserver(() => {
    if (host.clientWidth && host.clientHeight) {
      view.app.renderer.resize(host.clientWidth, host.clientHeight);
      drawPlan();
      draw(true);
    }
  }).observe(host);
}
