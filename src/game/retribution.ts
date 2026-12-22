export const speakers = ['Jesus', 'Yahweh', 'Allah'] as const;
export type Speaker = (typeof speakers)[number];

export function retributionFor(id: string): Speaker | undefined {
  if (
    id.startsWith('church-') ||
    id === 'painted-church' ||
    id === 'cecilia-twin-spire-cathedral' ||
    id === 'josaphat-dome-basilica' ||
    id === 'st-louis-cathedral'
  )
    return 'Jesus';
  if (id.startsWith('synagogue-')) return 'Yahweh';
  if (id.startsWith('mosque-')) return 'Allah';
}

export interface Points {
  speaker: Speaker;
  origin: string;
  /** Zero can strike on the demolition run. 1..5 refer to subsequent victories. */
  wait: number;
  left: number;
  joke: number;
  count: number;
}

export interface DivineSave {
  seed: number;
  serial: Record<Speaker, number>;
  groups: Points[];
}

export function emptyDivine(): DivineSave {
  return { seed: 0, serial: { Jesus: 0, Yahweh: 0, Allah: 0 }, groups: [] };
}

export function addPoints(groups: Points[], p: Points) {
  const same = groups.find(
    (g) =>
      g.speaker === p.speaker && g.origin === p.origin && g.wait === p.wait && g.left === p.left && g.joke === p.joke,
  );
  if (same) same.count = Math.min(Number.MAX_SAFE_INTEGER, same.count + p.count);
  else groups.push({ ...p });
}

export function readDivine(value?: Partial<DivineSave>): DivineSave {
  const out = emptyDivine();
  if (!value) return out;
  out.seed = Number.isSafeInteger(value.seed) ? value.seed! >>> 0 : 0;
  for (const speaker of speakers) {
    const n = value.serial?.[speaker];
    if (n !== undefined && Number.isSafeInteger(n) && n >= 0) out.serial[speaker] = n;
  }
  if (Array.isArray(value.groups))
    for (const p of value.groups) {
      if (
        !p ||
        !speakers.includes(p.speaker) ||
        typeof p.origin !== 'string' ||
        p.origin.length > 128 ||
        ![p.count, p.left, p.wait, p.joke].every(Number.isSafeInteger) ||
        p.count <= 0 ||
        p.left < 1 ||
        p.left > 5 ||
        p.wait < 0 ||
        p.wait > p.left ||
        p.joke < 0 ||
        p.joke >= 20
      )
        continue;
      const { speaker, origin, wait, left, joke, count } = p;
      addPoints(out.groups, { speaker, origin, wait, left, joke, count });
    }
  return out;
}
