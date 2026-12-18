import type { RunReport } from '../game/rewards';
import type { Best } from '../game/recordBook';
import { journal, toggleFavorite } from '../game/journal';
import type { Destination } from '../world/destinations';
import { regionById } from '../world/regions';
import { permitDocument } from './permitIntro';
import { postcard } from './postcard';
import './receipt.css';

interface Receipt {
  site: Destination;
  run: Best;
  cleared: number;
  stored: boolean;
  record: boolean;
  finale: boolean;
  discovery?: string;
  trophy?: string;
  next?: Destination;
  bonus: number;
}

const headlines: Record<string, string> = {
  cow: 'Area milk supply now available curbside',
  fair: 'Blue ribbon awarded for outstanding removal',
  office: 'City loses backlog, declares it cleared',
  grain: 'County achieves five-year harvest in seconds',
  mall: 'Food court now offers outdoor seating',
  domino: 'Building files joint claim with neighbors',
};

function photo(site: Destination) {
  const img = new Image();
  img.src = postcard(site).src;
  img.alt = site.name + ' · Atlas photograph';
  img.onerror = () => img.remove();
  return img;
}

function clipping(site: Destination, headline: string) {
  const news = document.createElement('article');
  news.className = 'county-news';
  news.innerHTML = '<div><small></small><strong></strong></div>';
  news.querySelector('small')!.textContent = 'The ' + site.name + ' Register';
  news.querySelector('strong')!.textContent = headline;
  news.prepend(photo(site));
  return news;
}

function invitation(next: Destination, open: RunReport['open']) {
  const card = document.createElement('aside');
  card.className = 'county-invite';
  card.innerHTML = `<div><b></b><div><button>Visit</button><button>Save for later</button><button>Dismiss</button></div></div>`;
  card.prepend(photo(next));
  const [visit, keep, dismiss] = card.querySelectorAll('button');
  const title = card.querySelector('b')!;
  title.textContent = 'Next stop? ' + next.name + ', ' + next.regionId.slice(3);
  visit.onclick = () => open(next.id);
  keep.onclick = () => {
    if (!journal().favorites.has(next.id)) toggleFavorite(next.id);
    title.textContent = '★ Saved in Atlas → Search → Favorites';
    keep.remove();
  };
  dismiss.onclick = () => card.remove();
  return card;
}

// The original title form, pulled out of the last surviving drawer.
function decision(panel: HTMLElement, sound: RunReport['sound']) {
  const drawer = document.createElement('section');
  drawer.className = 'final-drawer';
  drawer.innerHTML = `<button type="button"><span>▣</span> File 01 · Original application <b>Skip ›</b></button>${permitDocument(false)}`;
  const first = drawer.querySelector<HTMLElement>('.permit-stamp')!;
  drawer.querySelector('.permit-verdict')!.remove();
  first.removeAttribute('aria-hidden');
  first.textContent = 'APPROVED';
  const second = first.cloneNode() as HTMLElement;
  second.textContent = 'EXPIRED';
  first.after(second);
  drawer.setAttribute('aria-live', 'polite');
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const stamp = (node: HTMLElement, kind: 'approval' | 'expiry') => {
    if (!drawer.closest('.overlay.show')) return;
    node.classList.add('inked');
    sound(kind);
  };
  const approval = window.setTimeout(() => stamp(first, 'approval'), reduced ? 0 : 650);
  const expiry = window.setTimeout(() => stamp(second, 'expiry'), reduced ? 900 : 1780);
  drawer.querySelector('button')!.onclick = () => {
    clearTimeout(approval);
    clearTimeout(expiry);
    drawer.remove();
    panel.focus();
  };
  panel.prepend(drawer);
}

export function displayReceipt(panel: HTMLElement, report: RunReport, receipt: Receipt) {
  const { site, run, record, trophy, discovery, next, cleared, stored, bonus, finale } = receipt;
  const { arcade, won, sound, eligible } = report;
  if (!arcade) return;
  const heading = panel.querySelector<HTMLElement>('#result-heading')!;
  const chicago = site.id === 'gn-4887398' && arcade.job === 'standard';
  if (won && !chicago) heading.textContent = finale ? 'ILLINOIS CLOSED' : 'JOB COMPLETE';
  const summary = document.createElement('div');
  summary.className = 'county-receipt';
  const line = (text: string, tag = 'span') => {
    const element = document.createElement(tag);
    element.textContent = text;
    summary.append(element);
  };
  const region = regionById(site.regionId)!.name;
  line(`${site.name}, ${region} · ${chicago ? 'It’s Still Sears' : arcade.title} · ${cleared}/7`, 'strong');
  if (!won && arcade.status) line(arcade.status);
  line(`${run.score.toLocaleString('en-US')} pts · ${run.multiplier}× peak · ${run.streak} in a row · ${run.structures} down`);
  line(`$${run.payout.toLocaleString('en-US')} banked · ${Math.floor(report.elapsed / 60)}:${String(Math.floor(report.elapsed % 60)).padStart(2, '0')} elapsed`);
  if (!eligible) line('Practice · No record filed');
  if (record) line('NEW PERSONAL BEST', 'b');
  if (trophy) line('Delivered to Home Yard · ' + trophy, 'b');
  if (bonus) line(`Springfield · +${bonus}s total on the finale clock`, 'b');
  if (!stored) line('Records kept for this session only');
  if (trophy || record || discovery) sound(trophy || discovery ? 'delivery' : 'record');
  const details = panel.querySelector('p')!;
  if (chicago || (!won && arcade.job === 'standard')) summary.append(details.cloneNode(true));
  details.replaceWith(summary);
  if (discovery && headlines[discovery]) summary.after(clipping(site, headlines[discovery]));
  if (next) panel.append(invitation(next, report.open));
  if (finale) decision(panel, sound);
  panel.scrollTop = 0;
}
