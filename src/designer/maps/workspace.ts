import { BIOME_IDS } from '../../world/biomes';
import { SEASONS, WEATHER_CONDITIONS } from '../../world/season';
import { blank, mapSlugs, openBundledMap, SIZES, type Size } from '../../maps/document';
import { download } from './storage';
import { button, choice, field, node, setDrawer } from './ui';
import type { Editor } from './editor';

function rules(e: Editor, body: HTMLElement) {
  const r = e.doc.rules;
  const title = node('input');
  title.value = e.doc.name;
  title.maxLength = 120;
  title.onchange = () => e.change('rename', (d) => (d.name = title.value.trim() || d.name));
  const number = (key: 'seconds' | 'cash', label: string, max: number, min = 0) => {
    const input = node('input');
    input.type = 'number';
    input.min = String(min);
    input.max = String(max);
    input.value = String(r[key]);
    input.onchange = () => {
      if (input.value && input.checkValidity()) e.change(label, () => (r[key] = input.valueAsNumber));
      else input.value = String(r[key]);
    };
    return field(label, input);
  };
  const mode = choice(
    ['sandbox', 'challenge'] as const,
    r.mode,
    (x) => e.change('mode', () => (r.mode = x)),
    'Game mode',
  );
  mode.options[1].text = 'Time Challenge';
  body.append(field('Town name', title), field('Mode', mode));
  if (r.mode === 'challenge') body.append(number('seconds', 'County clock · seconds', 86400, 1));
  const suggested = Math.round(e.scene.total * 0.6);
  body.append(
    number('cash', 'Cash target', 1e10),
    button(
      'Suggested target  ·  $' + suggested.toLocaleString(),
      () => e.change('suggested target', () => (r.cash = suggested)),
      'me-light',
      '60% of available salvage',
    ),
    field(
      'Theme',
      choice(BIOME_IDS, r.biome, (x) => e.change('biome', () => (r.biome = x)), 'Biome'),
    ),
    field(
      'Season',
      choice(SEASONS, r.season, (x) => e.change('season', () => (r.season = x)), 'Season'),
    ),
    field(
      'Weather',
      choice(WEATHER_CONDITIONS, r.weather, (x) => e.change('weather', () => (r.weather = x)), 'Weather'),
    ),
    field(
      'Starting dozer',
      choice(
        ['Tier 1', 'Tier 2', 'Tier 3'],
        'Tier ' + r.tier,
        (x) => e.change('dozer tier', () => (r.tier = Number(x.slice(-1)) as 1 | 2 | 3)),
        'Starting dozer',
      ),
    ),
  );
}
export function filePanel(e: Editor, body: HTMLElement) {
  const error = (err: unknown) => e.message(err instanceof Error ? err.message : String(err));
  const picker = node('input');
  picker.type = 'file';
  picker.accept = '.json,application/json';
  picker.hidden = true;
  picker.onchange = () => {
    if (picker.files?.[0]) void e.importFile(picker.files[0]);
  };
  if (e.drawer === 'rules') return rules(e, body);
  if (e.drawer === 'recover' && e.recovery) {
    const previous = e.recovery;
    body.append(
      node('p', 'me-sub', 'A local draft of ' + previous.doc.name + ' is available in this browser.'),
      button(
        'Resume draft',
        () => {
          try {
            e.requestOpen(previous.doc, previous.link, previous.changed);
          } catch (err) {
            error(err);
          }
        },
        'me-light',
      ),
      button('Keep the open map', () => {
        e.recovery = undefined;
        e.select();
      }),
    );
    return;
  }
  if (e.drawer === 'export') {
    let embed = true;
    body.append(
      node(
        'p',
        'me-sub',
        'One map file. Embed your custom packages to share with another player, or keep IDs for a project with its own assets.',
      ),
      choice(
        ['Embed custom assets', 'Reference by ID'],
        'Embed custom assets',
        (x) => (embed = x === 'Embed custom assets'),
        'Custom assets',
      ),
      button('Download JSON', () => download(e.doc, embed, e.local), 'me-light'),
      node(
        'p',
        'me-sub',
        'To add a game link, place this JSON in src/content/custom/ and build. The filename gives the link its name.',
      ),
      node('code', 'me-mono', 'mill-creek.json → /?map=mill-creek'),
    );
    return;
  }
  if (e.drawer === 'new') {
    let size: Size = 32;
    const start = (generate: boolean) => {
      const doc = blank(size, generate ? 'New district' : 'New town');
      if (generate) {
        doc.baseSeed = Math.floor(Math.random() * 2147483646) + 1;
        doc.pins.start = { kind: 'spawn', x: 17, y: 17, turn: 0 };
      }
      try {
        e.requestOpen(doc);
      } catch (err) {
        error(err);
      }
    };
    body.append(
      choice(
        SIZES.map((x) => x + ' × ' + x),
        '32 × 32',
        (x) => (size = parseInt(x) as Size),
        'Size',
      ),
      node('p', 'me-sub', 'Start with empty land or generate streets and buildings. You can edit either town.'),
      button('Blank map', () => start(false)),
      button('Generate town', () => start(true), 'me-light'),
    );
    return;
  }
  body.append(
    button('New map', () => setDrawer(e, 'new'), 'me-light'),
    button('Map library', () => e.showLibrary('map')),
    ...(e.link ? [button('Version history', () => e.showVersions(e.link!.id))] : []),
    button('Save map', () => e.saveMap()),
    button('Save as copy', () => e.saveMap(true)),
    button('Capture neighborhood', () => e.startCapture()),
    picker,
    button('Open JSON…', () => picker.click()),
    button('Export map…', () => setDrawer(e, 'export')),
    button('Level rules', () => setDrawer(e, 'rules')),
    node('h3', '', 'Bundled maps'),
  );
  if (e.recovery) body.prepend(button('Resume ' + e.recovery.doc.name, () => setDrawer(e, 'recover')));
  for (const slug of mapSlugs) {
    const url = new URL('/?map=' + encodeURIComponent(slug), location.href);
    const link = node('a', 'me-link', 'Play ↗');
    link.href = url.href;
    link.target = '_blank';
    link.rel = 'noopener';
    const actions = node('div', 'me-actions');
    actions.append(
      button(
        'Edit',
        () =>
          void openBundledMap(slug)
            .then((doc) => e.requestOpen(doc))
            .catch(error),
      ),
      link,
      button('Copy link', async () => {
        try {
          await navigator.clipboard.writeText(url.href);
          e.message('Game link copied.');
        } catch {
          // Some mobile and local network browsers only allow manual copying.
          const field = actions.querySelector('input') ?? node('input');
          field.readOnly = true;
          field.value = url.href;
          field.setAttribute('aria-label', 'Game link for ' + slug);
          field.style.flexBasis = '100%';
          actions.append(field);
          field.select();
          e.message('Select and copy the link below.');
        }
      }),
    );
    body.append(node('strong', 'me-mono', slug), actions);
  }
}
export function viewPanel(e: Editor, body: HTMLElement) {
  const debug = e.view.renderer.debug;
  function flip(label: string, on: boolean, apply: (value: boolean) => void) {
    const b = button(label, () => {
      apply(!on);
      e.view.renderer.invalidate();
      e.view.draw();
      e.refresh();
    });
    b.setAttribute('aria-pressed', String(on));
    body.append(b);
  }
  flip('Ground floor only', debug.maxFloor === 0, (v) => {
    debug.maxFloor = v ? 0 : 99;
    if (v) debug.roofs = false;
  });
  flip('Hide roofs', !debug.roofs, (v) => (debug.roofs = !v));
  flip('Show road paths', e.paths, (v) => (e.paths = v));
  flip('Show grid', e.grid, (v) => (e.grid = v));
  flip('Drivable area', e.reach, (v) => (e.reach = v));
  body.append(
    button('Show all floors', () => {
      debug.maxFloor = 99;
      debug.roofs = true;
      e.view.renderer.invalidate();
      e.view.draw();
      e.refresh();
    }),
  );
}
export function showHelp(body: HTMLElement) {
  for (const [name, text] of [
    [
      'Build a contract',
      'Choose Assets and tap the map to place one. Drop Demolish on a building. Change the clock and cash goal under the town name.',
    ],
    [
      'Keep your work',
      'Save a named map with Ctrl+S. Use Ctrl+Shift+S for a copy. In Library, choose Neighborhoods and drag a rectangle to capture a block. Rotate with R before placing.',
    ],
    [
      'Move around',
      'Scroll or pinch to zoom. Pan with two fingers, the middle button or Space + drag. Press G to frame the town.',
    ],
    [
      'Work quickly',
      'R turns a piece. I picks a surface or asset. Shift repeats a stamp. Alt frees a prop from the grid. Ctrl+Z undoes, Ctrl+Y redoes.',
    ],
    [
      'Shape the land',
      'Raise or lower a stroke. Shift levels to its starting height. Drag roads across water for a crossing.',
    ],
    [
      'Test Smash',
      'Drive with WASD or arrows. Hold Space for the blade. Q arms a charged blade and Shift boosts. Stop or Escape returns to the draft.',
    ],
  ])
    body.append(node('strong', '', name), node('p', 'me-sub', text));
}
