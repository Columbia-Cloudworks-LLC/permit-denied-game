/**
 * The Controls and About pages: static text the title screen does not need to start. The operator
 * menu imports this module on first visit, which keeps it out of the initial JS.
 */
import { MENU_LABELS as L } from '../game/menuLabels';
import { version } from '../../package.json';

function bindings(title: string, rows: string[][]): string {
  return `<h2>${title}</h2><dl class="control-list">${rows.map(([action, ...keys]) =>
    `<div><dt>${keys.map(key => `<kbd>${key}</kbd>`).join(' ')}</dt><dd>${action}</dd></div>`).join('')}</dl>`;
}

export const CONTROLS_HTML = `<div class="desk-manual">
${bindings('Drive', [
  ['Forward / reverse', 'W', 'S', '↑', '↓'], ['Steer', 'A', 'D', '←', '→'],
  ['Power blade · hold', 'Space'], ['Blade attachment', 'Q'], ['Auxiliary attachment', 'Shift'],
])}
${bindings('Site', [
  ['Skip celebration', 'Esc', 'Enter'], ['Cash out in overtime · hold', 'C'],
  ['Pause / resume', 'Esc'], [L.restart, 'R'], [L.newLayout, 'N'],
  ['Rebuild proving ground in Home Yard', 'T'], ['Sound', 'M'],
])}
<h2>Survival</h2><p>Leave the red circles to dodge incoming fire. Wreck the responding vehicles to stop them. Break walls and machinery near the dozer so SCRAP can collect parts and weld your armor back on. Engine damage lasts for the run.</p>
<h2>Touch</h2><p>Drag the left stick to steer. Release to coast. Hold Power Blade to push, then release to finish the push.</p>
<p class="fine-print">Above 65% heat or track stress, release the blade or back off rubble. In Sandbox the gauges are advisory.</p></div>`;

/** `publisher` is the nameplate link the menu footer already carries. */
export function aboutHtml(publisher: string): string {
  return `<dl class="credits-list"><div><dt>Publisher</dt><dd>${publisher}</dd></div><div><dt>Website</dt><dd><a href="https://columbiacloudworks.com" target="_blank" rel="noopener noreferrer">columbiacloudworks.com ↗</a></dd></div><div><dt>Contact</dt><dd><a href="mailto:nicholas.king@columbiacloudworks.com">nicholas.king@columbiacloudworks.com</a></dd></div><div><dt>Game</dt><dd><a href="https://permitdenied.app" target="_blank" rel="noopener noreferrer">permitdenied.app ↗</a></dd></div><div><dt>GitHub</dt><dd><a href="https://github.com/Columbia-Cloudworks-LLC/permit-denied-game" target="_blank" rel="noopener noreferrer">permit-denied-game ↗</a></dd></div><div><dt>Version</dt><dd>${version}</dd></div>
    <div><dt>Road atlas</dt><dd><button type="button" data-nav="cities">${L.cities} <span aria-hidden="true">→</span></button></dd></div></dl><details class="license-notices"><summary>Third-party software notices</summary><pre></pre></details>`;
}
