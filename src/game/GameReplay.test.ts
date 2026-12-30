// @vitest-environment happy-dom
import { bootGame, frames, game, hud, internal, key, lastRoof, skipWorldPaint, startTestGame, useSmallCountyLayouts } from './gameTestHarness';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SIM_DT } from './constants';

// Start on the site being recorded. Keep the fresh boots that test
// playback across sessions, including the new career and legacy links.
beforeEach(() => localStorage.removeItem('pd.playthrough.last'));
afterEach(() => game?.destroy());

describe('playthrough record and replay', () => {
  skipWorldPaint();

  type Status = ReturnType<NonNullable<typeof window.__pd>['playthroughStatus']>;
  const pd = () => window.__pd!;
  const status = (): Status => pd().playthroughStatus();
  // Between input edges drive the real 60 Hz accumulator at a lower
  // display rate. A busy frame can hit its CPU budget, so count actual
  // steps, never requested time. Keep all frame-sensitive controls at 60 Hz.
  function advanceTo(target: number) {
    for (let i = 0; i < 2000; i++) {
      const remaining = target - status().step;
      if (remaining <= 0) break;
      // A capped frame can carry a fractional step into this frame.
      internal.frame(Math.max(0, Math.min(4, remaining) * SIM_DT - internal.acc));
    }
    expect(status().step).toBe(target);
  }
  const hold = (ticks: number) => advanceTo(status().step + ticks);
  function finishReplay() {
    const { steps } = status();
    advanceTo(steps);
    // An action can sit after the last recorded control (recovery strike).
    if (!status().done) frames(1);
    expect(status()).toMatchObject({ done: true, step: steps });
  }

  type CareerHost = { career: import('./career').CareerStore; goHome(): Promise<void>; town: { home?: unknown } };
  const careerHost = () => internal as unknown as CareerHost;
  /** Record a short drive into whatever is ahead, then stop the recording. */
  const recordDrive = () => {
    internal.hud.openDebug();
    hud('.debug-playthrough [data-pt=record]').click();
    frames(1);
    key('w'); key(' '); hold(150); key(' ', 'keyup'); key('w', 'keyup'); hold(10);
    hud('#playthrough-badge [data-pt=stop]').click();
    return pd().lastPlaythrough()!;
  };

  it('never banks a replay run, even after playback is exited mid-run', async () => {
    // Record and rebuild the same small, paying sandbox. The ranch test map
    // would make the wallet assertion pass even if replay paid out.
    await startTestGame('showcase');
    useSmallCountyLayouts();
    const recorded = recordDrive();
    pd().replayPlaythrough(recorded);
    await vi.waitFor(() => expect(status().state).toBe('replaying'));
    // Starting the replay settled the live run it replaced; nothing after that may pay.
    const wallet = careerHost().career.profile.walletBalance;
    finishReplay();
    expect(status()).toMatchObject({ done: true, drift: [] });
    (internal as unknown as { earn(amount: number): number }).earn(400);
    pd().playthroughControl('exit');
    await careerHost().goHome();
    expect(careerHost().career.profile.walletBalance).toBe(wallet);
  });

  it('records a T range reset as an action and replays it once, ignoring live T during playback', async () => {
    await startTestGame('home');
    internal.hud.openDebug();
    hud('.debug-playthrough [data-pt=record]').click();
    frames(1);
    key('w'); frames(30); key('w', 'keyup');
    key('t'); frames(5);
    hud('#playthrough-badge [data-pt=stop]').click();
    const recorded = pd().lastPlaythrough()!;
    expect(recorded.actions).toEqual([expect.objectContaining({ kind: 'range-reset' })]);
    const yard = (internal as unknown as { homeYard: { resetRange(): void } }).homeYard;
    const resets = vi.spyOn(yard, 'resetRange');
    pd().replayPlaythrough(recorded);
    await vi.waitFor(() => expect(status().state).toBe('replaying'));
    key('t');
    finishReplay();
    expect(resets).toHaveBeenCalledTimes(1);
    expect(status()).toMatchObject({ done: true, drift: [] });
  });

  it('replays a Home Yard recording in a fresh game that never loaded the yard', async () => {
    await startTestGame('home');
    const recorded = recordDrive();
    expect(recorded.rules.home).toBe(true);
    const restore = useSmallCountyLayouts();
    history.replaceState(null, '', '/?sandbox=1');
    document.body.innerHTML = '<div id="game-root"></div><div id="hud-root"></div>';
    game.destroy();
    await bootGame();
    restore();
    // A range upgrade bought since the recording must not change the replayed lot.
    careerHost().career.profile.cosmetics.yardTier = 2;
    pd().replayPlaythrough(recorded);
    await vi.waitFor(() => expect(status().state).toBe('replaying'));
    expect(careerHost().town.home).toBeDefined();
    expect((careerHost().town.home as { lanes: unknown[] }).lanes).toHaveLength(4);
    finishReplay();
    expect(status()).toMatchObject({ done: true, drift: [] });
  });

  it('records from the debug binder, then replays the demolition to the same end state without live input', async () => {
    await startTestGame('ranch');
    internal.hud.openDebug();
    expect(hud('#debug-panel').hidden).toBe(false);
    hud('.debug-playthrough [data-pt=record]').click();
    expect(hud('#debug-panel').hidden).toBe(true);
    frames(1);
    expect(hud('#playthrough-badge').hidden).toBe(false);
    expect(hud('#playthrough-badge').textContent).toContain('REC');
    key('w'); hold(150);
    key(' '); hold(20); key(' ', 'keyup');
    key('a'); hold(40); key('a', 'keyup');
    hold(60); key('w', 'keyup'); hold(30);
    expect(internal.cash).toBeGreaterThan(0);
    const fee = internal.hud.onResubmit!();
    frames(5);
    hud('#playthrough-badge [data-pt=stop]').click();
    const recorded = pd().lastPlaythrough()!;
    expect(recorded.steps).toBeGreaterThan(250);
    expect(recorded.final.steps).toBe(recorded.steps);
    expect(recorded.actions).toEqual([expect.objectContaining({ kind: 'resubmit', fee })]);
    expect(recorded.final.cells.intact).toBeLessThan(Object.values(recorded.final.cells).reduce((a, b) => a + b, 0));
    expect(JSON.parse(localStorage.getItem('pd.playthrough.last')!).steps).toBe(recorded.steps);
    frames(1);
    expect(hud('#playthrough-badge').hidden).toBe(true);

    internal.hud.openDebug();
    hud('.debug-playthrough [data-pt=replay]').click();
    expect(hud('#debug-panel').hidden).toBe(true);
    // Held keys and ability presses during a replay never reach the run.
    key('s'); key('q');
    finishReplay();
    key('s', 'keyup');
    expect(status()).toMatchObject({ state: 'replaying', done: true, drift: [], step: recorded.steps });
    expect(hud('#playthrough-badge').textContent).toContain('MATCH');
    expect(internal.cash).toBe(recorded.final.cash);
    expect(pd().dozerSnapshot()).toMatchObject({ x: recorded.final.dozer.x, y: recorded.final.dozer.y, heading: recorded.final.dozer.heading });
    // A finished replay holds the simulation until it is left.
    const held = pd().snapshot().elapsed;
    frames(10);
    expect(pd().snapshot().elapsed).toBe(held);
    pd().playthroughControl('exit');
    expect(status().state).toBe('idle');
  });

  it('pauses, resumes and restarts a replay from the badge', async () => {
    await startTestGame('ranch');
    pd().startRecording();
    key('w'); frames(40); key('w', 'keyup');
    pd().stopRecording();
    pd().replayPlaythrough();
    frames(1); // The first paint switches REC to REPLAY.
    const label = hud('#playthrough-badge [data-pt-label]');
    expect(label.textContent).toContain('REPLAY');
    const initial = label.firstChild;
    frames(9);
    expect(status().step).toBeGreaterThan(0);
    expect(label.firstChild).toBe(initial);
    hud('#playthrough-badge [data-pt=toggle]').click();
    const paused = status().step;
    frames(10);
    expect(status()).toMatchObject({ paused: true, step: paused });
    expect(hud('#playthrough-badge').textContent).toContain('PAUSED');
    pd().playthroughControl('play');
    frames(5);
    expect(status().step).toBeGreaterThan(paused);
    // A frozen replay steps one recorded frame at a time, never past its end.
    internal.hud.onDebugToggle!('freeze', true);
    const frozen = status().step;
    internal.hud.onDebugStep!();
    expect(status().step).toBe(frozen + 1);
    internal.hud.onDebugToggle!('freeze', false);
    hud('#playthrough-badge [data-pt=restart]').click();
    expect(status()).toMatchObject({ state: 'replaying', step: 0 });
    finishReplay();
    expect(status().drift).toEqual([]);
    internal.hud.onDebugToggle!('freeze', true);
    internal.hud.onDebugStep!();
    expect(status().step).toBe(status().steps);
  });

  it.each([true,false])('never pays for recovery and only strikes roofs in legacy recordings (%s)', async legacy => {
    await startTestGame('ranch');
    useSmallCountyLayouts();
    game.setSession('challenge');
    pd().startRecording();
    frames(1);
    const roof = lastRoof();
    // Leave two recorded control ticks after installing the test fixture so
    // playback also sees it before verifying the final digest.
    frames(2);
    if (legacy) {
      const { Airlift } = await import('./airlift');
      Airlift.replayStrike(internal.town as import('../world/town').Town, internal.dozer as import('../vehicle/dozer').Dozer);
    }
    internal.hud.onTitle!();
    internal.frame(6);
    expect(roof.fullyDown).toBe(legacy);
    const recorded = pd().stopRecording()!;
    expect(recorded.actions.some(a=>a.kind==='rooftop')).toBe(false);
    if (legacy) recorded.actions.push({kind:'rooftop',at:recorded.steps});
    pd().replayPlaythrough(JSON.stringify(recorded));
    const wallet = internal.career.profile.walletBalance;
    frames(1);
    const replayRoof = lastRoof();
    finishReplay();
    expect(replayRoof.fullyDown).toBe(legacy);
    expect(status().drift).toEqual([]);
    expect(internal.career.profile.walletBalance).toBe(wallet);
  });

  it('records a Time Challenge level from active play and replays it on that level', async () => {
    await startTestGame('ranch');
    // The session switches are discarded by recording and replay. Both
    // recorded runs still build independent full campaign counties.
    const restoreForRecording = useSmallCountyLayouts();
    game.setSession('challenge');
    restoreForRecording();
    expect(internal.mode).toBe('play');
    pd().startRecording();
    expect(internal.mode).toBe('play');
    key('w'); frames(30); key('w', 'keyup');
    const recorded = pd().stopRecording()!;
    expect(recorded.campaign).toMatchObject({ briefing: false, levelIndex: 0 });
    const restoreForReplay = useSmallCountyLayouts();
    game.setSession('sandbox');
    restoreForReplay();
    pd().replayPlaythrough(JSON.stringify(recorded));
    expect(internal.campaign?.levelIndex).toBe(0);
    expect(internal.mode).toBe('play');
    finishReplay();
    expect(status().drift).toEqual([]);
  });

  it('rebuilds a county recording with its regional flavor in a fresh game on a legacy level link', async () => {
    await startTestGame('ranch');
    // Recording and replay both rebuild the town. Only the two throwaway
    // layouts before these resets can use the showcase.
    const restoreForRecording = useSmallCountyLayouts();
    await internal.hud.onStart!({ kind: 'sandbox', season: 'summer', regionId: 'US-IA', countyIndex: 1, weather: 'clear', effects: 'on', mapSeed: 5 });
    restoreForRecording();
    pd().startRecording();
    frames(1);
    const recorded = pd().stopRecording()!;
    expect(recorded.rules).toMatchObject({ regionId: 'US-IA', countyIndex: 1 });
    const signatures = internal.town.buildings.filter(building => (building as { regionalSignature?: string }).regionalSignature).length;
    expect(signatures).toBeGreaterThan(0);
    // A new page on an old link: the overworld chunk has not been loaded by this game.
    history.replaceState(null, '', '/?mode=challenge&level=county');
    document.body.innerHTML = '<div id="game-root"></div><div id="hud-root"></div>';
    game.destroy();
    const restoreForReplay = useSmallCountyLayouts();
    await bootGame();
    restoreForReplay();
    expect((internal as unknown as { overworld?: unknown }).overworld).toBeUndefined();
    pd().replayPlaythrough(JSON.stringify(recorded));
    await vi.waitFor(() => expect(status().state).toBe('replaying'));
    expect(internal.town.buildings.filter(building => (building as { regionalSignature?: string }).regionalSignature)).toHaveLength(signatures);
    finishReplay();
    expect(status().drift).toEqual([]);
  });

  it('saves a recording when the site is restarted, and reports a malformed replay file', async () => {
    await startTestGame('ranch');
    pd().startRecording();
    key('w'); frames(20); key('w', 'keyup');
    key('r'); frames(1);
    expect(status().state).toBe('idle');
    expect(pd().lastPlaythrough()?.steps).toBeGreaterThan(0);
    expect(() => pd().replayPlaythrough('{"format":"other"}')).toThrow('Not a PERMIT DENIED playthrough file.');
    const file = hud('.debug-playthrough input[type=file]') as HTMLInputElement;
    Object.defineProperty(file, 'files', { configurable: true, value: [new File(['not json'], 'bad.json')] });
    file.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(status().note).toMatch(/^Could not load replay/));
    frames(1);
    expect(hud('.debug-playthrough [data-pt-note]').textContent).toMatch(/^Could not load replay/);
  });
});
