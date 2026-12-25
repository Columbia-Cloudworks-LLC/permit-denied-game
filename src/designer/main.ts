import '../site/page.css';
import './style.css';
import { initPrivacy } from '../privacy/privacy';
import { siteFooterMarkup } from '../site/chrome';
import { CLIMATE_IDS, CLIMATES } from '../world/climate';
import { isSeasonId, SEASONS, seasonLabel } from '../world/season';
import { ALL_BUILDING_FILES, CATALOG_GROUPS, listCatalog, openCatalogItem, searchCatalog, type CatalogGroup, type CatalogItem } from './catalog';
import { DAMAGE_LABELS, DAMAGE_STAGES } from './damage';
import { authoringSnippet, exportManifest } from './exporter';
import { renderForm, type FormContext } from './form';
import { inspectSubject } from './inspect';
import {
  addConstructionFile, canonicalFiles, cloneDraft, constructionIds, draftFromFiles, nextDraftId, packageDump, parseDraft,
  type DraftFile, type DraftPackage, type DraftResult, type Subject,
} from './package';
import { Viewport, VIEW_LAYERS, VIEW_OVERLAYS, type ViewportStatus } from './preview';
import { fileKind, normalizeFile, schemaFor } from './schema';
import { captureThumbnail } from './thumbnail';

initPrivacy(true);

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const node = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const made = document.createElement(tag);
  if (className) made.className = className;
  if (text) made.textContent = text;
  return made;
};
const pretty = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

type InspectorTab = 'form' | 'json' | 'derived' | 'export';
const INSPECTOR_TABS: readonly { id: InspectorTab; label: string }[] = [
  { id: 'form', label: 'Properties' }, { id: 'json', label: 'JSON' }, { id: 'derived', label: 'Derived' }, { id: 'export', label: 'Export' },
];

const catalog = listCatalog();
const editor = element<HTMLTextAreaElement>('file-editor');
const status = element('preview-status');
const lotStatusLine = element('lot-status');
const issuesList = element('parse-errors');
const panels: Record<InspectorTab, HTMLElement> = { form: element('panel-form'), json: element('panel-json'), derived: element('panel-derived'), export: element('panel-export') };
/** Open sections and list rows of the form, kept per file. */
const formMemory = new Map<string, Map<string, string>>();

let group: CatalogGroup = 'buildings';
let draft: DraftPackage | undefined;
let origin = '';
let active = 0;
let tab: InspectorTab = 'form';
let result: DraftResult | undefined;
let subject: Subject | undefined;
let viewport: Viewport | undefined;
let reframe = true;
let debounce = 0;
let thumbnailUrl = '';

const currentFile = (): DraftFile | undefined => draft?.files[active] ?? draft?.files[0];

// ── Catalog ──────────────────────────────────────────────────────────────────

function renderCatalog(): void {
  const tabs = element('catalog-groups');
  tabs.replaceChildren(...CATALOG_GROUPS.map(item => {
    const button = node('button', '', `${item.label} ${catalog.filter(entry => entry.group === item.id).length}`);
    button.type = 'button';
    button.setAttribute('aria-selected', String(item.id === group));
    button.onclick = () => { group = item.id; renderCatalog(); };
    return button;
  }));
  const found = searchCatalog(catalog, group, element<HTMLInputElement>('catalog-search').value);
  element('catalog-count').textContent = `${found.length} packages · click to open a working copy`;
  element('catalog-list').replaceChildren(...found.map(item => {
    const row = node('li');
    const button = node('button', item.path === origin ? 'on' : '');
    button.type = 'button';
    button.append(node('b', '', item.id), node('span', '', item.label), node('small', '', item.tags.join(' · ')));
    button.onclick = () => openItem(item);
    row.append(button);
    return row;
  }));
}

function openItem(item: CatalogItem): void {
  origin = item.path;
  setDraft(openCatalogItem(item));
  renderCatalog();
}

// ── Draft and files ──────────────────────────────────────────────────────────

function setDraft(next: DraftPackage, fileIndex = 0): void {
  draft = next;
  active = Math.min(fileIndex, next.files.length - 1);
  reframe = true;
  result = undefined;
  formMemory.clear();
  element<HTMLInputElement>('clone-id').value = next.id.startsWith('draft-') ? next.id : `draft-${next.id}`;
  element('draft-title').textContent = `${next.kind} · ${next.id}${origin ? '' : ' · unsaved draft'}`;
  renderFileTabs();
  void applyParse();
  renderInspector();
}

function renderFileTabs(): void {
  const host = element('file-tabs');
  host.replaceChildren(...(draft?.files ?? []).map((file, index) => {
    const button = node('button', '', file.name);
    button.type = 'button';
    button.title = file.path;
    button.setAttribute('aria-selected', String(index === active));
    button.onclick = () => { active = index; renderFileTabs(); renderInspector(); };
    return button;
  }));
  host.hidden = tab === 'derived' || tab === 'export' || (draft?.files.length ?? 0) < 2;
}

function renderInspectorTabs(): void {
  element('inspector-tabs').replaceChildren(...INSPECTOR_TABS.map(item => {
    const button = node('button', '', item.label);
    button.type = 'button';
    button.setAttribute('aria-selected', String(item.id === tab));
    button.onclick = () => { tab = item.id; renderInspector(); };
    return button;
  }));
}

function renderInspector(): void {
  renderInspectorTabs();
  renderFileTabs();
  for (const [id, panel] of Object.entries(panels)) panel.hidden = id !== tab;
  if (tab === 'form') renderFormPanel();
  else if (tab === 'json') editor.value = currentFile()?.text ?? '';
  else if (tab === 'derived') renderDerived();
  else renderExport();
}

// ── Properties form ──────────────────────────────────────────────────────────

function renderFormPanel(): void {
  const host = panels.form, file = currentFile();
  if (!file || !draft) { host.replaceChildren(node('p', 'de-dim', 'Open a package from the catalog.')); return; }
  const schema = schemaFor(file.name);
  let root: Record<string, unknown>;
  try { root = JSON.parse(file.text) as Record<string, unknown>; }
  catch { host.replaceChildren(node('p', 'de-dim', `${file.name} is not valid JSON. Fix it on the JSON tab.`)); return; }
  if (!schema || !root || typeof root !== 'object') { host.replaceChildren(node('p', 'de-dim', 'No form for this file; edit it on the JSON tab.')); return; }
  const owner = draft;
  const memory = formMemory.get(file.path) ?? new Map<string, string>();
  formMemory.set(file.path, memory);
  const ctx: FormContext = {
    root, memory,
    options: path => path === 'construction' ? constructionIds(owner) : undefined,
    // Read on every draw, so a redraw after a section edit shows the freshly compiled plan.
    get resolvedFootprint() { return subject?.kind === 'building' && fileKind(file.name) === 'building' ? subject.definition.footprint : undefined; },
    commit(structural) {
      normalizeFile(file.name, root);
      file.text = pretty(root);
      syncDraftId();
      scheduleParse();
      if (structural) renderForm(body, schema, ctx);
    },
  };
  const body = node('div', 'de-form');
  const tools = node('div', 'de-form-tools');
  if (fileKind(file.name) === 'building' && !owner.files.some(item => fileKind(item.name) === 'construction')) {
    const custom = node('button', '', 'CUSTOM MATERIAL PALETTE');
    custom.type = 'button';
    custom.title = 'Copy the referenced construction preset into this package so its materials can be edited';
    custom.onclick = () => {
      try {
        const next = addConstructionFile(owner, String(root.construction), ALL_BUILDING_FILES);
        draft = next;
        active = next.files.length - 1;
        renderInspector();
        scheduleParse();
      } catch (error) { showIssues([error instanceof Error ? error.message : String(error)]); }
    };
    tools.append(custom);
  }
  host.replaceChildren(tools, body);
  renderForm(body, schema, ctx);
  shownFootprint = JSON.stringify(ctx.resolvedFootprint);
  refreshFootprint = () => {
    if (JSON.stringify(ctx.resolvedFootprint) === shownFootprint) return;
    shownFootprint = JSON.stringify(ctx.resolvedFootprint);
    renderForm(body, schema, ctx);
  };
}

/** Set by the open Properties form: redraws it when a parse changed the compiled footprint. */
let refreshFootprint: (() => void) | undefined;
let shownFootprint: string | undefined;

/** The draft follows the id typed into its primary file, so the parse finds it. */
function syncDraftId(): void {
  if (!draft) return;
  const suffix = draft.kind === 'vehicle' ? '.vehicle.json' : '.building.json';
  const primary = draft.files.find(file => file.name.endsWith(suffix));
  try {
    const id = primary && (JSON.parse(primary.text) as { id?: unknown }).id;
    if (typeof id === 'string' && id) draft.id = id;
  } catch { /* reported by the parse */ }
  element('draft-title').textContent = `${draft.kind} · ${draft.id}${origin ? '' : ' · unsaved draft'}`;
}

// ── Parse, validate, show ────────────────────────────────────────────────────

function showIssues(issues: readonly string[]): void {
  issuesList.replaceChildren(...issues.map(issue => node('li', '', issue.replace(/^\.\/\S+ \([^)]*\): /, ''))));
  issuesList.hidden = issues.length === 0;
}

function scheduleParse(): void {
  window.clearTimeout(debounce);
  debounce = window.setTimeout(() => { void applyParse(); }, 220);
}

function describe(found: Subject): string {
  if (found.kind === 'vehicle') { const v = found.definition; return `✓ ${v.id} · ${v.name} · ${v.family} · ${v.parts.length} parts`; }
  const a = found.definition;
  return `✓ ${a.id} · ${a.label} · ${a.w}×${a.d}×${a.floors} · ${a.construction.id}`;
}

async function applyParse(): Promise<void> {
  if (!draft) return;
  result = parseDraft(draft, ALL_BUILDING_FILES);
  if (!result.ok) {
    status.textContent = `✗ ${result.issues.length} issue${result.issues.length === 1 ? '' : 's'} — the view shows the last valid version`;
    status.dataset.state = 'error';
    showIssues(result.issues);
    if (tab === 'export') renderExport();
    return;
  }
  subject = result.subject;
  status.textContent = describe(subject);
  status.dataset.state = 'ok';
  showIssues([]);
  syncSubjectControls();
  if (tab === 'form') refreshFootprint?.();
  try {
    viewport ??= await bootViewport();
    viewport.setSubject(subject, reframe);
    reframe = false;
  } catch (error) {
    status.textContent = `✗ could not build the lot: ${error instanceof Error ? error.message : String(error)}`;
    status.dataset.state = 'error';
  }
  if (tab === 'derived') renderDerived();
  if (tab === 'export') renderExport();
}

async function bootViewport(): Promise<Viewport> {
  const made = await Viewport.boot(element('preview-host'));
  made.onStatus = showLotStatus;
  return made;
}

function showLotStatus(lot: ViewportStatus): void {
  const share = lot.total ? ` · ${lot.standing}/${lot.total} cells standing` : '';
  lotStatusLine.textContent = `zoom ${lot.zoom.toFixed(2)}${share}${lot.notes.length ? ` · ${lot.notes.join(' · ')}` : ''}`;
  if (lot.mode !== 'smash') return;
  const pct = lot.total ? Math.round(lot.standing / lot.total * 100) : 100;
  element('smash-hud').textContent = `$${Math.round(lot.cash ?? 0)} · ${pct}% standing · ${(lot.speed ?? 0).toFixed(1)} u/s · ${lot.rubble ?? 0} rubble · ${(lot.seconds ?? 0).toFixed(1)} s`;
}

/** Controls that depend on what is open: floor list, vehicle-only and building-only tools. */
function syncSubjectControls(): void {
  const floors = subject?.kind === 'building' ? subject.definition.floors : 0;
  const select = element<HTMLSelectElement>('view-floor');
  const wanted = viewport?.view.maxFloor ?? 99;
  select.replaceChildren(new Option('all', '99'), ...Array.from({ length: floors }, (_, floor) => new Option(String(floor), String(floor))));
  select.value = String(wanted < floors ? wanted : 99);
  if (viewport && select.value === '99' && wanted !== 99) viewport.update({ maxFloor: 99 });
  const vehicle = subject?.kind === 'vehicle';
  for (const id of ['view-turn-left', 'view-turn-right']) {
    const button = element<HTMLButtonElement>(id);
    button.disabled = !vehicle;
    button.title = vehicle ? 'Turn the vehicle a quarter turn' : 'Buildings have one drawn facing: the game renders only their south and east walls';
  }
  element('view-facing').textContent = vehicle ? `${((viewport?.view.facing ?? 0) % 4 + 4) % 4 * 90}°` : 'S+E';
  element('variant-wrap').hidden = !vehicle;
  for (const id of ['view-roofs', 'view-reveal', 'view-floor', 'preview-climate', 'preview-season']) element<HTMLInputElement>(id).disabled = !!vehicle;
}

// ── Derived (read-only) ──────────────────────────────────────────────────────

function renderDerived(): void {
  const host = panels.derived;
  if (!subject || !viewport?.lot) { host.replaceChildren(node('p', 'de-dim', 'Nothing valid to inspect yet.')); return; }
  host.replaceChildren(...inspectSubject(subject, viewport.lot).map(section => {
    const block = node('section', 'de-derived');
    block.append(node('h3', '', section.title));
    if (section.note) block.append(node('p', 'de-dim', section.note));
    const table = node('dl');
    for (const [label, value] of section.rows) table.append(node('dt', '', label), node('dd', '', value));
    block.append(table);
    return block;
  }));
}

// ── Export ───────────────────────────────────────────────────────────────────

function download(name: string, blob: Blob): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function action(label: string, title: string, run: (button: HTMLButtonElement) => void | Promise<void>, primary = false): HTMLButtonElement {
  const button = node('button', primary ? 'primary' : '', label);
  button.type = 'button';
  button.title = title;
  button.onclick = async () => {
    try { await run(button); }
    catch (error) { button.textContent = `FAILED: ${error instanceof Error ? error.message : String(error)}`.slice(0, 60); }
  };
  return button;
}

async function copyText(button: HTMLButtonElement, text: string): Promise<void> {
  const label = button.textContent ?? '';
  await navigator.clipboard.writeText(text);
  button.textContent = 'COPIED';
  window.setTimeout(() => { button.textContent = label; }, 1200);
}

function renderExport(): void {
  const host = panels.export;
  if (!draft) { host.replaceChildren(node('p', 'de-dim', 'Open a package from the catalog.')); return; }
  const owner = draft, valid = !!result?.ok;
  const verdict = node('p', valid ? 'de-verdict ok' : 'de-verdict bad', valid
    ? 'Validated by the game\'s own package parser. Export writes canonical JSON: schema key order, two-space indent, trailing newline.'
    : 'This draft does not validate. Files can still be downloaded, but the game will reject them as they are.');
  const manifest = node('table', 'de-manifest');
  for (const row of exportManifest(owner)) {
    const line = node('tr');
    line.append(node('td', '', row.kind), node('td', '', row.path), node('td', '', `${row.bytes} B`));
    manifest.append(line);
  }
  const files = node('div', 'de-actions-col');
  files.append(
    action('DOWNLOAD FILES', 'One download per package file, in canonical form', () => { for (const file of canonicalFiles(owner)) download(file.name, new Blob([file.text], { type: 'application/json' })); }, true),
    action('COPY PACKAGE JSON', 'Every file, each under a // name comment', button => copyText(button, packageDump(owner))),
    action('COPY AUTHORING SCRIPT', 'A scripts/author-*.mjs style script that writes these files', button => copyText(button, authoringSnippet(owner))),
    action('DOWNLOAD AUTHORING SCRIPT', `author-${owner.id}.mjs`, () => download(`author-${owner.id}.mjs`, new Blob([authoringSnippet(owner)], { type: 'text/javascript' }))),
  );
  const shots = node('div', 'de-actions-col');
  const preview = node('img', 'de-thumb');
  preview.alt = 'Thumbnail preview';
  preview.hidden = !thumbnailUrl;
  if (thumbnailUrl) preview.src = thumbnailUrl;
  shots.append(
    action('CAPTURE THUMBNAIL', 'Intact, as authored, in the catalog capture frame (debug/assetCapture.ts)', async () => {
      if (!subject) throw new Error('nothing valid to capture');
      const blob = await captureThumbnail(subject, viewport?.view.variant ?? 0);
      if (thumbnailUrl) URL.revokeObjectURL(thumbnailUrl);
      thumbnailUrl = URL.createObjectURL(blob);
      preview.src = thumbnailUrl;
      preview.hidden = false;
      download(`${owner.id}.thumb.png`, blob);
    }),
    action('SNAPSHOT CURRENT VIEW', 'The viewport as drawn now, with its cutaway and damage state', async () => {
      if (!viewport) throw new Error('no view yet');
      download(`${owner.id}.view.png`, await viewport.snapshot());
    }),
    preview,
  );
  host.replaceChildren(verdict, node('h3', '', 'Files'), manifest, files, node('h3', '', 'Thumbnail'), shots);
}

// ── Viewport controls ────────────────────────────────────────────────────────

function bindViewControls(): void {
  const climate = element<HTMLSelectElement>('preview-climate'), season = element<HTMLSelectElement>('preview-season');
  climate.append(new Option('as authored', ''), ...CLIMATE_IDS.map(id => new Option(CLIMATES[id].label, id)));
  season.append(...SEASONS.map(id => new Option(seasonLabel(id), id)));
  season.value = 'summer';
  climate.onchange = () => viewport?.update({ climateId: climate.value });
  season.onchange = () => viewport?.update({ season: isSeasonId(season.value) ? season.value : 'summer' });
  element('view-fit').onclick = () => viewport?.fit();
  element('view-zoom-in').onclick = () => viewport?.zoomBy(1.25);
  element('view-zoom-out').onclick = () => viewport?.zoomBy(0.8);
  const turn = (by: number) => { if (viewport) { viewport.update({ facing: ((viewport.view.facing + by) % 4 + 4) % 4 }); syncSubjectControls(); } };
  element('view-turn-left').onclick = () => turn(-1);
  element('view-turn-right').onclick = () => turn(1);
  const roofs = element<HTMLInputElement>('view-roofs'), reveal = element<HTMLInputElement>('view-reveal'), floor = element<HTMLSelectElement>('view-floor');
  roofs.onchange = () => viewport?.update({ roofs: roofs.checked });
  reveal.onchange = () => viewport?.update({ reveal: reveal.checked });
  floor.onchange = () => viewport?.update({ maxFloor: Number(floor.value) });
  const variant = element<HTMLSelectElement>('view-variant');
  variant.onchange = () => viewport?.update({ variant: Number(variant.value) });

  const layers = element('view-layers');
  const toggle = (label: string, checked: boolean, change: (on: boolean) => void): HTMLElement => {
    const wrap = node('label', 'de-check');
    const box = node('input');
    box.type = 'checkbox';
    box.checked = checked;
    box.onchange = () => change(box.checked);
    wrap.append(box, ` ${label}`);
    return wrap;
  };
  layers.append(node('b', '', 'Layers'));
  for (const layer of VIEW_LAYERS) layers.append(toggle(layer, true, on => { if (viewport) viewport.update({ layers: { ...viewport.view.layers, [layer]: on } }); }));
  layers.append(node('b', '', 'Overlays'));
  for (const overlay of VIEW_OVERLAYS) layers.append(toggle(overlay, false, on => { if (viewport) viewport.update({ overlays: { ...viewport.view.overlays, [overlay]: on } }); }));
  layers.append(toggle('vehicle part mounts', false, on => viewport?.update({ parts: on })));

  const damage = element<HTMLInputElement>('view-damage');
  const showDamage = () => {
    const stage = DAMAGE_STAGES[Number(damage.value)] ?? 'intact';
    element('view-damage-label').textContent = DAMAGE_LABELS[stage];
    element('view-time').textContent = `t+${((viewport?.view.extraSteps ?? 0) / 60).toFixed(1)}`;
  };
  damage.oninput = () => {
    viewport?.update({ damage: DAMAGE_STAGES[Number(damage.value)] ?? 'intact', extraSteps: 0 });
    showDamage();
  };
  element('view-advance').onclick = () => { viewport?.advance(30); showDamage(); };
}

// ── Test Smash ───────────────────────────────────────────────────────────────

function setMode(mode: 'edit' | 'smash'): void {
  if (!viewport || !subject) return;
  if (mode === 'smash') viewport.startSmash(); else viewport.stopSmash();
  const smash = viewport.mode === 'smash';
  element('mode-edit').setAttribute('aria-selected', String(!smash));
  element('mode-smash').setAttribute('aria-selected', String(smash));
  element('toolbar-edit').hidden = smash;
  element('toolbar-smash').hidden = !smash;
  document.body.classList.toggle('smashing', smash);
}

function bindModes(): void {
  element('mode-edit').onclick = () => setMode('edit');
  element('mode-smash').onclick = () => setMode('smash');
  element('smash-exit').onclick = () => setMode('edit');
  element('smash-reset').onclick = () => { viewport?.resetSmash(); element('preview-host').querySelector('canvas')?.focus(); };
  window.addEventListener('keydown', event => {
    if (viewport?.mode !== 'smash' || (event.target instanceof Element && event.target.closest('input, select, textarea'))) return;
    if (event.key === 'Escape') setMode('edit');
    else if (event.key.toLowerCase() === 'r') viewport.resetSmash();
  });
}

// ── Top bar ──────────────────────────────────────────────────────────────────

function bindTopBar(): void {
  element('clone-draft').onclick = () => {
    if (!draft) return;
    const id = element<HTMLInputElement>('clone-id').value.trim() || nextDraftId(draft.id);
    origin = '';
    setDraft(cloneDraft(draft, id));
    renderCatalog();
  };
  const input = element<HTMLInputElement>('file-input');
  element('load-files').onclick = () => input.click();
  input.onchange = async () => {
    const picked = await Promise.all([...(input.files ?? [])].map(async file => ({ name: file.name, text: await file.text() })));
    input.value = '';
    if (!picked.length) return;
    try {
      origin = '';
      setDraft(draftFromFiles(picked));
      renderCatalog();
    } catch (error) { showIssues([error instanceof Error ? error.message : String(error)]); }
  };
  element<HTMLInputElement>('catalog-search').oninput = () => renderCatalog();
  editor.oninput = () => {
    const file = currentFile();
    if (!file) return;
    file.text = editor.value;
    syncDraftId();
    scheduleParse();
  };
}

element('site-footer').innerHTML = siteFooterMarkup();
bindViewControls();
bindModes();
bindTopBar();
renderCatalog();
const first = catalog.find(item => item.id === 'porch-house') ?? catalog[0];
if (first) openItem(first);

const workspace = element('asset-workspace');
const assetTab = () => {
  document.body.prepend(workspace);
  history.replaceState(null, '', '/designer/');
  document.title = 'Asset Editor · PERMIT DENIED';
  viewport?.render();
};
async function mapTab() {
  if (!navigator.onLine) {
    status.textContent = 'Designer needs an internet connection.';
    return;
  }
  if (viewport?.mode === 'smash') setMode('edit');
  try {
    const { showMap } = await import('./maps/designerMap');
    workspace.remove();
    const url = new URL(location.href);
    url.searchParams.set('tab', 'map');
    history.replaceState(null, '', url);
    document.title = 'Map Editor · PERMIT DENIED';
    await showMap(assetTab);
  } catch (err) {
    document.querySelector('.map-editor')?.remove();
    assetTab();
    showIssues([String(err)]);
  }
}
element('open-map').onclick = () => void mapTab();
element('save-to-map').onclick = async () => {
  if (!draft) return;
  const result = parseDraft(draft);
  if (!result.ok) {
    showIssues(result.issues);
    return;
  }
  const current = draft;
  if (catalog.some((item) => item.kind === current.kind && item.id === current.id)) {
    showIssues(['Clone the asset with a new ID first. That keeps your version alongside the original.']);
    element('clone-id').focus();
    return;
  }
  try {
    const { addPackage } = await import('./maps/storage');
    await addPackage(structuredClone(current));
    await mapTab();
  } catch {
    showIssues(['Could not save this package locally. Check browser storage.']);
  }
};
if (new URLSearchParams(location.search).get('tab') === 'map') void mapTab();
