import { setTimeout as sleep } from 'node:timers/promises';

// The browser jobs prepare their runners in parallel with compilation.
// Only the current workflow run may supply the artifact. GitHub's latest
// jobs include successful dependencies retained on a partial rerun.
export async function waitForBuild(listJobs, pause = sleep) {
  for (let attempt = 0; attempt < 120; attempt++) {
    const build = (await listJobs()).find(job => job.name === 'build');
    if (build?.status === 'completed') {
      if (build.conclusion !== 'success') throw new Error('Game build ended with ' + build.conclusion);
      return;
    }
    await pause(2500);
  }
  throw new Error('Timed out waiting for the game build');
}
