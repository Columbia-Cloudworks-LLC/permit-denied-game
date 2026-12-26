import { readMap, writeMap, type MapFile } from '../../maps/document';
import type { DraftPackage } from '../package';

export const store = 'work';
let opening: Promise<IDBDatabase> | undefined;
export function openWork() {
  return (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const db = indexedDB.open('permit-denied-designer', 1);
    db.onupgradeneeded = () => db.result.createObjectStore(store);
    db.onsuccess = () => resolve(db.result);
    db.onerror = () => reject(db.error);
  }));
}
export async function save(key: string, value: unknown) {
  const db = await openWork();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}
export async function get<T>(key: string) {
  const db = await openWork();
  return new Promise<T | undefined>((resolve, reject) => {
    const q = db.transaction(store).objectStore(store).get(key);
    q.onsuccess = () => resolve(q.result);
    q.onerror = () => reject(q.error);
  });
}
export async function loadLibrary() {
  return (await get<Record<string, DraftPackage>>('library')) ?? {};
}
/** Update the shared catalog and its picture atomically, even when another tab saves too. */
export async function addPackage(draft: DraftPackage, thumbnail?: Blob) {
  const db = await openWork();
  const id = draft.kind + ':' + draft.id;
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite'),
      s = tx.objectStore(store),
      read = s.get('library');
    read.onsuccess = () => {
      s.put({ ...read.result, [id]: draft }, 'library');
      if (thumbnail) s.put(thumbnail, 'picture:' + id);
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}
export interface SaveLink {
  id: string;
  version: number;
}
export interface Recovery {
  doc: MapFile;
  link?: SaveLink;
  changed: boolean;
}
export async function recover(): Promise<Recovery | undefined> {
  const data = await get<string | { raw: string; link?: SaveLink; changed: boolean }>('draft');
  if (!data) return;
  // Existing installations used a single canonical map string.
  if (typeof data === 'string') return { doc: readMap(data), changed: true };
  return { doc: readMap(data.raw), link: data.link, changed: data.changed };
}
export const saveDraft = (doc: MapFile, link: SaveLink | undefined, changed: boolean) =>
  save('draft', { raw: writeMap(doc), link, changed });
export function portable(doc: MapFile, embed: boolean, local: Record<string, DraftPackage>) {
  const result = { ...doc };
  if (embed) {
    result.assets = { ...doc.assets };
    for (const { assetId } of Object.values(doc.objects))
      if (local[assetId] && !result.assets[assetId]) result.assets[assetId] = local[assetId];
    if (!Object.keys(result.assets).length) delete result.assets;
  } else delete result.assets;
  return result;
}
export function download(doc: MapFile, embed: boolean, local: Record<string, DraftPackage>) {
  downloadJSON(doc.name, writeMap(portable(doc, embed, local)));
}
export function downloadJSON(name: string, raw: string, suffix = '.json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
  a.download =
    (name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'town') + suffix;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
