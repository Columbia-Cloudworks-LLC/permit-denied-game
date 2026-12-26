import { journal } from '../game/journal';
import { citySymbol } from './atlasZones';
import { DESTINATIONS } from '../world/destinations';
import type { AtlasState } from './atlasView';
import type { PanZoom } from './atlasPanZoom';

type Box = { x: number; y: number; w: number; h: number };
function overlaps(a: Box, b: Box) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** CSS pixels at rest. The layer moves as a unit until the camera settles. Crowded
 * stops fan out, leaving a hairline to the exact coordinate, even over water. */
export class StopLayer {
  private readonly layer = document.createElement('div');
  private readonly context = document.createElement('canvas').getContext('2d');
  private readonly stops;
  private selection?: string;

  constructor(private viewport: HTMLElement, private camera: PanZoom, state: AtlasState) {
    const region = state.regionId!;
    this.layer.className = 'stop-layer';
    this.stops = DESTINATIONS.filter(site => site.regionId === region).map(site => {
      const button = document.createElement('button');
      const name = document.createElement('span');
      const stem = document.createElement('i');
      const locked = !state.progress.isUnlocked(state.kind, region, site.index, site.id);
      const cleared = state.progress.visited(site.id);
      const played = journal().visits.has(site.id);
      const caption = site.name;
      button.type = 'button';
      button.dataset.stopId = site.id;
      button.dataset.index = String(site.index);
      if (site.primary) button.dataset.district = String(site.index);
      button.title = caption;
      button.className = 'stop-target' + (locked ? ' sealed' : cleared ? ' completed' : '');
      button.setAttribute('aria-label', caption + (locked ? ', locked' : cleared ? ', completed' : played ? ', unfinished' : ''));
      name.className = 'stop-text';
      name.textContent = caption;
      stem.className = 'stop-stem';
      if (!locked) button.insertAdjacentHTML('afterbegin', citySymbol(cleared ? 'rubble' : played ? 'fire' : 'city'));
      button.append(stem, name);
      this.layer.append(button);
      const point = state.atlas.schematic ? state.atlas.regions[region].counties[site.index - 1].label : site.point;
      return { site, point, button, name, stem };
    });
    viewport.append(this.layer);
    camera.decorations = (view, transform) => {
      this.layer.style.transform = transform;
      if (!transform) this.layout(view);
    };
    this.select(state);
  }

  select(state: AtlasState) {
    for (const { site, button } of this.stops) {
      const active = site.index === state.view.selected && (state.view.destinationId ? site.id === state.view.destinationId : site.primary);
      button.setAttribute('aria-pressed', String(active));
      if (active) this.selection = site.id;
    }
    this.layout();
  }

  layout(view = this.camera.view) {
    const w = this.viewport.clientWidth, h = this.viewport.clientHeight;
    if (!w || !h) return;
    const k = Math.min(w / view.w, h / view.h);
    const used: Box[] = [];
    const visible = [];
    const size = Math.max(12, Math.min(18, Math.round(Math.min(w, h) / 36)));
    this.layer.style.setProperty('--type-size', size + 'px');
    if (this.context) this.context.font = 'bold ' + size + 'px Georgia';
    const half = Math.min(w,h) < 360 ? 14 : 17;
    this.layer.style.setProperty('--hit', half * 2 + 'px');
    for (const item of this.stops) {
      const { point, button, stem } = item;
      const px = w / 2 + (point[0] - view.x - view.w / 2) * k;
      const py = h / 2 + (point[1] - view.y - view.h / 2) * k;
      button.hidden = px < 0 || py < 0 || px > w || py > h;
      if (button.hidden) continue;
      let x = px, y = py;
      for (let j = 0; j < 256; j++) {
        const r = j ? half * 2.1 * Math.ceil(j / 12) : 0;
        x = Math.min(w - half, Math.max(half, px + r * Math.cos(j * Math.PI / 6)));
        y = Math.min(h - half, Math.max(half, py + r * Math.sin(j * Math.PI / 6)));
        const box = { x: x - half, y: y - half, w: half*2, h: half*2 };
        if (!used.some(b => overlaps(b, box))) break;
      }
      used.push({ x: x-half, y: y-half, w: half*2, h: half*2 });
      button.style.left = x + 'px';
      button.style.top = y + 'px';
      const length = Math.hypot(px-x, py-y);
      stem.hidden = length < 2;
      stem.style.width = length + 'px';
      stem.style.transform = 'rotate(' + Math.atan2(py-y, px-x) + 'rad)';
      visible.push({ ...item, x, y });
    }
    // Reserve all targets before fitting type. Names never steal a nearby marker.
    const rank = (id: string) => id === this.selection ? 0 : 1;
    visible.sort((a,b) => rank(a.site.id) - rank(b.site.id));
    for (const { x, y, name, site } of visible) {
      const width = Math.ceil(this.context?.measureText(site.name).width ?? site.name.length * size * .6) + 12;
      const height = size + 10;
      const candidates = [
        [half, -height/2], [-width-half,-height/2], [-width/2, half], [-width/2, -height-half],
        [half, -height], [-half-width, -height], [half, 0], [-width-half, 0],
      ];
      name.hidden = true;
      for (const [dx,dy] of candidates) {
        const box = { x:x+dx, y:y+dy, w:width, h:height };
        if (box.x < 1 || box.y < 1 || box.x + width >= w || box.y + height >= h ||
          used.some(other => overlaps(box,other))) continue;
        name.style.left = (half+dx) + 'px';
        name.style.top = (half+dy) + 'px';
        name.hidden = false;
        used.push(box);
        break;
      }
    }
  }
}
