import { OTTAWA_ID } from '../game/nationalCapital';
import type { RunReport } from '../game/rewards';
import type { Best } from '../game/recordBook';
import type { Destination } from '../world/destinations';
import { regionById } from '../world/regions';
import { postcard } from './postcard';
import './receipt.css';

interface Receipt {
  site: Destination;
  run: Best;
  cleared: number;
  stored: boolean;
  record: boolean;
  totals?: import('../game/countyProgress').ClearStats;
  discovery?: string;
  trophy?: string;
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

export function displayReceipt(panel: HTMLElement, report: RunReport, receipt: Receipt) {
  const { site, run, record, trophy, discovery, cleared, stored, bonus } = receipt;
  const { arcade, won, sound, eligible } = report;
  if (!arcade) return;
  const austin = site.id === 'gn-4671654' && arcade.job === 'standard';
  const chicago = site.id === 'gn-4887398' && arcade.job === 'standard';
  const summary = document.createElement('div');
  summary.className = 'county-receipt';
  const line = (text: string, tag = 'span') => {
    const element = document.createElement(tag);
    element.textContent = text;
    summary.append(element);
  };
  const region = regionById(site.regionId)!.name;
  if (site.id === OTTAWA_ID) {
    line('Ottawa · Right of Passage','strong');
    if (won) line('The canal is open. Your pass is ready for pickup in Gatineau.');
  } else if (site.regionId === 'US-DC') {
    line('Washington, D.C. · Local Experience Required', 'strong');
    if (won && report.streetPlate) line('Perfect preservation · J ST NW', 'b');
  } else line(`${site.name}, ${region} · ${chicago ? 'It’s Still Sears' : arcade.title} · ${cleared}/7`, 'strong');
  if (site.id === 'gn-5128581' && arcade.job === 'standard' && won) {
    line('Three jobs finished · Bid still unopened', 'b');
    line('Your request to remove the sidewalk shed has been closed. Inspector could not locate shed.');
  }
  if (site.id === 'gn-4699066' && arcade.job === 'standard' && won) {
    line('Feasibility study complete · Three sites cleared', 'b');
    line('Your driveway permit is still under review.');
  }
  if (austin && won) {
    line('3 references supplied · Approved vendor status DENIED', 'b');
    line('All available work went to existing partners. Please reapply next year.');
  }
  if (receipt.totals) {
    const {structures, payout, seconds} = receipt.totals;
    line(`First clears · ${structures} structures · $${payout.toLocaleString('en-US')} · ${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`, 'b');
  }
  if (!won && arcade.status) line(arcade.status);
  const log = panel.querySelector('.field-log');
  if (log) {
    const stats = document.createElement('div');
    stats.textContent = `${run.multiplier}× peak · ${run.streak} in a row · ${run.structures} down`;
    log.append(stats);
    line(`${run.score.toLocaleString('en-US')} pts`, 'b');
  } else line(`${run.score.toLocaleString('en-US')} pts · ${run.multiplier}× peak · ${run.streak} in a row · ${run.structures} down`);
  line(`$${run.payout.toLocaleString('en-US')} banked · ${Math.floor(report.elapsed / 60)}:${String(Math.floor(report.elapsed % 60)).padStart(2, '0')} elapsed`);
  if (!eligible) line('Practice · No record filed');
  if (record) line('NEW PERSONAL BEST', 'b');
  if (trophy) line('Delivered to Home Yard · ' + trophy, 'b');
  if (bonus) line(`Springfield · +${bonus}s total on the finale clock`, 'b');
  if (!stored) line('Records kept for this session only');
  if (trophy || record || discovery) sound(trophy || discovery ? 'delivery' : 'record');
  const details = panel.querySelector('p')!;
  if (details.classList.contains('list-summary') || (!won && (chicago || arcade.job === 'standard'))) summary.append(details.cloneNode(true));
  details.replaceWith(summary);
  if (discovery && headlines[discovery]) panel.append(clipping(site, headlines[discovery]));
  panel.scrollTop = 0;
}
