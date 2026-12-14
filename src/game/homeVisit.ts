import { arriveRenewal } from './renewal';
import { visitPorvenir } from './porvenirProgress';
import type { HomeYardLayoutInputs } from './session';
import { WEATHER_CONDITIONS } from '../world/season';

const times = ['golden-hour', 'morning', 'midday', 'night', 'golden-hour'] as const;

/** Take one snapshot after settlement. Restarts and recordings reuse the same receipt. */
export function arriveHome(params?: URLSearchParams, advance=false): Partial<HomeYardLayoutInputs> {
  const lab = params?.get('lab') === 'villa' ? params : undefined;
  const preview = Number(lab?.get('stage'));
  const visit = visitPorvenir(preview ? {
    stage:preview, event:lab?.get('event') || undefined,
    delivery:lab?.get('delivery') === '1' ? 'Pocket Holstein' : undefined,
  } : undefined);
  if (lab && !preview) {
    visit.event = lab.get('event') || visit.event;
    if (lab.get('delivery')==='1') visit.delivery='Pocket Holstein';
    if (lab.get('delivery')==='0') delete visit.delivery;
  }
  const edition = (visit.edition ?? 1)-1;
  const sky = times.find(t=>t===lab?.get('time')) ?? times[edition%times.length];
  const conditions = WEATHER_CONDITIONS.find(c=>c===lab?.get('weather')) ??
    (edition%9===5 ? 'precip' : edition%7===2 ? 'heat' : 'clear');
  return {renewal:arriveRenewal(advance),visit,stage:visit.stage,event:visit.event,sky,conditions};
}
