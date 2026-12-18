import type { ChicagoMission } from '../game/chicagoMission';
import { FLOOR_Z } from '../game/constants';
import { worldToScreen } from '../world/iso';
import type { WorldRenderer } from './WorldRenderer';

export class ChicagoSigns {
  private readonly layer = document.createElement('div');
  private readonly radio = document.createElement('div');
  private readonly signs;

  constructor(root: HTMLElement, private readonly mission: ChicagoMission) {
    this.layer.className = 'chi-layer';
    this.radio.className = 'chi-radio';
    this.radio.setAttribute('role', 'status');
    this.layer.append(this.radio);
    this.signs = mission.targets.map(target => {
      const sign = document.createElement('div');
      sign.className = 'chi-sign';
      const arrow = document.createElement('i');
      const text = document.createElement('span');
      sign.append(arrow, text);
      this.layer.append(sign);
      return { target, sign, arrow, text };
    });
    root.append(this.layer);
    this.layer.hidden = true;
  }

  remove() { this.layer.remove(); }

  render(view: WorldRenderer, dozer: { x: number; y: number }, playing: boolean) {
    this.layer.hidden = !playing;
    if (!playing) return;
    const message = this.mission.notices[0] ?? (this.mission.down === 2 ? 'OFFICIAL DOZER OF LOWER WACKER TOWING' : '');
    this.radio.hidden = !message;
    if (this.radio.textContent !== message) this.radio.textContent = message;
    const w = window.innerWidth, h = window.innerHeight;
    const compact = w < 700 || h < 520;
    const dx = compact ? 92 : 114, dy = compact ? 38 : 44;
    const left = dx / 2 + 6, right = w - left;
    const top = Math.min(h * .34, (compact ? 105 : 132) + (message ? 18 : 0));
    const bottom = Math.max(top, h - Math.min(h * .32, compact ? 154 : 140));
    const placed: { x: number; y: number }[] = [];
    for (const { target, sign, arrow, text } of this.signs) {
      sign.hidden = target.ready;
      if (target.ready) continue;
      const b = target.building;
      const x = b.x + b.w * b.cellSize / 2, y = b.y + b.d * b.cellSize / 2;
      const peak = worldToScreen(x, y, b.elev + b.floors * FLOOR_Z + 1.2);
      const sx = (peak.x * view.zoom - view.camX) * w / view.viewW + w / 2;
      const roofY = (peak.y * view.zoom - view.camY) * h / view.viewH + h / 2;
      // A skyscraper roof can be above the viewport even when the entrance is south of us.
      const baseY = (worldToScreen(x, y, b.elev).y * view.zoom - view.camY) * h / view.viewH + h / 2;
      const sy = roofY >= top && roofY <= bottom && sx >= left && sx <= right ? roofY : baseY;
      const px = Math.max(left, Math.min(right, sx));
      const py = Math.max(top, Math.min(bottom, sy - dy / 2));
      // Stack competing signs along their edge, falling back to the adjacent row at corners.
      let bx = px, by = py, best = Infinity;
      for (const i of [0, 1, -1, 2, -2]) {
        for (const j of [0, 1, -1, 2, -2]) {
          const ax = px + i * dx, ay = py + j * dy;
          if (ax < left || ax > right || ay < top || ay > bottom) continue;
          if (placed.some(p => Math.abs(p.x - ax) < dx - 1 && Math.abs(p.y - ay) < dy - 1)) continue;
          const cost = (px === left || px === right ? 4 : 1) * i*i + (py === top || py === bottom ? 4 : 1) * j*j;
          if (cost < best) { bx = ax; by = ay; best = cost; }
        }
      }
      placed.push({ x: bx, y: by });
      sign.style.transform = 'translate(' + Math.round(bx) + 'px,' + Math.round(by) + 'px) translate(-50%,-50%)';
      arrow.style.transform = 'rotate(' + Math.atan2(sy - by, sx - bx) + 'rad)';
      const distance = Math.round(Math.hypot(x - dozer.x, y - dozer.y));
      const detail = target.progress === 1 ? 'SETTLING' : distance + 'm · ' + Math.floor(target.progress * 100) + '%';
      const label = target.label + '\n' + detail;
      if (text.textContent !== label) text.textContent = label;
    }
  }
}
