import type { LegendRun } from '../sim/legends';
import './legendHud.css';

// Keep a single live status per HUD, independent of camera zoom and scene
// redraws. Text changes only when a step, the clock or the outcome changes.
const panels = new WeakMap<HTMLElement, HTMLElement>();
export function legendHud(root: HTMLElement, run: LegendRun | undefined, top: number) {
  let bar = panels.get(root);
  if (!run?.visible || (!run.contract && !run.animals.length)) {
    if (bar) bar.hidden = true;
    return;
  }
  if (!bar) {
    bar = document.createElement('aside');
    bar.className = 'legend-slip';
    bar.setAttribute('aria-label', 'Local Legends');
    bar.innerHTML = '<small></small><strong></strong><span role="status"></span><i></i>';
    panels.set(root, bar);
    root.appendChild(bar);
  }
  bar.hidden = false;
  const shift = Math.max(8, top + 7) + 'px';
  if (bar.style.top !== shift) bar.style.top = shift;
  if (bar.dataset.state !== run.result) bar.dataset.state = run.result;
  const tag = !run.contract
    ? 'SIGHTING'
    : run.active
      ? Math.ceil(run.remaining) + 's / $' + run.job.reward
      : run.result === 'paid'
        ? 'PAID +$' + run.job.reward
        : 'EXPIRED';
  const rows = [
    'LOCAL LEGENDS / ' + run.region.slice(3) + ' / ' + tag,
    run.contract
      ? run.job.title
      : {
          moth: 'Mothman',
          bigfoot: 'Bigfoot',
          goose: 'Canada geese',
          gator: 'Alligator',
          bison: 'Bison herd',
        }[run.kind],
    run.contract || !run.active ? run.hint : 'Wildlife sighting · Keep your distance',
  ];
  for (let i = 0; i < rows.length; i++) {
    const el = bar.children[i];
    if (el.textContent !== rows[i]) el.textContent = rows[i];
  }
  const pct = Math.round(run.progress * 100) + '%';
  if (bar.style.getPropertyValue('--done') !== pct) bar.style.setProperty('--done', pct);
}
