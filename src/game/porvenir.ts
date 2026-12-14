import { emptyRenewal, renewalTotal, type Renewal } from './renewal';
import { industry, propertyName, worksStories } from './porvenirWorks';
import { sharedCareer } from './career';
import { sharedCountyProgress } from './countyProgress';
import { records, TROPHIES } from './recordBook';
import { brandById } from '../world/regionalCatalog';
import { postcard } from '../render/postcard';
import { notices, volumes } from './porvenirPress';
import { hometownHistory, townLedger, type PorvenirVisit } from './porvenirProgress';
import './porvenir.css';

export { visitPorvenir, type PorvenirVisit } from './porvenirProgress';

type Section = 'news' | 'museum' | 'board' | 'works';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, cls?: string) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

function button(label: string, run: () => void) {
  const node = el('button', label);
  node.type = 'button';
  node.onclick = run;
  return node;
}

function masthead() {
  const header = el('header');
  header.innerHTML = `<svg viewBox="0 0 270 54" aria-hidden="true" fill="currentColor">
    <circle fill="#b84429" cx="134" cy="32" r="25"/>
    <path d="M0 51l22-4 3-8h16v-5h11v-9h14v21h4V33h18v4h11v5h14v-7h9v-5h-4l16-9 16 9h-4v5h8v8h8V26h13v6h12v9h21V30h11v15h9v-7h18v10l24 3z"/>
    <path fill="#f5ebcf" d="M125 30h8v12h-8zm11 0h8v12h-8zM56 29h6v4h-6zm111 2h4v5h-4zm45 4h4v5h-4z"/>
    <path fill="none" stroke="currentColor" stroke-width="2" d="M27 41L20 16m0 0q-9-7-16 5 6-6 16-5-1-9-10-11 8 6 10 11Q24 3 33 7q-7 0-13 9 11-5 17 3-11-5-17-3Q9 20 12 29q1-8 8-13zm177-1-7 30 14-19h-13l12 18-5-29M132 22v-6"/>
    <path d="M186 7l11-5 10 5v10l-10 6-11-6zM131 15h8l-7-4z"/></svg>`;
  header.append(el('h2', 'La Voz de Villa Porvenir'));
  return header;
}

function press(page: HTMLElement, visit: PorvenirVisit, renewal: Renewal) {
  const picker = el('div', undefined, 'vp-strip');
  const paper = el('section');
  page.append(masthead(), picker, paper);
  const issue = el('select');
  issue.setAttribute('aria-label', 'Town archive');
  volumes.slice(0, visit.stage).forEach(({ title }, i) => issue.add(new Option('Vol. ' + (i + 1) + ' · ' + title, String(i + 1))));
  issue.value = String(visit.stage);
  picker.append(el('span', 'Inés Leal  /  Editor'), issue, el('span', '1 copy per cab'));
  function print() {
    const stage = Number(issue.value);
    const current = stage === visit.stage;
    const articles = volumes[stage - 1].stories;
    const lead = current && !visit.opening ? [0, 2, 3, 4, 5][((visit.edition || 1) - 1) % 5] : 0;
    const order = [lead, 1, ...articles.map((_, i) => i).filter(i => i !== lead && i !== 1)];
    paper.replaceChildren();
    if (current && visit.delivery) {
      paper.append(el('div', 'Special delivery  •  ' + visit.delivery + ' arrives at the yard. Rafa signs for it with a clean thumb.', 'vp-wire'));
    }
    const columns = el('div', undefined, 'vp-paper');
    const local = current ? worksStories(renewal) : [];
    for (const [desk, headline, story] of [...local, ...order.map(i => articles[i])]) {
      const article = el('article');
      article.append(el('small', desk), el('h3', headline), el('p', story));
      columns.append(article);
    }
    paper.append(columns);
    if (current) paper.append(el('footer', notices[visit.event] ?? 'Today in the plaza • Open to all.'));
  }
  issue.onchange = print;
  print();
}

function museum(page: HTMLElement, visit: PorvenirVisit, renewal: Renewal) {
  const profile = sharedCareer().profile;
  const progress = sharedCountyProgress();
  const history = hometownHistory(profile, progress);
  const book = records.data;
  const stats = el('div', undefined, 'vp-stats');
  page.append(el('small', 'Obras Públicas  /  Villa Porvenir'),
    el('h2', visit.stage < 4 ? 'The workshop collection' : 'Museo de Maquinaria'), stats);
  for (const [value, label] of [
    [history.districts, 'Districts'], [history.places.length, 'Stops'], [history.finales, 'Capitols'],
    [history.upgrades, 'Upgrades'],
  ] as const) {
    const stat = el('div');
    stat.append(el('b', value.toLocaleString('en-US')), el('small', label));
    stats.append(stat);
  }

  if (renewal.key) {
    const plaque = el('div', undefined, 'vp-award');
    plaque.append(el('small', 'Llave de la Ciudad  /  Municipal collection'), el('h3', 'Key to the City'),
      el('p', 'Presented by Mayor Vera in recognition of extraordinary service to local trades.'));
    page.append(plaque);
  }
  const featured = el('section', undefined, 'vp-exhibit');
  const plates = el('div', undefined, 'vp-plates');
  const best = Object.entries(book.records).sort((a, b) => b[1].payout - a[1].payout);
  page.append(featured);
  if (!history.plates.length) {
    featured.append(el('h3', 'Your first plate goes here.'), el('p', 'Clear a district in Time Challenge. Each new region sends a plate, and every capitol adds a seal.'));
  } else {
    page.append(el('small', 'License plates  /  ★ Capitol seal'), plates);
    for (const region of history.plates) {
      const sites = history.places.filter(site => site.regionId === region.id);
      const complete = progress.isCleared(region.id, 7);
      const plate = button(region.postal + (complete ? ' ★' : ''), () => {
        for (const item of plates.children) item.setAttribute('aria-pressed', String(plate === item));
        const info = el('div');
        info.append(el('small', region.country + '  /  ' + progress.clearedCount(region.id) + ' of 7 districts'), el('h3', region.name));
        const selector = el('select');
        selector.setAttribute('aria-label', 'Completed stops in ' + region.name);
        for (const site of sites) selector.add(new Option(site.name, site.id));
        const record = el('p'), image = el('img');
        function show() {
          const site = sites[selector.selectedIndex];
          if (!site) return;
          const photo = postcard(site);
          const top = best.find(([key]) => key.startsWith(site.id + ':'));
          record.textContent = top ? 'Best payout  •  $' + top[1].payout.toLocaleString('en-US') : 'District ' + site.index + '  •  Cleared';
          const fallback = () => {
            image.onerror = null;
            image.src = photo.fallback;
            image.alt = 'District illustration';
            record.append(el('small', 'District illustration', 'vp-legend'));
          };
          if (photo.version) {
            image.alt = site.name;
            image.onerror = fallback;
            image.src = photo.src;
          } else fallback();
        }
        selector.onchange = show;
        if (sites.length) info.append(selector, record);
        featured.replaceChildren(info);
        if (sites.length) { featured.prepend(image); show(); }
      });
      plate.prepend(el('small', region.name));
      plate.setAttribute('aria-label', region.name + (complete ? ' with capitol seal' : ''));
      plates.append(plate);
    }
    const selected = history.plates.findIndex(r => visit.delivery === r.id + ' plate' || visit.delivery === r.name + ' capitol seal');
    (plates.children[Math.max(selected, 0)] as HTMLButtonElement).click();
  }

  const cabinet = el('div', undefined, 'vp-cabinet');
  const collection = (title: string, items: string[], empty: string) => {
    const shelf = el('article');
    shelf.append(el('small', title), el('p', items.join('  •  ') || empty));
    cabinet.append(shelf);
  };
  collection('Illinois souvenirs', book.souvenirs.map(key => TROPHIES[key]), 'Try a side job in Illinois. Look for the fair ribbon and the little cow.');
  collection('Salvaged signs', profile.brandTrophies.map(id => brandById(id)?.label ?? id), 'Bring back a storefront sign from a paying run.');
  collection('Shop ledger', ['$' + profile.lifetimeEarnedCash.toLocaleString('en-US') + ' earned', 'Range tier ' + profile.cosmetics.yardTier,
    profile.lifetimeCellsDestroyed.toLocaleString('en-US') + ' cells cleared'], '');
  page.append(cabinet);
}

function board(page: HTMLElement, visit: PorvenirVisit) {
  page.append(el('small', 'Avisos  /  Public notices'), el('h2', 'Tablón de anuncios'));
  const noticesBoard = el('div', undefined, 'vp-board');
  page.append(noticesBoard);
  function note(title: string, body: string) {
    const n = el('article');
    n.append(el('h3', title), el('p', body));
    noticesBoard.append(n);
    return n;
  }
  note('Today in town', notices[visit.event] ?? 'The plaza is open.');
  note('Works department  •  ' + visit.stage + '/5', volumes[visit.stage - 1].title + '. ' + [
    'A first district clear will bring new work to the yard.',
    'Try three different districts and put your earnings to work at the shop.',
    'Clear a capitol or take the business to another region.',
    'Two complete regional campaigns will bring the mayor’s plans to life.',
    'The mayor wants to know whether your machine can hold a very large pair of scissors.',
  ][visit.stage - 1]);
  if (visit.delivery) note('Receiving slip', visit.delivery + '  •  Signed for at the yard. Your collection is in the museum.');
  note('Lost & found', 'One folding chair marked “Don’t take this one.” Claim at the third-base line.');
  const card = note('Correo', 'A postcard is pinned face down. The stamp has no value printed on it.');
  const reveal = () => card.replaceChildren(el('small', 'Postmark illegible'), el('p', '“Save us two seats. We’ll be there the day before yesterday.”'), el('p', 'The photograph shows this board. The card is already pinned to it.'));
  if (!visit.preview && townLedger.discovered('card:bleachers')) reveal();
  else card.append(button('Turn over', () => {
    reveal();
    if (!visit.preview && !townLedger.discover('card:bleachers')) card.append(el('small', 'Kept for this session'));
  }));
  if (visit.stage >= 4) note('From the archives', 'A clipping has surfaced announcing the opening of our new post office. It is addressed to the old one. Neither building has moved.');
}

function works(page: HTMLElement, _visit: PorvenirVisit, s: Renewal) {
  page.append(el('small', 'Municipal report  /  Villa Porvenir'), el('h2', 'The Economic Miracle'),
    el('div', industry[s.level - 1] + '  •  ' + s.level + '/5', 'vp-wire'));
  const total = renewalTotal(s);
  const pending = Object.keys(s.pending ?? {});
  const stats = el('div', undefined, 'vp-stats');
  for (const [value, label] of [
    [total, 'Projects'], [s.openings ?? 0, 'Reopened'], [s.peak ?? 0, 'Best visit'], [s.longest ?? 0, 'Quiet streak'],
  ] as const) {
    const stat = el('div');
    stat.append(el('b', value.toLocaleString('en-US')), el('small', label));
    stats.append(stat);
  }
  page.append(stats);
  if (s.stored === false) page.append(el('small', 'Rebuilding history kept for this session only.'));
  page.append(el('p', 'Major projects · ' + (s.majorProjects ?? 0) + '   /   New requests · ' + pending.length, 'vp-tally'));
  if (total) page.append(el('p', 'Mayor’s estimate · ' + (total * 3 + (s.majorProjects ?? 0) * 5).toLocaleString('en-US')
    + ' construction jobs. Includes one person to hold the other end of each ribbon.', 'vp-estimate'));
  const table = el('table', undefined, 'vp-register');
  const row = (...cells: string[]) => {
    const tr = table.insertRow();
    for (const value of cells) tr.append(el(tr.rowIndex === 0 ? 'th' : 'td', value));
  };
  row('Property', 'Orders', 'Status');
  const ids = [...new Set([...Object.keys(s.lots), ...pending])].sort((a, b) =>
    (s.lots[b]?.count ?? 0) - (s.lots[a]?.count ?? 0) || a.localeCompare(b));
  for (const id of ids) {
    const lot = s.lots[id];
    row(propertyName(id), String(lot?.count ?? 0), pending.includes(id) ? 'Requested'
      : ({ work: 'Rebuilding', open: 'Reopened', ready: 'In service' })[lot.phase]);
  }
  if (ids.length) {
    const ledger = el('details');
    ledger.append(el('summary', 'Property register  •  ' + ids.length + ' addresses'), table);
    page.append(ledger);
  } else page.append(el('p', 'No projects on file. The crew is down to the last two clues in the crossword.'));
  const clips = el('div', undefined, 'vp-paper');
  for (const [desk, title, story] of worksStories(s, true)) {
    const clipping = el('article');
    clipping.append(el('small', desk), el('h3', title), el('p', story));
    clips.append(clipping);
  }
  page.append(clips);
}

let active: HTMLDialogElement | undefined;

export function dismissPorvenir(): void {
  active?.close();
}

/** A native modal isolates drive keys and keeps focus in the reading room. */
export function openPorvenir(visit: PorvenirVisit, close: () => void, section: Section = 'news', renewal: Renewal = emptyRenewal()): void {
  if (active) return;
  const dialog = active = el('dialog', undefined, 'vp-reader');
  dialog.setAttribute('aria-label', 'Villa Porvenir');
  const nav = el('nav');
  const page = el('div', undefined, 'vp-page');
  page.tabIndex = 0;
  const tabs = { news: press, museum, board, works };
  function select(key: Section) {
    for (const tab of nav.querySelectorAll('button[data-page]')) tab.setAttribute('aria-pressed', String(tab.getAttribute('data-page') === key));
    page.replaceChildren();
    if (visit.stored === false) page.append(el('small', 'Town history kept for this session only.'));
    tabs[key](page, visit, renewal);
    page.scrollTop = 0;
  }
  for (const [key, name] of [['news', 'News'], ['works', 'Works'], ['museum', 'Museum'], ['board', 'Board']] as const) {
    const tab = button(name, () => select(key));
    tab.dataset.page = key;
    nav.append(tab);
  }
  nav.append(button('Close ×', dismissPorvenir));
  dialog.append(nav, page);
  dialog.onkeydown = event => event.stopPropagation();
  dialog.onclose = () => {
    dialog.remove();
    active = undefined;
    close();
  };
  select(section);
  document.body.append(dialog);
  dialog.showModal();
}
