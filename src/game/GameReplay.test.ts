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

  it('freezes the board and replays a county order, its bonus and a recovery cable without paying twice', async () => {
    await startTestGame('ranch');
    const restore = useSmallCountyLayouts();
    await internal.hud.onStart!({ kind:'challenge',season:'summer',regionId:'US-WI',countyIndex:1,weather:'clear',effects:'on',mapSeed:5 });
    restore();
    const rig=()=>(internal.town as import('../world/town').Town).countyWorks!;
    pd().startRecording();
    frames(1);
    if (hud('.airlift button')) hud('.airlift button').click();
    frames(3);
    const before=internal.timeLeft;
    expect(rig().sites[0]?.label).toBe('Permit office');
    key('c');frames(1);key('c','keyup');
    expect(hud('.cw dialog[open]')).not.toBeNull();
    frames(4,.12);
    expect(internal.timeLeft).toBe(before);
    hud('.cw [data-tab="1"]').click();
    expect(hud('.cw-sheet [data-site="0"]')).not.toBeNull();
    hud('.cw-send').click();
    hold(180);
    expect(rig().cascade).toBe(true);
    expect(rig().detail?.file.focus).toBe('sweep');
    expect(rig().detail?.file.uses.trip).toBe(0);
    expect(internal.timeLeft).toBeGreaterThan(before+8);
    expect(internal.cash).toBeGreaterThan(900);
    key('e');frames(1);key('e','keyup');
    expect(rig().line.link).toBeDefined();
    hold(12);
    hud('.cw-tow').click();
    hold(12);
    expect(rig().line.link).toBeUndefined();
    const recorded=pd().stopRecording()!;
    expect(recorded.actions.map(a=>a.kind)).toEqual(['dispatch','tow','tow']);
    expect(recorded.countyDetail).toBe(true);
    const reports={...rig().detail!.file.uses};
    const clock=internal.timeLeft;
    pd().replayPlaythrough(recorded);
    await vi.waitFor(()=>expect(status().state).toBe('replaying'));
    const wallet=internal.career.profile.walletBalance;
    finishReplay();
    expect(status().drift).toEqual([]);
    expect(rig().cascade).toBe(true);
    expect(internal.timeLeft).toBe(clock);
    expect(internal.career.profile.walletBalance).toBe(wallet);
    expect(rig().calls).toBe(1);
    expect(rig().detail!.file.uses).toEqual(reports);
  }, 60000);

  it('replays a rotated presidential strafe in a county with the recorded clearance', async () => {
    const {resetSharedCountyProgress} = await import('./countyProgress');
    resetSharedCountyProgress({getItem:()=>JSON.stringify({cleared:['US-DC#6'],raids:[2]}),setItem:()=>{}});
    try {
      await startTestGame('ranch');
      const restore = useSmallCountyLayouts();
      try {
        await internal.hud.onStart!({kind:'challenge',season:'summer',regionId:'US-WI',countyIndex:1,weather:'clear',effects:'on',mapSeed:5});
      } finally { restore(); }
      const unit = () => (internal.town as import('../world/town').Town).countyWorks!.command!;
      pd().startRecording();
      frames(3);
      expect(unit().rank).toBe(2);
      expect(unit().base).toBeUndefined();
      const press = (k:string) => {key(k); frames(1); key(k,'keyup');};
      press('f');
      const time = internal.timeLeft;
      press('2');
      press('r');
      expect(internal.timeLeft).toBeLessThan(time);
      expect(document.querySelector('.op-desk')).toBeNull();
      press('Enter');
      expect(unit().active).toMatchObject({kind:'strafe',angle:Math.PI/4});
      hold(218);
      const recording = pd().stopRecording()!;
      expect(recording.commander).toBe(2);
      expect(recording.actions.map(a=>a.kind)).toEqual(['command']);
      pd().replayPlaythrough(recording);
      await vi.waitFor(()=>expect(status().state).toBe('replaying'));
      const wallet = internal.career.profile.walletBalance;
      finishReplay();
      expect(status().drift).toEqual([]);
      expect(unit().orders).toBe(1);
      expect(internal.career.profile.walletBalance).toBe(wallet);
    } finally { resetSharedCountyProgress(); }
  }, 90000);

  it('records a flare as a fixed world point and restores the same crossing on playback', async () => {
    await startTestGame('ranch');
    const restore = useSmallCountyLayouts();
    await internal.hud.onStart!({kind:'challenge',season:'summer',regionId:'US-AK',countyIndex:1,weather:'clear',effects:'on',mapSeed:5});
    restore();
    const herd = () => (internal.town as import('../world/town').Town).countyWorks!.wildlife!;
    pd().startRecording();
    frames(1);
    if (hud('.airlift button')) hud('.airlift button').click();
    frames(3);
    key('h'); frames(1); key('h','keyup');
    expect(hud('.wl-plot')).not.toBeNull();
    const time=internal.timeLeft;
    frames(3,.1);
    expect(internal.timeLeft).toBe(time);
    hud('.wl-send').click();
    hold(205);
    expect(herd().strikes).toBeGreaterThan(0);
    const lead={...herd().herds[0].center};
    const recording=pd().stopRecording()!;
    expect(recording.actions.map(a=>a.kind)).toEqual(['flare']);
    expect(recording.wildlife).toBe(true);
    pd().replayPlaythrough(recording);
    await vi.waitFor(()=>expect(status().state).toBe('replaying'));
    finishReplay();
    expect(status().drift).toEqual([]);
    expect(herd().herds[0].center).toEqual(lead);
  }, 60000);

  it('offers the real city work orders for unranked practice without unlocking the city', async () => {
    history.replaceState(null, '', '/?mode=challenge&region=US-WI&county=7&siege=full&season=summer');
    document.body.innerHTML = '<div id="game-root"></div><div id="hud-root"></div>';
    await bootGame();
    const siege = (internal.town as import('../world/town').Town).countyWorks!.siege!;
    expect(siege.rehearsal).toBe('full');
    expect(siege.drill).toBe(false);
    expect(siege.list.required.length).toBeGreaterThan(1);
    expect(siege.receipt()).toContain('No career credit');
    expect((internal as unknown as { runEligible: boolean }).runEligible).toBe(false);
  }, 90000);

  it('holds the siege board, times out into the relief wave and never settles a rehearsal', async () => {
    history.replaceState(null, '', '/?mode=challenge&region=US-WI&county=7&siege=1&season=summer');
    document.body.innerHTML = '<div id="game-root"></div><div id="hud-root"></div>';
    await bootGame();
    const state = () => (internal.town as import('../world/town').Town).countyWorks!.siege!;
    const wallet = internal.career.profile.walletBalance;
    expect(internal.campaign?.levelIndex).toBe(6);
    expect(state().drill).toBe(true);
    frames(1);
    key('b'); frames(1); key('b','keyup');
    expect(hud('.sb dialog[open]')).not.toBeNull();
    const left=internal.timeLeft;
    frames(3,.1); expect(internal.timeLeft).toBe(left);
    hud('.sb-title button').click();
    internal.earn(10000);
    internal.timeLeft=SIM_DT/2;
    internal.step(SIM_DT);
    expect(state().end?.won).toBe(false);
    expect(internal.mode).toBe('play');
    for(let i=0;i<400;i++)internal.step(SIM_DT);
    expect(internal.mode).toBe('results');
    expect(internal.campaign?.complete).toBe(false);
    expect(internal.career.profile.walletBalance).toBe(wallet);
  }, 90000);

  it('records a Public Works starting line and reproduces the truck turn from controls', async () => {
    await startTestGame('showcase');
    game.startJob(true);
    pd().startRecording();
    key('1'); frames(1); key('1','keyup');
    key('w'); key(' '); hold(105); key('w','keyup'); key(' ','keyup'); hold(42);
    hud('#playthrough-badge [data-pt=stop]').click();
    const recorded = pd().lastPlaythrough()!;
    expect(recorded.actions).toContainEqual(expect.objectContaining({ kind:'approach', lane:0 }));
    const truck = () => (internal.town as import('../world/town').Town).works!.truck;
    const expected = [truck().x, truck().y, truck().heading];
    expect(expected[0]).toBeGreaterThan(34);
    pd().replayPlaythrough(recorded);
    await vi.waitFor(() => expect(status().state).toBe('replaying'));
    finishReplay();
    expect([truck().x, truck().y, truck().heading]).toEqual(expected);
    expect(status().drift).toEqual([]);
  });

  it('stops the Public Works replay on its final tick even when a slow frame owes more', async () => {
    await startTestGame('showcase');
    game.startJob(true);
    pd().startRecording();
    key('w'); hold(10); key('w', 'keyup');
    const recorded = pd().stopRecording()!;
    pd().replayPlaythrough(recorded);
    await vi.waitFor(() => expect(status().state).toBe('replaying'));
    advanceTo(recorded.steps - 1);
    internal.frame(4 * SIM_DT);
    expect(status()).toMatchObject({ done: true, step: recorded.steps, drift: [] });
    expect(internal.acc).toBe(0);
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
