import '../site/page.css';
import './style.css';
import './wreck.css';
import './garage.css';
import { garage } from './garageTools';
import { renderGarage, modes } from './garageUi';
import { WreckDesk } from './wreck';
import { modeSwitch, renderWreck } from './wreckUi';
import { initPrivacy } from '../privacy/privacy';
import { siteFooterMarkup } from '../site/chrome';
import { BLOCK_KINDS } from '../structure/blockPlan';
import { ROOFTOP_KINDS } from '../structure/rooftop';
import type { FixtureKind, RooftopKind } from '../structure/types';
import { CONTENT_ASSETS } from '../world/contents';
import { Desk, recoveryKey, root } from './desk';
import { LotCanvas } from './lotCanvas';
import { Viewport } from './preview';
import { type DraftPackage, cloneDraft, nextDraftId } from './package';
import { canonical, importFiles, readSubject, stock, title, writeAsset, type Snapshot } from './documents';
import { materials, names } from './parts';
import { panel, swatches, type Actions } from './panels';
import { brand, btn, download, el, heading, menu, row, tabs, toggled } from './ui';
import { welcome, library, releasePictures } from './welcome';
import { get, save, loadLibrary } from './maps/storage';

initPrivacy(true);
const host = document.getElementById('asset-workspace')!;
const stage = el('section', 'ad-stage'),
  lot = el('div', 'ad-lot'),
  tools = el('div', 'ad-tools');
const top = el('header', 'ad-top'),
  footer = el('footer', 'ad-status'),
  status = el('output', 'ad-save');
const toast = el('output', 'ad-toast'),
  modal = el('dialog', 'ad-modal');
const input = el('input');
input.id = 'file-input';
input.type = 'file';
input.multiple = true;
input.hidden = true;
input.accept = '.json,application/json';
host.after(modal, input, toast);
stage.append(lot, tools);
const hud = el('output', 'ad-hud');
let desk: Desk | undefined,
  canvas: LotCanvas | undefined,
  timer = 0,
  boot: Promise<Viewport> | undefined;
function say(text: string) {
  toast.textContent = text;
  toast.hidden = false;
  clearTimeout(timer);
  timer = window.setTimeout(() => (toast.hidden = true), 4000);
}
toast.hidden = true;
function close() {
  releasePictures(modal);
  modal.oncancel = null;
  modal.close();
  modal.replaceChildren();
}
function dialog(...nodes: Node[]) {
  releasePictures(modal);
  modal.className = 'ad-modal';
  modal.replaceChildren(...nodes);
  if (!modal.open) modal.showModal();
}
function browse(mine = false, vehicles = false) {
  dialog();
  modal.classList.add('ad-catalog');
  void library(modal, { ...actions, open }, close, mine, vehicles).catch((err) => say(String(err)));
}
function home() {
  if (desk) desk.active = false;
  host.className = 'ad ad-start';
  welcome(host, { ...actions, open }, browse, desk ? resume : undefined);
}
function resize() {
  if (!desk || !desk.active || !stage.isConnected) return;
  if (desk.playing) return;
  desk.view.fit();
}
window.addEventListener('resize', () => {
  if (desk?.history && desk.draft.kind === 'vehicle' && !desk.wreck) resize();
});
function resume() {
  if (!desk) return;
  desk.active = true;
  host.className = 'ad';
  host.replaceChildren(top, stage, footer);
  desk.view.render();
  refresh();
}
async function activate(d: DraftPackage, saved = false, selected = '') {
  close();
  try {
    readSubject(d);
    if (!desk) {
      const view = await (boot ??= Viewport.boot(lot));
      desk = new Desk(view);
      canvas = new LotCanvas(desk, lot);
      const e = desk;
      e.refresh = refresh;
      e.redraw = () => canvas?.draw();
      e.toast = say;
      e.status = () => {
        status.textContent = e.message;
        status.dataset.saved = String(!e.dirty);
      };
      view.onStatus = (s) => {
        if (s.mode === 'smash') {
          hud.textContent =
            '$' +
            s.cash +
            '  ·  ' +
            (s.seconds ?? 0).toFixed(2) +
            ' s  ·  ' +
            (s.total ? s.standing + '/' + s.total + ' standing' : s.notes.join(' ')) +
            '  ·  ' +
            s.rubble +
            ' rubble';
        } else if (e.history) {
          e.index();
          canvas?.draw();
        }
      };
    }
    releasePictures(host);
    host.className = 'ad';
    host.replaceChildren(top, stage, footer);
    desk.open(d, saved, selected);
    canvas?.clear();
    requestAnimationFrame(resize);
  } catch (error) {
    say('Could not open asset. ' + String(error));
    if (!desk?.history) home();
  }
}
function open(d: DraftPackage, saved = false) {
  if (!desk?.history || !desk.dirty) {
    void activate(d, saved);
    return;
  }
  const current = desk;
  dialog(
    heading('Keep your edits?', close),
    el('p', '', title(current.draft) + ' has changes outside the catalog.'),
    btn(
      'Save and open',
      async () => {
        if (await current.publish()) void activate(saved && d.id === current.draft.id ? current.draft : d, saved);
      },
      'accent',
    ),
    btn(
      'Discard and open',
      async () => {
        await save(recoveryKey, null).catch(() => {});
        void activate(d, saved);
      },
      'danger',
    ),
    btn('Cancel', close),
  );
}
async function copy(id: string) {
  if (!desk) return;
  if (
    !/^[a-z0-9][a-z0-9-]*$/.test(id) ||
    stock.some((i) => i.id === id) ||
    id === desk.draft.id ||
    (await loadLibrary().catch(() => ({}) as Record<string, DraftPackage>))[desk.draft.kind + ':' + id]
  ) {
    say('Choose a new ID with lowercase letters, digits and dashes.');
    return;
  }
  const d = canonical(cloneDraft(desk.draft, id, title(desk.draft) + ' copy'));
  if (await desk.publish()) await activate(d, false, root);
}
async function importPicked(files: File[]) {
  try {
    if (!files.length) return;
    if (files.reduce((n, f) => n + f.size, 0) > 12e6) throw Error('Choose a package under 12 MB.');
    const d = importFiles(await Promise.all(files.map(async (f) => ({ name: f.name, text: await f.text() }))));
    const local = await loadLibrary().catch(() => ({}) as Record<string, DraftPackage>);
    const conflict = stock.some((i) => i.kind === d.kind && i.id === d.id) || !!local[d.kind + ':' + d.id];
    open(conflict ? canonical(cloneDraft(d, nextDraftId(d.kind))) : d);
  } catch (err) {
    say(String(err));
  }
}
input.onchange = () => {
  void importPicked(Array.from(input.files ?? []));
  input.value = '';
};
host.ondragover = (ev) => ev.preventDefault();
host.ondrop = (ev) => {
  ev.preventDefault();
  if (!desk?.playing) void importPicked(Array.from(ev.dataTransfer?.files ?? []));
};
const actions: Actions = { home, browse, pick: () => input.click(), map: () => void mapTab(), copy };
function editorTop(e: Desk) {
  const checks = e.issues.length;
  const titleButton = btn(title(e.draft), () => e.select(root), 'ad-title', '', 'Asset settings');
  titleButton.id = 'draft-title';
  const bar = row(
    'ad-edit-actions',
    btn('', () => e.undo(), 'ad-square', 'Undo', 'Undo'),
    btn('', () => e.undo(true), 'ad-square', 'Redo', 'Redo'),
  );
  const test = btn('Test Smash', () => e.play(), 'accent', 'Play');
  test.id = 'mode-smash';
  const save = btn('Save', () => void e.publish(), 'ad-compact', 'Save', 'Save to catalog');
  save.setAttribute('aria-label', 'Save to catalog');
  top.replaceChildren(
    brand(),
    tabs(actions.map),
    btn('File', () => e.toggle('File'), 'ad-file', 'Load'),
    titleButton,
    bar,
    btn(
      checks ? checks + (checks === 1 ? ' check' : ' checks') : 'Checks',
      () => e.toggle('Checks'),
      checks ? 'ad-badge' : 'ad-compact',
      checks ? '' : 'Check',
    ),
    btn('Export', () => e.toggle('Export'), 'ad-compact ad-export', 'Export'),
    save,
    test,
  );
  (document.getElementById('mode-edit') as HTMLButtonElement).onclick = home;
}
function driving(e: Desk) {
  const play = btn(e.view.frozen ? 'Resume' : 'Freeze', () => {
    e.view.frozen = !e.view.frozen;
    refresh();
  });
  top.replaceChildren(
    btn('Stop', () => e.stop(), 'danger'),
    btn('Reset', () => {
      e.view.resetSmash();
      refresh();
    }),
    play,
    btn('Step frame', () => {
      e.view.step();
      refresh();
    }),
    hud,
    el('span', 'ad-drive-help', 'WASD or arrows to drive · Space for blade · Esc to stop'),
  );
  const pad = row('ad-drive');
  for (const [key, label] of [
    ['a', '◀'],
    ['d', '▶'],
    [' ', 'Blade'],
    ['s', '▼'],
    ['w', '▲'],
  ]) {
    const b = btn(label, () => {});
    b.onpointerdown = (ev) => {
      ev.preventDefault();
      b.setPointerCapture(ev.pointerId);
      e.view.input.hold(key, true);
      b.classList.add('on');
    };
    b.onlostpointercapture =
      b.onpointercancel =
      b.onpointerup =
        () => {
          e.view.input.hold(key, false);
          b.classList.remove('on');
        };
    pad.append(b);
  }
  tools.replaceChildren(pad);
}
function refresh() {
  const e = desk!;
  if (!e.active || !stage.isConnected) return;
  host.classList.toggle('ad-wreck', !!e.wreck);
  if (e.wreck) {
    e.wreck.sync();
    stage.classList.remove('ad-open');
    renderWreck(e.wreck, top, tools, footer, status, actions);
    if (e.draft.kind === 'vehicle') tools.querySelector('.wr-switch')?.replaceWith(modes(e));
    e.status();
    canvas?.draw();
    return;
  }
  stage.classList.remove('wr-panel');
  host.classList.toggle('ad-playing', e.playing);
  if (e.playing) {
    stage.classList.remove('ad-open');
    driving(e);
    return;
  }
  editorTop(e);
  const old = tools.querySelector<HTMLElement>('.ad-panel'),
    scroll = old?.scrollTop ?? 0;
  const p = panel(e, actions);
  tools.replaceChildren();
  if (e.draft.kind === 'vehicle') return renderGarage(e, tools, footer, status, p, scroll);
  stage.classList.toggle('ad-open', !!p);
  const v = e.view.view;
  const nav = row(
    'ad-nav',
    btn('Components', () => e.toggle('Components'), 'ad-compact', 'Components'),
    btn('Layers', () => e.toggle('Layers'), 'ad-compact', 'Layers'),
    btn('Preview', () => e.toggle('Preview'), 'ad-compact', 'Preview'),
  );
  const camera = row(
    'ad-camera',
    btn('', () => e.view.zoomBy(1.25), 'ad-square', 'Plus', 'Zoom in'),
    btn('', () => e.view.zoomBy(0.8), 'ad-square', 'Minus', 'Zoom out'),
    btn('', () => e.view.fit(), 'ad-square', 'Frame', 'Frame asset (G)'),
  );
  const dock = row('ad-dock'),
    context = row('ad-context');
  const help = btn('?', () => e.toggle('Help'), 'ad-square', '', 'Help');
  if (e.building) {
    const count = Math.max(3, e.building.floors, e.floor + 1);
    const floors = Array.from({ length: count }, (_, i) => String(i));
    const labels = floors.map(
      (_, i) => ['Ground floor only', 'Through second floor', 'Through third floor'][i] ?? 'Through floor ' + (i + 1),
    );
    const step = row(
      'ad-step',
      btn('', () => e.cut(e.floor - 1), 'ad-square', 'Minus', 'Floor down'),
      menu('Floor cutaway', ['-1', ...floors], v.maxFloor === 99 ? '-1' : String(e.floor), (s) => e.cut(+s), [
        'All floors',
        ...labels,
      ]),
      btn('', () => e.cut(e.floor + 1), 'ad-square', 'Plus', 'Floor up'),
    );
    tools.append(step);
    for (const t of ['Select', 'Build', 'Paint', 'Erase'] as const) {
      dock.append(
        toggled(
          btn(
            t,
            () => {
              canvas?.clear();
              e.choose(t);
            },
            '',
            t,
          ),
          t === e.tool,
        ),
      );
    }
    dock.append(
      toggled(
        btn(
          'Supports',
          () => {
            e.supports = !e.supports;
            if (e.supports && e.tool !== 'Select') e.choose('Select');
            else refresh();
          },
          '',
          'Supports',
        ),
        e.supports,
      ),
    );
    if (e.tool === 'Build') {
      const kind = menu(
        'Part',
        BLOCK_KINDS,
        e.kind,
        (k) => {
          e.kind = k;
          v.roofs = k === 'unit' || k === 'roof';
          v.layers.gear = v.layers.contents = true;
          v.layers.walls = v.layers.floors = v.layers.details = true;
          e.view.render();
          refresh();
        },
        BLOCK_KINDS.map((k) => names[k]),
      );
      context.append(kind);
      if (e.kind === 'unit')
        context.append(menu('Equipment', Object.keys(ROOFTOP_KINDS) as RooftopKind[], e.unit, (k) => (e.unit = k)));
      if (e.kind === 'prop')
        context.append(
          menu(
            'Furniture',
            CONTENT_ASSETS.map((a) => a.id.slice(9) as FixtureKind).sort(),
            e.fixture,
            (k) => (e.fixture = k),
          ),
        );
      context.append(
        btn('', () => e.rotate(), 'ad-square', 'Rotate', 'Rotate 90°'),
        toggled(
          btn(
            'Repeat',
            () => {
              e.repeat = !e.repeat;
              refresh();
            },
            'ad-compact',
            'Repeat',
          ),
          e.repeat,
        ),
      );
    }
    if (e.tool === 'Paint') context.append(swatches(e), el('small', '', materials[e.swatch]));
    if (e.tool === 'Erase')
      context.append(
        toggled(
          btn(e.filtered ? 'Floor ' + (e.floor + 1) + ' only' : 'All floors', () => {
            e.filtered = !e.filtered;
            refresh();
          }),
          e.filtered,
        ),
      );
  } else {
    dock.append(
      btn('Edit ' + e.draft.kind, () => e.select(root), '', e.draft.kind === 'prop' ? 'Prop' : 'Vehicle'),
      btn('Rotate', () => e.rotate(), '', 'Rotate'),
    );
  }
  const bottom = row('ad-bottom', context, dock);
  tools.append(
    nav,
    camera,
    bottom,
    help,
    modeSwitch(false, () => {
      canvas?.cancel();
      new WreckDesk(e);
    }),
  );
  if (p) {
    tools.append(p);
    if (old?.querySelector('h2')?.textContent === p.querySelector('h2')?.textContent) p.scrollTop = scroll;
  }
  const hint = e.supports
    ? 'Mint carries weight · red needs support'
    : e.tool === 'Build'
      ? 'Tap to place · drag to extend · R rotates'
      : e.tool === 'Paint'
        ? 'Brush a surface to change its finish'
        : e.tool === 'Erase'
          ? 'Sweep across parts to remove them'
          : 'Select a part or drag to move · G frames the lot';
  const links = el('div', 'nameplate');
  links.innerHTML = siteFooterMarkup();
  const parts = e.building
    ? e.building.w + ' × ' + e.building.d + ' · ' + e.parts.length + (e.parts.length === 1 ? ' part' : ' parts')
    : '';
  footer.replaceChildren(el('span', '', parts), el('span', 'ad-hint', hint), el('span', 'ad-flex'), status, links);
  e.status();
  canvas?.draw();
}
window.addEventListener('keydown', (ev) => {
  const e = desk,
    key = ev.key.toLowerCase();
  if (modal.open || !e?.active || !stage.isConnected) return;
  if (e.wreck) {
    e.wreck.key(ev);
    return;
  }
  if (e.playing) {
    if (key === 'escape') e.stop();
    else if (key === 'r') {
      e.view.resetSmash();
      refresh();
    }
    return;
  }
  if (key === 'escape') {
    canvas?.cancel();
    if (e.drawer) e.toggle(e.drawer);
    else if (e.draft.kind === 'vehicle') garage(e).open();
    else e.select('');
    return;
  }
  if (ev.target instanceof Element && ev.target.closest('input,textarea,select,[contenteditable]')) return;
  if (ev.ctrlKey || ev.metaKey) {
    if (key === 'z' || key === 'y') e.undo(key === 'y' || ev.shiftKey);
    else if (key === 's') void e.publish();
    else return;
  } else if (e.draft.kind === 'vehicle' && (key === 'q' || key === 'e' || key === 'r'))
    garage(e).turn(key === 'q' ? -1 : 1);
  else if (e.draft.kind === 'vehicle' && key === 'delete' && (garage(e).vinyl || garage(e).inspector === 'Mount'))
    garage(e).remove();
  else if (key === 'g') e.view.fit();
  else if (key === 'r') e.rotate();
  else if (key === 'delete' || key === 'backspace') e.remove();
  else if (key === ' ' && canvas) {
    canvas.space = true;
    canvas.draw();
    if (ev.target instanceof HTMLButtonElement) return;
  } else return;
  ev.preventDefault();
});
window.addEventListener('keyup', (ev) => {
  if (canvas && ev.key === ' ') {
    canvas.space = false;
    canvas.draw();
  }
});
window.addEventListener('pagehide', () => {
  if (desk?.history) void desk.flush();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && desk?.history) void desk.flush();
});
async function assetTab() {
  document.body.prepend(host);
  history.replaceState(null, '', '/designer/');
  document.title = 'Asset Editor · PERMIT DENIED';
  if (desk?.active) {
    desk.view.render();
    refresh();
    return;
  }
  home();
  if (desk) return;
  const draft = await get<Snapshot>(recoveryKey).catch(() => undefined);
  if (!draft || !host.isConnected || desk || modal.open) return;
  const resumeDraft = () => {
    modal.oncancel = null;
    void activate(draft.draft, false, draft.selected);
  };
  modal.oncancel = (ev) => {
    ev.preventDefault();
    resumeDraft();
  };
  dialog(
    heading('Pick up where you left off?', resumeDraft),
    el('p', '', title(draft.draft) + ' was saved on this device.'),
    btn('Resume draft', resumeDraft, 'accent'),
    btn('Download draft', () => download(draft.draft.id + '.asset.json', writeAsset(draft.draft))),
    btn(
      'Discard draft',
      async () => {
        await save(recoveryKey, null).catch(() => {});
        close();
      },
      'danger',
    ),
  );
}
async function mapTab() {
  if (!navigator.onLine) {
    say('Designer needs an internet connection.');
    return;
  }
  try {
    const { showMap } = await import('./maps/designerMap');
    close();
    host.remove();
    const url = new URL(location.href);
    url.searchParams.set('tab', 'map');
    history.replaceState(null, '', url);
    document.title = 'Map Editor · PERMIT DENIED';
    await showMap(() => void assetTab());
  } catch (error) {
    document.querySelector('.map-editor')?.remove();
    void assetTab();
    say(String(error));
  }
}
if (!navigator.onLine) host.textContent = 'Designer needs a connection. Reconnect to open your saved assets.';
else if (new URLSearchParams(location.search).get('tab') === 'map') void mapTab();
else void assetTab();
