/** Separate from escrow and county credit. No money or unlock can be granted by a record. */
export const RECORD_KEY = 'permit-denied.records.v1';
export const TROPHIES = { street: 'J ST NW', office: 'Golden filing cabinet', cow: 'Pocket Holstein', fair: 'Blue ribbon' };
export type Trophy = keyof typeof TROPHIES;
export interface Best {
  score: number;
  multiplier: number;
  streak: number;
  chains: number;
  structures: number;
  payout: number;
  /** Seconds, zero until a win. */
  time: number;
  overtime?: number;
  extra?: number;
  clearedLots?: number;
}
interface Book {
  version: 1;
  records: Record<string, Best>;
  discoveries: string[];
  souvenirs: Trophy[];
  sent: string[];
}

export function blankBook(): Book {
  return { version: 1, records: {}, discoveries: [], souvenirs: [], sent: [] };
}

const optional = ['overtime', 'extra', 'clearedLots'] as const;
const fields = ['score', 'multiplier', 'streak', 'chains', 'structures', 'payout', 'time'] as const;
function valid(book: Book): boolean {
  const ids = (v: unknown) => Array.isArray(v) && v.every(id => typeof id === 'string' && /^gn-\d+$/.test(id));
  return book?.version === 1 && ids(book.discoveries) && ids(book.sent) && Array.isArray(book.souvenirs)
    && book.souvenirs.every(item => Object.hasOwn(TROPHIES, item))
    && !!book.records && typeof book.records === 'object' && !Array.isArray(book.records)
    && Object.entries(book.records).every(([key, record]) => /^gn-\d+:[a-z-]+:[a-z-]+:[a-z-]+$/.test(key)
      && optional.every(k => record?.[k] === undefined || (Number.isFinite(record[k]) && record[k]! >= 0))
      && fields.every(k => Number.isFinite(record?.[k]) && record[k] >= 0));
}

export function combine(a: Best | undefined, b: Best): Best {
  if (!a) return { ...b };
  const result = { ...a };
  for (const k of fields) result[k] = Math.max(a[k], b[k]);
  for (const k of optional) if (b[k]) result[k] = Math.max(a[k] ?? 0, b[k]!);
  if (a.time && b.time) result.time = Math.min(a.time, b.time);
  return result;
}

export class RecordBook {
  private memory?: Book;
  constructor(private readonly storage: () => Pick<Storage, 'setItem' | 'getItem'> = () => localStorage) {}

  private read(): Book | undefined {
    try {
      const raw = this.storage().getItem(RECORD_KEY);
      if (raw === null) return blankBook();
      const parsed = JSON.parse(raw);
      if (valid(parsed)) return parsed;
    } catch { /* An inaccessible or unrecognized record must never be overwritten. */ }
  }

  get data(): Book {
    return this.memory ??= this.read() ?? blankBook();
  }

  save(): boolean {
    const previous = this.read(), current = this.data;
    if (!previous || !valid(current)) return false;
    // Recover prior runs after a blocked read and retain other tabs' personal bests.
    for (const [key, best] of Object.entries(previous.records)) current.records[key] = combine(current.records[key], best);
    current.sent = [...new Set([...current.sent, ...previous.sent])];
    current.discoveries = [...new Set([...current.discoveries, ...previous.discoveries])];
    current.souvenirs = [...new Set([...current.souvenirs, ...previous.souvenirs])];
    try {
      this.storage().setItem(RECORD_KEY, JSON.stringify(current));
      return true;
    } catch { return false; }
  }

  reset(): void {
    this.memory = blankBook();
    if (this.read()) {
      try { this.storage().setItem(RECORD_KEY, JSON.stringify(this.memory)); } catch { /* memory only */ }
    }
  }
}

export const records = new RecordBook();
