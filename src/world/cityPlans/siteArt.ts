import type { Town } from '../town';

type Dress = (town: Town) => void;
type ArtModule = { dress: Dress };

// Keep the simulation, objectives and terrain synchronous, including offline.
// Only the drawing code travels separately. Installed games precache these JS
// chunks. If a network fetch fails, the ordinary structural renderer still works.
const art: Record<string, () => Promise<ArtModule>> = {
  'gn-5809844': () => import('./seattleArt'),
  'gn-5734089': () => import('./jordanValleyArt'),
  'gn-4699066': () => import('./houstonArt'),
  'gn-6094817': () => import('./ottawaArt'),
  'gn-4140963': () => import('./washingtonDCArt'),
  'gn-4378219': () => import('./bransonArt'),
  'gn-4854529': () => import('./dubuqueArt'),
  'gn-6172763': () => import('./uraniumCityArt'),
  'gn-5128581': () => import('./newYorkArt'),
  'gn-6173331': () => import('./vancouverArt'),
  'gn-4335045': () => import('./newOrleansArt'),
  'gn-5284905': () => import('./bisbeeArt'),
  'gn-5206379': () => import('./pittsburghArt'),
  'gn-5024719': () => import('./duluthArt'),
  'gn-6324733': () => import('./stJohnsArt'),
};
const loaded = new Map<string, Dress>();

export async function prepareSiteArt(id: string): Promise<void> {
  const load = art[id];
  if (!load || loaded.has(id)) return;
  try {
    loaded.set(id, (await load()).dress);
  } catch (error) {
    console.warn('Using standard building details for', id, error);
  }
}

export function dressSite(id: string, town: Town): void {
  loaded.get(id)?.(town);
}
