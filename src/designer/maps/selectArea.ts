import { TILE, type Box, type MapFile, type Point } from '../../maps/document';
import type { DraftPackage } from '../package';
import { button, node } from './ui';
import { selection } from './neighborhood';
import { regionalRestore } from './restoreRegion';
import type { Thumbnails } from './thumbnail';
import { HEIGHT, WIDTH, project, sheet, unproject } from './historyView';
import { areaCanvas, changesCanvas, legend, shade } from './overlays';

interface AreaOptions {
  main: HTMLElement;
  renderer: Thumbnails;
  source: MapFile;
  sourceName: string;
  destination: MapFile;
  destinationName: string;
  paired: ReturnType<Thumbnails['aligned']>;
  local: Record<string, DraftPackage>;
  active: boolean;
  draft: boolean;
  apply: (item: MapFile, box: Box) => void;
  close: () => void;
}
function image(src: string, description: string) {
  const img = node('img', 'vh-photo');
  img.src = src;
  img.alt = description;
  img.draggable = false;
  return img;
}
const extent = (box: Box) =>
  box.w / TILE + ' × ' + box.d / TILE + (box.w === TILE && box.d === TILE ? ' tile' : ' tiles');
const locationText = (box: Box) => extent(box) + ' · Column ' + (box.x / TILE + 1) + ' · Row ' + (box.y / TILE + 1);

export function chooseArea(options: AreaOptions) {
  const { main, source, destination, sourceName, destinationName, renderer, paired, apply, close } = options;
  const session = regionalRestore(source, destination, options.local);
  const { view } = paired;
  const max = session.size * TILE;
  const group = node('div', 'ra-picker');
  const header = node('div', 'ra-question');
  header.append(
    node('strong', '', sourceName + ' → ' + destinationName),
    node('span', '', 'Drag across the map or enter tile coordinates.'),
  );
  const panel = node('div', 'ra-grid');
  const map = node('div', 'ra-map');
  const toggle = node('div', 'vh-switch');
  const frame = node('div', 'vh-frame ra-board');
  const picture = image(paired.images[0], 'Source neighborhood');
  const { canvas, ctx } = sheet('ra-draw');
  canvas.tabIndex = 0;
  canvas.setAttribute(
    'aria-label',
    'Neighborhood selection. Drag to draw. Arrow keys move and Shift plus arrows resizes.',
  );
  const buttons = [sourceName + ' · Source', destinationName].map((label, i) => button(label, () => setImage(i)));
  function setImage(i: number) {
    buttons.forEach((btn, n) => btn.setAttribute('aria-pressed', String(i === n)));
    picture.src = paired.images[i];
    picture.alt = buttons[i].textContent!;
  }
  toggle.append(...buttons);
  setImage(0);
  frame.append(picture, canvas);
  map.append(toggle, frame);
  const side = node('div', 'ra-settings');
  const label = node('div', 'ra-size');
  const info = node('strong');
  const next = button(
    'Next change',
    () => {
      spot = (spot + 1) % session.spots;
      update(session.suggest(spot)!);
    },
    'ra-next',
    'Select the next changed area',
  );
  label.append(info);
  if (session.spots > 1) label.append(next);
  const fields = node('div', 'ra-fields');
  const notice = node('div', 'ra-notice');
  notice.setAttribute('role', 'status');
  const preview = button('Preview restore', showPreview, 'me-light');
  const footer = node('div', 'ra-footer');
  const hint = node(
    'span',
    'ml-caption',
    'Restores terrain, objects and pins inside the selection. Keeps your dozer start and level rules.',
  );
  footer.append(hint, button('Cancel', close), preview);
  side.append(label, fields, notice);
  panel.append(map, side);
  group.append(header, panel, footer);

  let spot = 0;
  let box =
    session.suggest(spot) ??
    selection({ x: max / 2 - 6, y: max / 2 - 6 }, { x: max / 2 + 5, y: max / 2 + 5 }, session.size);
  const controls = new Map<keyof Box, HTMLInputElement>();
  for (const [name, prop] of [
    ['Column', 'x'],
    ['Row', 'y'],
    ['Width', 'w'],
    ['Height', 'd'],
  ] as const) {
    const input = node('input');
    input.type = 'number';
    input.min = '1';
    input.max = String(session.size);
    input.step = '1';
    input.inputMode = 'numeric';
    const wrap = node('label', '', name);
    wrap.append(input);
    fields.append(wrap);
    controls.set(prop, input);
    input.onchange = () => {
      const v = Math.max(1, Math.min(session.size, Math.round(input.valueAsNumber) || 1));
      const next = { ...box, [prop]: (prop === 'x' || prop === 'y' ? v - 1 : v) * TILE };
      update(next);
    };
    input.onkeydown = (ev) => {
      if (ev.key === 'Enter') input.blur();
    };
  }

  function draw() {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.beginPath();
    for (let i = 0; i <= max; i += TILE) {
      for (const [a, b] of [
        [project(view, i, 0), project(view, i, max)],
        [project(view, 0, i), project(view, max, i)],
      ]) {
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
    }
    ctx.lineWidth = session.size > 32 ? 0.42 : 0.7;
    ctx.strokeStyle = '#fbffe454';
    ctx.stroke();
    shade(ctx, view, box, true);
    info.textContent = extent(box);
    for (const [k, input] of controls) input.value = String(box[k] / TILE + Number(k === 'x' || k === 'y'));
  }
  function update(rect: Box) {
    box = { ...rect, w: Math.min(max - rect.x, rect.w), d: Math.min(max - rect.y, rect.d) };
    draw();
    preview.disabled = true;
    notice.style.opacity = '';
    notice.replaceChildren();
    try {
      const plan = session.propose(box);
      notice.classList.toggle('blocked', !plan.ok);
      if (!plan.ok) {
        notice.append(node('span', '', plan.reason));
        const fit = plan.fit;
        if (fit)
          notice.append(button('Fit whole change', () => update(fit), 'ra-fit', 'Expand to ' + locationText(fit)));
        return;
      }
      notice.append(
        node('strong', '', 'Changes to ' + destinationName),
        node('span', '', plan.changes.summary.join(' · ')),
      );
      preview.disabled = false;
    } catch (err) {
      notice.textContent = err instanceof Error ? err.message : 'Try another selection.';
    }
  }
  function point(event: PointerEvent): Point {
    const r = drag?.frame ?? canvas.getBoundingClientRect();
    return unproject(view, {
      x: ((event.clientX - r.left) * WIDTH) / r.width,
      y: ((event.clientY - r.top) * HEIGHT) / r.height,
    });
  }
  let drag: { id: number; start: Point; original: Box; frame: DOMRect } | undefined;
  canvas.onpointerdown = (event) => {
    if (drag || event.button !== 0) return;
    const p = point(event);
    if (p.x < 0 || p.y < 0 || p.x >= max || p.y >= max) return;
    canvas.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, start: p, original: box, frame: canvas.getBoundingClientRect() };
    preview.disabled = true;
    box = selection(p, p, session.size);
    draw();
    // Keep layout fixed while the pointer is captured, including in a centered phone dialog.
    notice.style.opacity = '0.45';
  };
  canvas.onpointermove = (event) => {
    if (event.pointerId !== drag?.id) return;
    box = selection(drag.start, point(event), session.size);
    draw();
  };
  canvas.onpointerup = (event) => {
    if (event.pointerId !== drag?.id) return;
    const next = selection(drag.start, point(event), session.size);
    drag = undefined;
    update(next);
  };
  canvas.onlostpointercapture = canvas.onpointercancel = () => {
    if (!drag) return;
    const original = drag.original;
    drag = undefined;
    update(original);
  };
  canvas.onkeydown = (ev) => {
    if (drag) return;
    const horizontal = ev.key === 'ArrowLeft' || ev.key === 'ArrowRight';
    if (!horizontal && ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown') return;
    ev.preventDefault();
    const step = ev.key === 'ArrowLeft' || ev.key === 'ArrowUp' ? -TILE : TILE;
    const k = ev.shiftKey ? (horizontal ? 'w' : 'd') : horizontal ? 'x' : 'y';
    const next = { ...box, [k]: box[k] + step };
    if (
      next.x >= 0 &&
      next.y >= 0 &&
      next.w >= TILE &&
      next.d >= TILE &&
      next.x + next.w <= max &&
      next.y + next.d <= max
    )
      update(next);
  };

  function showPreview() {
    try {
      const selected = { ...box };
      const proposal = session.propose(selected);
      if (!proposal.ok) {
        update(selected);
        return;
      }
      const merged = renderer.aligned(destination, proposal.item, selected);
      const review = node('div', 'ra-review');
      const summary = node('div', 'ra-question');
      summary.append(
        node('strong', '', sourceName + ' → ' + destinationName),
        node('span', '', locationText(selected)),
      );
      const stage = node('div', 'vh-stage');
      const labels = ['Before · ' + destinationName, 'After · ' + sourceName + ' area'];
      for (const i of [0, 1]) {
        const frame = node('div', 'vh-frame');
        frame.append(
          image(merged.images[i], labels[i]),
          areaCanvas(merged.view, selected),
          changesCanvas(merged.view, proposal.changes.marks, i ? 'after' : 'before'),
          node('span', 'vh-badge', labels[i]),
        );
        stage.append(frame);
      }
      const delta = node('div', 'vh-diff');
      delta.append(node('strong', '', 'Before → After'), ...proposal.changes.summary.map((s) => node('span', '', s)));
      const recap = node('div', 'ra-recap');
      const save = options.draft
        ? 'Your working draft will be saved as a “Before restore” checkpoint.'
        : options.active
          ? 'You can undo the restore on the canvas.'
          : 'Your open canvas will stay unchanged.';
      recap.append(
        node('strong', '', 'Restore this neighborhood as a new version?'),
        node('p', 'ml-caption', save + ' All previous versions will stay available.'),
      );
      const back = button('Edit selection', () => {
        main.replaceChildren(group);
        preview.focus();
      });
      const commit = button('Confirm neighborhood restore', () => apply(proposal.item, selected), 'me-light');
      const actions = node('div', 'ra-footer');
      actions.append(button('Cancel', close), back, commit);
      const tools = node('div', 'ra-tools');
      const key = legend();
      const toggle = button(
        'Show changes',
        () => {
          const visible = toggle.getAttribute('aria-pressed') !== 'true';
          toggle.setAttribute('aria-pressed', String(visible));
          for (const ink of stage.querySelectorAll<HTMLCanvasElement>('.vh-ink.before,.vh-ink.after'))
            ink.style.display = visible ? '' : 'none';
          key.hidden = !visible;
        },
        'vh-toggle',
      );
      toggle.setAttribute('aria-pressed', 'true');
      tools.append(toggle, key);
      review.append(summary, stage, delta, tools, recap, actions);
      main.replaceChildren(review);
      main.parentElement!.scrollTop = 0;
      back.focus({ preventScroll: true });
    } catch (err) {
      notice.classList.add('blocked');
      notice.textContent = err instanceof Error ? err.message : 'Unable to preview. Adjust this selection.';
    }
  }
  update(box);
  main.replaceChildren(group);
}
