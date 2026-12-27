import { MENU_LABELS } from '../../game/menuLabels';

// Only the campus uses this copy and these controls. Keep them with the map chunk.
// The closures read the live state without rebuilding the pause report every frame.
export function createCloudHud(output: () => number, stats: () => [string, string][]) {
  function status() {
    const value = output();
    return value ? 'Slop output ' + value + '%' : 'Offline · Clearwater';
  }
  return {
    objective: 'Cut slop output to zero. Break the racks, cut the power or follow the overhead pipes to the lake. No time limit.',
    get mobileJob() { return 'The Cloud · ' + status(); },
    paint(root: HTMLElement) {
      const name = root.querySelector<HTMLElement>('#hud-level-name')!;
      const landmark = root.querySelector<HTMLElement>('#hud-landmark')!;
      if (name.textContent !== 'THE CLOUD') name.textContent = 'THE CLOUD';
      root.querySelector<HTMLElement>('#hud-campaign-dollars')!.hidden = true;
      const line = status();
      if (landmark.textContent !== line) landmark.textContent = line;
    },
    // Only the fixed labels and simulation values in Campus.report() supply these rows.
    report() {
      const rows = stats().map(([key, value]) => `<div><dt>${key}</dt><dd>${value}</dd></div>`).join('');
      return `<section class="cloud-report"><h3>Clearwater <span>Impact report</span></h3><dl>${rows}</dl></section>`;
    },
    exits: `<button data-menu-action="restart">Restart Map</button><button data-menu-action="title">${MENU_LABELS.mainMenu}</button>`,
  };
}

export type CloudHud = ReturnType<typeof createCloudHud>;
