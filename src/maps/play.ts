import { openBundledMap } from './document';
import { bindVehicles, catalogFor } from './layout';
import { MapView } from './view';

export async function bootMap(slug: string) {
  const host = document.getElementById('game-root')!;
  host.classList.add('map-stage');
  try {
    const doc = await openBundledMap(slug);
    const catalog = catalogFor(doc.assets);
    bindVehicles(catalog);
    const view = await MapView.boot(host);
    document.title = doc.name + ' · PERMIT DENIED';
    view.play(doc, catalog, () => location.assign('/'));
  } catch (error) {
    const message = document.createElement('p'),
      home = document.createElement('a');
    home.href = '/';
    home.textContent = 'Back to game';
    message.textContent = error instanceof Error ? error.message : 'Could not open this map.';
    host.replaceChildren(message, home);
  }
}
