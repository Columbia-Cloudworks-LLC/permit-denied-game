import { gameUpdates } from './update';

/** Only the game registers a worker. Updates can install during a run, but
 * only the idle title screen may reload an already open document. */
export function registerGamePwa(): void {
  if (!import.meta.env.PROD) return;
  let registration: ServiceWorkerRegistration | undefined;
  function refresh() {
    if (document.visibilityState !== 'visible' || navigator.onLine === false) return;
    if (registration && !registration.installing) void registration.update().catch(() => {});
    void gameUpdates?.check();
  }
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('online', refresh);
  window.addEventListener('pageshow', (event) => { if (event.persisted) refresh(); });

  if (!('serviceWorker' in navigator)) return;
  const workers = navigator.serviceWorker;
  workers.addEventListener('controllerchange', () => { void gameUpdates?.check(); });
  void workers.register('/sw.js', { updateViaCache: 'none' }).then((worker) => {
    registration = worker;
    if (workers.controller && !worker.installing) return worker.update();
  }).catch(() => {
    // Offline startup and browsers with service workers disabled still support play.
  });
}
