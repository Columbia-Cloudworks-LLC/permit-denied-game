import { JOB_NAMES, type JobKind } from '../game/arcade';
import { records, combine, TROPHIES, type Best } from '../game/recordBook';
import { mysteries } from '../game/rewards';
import { destinationById } from '../world/destinations';

const edition: Record<string, string> = {
  'gn-4243951': 'Gladys the fiberglass cow',
  'gn-4235980': 'Great Grain Avalanche',
  'gn-4915703': 'County Fair',
  'gn-4233813': 'Dead Mall',
  'gn-4887398': 'Chicago Domino Effect',
  'gn-4250542': 'Department of Redundancy Department',
};

export function recordTab(id: string) {
  const clue = mysteries[id];
  const note = records.data.discoveries.includes(id) ? '✓ ' + edition[id] : clue ? '? ' + clue : '';
  return `<details class="dossier-facts record-tab" data-ledger="${id}"><summary>Record book</summary></details>
    ${note ? '<div class="road-clue">' + note + '</div>' : ''}`;
}

function bestLine(scope: string, best: Best) {
  return `<div><b>${scope}</b> · ${best.score.toLocaleString('en-US')} pts · ${best.multiplier}×
    <br>${best.streak} hits · ${best.chains} secondary · ${best.structures} down · $${best.payout.toLocaleString('en-US')}
    ${best.time ? ' · ' + best.time.toFixed(1) + 's' : ''}
    ${best.overtime ? '<br>Overtime · ' + best.overtime.toFixed(1) + 's · $' + (best.extra ?? 0).toLocaleString('en-US') : ''}
    ${best.clearedLots ? '<b> ◆ FULL CLEAR</b>' : ''}</div>`;
}

/** Group on explicit request only. No record scan in the atlas interaction or HUD update loop. */
export function openRecordTab(tab: HTMLDetailsElement) {
  if (!tab.open || tab.querySelector('section')) return;
  const site = destinationById(tab.dataset.ledger!);
  if (!site) return;
  const section = document.createElement('section');
  tab.append(section);
  const book = records.data;
  const groups = new Map<string, { local?: Best; region?: Best; career?: Best }>();
  for (const [key, best] of Object.entries(book.records)) {
    const [id, job, season, weather] = key.split(':');
    const place = destinationById(id);
    if (!place || !Object.hasOwn(JOB_NAMES, job)) continue;
    const label = JOB_NAMES[job as JobKind] + ' · ' + season + ' / ' + weather;
    if (!groups.has(label)) groups.set(label, {});
    const group = groups.get(label)!;
    if (id === site.id) group.local = best;
    if (place.regionId === site.regionId) group.region = combine(group.region, best);
    group.career = combine(group.career, best);
  }
  const discoveries = book.discoveries.map(id => edition[id]).filter(Boolean);
  section.innerHTML = `<div>Discoveries · ${discoveries.join(' / ') || 'None yet'}</div>
    <div>Home Yard · ${book.souvenirs.map(item => TROPHIES[item]).join(' / ') || 'No deliveries yet'}</div>`;
  if (!groups.size) {
    section.append('Finish a Time Challenge to file your first record.');
    return;
  }
  const select = document.createElement('select');
  select.setAttribute('aria-label', 'Job and conditions');
  const rows = document.createElement('div');
  const options = [...groups].sort((a,b) => Number(!!b[1].local) - Number(!!a[1].local));
  for (const [label] of options) {
    const option = document.createElement('option');
    option.textContent = option.value = label;
    select.append(option);
  }
  select.onchange = () => {
    const group = groups.get(select.value)!;
    rows.innerHTML = (group.local ? bestLine('Here', group.local) : 'No local record yet')
      + (group.region ? bestLine(site.regionId.slice(3), group.region) : '')
      + bestLine('Career', group.career!);
  };
  section.append(select, rows);
  select.dispatchEvent(new Event('change'));
}
