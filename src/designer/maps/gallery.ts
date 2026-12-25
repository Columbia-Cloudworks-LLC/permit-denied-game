import { mapSlugs, openBundledMap, readMap } from '../../maps/document';
import { resolveLayout } from '../../maps/layout';
import type { Editor } from './editor';
import { button, choice, node } from './ui';
import { download, downloadJSON, portable } from './storage';
import { readNeighborhood, starterBlocks } from './neighborhood';
import { Thumbnails } from './thumbnail';
import { openTimeline } from './timeline';
import {
  describeItem,
  favorite,
  isBlock,
  listCards,
  loadItem,
  removeItem,
  saveItem,
  serialize,
  type Card,
  type LibraryItem,
  type Section,
} from './shelf';

function labeled(label: string, text: string, onClick: () => void, cls = '') {
  const b = button(text, onClick, cls);
  b.setAttribute('aria-label', label);
  b.title = label;
  return b;
}
const link = (c: Card) => ({ id: c.id, version: c.version });
const size = (c: Card) => c.cols + ' × ' + c.rows;
const details = (c: Card) =>
  size(c) +
  '  ·  ' +
  (c.kind === 'map' ? (c.mode === 'challenge' ? 'Time Challenge' : 'Sandbox') : c.count + ' objects');
const displayDate = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});
function picture(src: string, title: string) {
  const image = node('img', 'ml-photo');
  image.alt = 'Isometric preview of ' + title;
  image.src = src;
  return image;
}
export function mountGallery(e: Editor, root: HTMLElement, cancel: () => void) {
  const dialog = node('dialog', 'ml-dialog');
  dialog.setAttribute('aria-label', 'Map library');
  const error = node('div', 'ml-error');
  error.setAttribute('role', 'alert');
  const main = node('section', 'ml-main');
  root.append(dialog);
  let section: Section = 'map',
    query = '',
    starred = false,
    order = 'Recent',
    busy = false,
    generation = 0;
  let thumbnails: Thumbnails | undefined;
  const renderer = () => (thumbnails ??= new Thumbnails(e));
  const ready = new Map<string, { card: Card; item: LibraryItem }>();
  let pendingRecovery = e.recovery?.changed ? e.recovery : undefined;
  function show(title: string, compact = false) {
    dialog.setAttribute('aria-label', title);
    if (!dialog.open) {
      cancel();
      e.inLibrary = true;
      dialog.showModal();
    }
    generation++;
    dialog.classList.remove('history-view');
    dialog.classList.toggle('compact', compact);
    const header = node('header', 'ml-head');
    const titles = node('div', 'ml-titles');
    titles.append(node('small', 'ml-kicker', 'PERMIT DENIED  /  DESIGNER'), node('h2', '', title));
    header.append(
      titles,
      labeled(
        'Close library',
        '×',
        () => {
          if (!busy) close();
        },
        'ml-close',
      ),
    );
    error.textContent = '';
    main.replaceChildren();
    dialog.replaceChildren(header, error, main);
    dialog.scrollTop = 0;
    header.querySelector('button')?.focus({ preventScroll: true });
  }
  function close() {
    if (pendingRecovery) {
      try {
        e.open(pendingRecovery.doc, pendingRecovery.link, true);
        pendingRecovery = undefined;
      } catch (err) {
        report(err);
        return;
      }
    }
    generation++;
    if (dialog.open) dialog.close();
    e.inLibrary = false;
    e.view.overlay.focus();
    e.view.redrawOverlay();
  }
  function report(err: unknown) {
    error.textContent = err instanceof Error ? err.message : 'Could not open the library. Check local storage.';
    if (!dialog.open) e.message(error.textContent);
  }
  async function attempt(task: () => Promise<void>) {
    if (busy) return;
    busy = true;
    error.textContent = '';
    main.inert = true;
    try {
      await task();
    } catch (err) {
      report(err);
    } finally {
      main.inert = false;
      busy = false;
    }
  }
  dialog.oncancel = (ev) => {
    ev.preventDefault();
    if (!busy) close();
  };
  dialog.onkeydown = (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's') ev.preventDefault();
  };
  dialog.onclick = (ev) => {
    const r = dialog.getBoundingClientRect();
    if (
      !busy &&
      ev.target === dialog &&
      (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom)
    )
      close();
  };
  function persistName(c: Card, changed = false) {
    if (e.doc.name !== c.name) e.change('rename', (d) => (d.name = c.name));
    e.track(link(c), changed);
  }
  function present(entry: LibraryItem, card: Card, copy = false, current = !card.id, afterSave?: () => void) {
    const block = isBlock(entry);
    const editing = !!card.id && !copy;
    const heading = editing
      ? 'Rename ' + (block ? 'neighborhood' : 'map')
      : copy
        ? 'Save as copy'
        : block
          ? 'Save neighborhood'
          : 'Save map';
    show(heading, true);
    const form = node('form', 'ml-form');
    const label = node('label', 'ml-label', block ? 'Neighborhood name' : 'Map name');
    const name = node('input');
    name.name = 'name';
    name.autocomplete = 'off';
    name.required = true;
    name.maxLength = 120;
    name.value = copy ? entry.name.slice(0, 115) + ' copy' : entry.name;
    label.append(name);
    const summary = node('p', 'ml-caption', details(card));
    form.append(picture(card.thumbnail, entry.name), summary, label);
    const pins = node('input');
    pins.type = 'checkbox';
    const count = Object.keys(entry.pins).length;
    if (current && block && count) {
      const row = node('label', 'ml-check');
      row.append(
        pins,
        node('span', '', 'Include ' + count + (count === 1 ? ' objective or note' : ' objectives and notes')),
      );
      form.append(row);
    }
    if (current)
      form.append(
        node(
          'p',
          'ml-caption',
          block
            ? 'Only whole objects are included. Each town keeps its own dozer start.'
            : 'Saved in this browser. The recovery draft stays separate.',
        ),
      );
    const buttons = node('div', 'ml-actions');
    const submit = button(
      editing ? 'Rename' : copy ? 'Save copy' : block ? 'Save neighborhood' : 'Save map',
      () => {},
      'me-light',
    );
    submit.type = 'submit';
    buttons.append(
      button(current ? 'Cancel' : 'Back', () => (current ? close() : browse())),
      submit,
    );
    form.append(buttons);
    form.onsubmit = (event) => {
      event.preventDefault();
      const text = name.value.trim();
      if (!text) {
        report(Error('Give it a name.'));
        name.focus();
        return;
      }
      void attempt(async () => {
        const result = { ...entry, name: text };
        if (isBlock(result) && current && !pins.checked) result.pins = {};
        const saved = await saveItem(result, card.thumbnail, card.count, editing ? link(card) : undefined);
        if (current && !block) {
          persistName(saved);
          if (afterSave) {
            afterSave();
            return;
          }
          close();
          e.message('Saved ' + saved.name + ' in My Maps');
          return;
        }
        if (editing && e.link?.id === saved.id && e.link.version === card.version) {
          if (e.doc.name === entry.name) persistName(saved, e.changed);
          else e.track(link(saved), true);
        }
        if (current && block) e.select();
        section = saved.kind;
        query = '';
        starred = false;
        browse();
      });
    };
    main.append(form);
    requestAnimationFrame(() => {
      if (name.isConnected) {
        name.focus();
        name.select();
      }
    });
  }
  function save(copy = false, afterSave?: () => void) {
    if (e.playing || busy) return;
    const item = portable(e.doc, true, e.local);
    try {
      const thumb = renderer().snapshot(item, e.scene);
      const count = Object.keys(e.layout.objects).length;
      if (!copy && e.link) {
        const current = e.link;
        const original = e.doc;
        const before = serialize(item);
        void attempt(async () => {
          const saved = await saveItem(item, thumb, count, current);
          if (e.doc === original && e.link === current) {
            e.track(link(saved), serialize(portable(e.doc, true, e.local)) !== before);
            if (afterSave && !e.changed) {
              afterSave();
              return;
            }
            e.message('Updated ' + saved.name);
          }
        });
      } else present(item, describeItem(item, thumb, count), copy, true, afterSave);
    } catch (err) {
      report(err);
    }
  }
  e.saveMap = save;
  // Every replacement path goes through the same decision, including drops and bundled examples.
  e.requestOpen = (item, source, changed = false) => {
    const fromLibrary = dialog.open;
    const open = () => {
      try {
        e.open(item, source, changed);
        close();
      } catch (err) {
        report(err);
      }
    };
    if (!e.changed) {
      open();
      return;
    }
    const reopening = !!source && source.id === e.link?.id;
    show('Open ' + item.name + '?', true);
    const form = node('div', 'ml-form');
    form.append(
      node('p', '', e.doc.name + ' has unsaved edits. Opening ' + item.name + ' will replace this draft.'),
      node(
        'p',
        'ml-caption',
        reopening
          ? 'Save these edits as a separate map before reopening the saved version.'
          : 'Save your edits to My Maps first to keep both designs.',
      ),
    );
    const buttons = node('div', 'ml-decide');
    const keep = button(reopening ? 'Save copy and open' : 'Save and open', () => save(reopening, open), 'me-light');
    buttons.append(
      keep,
      button('Cancel', () => (fromLibrary ? browse() : close())),
      button('Discard and open', open, 'me-delete'),
    );
    form.append(buttons);
    main.append(form);
    requestAnimationFrame(() => keep.focus());
  };
  e.showVersions = (id) => {
    if (e.playing || busy) return;
    show('Version history');
    dialog.classList.add('history-view');
    const token = generation;
    const heading = dialog.querySelector('.ml-head')!;
    heading.insertBefore(
      button(
        '← Library',
        () => {
          if (!busy) browse();
        },
        'vh-back',
      ),
      heading.lastElementChild,
    );
    void attempt(() =>
      openTimeline({
        e,
        id,
        main,
        renderer: renderer(),
        attempt,
        report,
        alive: () => dialog.open && token === generation,
        copy: (item, card) => present(item, card, true, false),
        done: close,
      }),
    );
  };
  e.importFile = async (file: File) => {
    const library = e.inLibrary;
    await attempt(async () => {
      if (file.size > 64_000_000) throw Error('Choose a smaller JSON file.');
      const raw = await file.text();
      const block = JSON.parse(raw)?.kind === 'neighborhood';
      if (!block && !library) {
        e.requestOpen(readMap(raw), undefined, true);
        return;
      }
      const item = block ? readNeighborhood(raw) : portable(readMap(raw), true, e.local);
      const thumb = renderer().snapshot(item);
      const count = isBlock(item) ? Object.keys(item.objects).length : Object.keys(resolveLayout(item).objects).length;
      const card = describeItem(item, thumb, count);
      section = card.kind;
      query = '';
      starred = false;
      if ((await listCards()).some((c) => c.kind === card.kind && c.name.toLowerCase() === card.name.toLowerCase())) {
        present(item, card, true, false);
        return;
      }
      await saveItem(item, thumb, count);
      browse();
    });
  };
  e.showCapture = (b) => {
    try {
      present(b, describeItem(b, renderer().snapshot(b)));
    } catch (err) {
      report(err);
    }
  };
  function confirm(title: string, text: string, action: string, run: () => void, destructive = false) {
    show(title, true);
    const panel = node('div', 'ml-form');
    const actions = node('div', 'ml-actions');
    actions.append(button('Cancel', browse), button(action, run, destructive ? 'me-delete' : 'me-light'));
    panel.append(node('p', '', text), actions);
    main.append(panel);
  }
  const fetchItem = (c: Card) => (c.starter ? Promise.resolve(structuredClone(ready.get(c.id)!.item)) : loadItem(c));
  function use(c: Card) {
    void attempt(async () => {
      const item = await fetchItem(c);
      if (isBlock(item)) {
        if (Math.max(item.cols, item.rows) > e.doc.size) throw Error('This block needs a larger town.');
        close();
        e.startStamp(item);
        return;
      }
      e.requestOpen(item, c.starter ? undefined : link(c));
    });
  }
  function manage(c: Card) {
    show(c.name, true);
    const panel = node('div', 'ml-form');
    panel.append(picture(c.thumbnail, c.name), node('p', 'ml-caption', details(c)));
    const options = node('div', 'ml-options');
    const edit = (copy: boolean) => void attempt(async () => present(await fetchItem(c), c, copy));
    if (!c.starter && c.kind === 'map') panel.append(button('Version history', () => e.showVersions(c.id), 'ml-open'));
    if (!c.starter) options.append(button('Rename', () => edit(false)));
    options.append(
      button('Duplicate', () => edit(true)),
      button(
        'Export JSON',
        () =>
          void attempt(async () => {
            const item = await fetchItem(c);
            downloadJSON(item.name, serialize(item), isBlock(item) ? '.neighborhood.json' : '.json');
          }),
      ),
    );
    if (!c.starter)
      options.append(
        button(
          'Delete',
          () =>
            confirm(
              'Delete ' + c.name + '?',
              'This removes the saved ' +
                (c.kind === 'map' ? 'map and all its versions' : 'neighborhood') +
                ' from this browser. Other maps and the current canvas will stay intact.',
              'Delete permanently',
              () =>
                void attempt(async () => {
                  await removeItem(c);
                  if (e.link?.id === c.id) e.track(undefined, true);
                  browse();
                }),
              true,
            ),
          'me-delete',
        ),
      );
    panel.append(options, button('Back to library', browse));
    main.append(panel);
  }
  function cardView(c: Card, redraw: () => void) {
    const card = node('article', 'ml-card');
    const cover = labeled((c.kind === 'map' ? 'Open ' : 'Place ') + c.name, '', () => use(c), 'ml-cover');
    cover.append(picture(c.thumbnail, c.name));
    card.append(cover);
    if (!c.starter) {
      const star = labeled(
        (c.favorite ? 'Unfavorite ' : 'Favorite ') + c.name,
        c.favorite ? '★' : '☆',
        () =>
          void attempt(async () => {
            c.favorite = await favorite(c);
            redraw();
          }),
        'ml-star',
      );
      star.setAttribute('aria-pressed', String(c.favorite));
      card.append(star);
    }
    const tag = c.starter ? (c.kind === 'map' ? 'Bundled' : 'Starter') : e.link?.id === c.id ? 'Editing' : '';
    if (tag) card.append(node('span', 'ml-tag', tag));
    const info = node('div', 'ml-info');
    const title = node('h3', '', c.name);
    title.title = c.name;
    info.append(title, node('p', 'ml-caption', details(c)));
    if (!c.starter) info.append(node('time', 'ml-time', displayDate.format(c.updated)));
    const actions = node('div', 'ml-row');
    actions.append(
      button(c.kind === 'map' ? 'Open' : 'Place', () => use(c), 'ml-open'),
      ...(!c.starter && c.kind === 'map'
        ? [labeled('Version history for ' + c.name, 'History', () => e.showVersions(c.id), 'vh-card-button')]
        : []),
      labeled('Manage ' + c.name, '•••', () => manage(c), 'ml-more'),
    );
    info.append(actions);
    card.append(info);
    return card;
  }
  function browse() {
    show('Library');
    const token = generation;
    const controls = node('div', 'ml-controls');
    const tabs = node('div', 'ml-tabs');
    for (const kind of ['map', 'neighborhood'] as const) {
      const tab = button(kind === 'map' ? 'My Maps' : 'Neighborhoods', () => {
        if (section !== kind) {
          section = kind;
          query = '';
          starred = false;
          browse();
        }
      });
      tab.setAttribute('aria-pressed', String(kind === section));
      tabs.append(tab);
    }
    const block = section === 'neighborhood';
    const pick = node('input');
    pick.type = 'file';
    pick.hidden = true;
    pick.accept = '.json,application/json';
    pick.onchange = () => {
      const file = pick.files?.[0];
      pick.value = '';
      if (!file) return;
      void e.importFile(file);
    };
    controls.append(
      tabs,
      pick,
      button('Import JSON', () => pick.click()),
      button(
        block ? '+ Capture neighborhood' : e.link ? 'Save as copy' : '+ Save map',
        () => {
          if (block) {
            close();
            e.startCapture();
          } else save(!!e.link);
        },
        'me-light',
      ),
    );
    const filters = node('div', 'ml-filters');
    const search = node('input');
    search.type = 'search';
    search.placeholder = window.innerWidth < 640 ? 'Search…' : block ? 'Search neighborhoods' : 'Search maps';
    search.setAttribute('aria-label', block ? 'Search neighborhoods' : 'Search maps');
    search.value = query;
    const favorites = button(
      '★ Favorites',
      () => {
        starred = !starred;
        render();
      },
      'ml-favorites',
    );
    const sort = choice(
      ['Recent', 'Name', 'Size'],
      order,
      (x) => {
        order = x;
        render();
      },
      'Sort library',
    );
    filters.append(search, favorites, sort);
    const list = node('div', 'ml-list');
    const footer = node(
      'div',
      'ml-footer',
      block
        ? 'Choose a block to place it. Use Capture neighborhood to save your own.'
        : 'Saved in this browser · Export JSON to take a map with you.',
    );
    main.append(controls, filters, list, footer);
    const entries: Card[] = [];
    let loading = true;
    function render() {
      if (token !== generation) return;
      favorites.setAttribute('aria-pressed', String(starred));
      const found = entries.filter(
        (c) => (!starred || c.favorite) && c.name.toLowerCase().includes(query.trim().toLowerCase()),
      );
      const saved = found
        .filter((c) => !c.starter)
        .sort((a, b) =>
          order === 'Name'
            ? a.name.localeCompare(b.name)
            : order === 'Size'
              ? b.cols * b.rows - a.cols * a.rows
              : b.updated - a.updated,
        );
      list.replaceChildren();
      const group = (title: string, items: Card[]) => {
        if (!items.length) return;
        const row = node('div', 'ml-grid');
        row.append(...items.map((c) => cardView(c, render)));
        list.append(node('h3', 'ml-section', title + '  ·  ' + items.length), row);
      };
      group(block ? 'Your neighborhoods' : 'Saved maps', saved);
      if (!saved.length && !block && !starred && !query && !e.link) {
        const draft = node('article', 'ml-draft');
        const text = node('div');
        text.append(
          node('small', 'ml-kicker', 'CURRENT DRAFT'),
          node('h3', '', e.doc.name),
          node('p', 'ml-caption', 'Save a snapshot to start your collection.'),
        );
        draft.append(
          text,
          button('Save to My Maps', () => save(), 'ml-open'),
        );
        list.append(draft);
      }
      group(
        block ? 'Starter neighborhoods' : 'Bundled maps',
        found.filter((c) => c.starter),
      );
      if (!list.childElementCount)
        list.append(
          node(
            'p',
            'ml-empty',
            loading
              ? 'Loading library…'
              : starred
                ? 'No favorites here yet. Star a saved item to find it here.'
                : 'No matches. Try another name.',
          ),
        );
    }
    search.oninput = () => {
      query = search.value;
      render();
    };
    render();
    const load = async () => {
      try {
        entries.push(...(await listCards()).filter((c) => c.kind === section));
      } catch (err) {
        if (token === generation) report(err);
      }
      if (token !== generation) return;
      render();
      const starters = block ? starterBlocks() : [];
      const keys = block ? starters.map((b) => 'block:' + b.name) : mapSlugs.map((s) => 'map:' + s);
      for (const [i, id] of keys.entries()) {
        if (token !== generation) return;
        if (!ready.has(id)) {
          await new Promise(requestAnimationFrame);
          if (token !== generation) return;
          try {
            const item = block ? starters[i] : await openBundledMap(mapSlugs[i]);
            if (token !== generation) return;
            const thumb = renderer().snapshot(item);
            const card = { ...describeItem(item, thumb), id, starter: true };
            ready.set(id, { item, card });
          } catch (err) {
            if (token === generation) report(err);
            continue;
          }
        }
        entries.push(ready.get(id)!.card);
        render();
      }
      loading = false;
      render();
    };
    void load().catch((err) => {
      if (token === generation) report(err);
    });
  }
  if (pendingRecovery) {
    const pending = pendingRecovery;
    show('Resume editing?', true);
    const panel = node('div', 'ml-form');
    const controls = node('div', 'ml-decide');
    const resume = button('Resume draft', close, 'me-light');
    controls.append(
      resume,
      button('Download draft', () => download(pending.doc, true, e.local)),
      button(
        'Discard draft',
        () => {
          pendingRecovery = undefined;
          e.open(e.doc);
          e.flush();
          close();
        },
        'me-delete',
      ),
    );
    panel.append(
      node('p', '', pending.doc.name + ' has unsaved edits in this browser.'),
      node(
        'p',
        'ml-caption',
        'Resume where you left off or download a backup. Discarding replaces the draft with ' +
          e.doc.name +
          '. Your named maps stay in the library.',
      ),
      controls,
    );
    main.append(panel);
    resume.focus();
  }
  e.showLibrary = (page = 'map') => {
    section = page;
    query = '';
    starred = false;
    browse();
  };
}
