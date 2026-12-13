import { parseAtlasRecord } from './atlasStorage';
// Startup-safe bookmark only. The atlas resolves the ID against the current gazetteer.
interface Stop { id: string; regionId: string; index: number; name: string }
const KEY = 'permit-denied.stops.v1';
let memory: Stop[] | undefined;
let unread = true;
function read(): Stop[] | undefined {
  try {
    const data = parseAtlasRecord(localStorage.getItem(KEY));
    if (Array.isArray(data)) return data.filter(s => s && typeof s.id === 'string' &&
      typeof s.name === 'string' && typeof s.regionId === 'string' && Number.isInteger(s.index)).slice(0, 8);
  } catch { return undefined; }
  return [];
}
export function stops(): readonly Stop[] { return memory ?? read() ?? []; }
export function lastStop(): Stop | undefined { return stops()[0]; }

export function rememberStop(stop?: Stop): void {
  if (!stop) { memory = []; unread = false; }
  else {
    const { id, name, regionId, index } = stop;
    // A recovered read can supply older bookmarks after a session-only visit.
    const previous = unread ? read() : [];
    unread = !previous;
    const recent = new Map<string, Stop>();
    for (const item of [{ id, name, regionId, index }, ...(memory ?? []), ...(previous ?? [])]) {
      if (!recent.has(item.id)) recent.set(item.id, item);
    }
    memory = [...recent.values()].slice(0, 8);
    if (!previous) return;
  }
  try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch { /* In memory only. */ }
}
