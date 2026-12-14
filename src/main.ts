import "./style.css";
import { boot } from "./game/Game";
import { initPrivacy } from './privacy/privacy';
import { registerGamePwa } from './pwa/register';

const lab = import.meta.env.DEV && new URLSearchParams(location.search).has('lab');
if (!lab) registerGamePwa();
if (new URLSearchParams(location.search).get('capture') === '1') {
  void import('./debug/assetCapture').then(({ bootAssetCapture }) => bootAssetCapture());
} else if (import.meta.env.DEV && lab) {
  void import('./debug/countyLab').then(({ isolateLab }) => {
    isolateLab();
    initPrivacy();
    void boot();
  });
} else { initPrivacy(); void boot(); }
