import { driverCard, dozerWorkshop } from './dozerWorkshop';
import { enable } from './garageTools';
import { siteFooterMarkup } from '../site/chrome';
import { brand, btn, el, filter, heading, icon, row, tabs, toggled } from './ui';
import {
  categories,
  category,
  newAsset,
  newProp,
  props,
  readSubject,
  stock,
  stockCopy,
  title,
  type Category,
} from './documents';
import { type DraftPackage } from './package';
import { captureThumbnail } from './thumbnail';
import { pretty } from './parts';
import { get, loadLibrary } from './maps/storage';

interface Card {
  id: string;
  label: string;
  tags: string;
  category: string;
  draft: () => DraftPackage;
  local?: string;
}
const cards: Card[] = [
  ...stock.map((a) => ({
    id: a.id,
    label: pretty(a.label.toLowerCase()),
    tags: a.tags.join(' '),
    category:
      a.group === 'vehicles'
        ? 'Vehicle'
        : a.group === 'special' || a.tags.includes('landmark')
          ? 'Landmark'
          : 'Building',
    draft: () => (a.group === 'vehicles' ? enable(stockCopy(a.id)) : stockCopy(a.id)),
  })),
  ...props.map((a) => ({
    id: a.id,
    label: pretty(a.id),
    category: 'Prop',
    tags: a.family + ' ' + a.tags.join(' '),
    draft: () => newProp(a.id),
  })),
];
const cache = new Map<string, Blob>();
const queue = new Map<HTMLImageElement, Card>();
let busy = false;
async function drain() {
  if (busy) return;
  busy = true;
  while (queue.size) {
    const [img, card] = queue.entries().next().value!;
    queue.delete(img);
    if (!img.isConnected) continue;
    try {
      let data = card.local
        ? await get<Blob>('picture:' + card.local)
        : cache.get(card.category + ':' + card.id);
      if (!data) {
        const draft = card.local
          ? card.draft()
          : card.category === 'Prop'
            ? newProp(card.id, 'preview-' + card.id)
            : stockCopy(card.id, 'preview-' + card.id);
        data = await captureThumbnail(readSubject(draft));
        if (!card.local) cache.set(card.category + ':' + card.id, data);
      }
      if (img.isConnected) {
        const url = URL.createObjectURL(data);
        img.onload = () => URL.revokeObjectURL(url);
        img.src = url;
      }
    } catch (error) {
      console.warn('Image unavailable for ' + card.label, error);
      img.alt = card.label;
    }
    await new Promise(requestAnimationFrame);
  }
  busy = false;
}
const observer = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    const img = entry.target as HTMLImageElement;
    const card = images.get(img);
    if (entry.isIntersecting && card) {
      queue.set(img, card);
      observer.unobserve(img);
    }
  }
  void drain();
});
const images = new WeakMap<HTMLImageElement, Card>();
export function releasePictures(container: HTMLElement) {
  for (const img of container.querySelectorAll<HTMLImageElement>('img.ad-art')) {
    observer.unobserve(img);
    queue.delete(img);
    images.delete(img);
  }
}
function picture(card: Card) {
  const art = el('img', 'ad-art');
  art.alt = '';
  images.set(art, card);
  observer.observe(art);
  return art;
}
async function locals() {
  const data = await loadLibrary().catch(() => ({}) as Record<string, DraftPackage>);
  return Object.entries(data)
    .reverse()
    .map(([id, draft]) => ({
      id: draft.id,
      label: title(draft),
      tags: 'Saved',
      category: category(draft),
      local: id,
      draft: () => draft,
    }));
}

export interface LibraryActions {
  open: (d: DraftPackage, saved?: boolean) => void;
  pick: () => void;
  map: () => void;
}
export async function library(
  host: HTMLElement,
  a: LibraryActions,
  close: () => void,
  local = false,
  vehicles = false,
) {
  const list = el('div', 'ad-list'),
    header = heading(vehicles ? 'Choose a vehicle' : local ? 'My assets' : 'Clone built-in asset', close);
  const controls = row('ad-filters');
  host.replaceChildren(header, controls, list);
  const data = local ? await locals() : cards;
  let current = vehicles ? 'Vehicle' : 'All',
    term = '';
  function show() {
    const found = data.filter(
      (card) =>
        (current === 'All' || current === card.category) &&
        term
          .split(/\s+/)
          .every((word) => (card.id + ' ' + card.tags + ' ' + card.label).toLowerCase().includes(word)),
    );
    releasePictures(list);
    list.replaceChildren(
      ...found.map((card) => {
        const button = btn('', () => a.open(card.draft(), local), 'ad-thumb', '', card.label);
        button.append(picture(card), el('strong', '', card.label), el('small', '', card.category));
        return button;
      }),
    );
    if (vehicles && term.split(/\s+/).every((word) => 'player bulldozer dozer paint'.includes(word))) {
      list.prepend(
        driverCard(() => {
          releasePictures(list);
          dozerWorkshop(host, () => {
            host.className = 'ad-modal ad-catalog';
            host.replaceChildren(header, controls, list);
            show();
          });
        }),
      );
    }
    if (!list.childElementCount)
      list.append(
        el(
          'p',
          '',
          local && !data.length
            ? 'Save an asset to the catalog to see it here.'
            : 'No matches. Try a shorter name.',
        ),
      );
    list.scrollTop = 0;
  }
  const search = filter(vehicles ? 'Search vehicles' : 'Search by name, type or material', (value) => {
    term = value;
    show();
  });
  const filters = row('ad-chips');
  function chips() {
    filters.replaceChildren(
      ...['All', ...categories].map((c) =>
        toggled(
          btn(c, () => {
            current = c;
            chips();
            show();
          }),
          c === current,
        ),
      ),
    );
  }
  controls.append(search);
  if (!vehicles) controls.append(filters);
  chips();
  show();
  if (!matchMedia('(pointer:coarse)').matches) search.focus();
}
export function welcome(
  host: HTMLElement,
  a: LibraryActions,
  browse: (mine: boolean, vehicles?: boolean) => void,
  back?: () => void,
) {
  const top = row(
    'ad-top',
    brand(),
    tabs(a.map),
    el('div', 'ad-flex'),
    btn('My assets', () => browse(true), '', 'Load'),
  );
  if (back) top.append(btn('Back to draft', back, 'accent', 'Arrow'));
  const intro = row(
    'ad-intro',
    el('div', 'ad-eyebrow', 'Asset workshop'),
    el('h1', '', 'What will you build?'),
    el('p', '', 'Start with a new asset or remix one from the game.'),
  );
  const options = row('ad-new');
  const choice = (kind: Category) => {
    const name = kind === 'Landmark' ? 'Landmark' : kind;
    const b = btn(
      name,
      () => {
        if (kind === 'Vehicle') browse(false, true);
        else a.open(newAsset(kind));
      },
      'ad-option',
      '',
      kind === 'Landmark' ? 'Landmark / Monument' : 'New ' + kind,
    );
    b.prepend(icon(kind));
    b.append(icon('Plus'));
    options.append(b);
  };
  categories.forEach(choice);
  intro.append(
    el('h3', '', 'New asset'),
    options,
    row(
      'ad-links',
      btn('Clone built-in asset', () => browse(false), 'accent', 'Clone'),
      btn('Import JSON', a.pick, '', 'Import'),
    ),
  );
  const sample = row('ad-sample');
  const featured = ['porch-house', 'roadside-diner', 'pickup', 'liberty-statue', 'ranch', 'indoor-mall']
    .map((id) => cards.find((c) => c.id === id))
    .filter((c): c is Card => !!c);
  let idx = 0;
  function slide(step: number) {
    idx = (idx + step + featured.length) % featured.length;
    const card = featured[idx];
    const thumb = picture(card);
    const open = () => a.open(card.draft());
    const turn = btn('', open, 'ad-hero', '', 'Remix ' + card.label);
    turn.append(thumb);
    releasePictures(sample);
    sample.replaceChildren(
      row(
        'ad-featured',
        el('span', 'ad-eyebrow', 'From the catalog'),
        el('small', '', String(idx + 1).padStart(2, '0') + ' / 0' + featured.length),
      ),
      turn,
      row(
        'ad-caption',
        row('ad-name', el('small', '', card.category), el('strong', '', card.label)),
        el('div', 'ad-flex'),
        btn('Remix', open, '', 'Clone'),
        btn('‹', () => slide(-1), 'ad-square', '', 'Previous example'),
        btn('›', () => slide(1), 'ad-square', '', 'Next example'),
      ),
    );
  }
  slide(0);
  const recent = row('ad-recent');
  const content = row('ad-home-content', intro, sample, recent);
  const links = el('footer', 'ad-status');
  links.innerHTML = siteFooterMarkup();
  host.replaceChildren(top, row('ad-home', content), links);
  void locals().then((items) => {
    if (!recent.isConnected) return;
    const shown: Card[] = items.length
      ? items.slice(0, 5)
      : cards
          .filter((c) => ['ranch', 'brick-brewpub', 'pickup', 'liberty-statue', 'indoor-mall'].includes(c.id))
          .slice(0, 5);
    recent.append(
      row(
        'ad-heading',
        el('h3', '', items.length ? 'Saved on this device' : 'Quick remixes'),
        btn(items.length ? 'My assets' : 'Browse all', () => browse(!!items.length), 'link', 'Arrow'),
      ),
      row(
        'ad-deck',
        ...shown.map((card) => {
          const b = btn(card.label, () => a.open(card.draft(), !!card.local), 'ad-quick');
          b.prepend(picture(card));
          return b;
        }),
      ),
    );
  });
}
