/** Startup-safe defaults only. No player stores can be read before isolateLab(). */
export const miraclePresets = {
  untouched: ['Opening day', 1, 'stock', 'yard'],
  damaged: ['A dent at the workshop', 1, 'stock', 'industrial'],
  rebuilding: ['Breakfast trailer', 5, 'max', 'bakery'],
  upgraded: ['Fully equipped', 5, 'max', 'yard'],
  widespread: ['Town-wide works', 5, 'max', 'overview'],
  institute: ['The Institute', 5, 'max', 'department'],
  statue: ['Monument restoration', 5, 'max', 'statue'],
  key: ['Key to the City', 5, 'max', 'museum'],
  peaceful: ['Quiet streets', 5, 'max', 'plaza'],
} as const;
export type Miracle = keyof typeof miraclePresets;

export function isMiracle(value: string | null): value is Miracle {
  return !!value && Object.hasOwn(miraclePresets, value);
}

export function prepareVillaLab(params: URLSearchParams): void {
  const name = params.get('miracle');
  if (params.get('lab') !== 'villa' || params.get('home') !== '1' || !isMiracle(name)) return;
  const [,stage,profile,stop] = miraclePresets[name];
  const defaults: Record<string,string> = { stage: String(stage), profile, stop, seed: '1976' };
  if (name === 'upgraded') Object.assign(defaults, { tool:'seismic_ripper', blade:'1' });
  for (const [key, value] of Object.entries(defaults)) if (!params.has(key)) params.set(key, value);
}
