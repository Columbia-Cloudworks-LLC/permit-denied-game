import { defineConfig } from 'vitest/config';
import { BaseSequencer } from 'vitest/node';
import config from './vite.config';
import { partition } from './scripts/unit-shards.mjs';
import timings from './scripts/unit-durations.json';

// CI #592 file timings in ms [Windows, Linux], retaining files >= 1.5 s on
// either OS. Split and refactored suites use estimates until the next refresh.
// Refresh from the per-file summaries on each OS. Worker/import overhead is
// (collect + prepare + environment) / file count, rounded to 100 ms.
class UnitSequencer extends BaseSequencer {
  async shard(specs) {
    const { root, shard: { index, count } } = this.ctx.config;
    const jobs = partition(specs, root, count, timings, process.platform === 'win32');
    const job = jobs[index - 1];
    if (!job?.files.length) throw new Error('Invalid or empty unit shard');
    console.log(`Unit shard ${index}/${count}: ${job.files.length} files, ${job.ms} estimated worker ms`);
    return job.files;
  }

  async sort(specs) {
    // Preserve longest-first dispatch within each shard.
    return this.ctx.config.shard ? specs : super.sort(specs);
  }
}

export default defineConfig({
  ...config,
  test: { ...config.test, sequence: { sequencer: UnitSequencer } },
});
