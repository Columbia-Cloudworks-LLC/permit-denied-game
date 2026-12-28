import { version } from '../../package.json';

const lastTarget = 'pd.auto-update';

/** A launch already requests fresh HTML. This covers an installed game resumed
 * from the background, a restored tab and a launch that had to start offline. */
export function createUpdateCheck(current: { version: string; commit: string }, reload: () => void) {
  let title = false;
  let checking = false;
  let reloading = false;
  const safe = () => title && document.visibilityState === 'visible' && navigator.onLine !== false;

  async function check() {
    if (!safe() || checking || reloading) return;
    checking = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      // A query also bypasses older workers that precached /build.json.
      const response = await fetch('/build.json?latest', { cache: 'no-store', signal: controller.signal });
      if (!response.ok) return;
      const { version, commit } = await response.json();
      if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version) || typeof commit !== 'string' || !commit) return;
      // Starting a run or leaving the title while the request was pending cancels the reload.
      if (!safe()) return;
      if (version === current.version && commit === current.commit) {
        sessionStorage.removeItem(lastTarget);
        return;
      }
      // A partial rollout or a stale intermediary must never spin the page.
      const target = version + '/' + commit;
      if (sessionStorage.getItem(lastTarget) === target) return;
      sessionStorage.setItem(lastTarget, target);
      reloading = true;
      reload();
    } catch {
      // Offline, transient server failure or denied storage. Keep this playable build.
    } finally {
      clearTimeout(timeout);
      checking = false;
    }
  }

  return {
    check,
    setTitle(open: boolean) {
      title = open;
      if (open) void check();
    },
  };
}

export const gameUpdates = import.meta.env.PROD
  ? createUpdateCheck({ version, commit: import.meta.env.VITE_DEPLOY_SHA }, () => location.reload())
  : undefined;
