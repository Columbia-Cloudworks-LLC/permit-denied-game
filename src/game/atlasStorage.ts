/** Parse only after a successful read. A malformed record can be replaced on
 * the next edit, but callers must preserve data when storage access throws. */
export function parseAtlasRecord(raw: string | null): unknown {
  if (raw === null) return null;
  try { return JSON.parse(raw); }
  catch { return null; }
}
