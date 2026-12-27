import '../../render/divine.css';
import './record.css';
import people from './portraits.json';
import type { Entry } from './record';

const images = import.meta.glob<string>('./portraits/*.jpg', { query: '?url', import: 'default', eager: true });

const months = 'January February March April May June July August September October November December'.split(' ');

function element<K extends keyof HTMLElementTagNameMap>(tag: K, css = '', text = '') {
  const el = document.createElement(tag);
  if (css) el.className = css;
  if (text) el.textContent = text;
  return el;
}

function link(text: string, url: string) {
  const a = element('a', '', text);
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}

function closeButton(label: string, action: () => void) {
  const button = element('button', 'record-close', '\u00d7');
  button.type = 'button';
  button.setAttribute('aria-label', label);
  button.title = label;
  button.onclick = action;
  return button;
}

function portrait(person: (typeof people)[number]) {
  const wrap = element('span', 'record-portrait');
  const img = element('img');
  img.alt = ''; // The speaker's full name is next to the portrait.
  img.src = images['./portraits/' + person.id + '.jpg'];
  const [x, y, zoom] = person.at;
  img.style.width = zoom * 100 + '%';
  img.style.transform = 'translate(-' + x + '%, -' + y + '%)';
  wrap.append(img);
  return wrap;
}

/** The notification and the pause file use the same excerpt, date and source. */
function entryRow({ place, quote }: Entry, live: boolean) {
  const person = people.find((p) => p.id === quote.by)!;
  const row = element('article', live ? 'divine-message' : 'record-page');
  const bubble = element('div', 'record-words');
  const head = element('header');
  head.append(element('strong', '', person.name), element('small', '', place.replace(/^LOT \d+ /, '')));
  const words = link('\u201c' + quote.text + '\u201d', quote.source);
  words.title = 'Read the source at ' + quote.publisher + ' (opens in a new tab)';
  const foot = element('footer');
  const date = element('time', '', quote.date);
  const [month, year] = quote.date.split(' ');
  date.dateTime = year + '-' + String(1 + months.indexOf(month)).padStart(2, '0');
  const source = element('span', '', quote.publisher + ' \u2197');
  foot.append(date, source);
  words.append(foot);
  bubble.append(head, words);
  row.append(portrait(person), bubble);
  return row;
}

export function notice(entry: Entry, dismiss: () => void) {
  const row = entryRow(entry, true);
  row.querySelector('header')!.append(closeButton('Dismiss quote', dismiss));
  return row;
}

function credits() {
  const box = element('details');
  box.append(
    element('summary', '', 'Photo credits'),
    element('p', '', 'Wikimedia Commons photographs shown in circular frames. Open a name for the original file.'),
  );
  for (const p of people) {
    const credit = element('p');
    const file = link(p.name, p.url);
    file.title = p.title;
    credit.append(file, ' \u00b7 ' + p.artist + ' \u00b7 ', p.terms ? link(p.license, p.terms) : p.license);
    box.append(credit);
  }
  return box;
}

export function archive(history: readonly Entry[]) {
  const book = element('dialog', 'record-book');
  book.setAttribute('aria-labelledby', 'cloud-file-title');
  book.onkeydown = (e) => e.stopPropagation();
  const bar = element('header');
  const title = element('h2', '', 'On the record');
  title.id = 'cloud-file-title';
  bar.append(
    title,
    closeButton('Close quotes', () => book.close()),
  );
  book.append(
    bar,
    element(
      'p',
      '',
      history.length
        ? 'Historical excerpts from this run. Select any quote to read its source in a new tab.'
        : 'Bring down a campus building to uncover a historical quote. Your finds will appear here.',
    ),
  );
  for (const item of [...history].reverse()) book.append(entryRow(item, false));
  book.append(credits());
  return book;
}
