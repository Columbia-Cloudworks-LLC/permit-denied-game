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
    return { spec, file, ms: duration + (windows ? 1700 : 1000) };
  });
  // Resolve ties by path, never by discovery order, locale or a runner's cache.
  queue.sort((a, b) => b.ms - a.ms || (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
  // All four happy-dom suites compile the same lazy game modules. Let
  // the suites with static overworld imports lead the two workers so
  // replay and career can reuse the transforms. Workers remain isolated.
  const game = ['Game', 'GameChallenge', 'GameReplay', 'GameCareer']
    .map(name => queue.find(item => item.file === 'src/game/' + name + '.test.ts'))
    .filter(item => item !== undefined);
  // On a filtered run leave enough separate files for every requested job.
  if (game.length > 1 && queue.length - game.length + 1 >= count) {
    for (const item of game) {
      jobs[0].files.push(item.spec);
      jobs[0].ms += item.ms;
      queue.splice(queue.indexOf(item), 1);
    }
  }
  for (const item of queue) {
    const job = jobs.reduce((a, b) => a.ms <= b.ms ? a : b);
    job.files.push(item.spec);
    job.ms += item.ms;
  }
  return jobs;
}
