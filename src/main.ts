import "./style.css";
import { boot } from "./game/Game";
import { initPrivacy } from './privacy/privacy';
import { registerGamePwa } from './pwa/register';

const lab = import.meta.env.DEV && new URLSearchParams(location.search).has('lab');
if (!lab) registerGamePwa();
const customMap = new URLSearchParams(location.search).get('map');
if (customMap) {
  initPrivacy();
  void import('./maps/play').then(({ bootMap }) => bootMap(customMap));
} else if (new URLSearchParams(location.search).get('capture') === '1') {
  void import('./debug/assetCapture').then(({ bootAssetCapture }) => bootAssetCapture());
} else if (import.meta.env.DEV && lab) {
  void (async () => {
    // Resolve Villa presets before countyLab snapshots the test profile.
    const query = new URLSearchParams(location.search);
    if (query.get('lab') === 'villa' && query.has('miracle')) {
      const { prepareVillaLab } = await import('./debug/villaPresets');
      prepareVillaLab(query);
      history.replaceState(history.state, '', '?' + query + location.hash);
    }
    const { isolateLab } = await import('./debug/countyLab');
    isolateLab();
    initPrivacy();
    void boot();
  })();
} else { initPrivacy(); void boot(); }
