// Startup-safe bookmark only. The atlas resolves the ID against the current gazetteer.
interface Stop { id: string; regionId: string; index: number; name: string }
const KEY = 'permit-denied.stops.v1';
let memory: Stop[] | undefined;
export function stops(): readonly Stop[] {
  if (memory) return memory;
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (Array.isArray(data)) return data.filter(s => s && typeof s.id === 'string' &&
      typeof s.name === 'string' && typeof s.regionId === 'string' && Number.isInteger(s.index)).slice(0, 8);
  } catch { /* Private browsing. */ }
  return [];
}
export function lastStop(): Stop | undefined { return stops()[0]; }

export function rememberStop(stop?: Stop): void {
  if (!stop) memory = [];
  else {
    const { id, name, regionId, index } = stop;
    memory = [{ id, name, regionId, index }, ...stops().filter(s => s.id !== id)].slice(0, 8);
  }
  try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch { /* In memory only. */ }
}
