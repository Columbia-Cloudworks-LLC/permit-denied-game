declare const __TITLE_CUES__: readonly { frame: number; label: string }[];

// Only four small, build-time cues belong in the title bundle.
function locationAt(seconds: number): string {
  const frame = Math.round(seconds * 30);
  const [home, wide, gimmick, payoff] = __TITLE_CUES__;
  if (frame < wide.frame || frame >= home.frame) return home.label;
  if (frame < gimmick.frame) return wide.label;
  return frame < payoff.frame ? gimmick.label : payoff.label;
}

/** Only the title owns these layers. The poster stays painted behind the optional movie. */
export function mountTitleReel(root: HTMLElement): () => void {
  const events = new AbortController();
  const { signal } = events;
  const still = window.matchMedia('(prefers-reduced-motion: reduce), (max-width: 959px), (max-height: 525px)');
  const connection = (navigator as Navigator & { connection?: EventTarget & { saveData?: boolean } }).connection;
  const poster = document.createElement('img');
  poster.className = 'title-backdrop';
  poster.alt = '';
  poster.fetchPriority = 'high';
  root.dataset.location = locationAt(0);
  root.prepend(poster);

  let ready = false;
  let frame = 0;
  let video: HTMLVideoElement | undefined;
  let intro: MutationObserver | undefined;
  let painted = false;
  let started = false;

  function stop() {
    if (!video) return;
    const previous = video;
    video = undefined;
    painted = started = false;
    cancelAnimationFrame(frame);
    previous.onloadeddata = null;
    previous.onprogress = previous.oncanplay = previous.oncanplaythrough = null;
    previous.pause();
    previous.remove();
    previous.removeAttribute('src');
    previous.load(); // Cancel any outstanding range request before loading a trip.
    root.dataset.location = locationAt(0);
  }

  function sync() {
    if (!ready) return;
    if (still.matches || navigator.onLine === false || connection?.saveData) {
      stop();
      return;
    }
    if (document.hidden) {
      video?.pause();
      return;
    }
    if (!video) {
      const clip = document.createElement('video');
      if (!clip.canPlayType('video/webm; codecs="vp9"')) return;
      video = clip;
      clip.className = 'title-backdrop';
      clip.setAttribute('aria-hidden', 'true');
      clip.defaultMuted = clip.muted = true;
      clip.loop = true;
      clip.playsInline = true;
      // The URL is attached only after two paints and the motion checks.
      // Let the browser buffer the opening shot while the permit is stamped.
      clip.preload = 'auto';
      clip.onprogress = clip.oncanplay = clip.oncanplaythrough = () => {
        if (clip === video) sync();
      };
      // A transparent video can defer its first composite until play(),
      // losing the opening frames even with the whole file buffered. Paint
      // the matching, paused first frame before starting the media clock.
      clip.onloadeddata = () => {
        if (clip !== video) return;
        clip.classList.add('decoded');
        frame = requestAnimationFrame(() => {
          frame = requestAnimationFrame(() => { painted = true; sync(); });
        });
      };
      clip.onplaying = () => clip.classList.add('playing');
      clip.ontimeupdate = () => {
        const label = locationAt(clip.currentTime);
        if (clip === video && root.dataset.location !== label) root.dataset.location = label;
      };
      clip.onerror = () => { if (clip === video) stop(); };
      poster.after(clip);
      clip.src = '/atlas/title-reel.webm';
    }
    const current = video;
    if (!started) {
      const buffered = current.buffered;
      if (!painted || intro || current.readyState < HTMLMediaElement.HAVE_FUTURE_DATA ||
          !buffered.length || buffered.start(0) > .05 || buffered.end(0) < 4.5) return;
      started = true;
      current.onprogress = current.oncanplay = current.oncanplaythrough = null;
    }
    void current.play().catch(error => {
      // Hiding the tab can interrupt a pending play(). A policy or codec failure keeps the still.
      if (video === current && error?.name !== 'AbortError') stop();
    });
  }

  // No media request competes with the first paint, even on a cold connection.
  poster.onload = () => {
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        const paper = root.querySelector('.permit-enter:not(.permit-ready)');
        if (paper) {
          // The intro can be skipped. Follow its actual end instead of a timer.
          intro = new MutationObserver(() => {
            if (!paper.classList.contains('permit-ready') && paper.classList.contains('permit-enter')) return;
            intro?.disconnect();
            intro = undefined;
            sync();
          });
          intro.observe(paper, { attributes: true, attributeFilter: ['class'] });
        }
        ready = true;
        sync();
      });
    });
  };
  poster.src = '/atlas/title-poster.webp';
  still.addEventListener?.('change', sync, { signal });
  connection?.addEventListener?.('change', sync, { signal });
  window.addEventListener('online', sync, { signal });
  window.addEventListener('offline', sync, { signal });
  document.addEventListener('visibilitychange', sync, { signal });
  return () => {
    events.abort();
    cancelAnimationFrame(frame);
    intro?.disconnect();
    poster.onload = null;
    stop();
    poster.remove();
    delete root.dataset.location;
  };
}
