import { readMap, writeMap, TILE, type Box, type MapFile } from '../../maps/document';
import type { Editor } from './editor';
import { button, node } from './ui';
import {
  describeItem,
  labelVersion,
  listVersions,
  loadVersion,
  saveItem,
  type Card,
  type DraftSnapshot,
} from './shelf';
import { downloadJSON, portable } from './storage';
import { compareMaps } from './compare';
import type { Thumbnails } from './thumbnail';
import { resolveLayout } from '../../maps/layout';
import { changesCanvas, overlayControls } from './overlays';
import { chooseArea } from './selectArea';

interface Options {
  e: Editor;
  id: string;
  main: HTMLElement;
  renderer: Thumbnails;
  attempt: (task: () => Promise<void>) => Promise<void>;
  alive: () => boolean;
  report: (error: unknown) => void;
  copy: (doc: MapFile, card: Card) => void;
  done: () => void;
}
const date = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const number = (c: Card) => (c.version ? 'V' + c.version : 'Draft');
function role(c: Card, head: Card) {
  if (!c.version) return 'Working draft';
  if (c.checkpoint) return 'Before restore';
  if (c.restoredArea) return 'Area from V' + c.restoredFrom;
  if (c.restoredFrom) return 'From V' + c.restoredFrom;
  return c.version === head.version ? 'Latest save' : 'Saved';
}
function photo(src: string, alt: string) {
  const image = node('img', 'vh-photo');
  image.src = src;
  image.alt = alt;
  image.draggable = false;
  return image;
}
function sceneLabel(side: string, card: Card) {
  return node('span', 'vh-badge', side + '  ·  ' + number(card));
}

function wipe(a: Card, b: Card, images: [string, string]) {
  const frame = node('div', 'vh-wipe');
  const left = photo(images[0], 'A · ' + number(a));
  const right = photo(images[1], 'B · ' + number(b));
  const line = node('div', 'vh-divider');
  line.append(node('span', '', '‹ ›'));
  const range = node('input');
  range.type = 'range';
  range.min = '0';
  range.max = '100';
  range.value = '50';
  range.setAttribute('aria-label', 'Comparison divider');
  const adjust = () => {
    const pct = range.valueAsNumber;
    frame.style.setProperty('--cut', pct + '%');
    range.setAttribute('aria-valuetext', number(a) + ' ' + pct + '%, ' + number(b) + ' ' + (100 - pct) + '%');
  };
  range.oninput = adjust;
  adjust();
  frame.append(right, left, line, sceneLabel('A', a), sceneLabel('B', b), range);
  return frame;
}

export async function openTimeline(options: Options) {
  const { e, id, main, renderer, attempt, alive, copy, done } = options;
  main.append(node('p', 'ml-caption', 'Loading versions…'));
  const versions = await listVersions(id);
  const head = versions[0];
  const active = e.link?.id === id;
  const stale = active && e.link?.version !== head.version;
  const latest = await loadVersion(head, head.version);
  if (!alive()) return;
  // The draft belongs only to the currently open map, never another card in the library.
  let draft: DraftSnapshot | undefined;
  if (active) {
    const item = portable(e.doc, true, e.local);
    const raw = writeMap(item);
    if (raw !== writeMap(latest)) {
      draft = {
        item: readMap(raw),
        thumbnail: renderer.snapshot(item, e.scene),
        count: Object.keys(e.layout.objects).length,
      };
    }
  }
  const current = draft ? describeItem(draft.item, draft.thumbnail, draft.count) : undefined;
  const all = current ? [current, ...versions] : versions;
  let a = all[1] ?? head,
    b = all[0];
  let slider = false;
  let left: MapFile, right: MapFile;
  const get = (c: Card) => {
    if (c === current) return Promise.resolve(draft!.item);
    if (c === head) return Promise.resolve(latest);
    return loadVersion(head, c.version);
  };
  const subject = node('div', 'vh-subject');
  const name = node('strong', '', head.name);
  name.title = head.name;
  subject.append(name, node('span', '', versions.length + ' saved version' + (versions.length === 1 ? '' : 's')));
  const title = main.parentElement!.querySelector('.ml-titles')!;
  title.replaceChildren(node('small', 'ml-kicker', 'MY MAPS  /  DESIGNER'), node('h2', '', 'Version history'), subject);
  const controls = node('div', 'vh-controls');
  const strip = node('div', 'vh-strip');
  strip.setAttribute('aria-label', 'Map versions');
  const stage = node('div', 'vh-stage');
  const diff = node('div', 'vh-diff');
  diff.setAttribute('aria-live', 'polite');
  const actions = node('div', 'vh-actions');
  const note = node('div', 'vh-note');
  const status = node('div', 'vh-status');
  status.setAttribute('role', 'status');
  const filters = overlayControls(drawStage);
  const content = [controls, stage, filters.root, diff, strip, note, actions, status];
  main.replaceChildren(...content);
  let delta: ReturnType<typeof compareMaps> | undefined;
  let aligned: ReturnType<Thumbnails['aligned']> | undefined;
  function pair() {
    return (aligned ??= renderer.aligned(left, right));
  }
  function display(c: Card) {
    return (
      (c.version ? number(c) + ' · ' : '') +
      (c.milestone || role(c, head)) +
      (c === head && (c.milestone || c.restoredFrom) ? ' · Latest' : '')
    );
  }
  function selector(side: 'A' | 'B', chosen: Card) {
    const wrap = node('label', 'vh-select');
    const select = node('select');
    select.setAttribute('aria-label', side === 'A' ? 'Selected version' : 'Compare with');
    for (const c of all) select.append(new Option(display(c), String(c.version)));
    select.value = String(chosen.version);
    select.onchange = () =>
      selectVersion(
        all.find((c) => c.version === Number(select.value))!,
        side,
      );
    wrap.append(node('span', '', side), select);
    return wrap;
  }
  function selectVersion(pick: Card, side: 'A' | 'B') {
    let first = side === 'A' ? pick : a,
      second = side === 'B' ? pick : b;
    if (first === second) {
      first = b;
      second = a;
    }
    if (first === a && second === b) return;
    void attempt(async () => {
      const [nextA, nextB] = await Promise.all([get(first), get(second)]);
      if (!alive()) return;
      a = first;
      b = second;
      left = nextA;
      right = nextB;
      status.textContent = '';
      render();
    });
  }
  function setMode(useSlider: boolean) {
    slider = useSlider;
    drawStage();
    drawControls();
  }
  function drawControls() {
    controls.replaceChildren();
    if (all.length === 1) {
      controls.append(
        node('strong', '', 'First available version'),
        node('span', 'ml-caption', 'Edit this map and save again to compare designs.'),
      );
      return;
    }
    const swap = button('⇄', () => selectVersion(b, 'A'), 'vh-swap', 'Swap versions');
    swap.setAttribute('aria-label', 'Swap versions');
    const toggle = node('div', 'vh-switch');
    for (const [text, value] of [
      ['Side by side', false],
      ['Slider', true],
    ] as const) {
      const action = button(text, () => setMode(value));
      action.setAttribute('aria-pressed', String(slider === value));
      toggle.append(action);
    }
    controls.append(selector('A', a), swap, selector('B', b), toggle);
  }
  function drawStage() {
    const cut = stage.querySelector<HTMLInputElement>('input[type="range"]')?.value;
    stage.replaceChildren();
    const single = a === b;
    stage.classList.toggle('wide', single || slider);
    const show = !!delta?.marks.length && filters.on;
    const ink = (side: 'before' | 'after') => changesCanvas(pair().view, delta!.marks, side, filters.visible);
    if (!single && (slider || show)) {
      try {
        const matched = pair();
        if (slider) {
          const frame = wipe(a, b, matched.images);
          if (cut !== undefined) {
            const range = frame.querySelector('input')!;
            range.value = cut;
            range.dispatchEvent(new Event('input'));
          }
          if (show) frame.querySelector('.vh-divider')!.before(ink('before'), ink('after'));
          stage.append(frame);
          return;
        }
      } catch (err) {
        slider = false;
        stage.classList.remove('wide');
        options.report(err);
      }
    }
    const cards = single ? [a] : [a, b];
    cards.forEach((c, i) => {
      const side = i ? 'B' : 'A';
      const frame = node('div', 'vh-frame');
      frame.append(photo(aligned ? aligned.images[i] : c.thumbnail, side + ' · ' + display(c) + ' · ' + c.name));
      if (show && aligned) frame.append(ink(i ? 'after' : 'before'));
      frame.append(sceneLabel(side, c));
      stage.append(frame);
    });
  }
  function drawStrip() {
    const previous = strip.scrollLeft;
    strip.replaceChildren();
    let selected: HTMLButtonElement | undefined;
    for (const c of all) {
      const tile = button('', () => selectVersion(c, 'A'), 'vh-tile');
      tile.setAttribute('aria-label', 'Select ' + (c.version ? 'version ' + c.version : 'working draft'));
      tile.setAttribute('aria-pressed', String(c === a));
      if (c === a) {
        tile.dataset.side = 'a';
        selected = tile;
      } else if (c === b) tile.dataset.side = 'b';
      const meta = node('div', 'vh-meta');
      const row = node('div', 'vh-meta-top');
      row.append(node('strong', '', number(c)), node('small', '', role(c, head)));
      const desc = c.milestone || (c.version ? date.format(c.updated) : 'Unsaved edits');
      meta.append(row, node('span', '', desc));
      tile.title = [
        display(c),
        c.name,
        c.version ? new Date(c.updated).toLocaleString() : '',
        c.count + ' objects',
        c.restoredArea
          ? c.restoredArea.w / TILE +
            ' × ' +
            c.restoredArea.d / TILE +
            ' tiles at ' +
            (1 + c.restoredArea.x / TILE) +
            ', ' +
            (1 + c.restoredArea.y / TILE)
          : '',
      ]
        .filter(Boolean)
        .join(' · ');
      const img = photo(c.thumbnail, '');
      img.loading = 'lazy';
      tile.append(img, meta);
      strip.append(tile);
    }
    strip.scrollLeft = previous;
    if (selected) {
      const start = selected.offsetLeft;
      const end = start + selected.offsetWidth;
      if (start < strip.scrollLeft || end > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = start - 8;
    }
  }
  function showLabel() {
    const field = node('input');
    field.type = 'text';
    field.maxLength = 60;
    field.placeholder = 'e.g. Before the bypass';
    field.value = a.milestone ?? '';
    field.setAttribute('aria-label', 'Milestone label');
    const form = node('form', 'vh-label-form');
    const submit = button('Save label', () => {}, 'me-light');
    submit.type = 'submit';
    form.append(node('strong', '', number(a)), field, button('Cancel', drawActions), submit);
    form.onsubmit = (ev) => {
      ev.preventDefault();
      void attempt(async () => {
        a.milestone = await labelVersion(head, a, field.value);
        if (!alive()) return;
        drawStrip();
        drawControls();
        drawActions();
        status.textContent = a.milestone ? 'Milestone saved' : 'Milestone removed';
      });
    };
    actions.replaceChildren(form);
    field.focus();
    field.select();
  }
  function commit(target: Card, map: MapFile, area?: Box) {
    return attempt(async () => {
      if (!alive() || target !== a) return;
      const item = readMap(writeMap({ ...map, name: head.name }));
      // Render the exact proposed map before starting a write. The library checks the saved revision again.
      const thumbnail = renderer.snapshot(item);
      if (active) e.flush();
      const count = area ? Object.keys(resolveLayout(item).objects).length : target.count;
      const next = await saveItem(item, thumbnail, count, head, { from: target.version, active, draft, area });
      const message = (area ? 'Restored neighborhood from ' : 'Restored ') + number(target) + ' as ' + number(next);
      if (active) {
        e.applyVersion(item, { id, version: next.version }, target.version, !!area);
        done();
        e.message(message + (draft ? ' · Draft kept as V' + (next.version - 1) : ' · Undo available'));
      } else {
        await openTimeline(options);
        if (alive()) main.querySelector('.vh-status')!.textContent = message + ' · Open canvas unchanged';
      }
    });
  }

  function neighborhood() {
    const target = a;
    const destination = draft?.item ?? latest;
    void attempt(async () => {
      const heading = title.querySelector('h2')!;
      chooseArea({
        main,
        renderer,
        source: left,
        sourceName: number(target),
        destination,
        destinationName: draft ? 'Working draft' : number(head) + ' · Latest save',
        paired: right === destination ? pair() : renderer.aligned(left, destination),
        local: e.local,
        active,
        draft: !!draft,
        apply: (item, box) => void commit(target, item, box),
        close: () => {
          heading.textContent = 'Version history';
          main.replaceChildren(...content);
          main.parentElement!.scrollTop = 0;
          drawActions();
          actions.querySelector<HTMLButtonElement>('.vh-restore-area')?.focus({ preventScroll: true });
        },
      });
      heading.textContent = 'Restore neighborhood';
      main.parentElement!.scrollTop = 0;
    });
  }
  function restore() {
    const target = a;
    note.textContent = '';
    const text = active
      ? draft
        ? 'Your unsaved draft will become a “Before restore” checkpoint. All existing versions will stay available.'
        : 'The current save will stay in history. You can undo this restore on the canvas.'
      : 'The current save will stay in history. Your open canvas will not change.';
    const summary = node('div', 'vh-confirm');
    summary.append(
      node('strong', '', 'Restore the entire map from ' + number(target) + ' as a new version of ' + head.name + '?'),
      node('p', 'ml-caption', text),
    );
    actions.replaceChildren(
      summary,
      button('Cancel', drawActions),
      button('Confirm restore', () => void commit(target, left), 'me-light'),
    );
  }
  function drawActions() {
    note.textContent = '';
    if (stale)
      note.textContent =
        'This map changed in another tab. Save your draft as a copy or reopen the latest map before restoring.';
    else if (current) note.textContent = 'Restoring keeps your draft as a separate checkpoint.';
    else if (versions.length === 1 && head.version > 1)
      note.textContent = 'This is the first available save. Earlier versions predate history.';
    const title = node('strong', 'vh-picked', a === current ? 'Working draft' : number(a) + ' selected');
    const exportVersion = () => downloadJSON(left.name + '-' + number(a), writeMap(left));
    actions.replaceChildren(title);
    if (a !== current) actions.append(button(a.milestone ? 'Edit label' : 'Add label', showLabel));
    actions.append(
      button('Export JSON', exportVersion),
      button('Save as copy', () => copy(left, a)),
    );
    if (a !== current && !stale && (a !== head || current))
      actions.append(
        button('Restore neighborhood', neighborhood, 'vh-restore-area'),
        button('Restore whole ' + number(a), restore, 'me-light'),
      );
  }
  function render() {
    aligned = undefined;
    delta = a !== b ? compareMaps(left, right) : undefined;
    filters.root.hidden = !delta?.marks.length;
    drawStage();
    drawControls();
    drawStrip();
    diff.replaceChildren();
    if (delta) {
      const { summary } = delta;
      diff.append(node('strong', '', 'A → B'), ...summary.map((s) => node('span', '', s)));
    } else {
      diff.append(
        node('strong', '', a.cols + ' × ' + a.rows),
        node('span', '', a.count + ' objects'),
        node('span', '', left.rules.mode === 'challenge' ? 'Time Challenge' : 'Sandbox'),
      );
    }
    drawActions();
  }
  [left, right] = await Promise.all([get(a), get(b)]);
  if (alive()) render();
}
