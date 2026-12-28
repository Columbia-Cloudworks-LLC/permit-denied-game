/** A local cosmetic for the currently equipped Heavy Shop livery.
 * Keep paint independent of the career ledger and replay physics. */
export const motifs = ['Solid', 'Twin stripes', 'Chevron', 'Checker'] as const;
export interface PlayerPaint {
  body: number;
  roof: number;
  blade: number;
  accent: number;
  pattern: (typeof motifs)[number];
}
const key = (livery: string) => 'permit_denied_paint_v1:' + livery;
export function readPaint(raw: string | null): PlayerPaint | undefined {
  try {
    if (!raw) return;
    const { body, roof, blade, accent, pattern } = JSON.parse(raw);
    if (
      motifs.includes(pattern) &&
      [body, roof, blade, accent].every((n) => Number.isInteger(n) && n >= 0 && n <= 0xffffff)
    )
      return { body, roof, blade, accent, pattern };
  } catch {
    /* Ignore incomplete local data. */
  }
}
const cache = new Map<string, PlayerPaint | undefined>();
if (typeof window !== 'undefined')
  window.addEventListener('storage', (event) => {
    if (!event.key || event.key.startsWith('permit_denied_paint_v1:')) cache.clear();
  });
export function playerPaint(livery: string) {
  if (!cache.has(livery)) {
    try {
      cache.set(livery, readPaint(localStorage.getItem(key(livery))));
    } catch {
      cache.set(livery, undefined);
    }
  }
  return cache.get(livery);
}
/** Only the editor calls this. Let storage errors reach its save status. */
export function savePaint(livery: string, paint?: PlayerPaint) {
  const raw = JSON.stringify(paint);
  if (paint) {
    if (!readPaint(raw)) throw Error('Invalid paint');
    localStorage.setItem(key(livery), raw);
  } else localStorage.removeItem(key(livery));
  cache.delete(livery);
}
