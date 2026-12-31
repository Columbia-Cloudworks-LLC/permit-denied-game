import { AudioBus } from '../audio/synth';
import { OperatorMenu } from '../render/operatorMenu';
import type { FirstTrip } from './Game';
import { startsAtTitle } from './session';

export function useTitle(search: string): boolean {
  const params = new URLSearchParams(search);
  // Debug and instrumentation links need a live scene and an inspection bridge.
  return startsAtTitle(search) && params.get('debug') !== '1' && params.get('diagnostics') !== '1';
}

/** Carry the selected district's card across the HUD mount. Other entrances
 * get the same loading treatment, without inventing a percentage or a delay. */
function loadingCard(trip?: FirstTrip, sheet?: Element | null) {
  const cover = document.createElement('div');
  cover.className = 'travel-cover';
  cover.setAttribute('role', 'status');
  if (sheet) cover.append(sheet);
  else {
    const place = trip?.kind === 'works' ? 'Public Works' : trip?.kind === 'yard' ? 'Home Yard' : trip?.kind === 'cloud' ? 'The Cloud' : 'Demolition site';
    cover.innerHTML = `<div class="splash-card"><p class="splash-kicker">County dispatch</p><h2>${place}</h2>
      <div class="splash-bar" aria-hidden="true"><i></i></div><p class="splash-note">Preparing the site…</p></div>`;
  }
  document.body.append(cover);
  return cover;
}

export async function enterSite(trip?: FirstTrip, audio?: AudioBus, menu?: OperatorMenu) {
  const cover = loadingCard(trip, menu?.root.querySelector('.atlas-splash'));
  menu?.show(null);
  audio?.enterGame();
  try {
    const { boot } = await import('./Game');
    const game = await boot(trip, audio);
    // Let the ticker draw the arrival or the first playable frame before revealing it.
    requestAnimationFrame(() => requestAnimationFrame(() => cover.remove()));
    return game;
  } catch (error) {
    console.error('Could not open the site', error);
    cover.setAttribute('role', 'alert');
    cover.innerHTML = '<div class="splash-card"><p class="splash-kicker">County dispatch</p><h2>Site unavailable</h2><p>Check your connection or try another destination.</p><a href="/">Back to the main menu</a></div>';
    cover.querySelector('a')?.focus();
  }
}

export function openTitle() {
  const audio = new AudioBus(false);
  const events = new AbortController();
  const recover = () => { if (!document.hidden) void audio.recover(); };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) audio.hush(true);
    else recover();
  }, { signal: events.signal });
  window.addEventListener('focus', recover, { signal: events.signal });
  window.addEventListener('blur', () => audio.hush(true), { signal: events.signal });

  const leave = async (trip: FirstTrip) => {
    if (events.signal.aborted) return;
    events.abort();
    await enterSite(trip, audio, menu);
  };
  const menu = new OperatorMenu(document.querySelector<HTMLElement>('#hud-root')!, {
    start: deployment => leave({ kind: 'county', deployment }),
    homeYard: () => leave({ kind: 'yard' }),
    works: () => leave({ kind: 'works' }),
    // The lightweight title has no live Game instance. Boot directly into the same isolated yard.
    debug: () => location.assign('?yard=1'),
    cloud: effects => leave({ kind: 'cloud', effects }),
    mute: () => {
      void audio.unlock();
      menu.syncMuted(audio.toggleMute());
    },
    click: () => { void audio.unlock().then(() => audio.switchClick()); },
    unlockSound: () => audio.unlock(),
    mixer: host => { void audio.mixer(host); },
    pageSound: () => audio.page(),
    titleSound: (kind, index) => {
      if (kind === 'stamp') audio.permitStamp();
      else audio.typewriterKey(index);
    },
    clearProgress: async () => {
      const [{ sharedCareer }, { sharedCountyProgress }, { clearRewards }] = await Promise.all([
        import('./career'), import('./countyProgress'), import('./rewards'),
      ]);
      clearRewards();
      sharedCareer().reset();
      sharedCountyProgress().clearAll();
    },
    // Pause-only controls have no active run on the first visit.
    resume() {}, restart() {}, title() {},
  });
  menu.show('title');
}
