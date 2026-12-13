import { parseAtlasRecord } from './atlasStorage';
import { stops } from './lastStop';

const key = 'permit-denied.journal.v1';
type Journal = { visits: Set<string>; favorites: Set<string> };
let memory: Journal | undefined;
let unread = false;

function load(): Journal {
  const ids = (value: unknown): string[] => Array.isArray(value) ?
    value.filter(id => typeof id === 'string' && /^gn-\d+$/.test(id)) : [];
  let saved;
  try {
    saved = parseAtlasRecord(localStorage.getItem(key)) as { visits?: unknown; favorites?: unknown } | null;
    unread = false;
  } catch { unread = true; }
  return {
    visits: new Set([...ids(saved?.visits), ...stops().map(stop => stop.id)]),
    favorites: new Set(ids(saved?.favorites)),
  };
}

export function journal(): { visits: ReadonlySet<string>; favorites: ReadonlySet<string> } {
  return memory ??= load();
}

function save({ visits, favorites }: Journal) {
  if (unread) {
    const previous = load();
    if (unread) return;
    for (const id of previous.visits) visits.add(id);
    for (const id of previous.favorites) favorites.add(id);
  }
  try { localStorage.setItem(key, JSON.stringify({ visits: [...visits], favorites: [...favorites] })); }
  catch { /* Keep this session's changes even if the browser refuses storage. */ }
}

export function logVisit(id: string) {
  const record = memory ??= load();
  record.visits.add(id);
  save(record);
}

export function toggleFavorite(id: string) {
  const record = memory ??= load();
  if (!record.favorites.delete(id)) record.favorites.add(id);
  save(record);
  return record.favorites.has(id);
}

export function clearJournal() {
  unread = false;
  save(memory = { visits: new Set(), favorites: new Set() });
}
