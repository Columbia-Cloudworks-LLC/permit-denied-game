import { relative } from 'node:path';

// Longest processing time first. Charge every file for its worker and imports,
// including new files and the short tail omitted from the timing sample.
// The manifest supplies costs only. Vitest remains the source of membership.
/**
 * @template {{ moduleId: string }} T
 * @param {T[]} specs
 * @param {string} root
 * @param {number} count
 * @param {Record<string, number[]>} timings
 * @param {boolean} windows
 */
export function partition(specs, root, count, timings, windows) {
  if (!Number.isInteger(count) || count < 1) throw new Error('Invalid shard count');
  /** @type {{ files: T[], ms: number }[]} */
  const jobs = Array.from({ length: count }, () => ({ files: [], ms: 0 }));
  const queue = specs.map(spec => {
    const file = relative(root, spec.moduleId).replaceAll('\\', '/');
    const duration = timings[file]?.[windows ? 0 : 1] ?? 100;
    return { spec, file, ms: duration + (windows ? 2300 : 1800) };
  });
  // Resolve ties by path, never by discovery order, locale or a runner's cache.
  queue.sort((a, b) => b.ms - a.ms || (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
  for (const item of queue) {
    const job = jobs.reduce((a, b) => a.ms <= b.ms ? a : b);
    job.files.push(item.spec);
    job.ms += item.ms;
  }
  return jobs;
}
