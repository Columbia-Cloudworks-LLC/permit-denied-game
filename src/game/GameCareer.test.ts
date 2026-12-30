// @vitest-environment happy-dom
import { frames, game, hud, internal, key, setupGame, skipWorldPaint, useSmallCountyLayouts } from './gameTestHarness';
import { describe, expect, it, vi } from 'vitest';
import { SIM_DT } from './constants';

setupGame('showcase');
skipWorldPaint();

describe('career: escrow settlement and the Home Yard', () => {
  type Career = import('./career').CareerStore;
  interface CareerInternals {
    earn(amount: number): number;
    goHome(): Promise<void>;
    career: Career;
    escrow: number;
    loadout: { topSpeed: number };
    town: { home?: import('../world/town').HomeYardLayout };
  }
  const career = () => (internal as unknown as CareerInternals).career;
  const inner = () => internal as unknown as CareerInternals;
  const park = (zone: { x: number; y: number; w: number; d: number }) => {
    Object.assign(internal.dozer, { x: zone.x + zone.w / 2, y: zone.y + zone.d / 2, vx: 0, vy: 0 });
  };

  it('applies repeat pay when a previously unreadable district recovers before settlement', async () => {
    const { CountyProgress } = await import('./countyProgress');
    let blocked = true;
    let saved = JSON.stringify({ cleared: ['US-IL#6'] });
    const store = {
      getItem() { if (blocked) throw Error('reading blocked'); return saved; },
      setItem(_key: string, value: string) { saved = value; },
    };
    const host = internal as unknown as {
      countyProgress: InstanceType<typeof CountyProgress>;
      judgeCampaign(run: unknown): void;
      settlement: import('./career').Settlement;
    };
    host.countyProgress = new CountyProgress(store);
    // Drive the original Illinois link, store, deployment and payout. This
    // check only consumes the district identity, never the Chicago skyline.
    const restore = useSmallCountyLayouts();
    await internal.hud.onStart!({ kind: 'challenge', season: 'summer', regionId: 'US-IL', countyIndex: 6, destinationId: 'gn-4883817',
      weather: 'clear', effects: 'on', mapSeed: 9 });
    restore();
    expect(host.countyProgress.isCleared('US-IL', 6)).toBe(false);
    const before = career().profile.walletBalance;
    inner().earn(1000);
    blocked = false;
    internal.campaign!.complete = true;
    host.judgeCampaign(internal.campaign);
    expect(host.settlement.replayMul).toBe(0.5);
    expect(career().profile.walletBalance - before).toBe(host.settlement.payout);
    const restored = new CountyProgress(store);
    expect(restored.visited('gn-4883817')).toBe(true);
    expect(restored.totalCleared()).toBe(1);
    expect(restored.visited('gn-4887398')).toBe(true);
  });

  it('forfeits all escrow when a Time Challenge run fails', async () => {
    useSmallCountyLayouts();
    game.setSession('challenge');
    internal.mode = 'play';
    const before = career().profile.walletBalance;
    expect(inner().earn(300)).toBe(300);
    internal.dozer.heat = 120;
    internal.step(SIM_DT);
    expect(internal.mode).toBe('results');
    expect(career().profile.walletBalance - before).toBe(0);
    internal.frame(5);
    // The career strip loads beside the boot.
    await vi.waitFor(() => {
      frames(1);
      expect(document.querySelector('.career-banked')?.textContent).toContain('earnings forfeited');
    });
  });

  it('never banks test-map, demo or brick-job escrow when the player switches to a real session', async () => {
    const before = career().profile.walletBalance;
    useSmallCountyLayouts();
    game.loadTestMap({ kind: 'asset', assetId: 'building:ranch', variant: 0 });
    inner().earn(800);
    game.setSession('sandbox');
    game.startJob();
    inner().earn(800);
    game.setSession('challenge');
    expect(career().profile.walletBalance).toBe(before);
    // The next live contract is also abandoned before its last objective.
    internal.mode = 'play';
    inner().earn(300);
    await inner().goHome();
    expect(career().profile.walletBalance - before).toBe(0);
  });

  it('keeps Sandbox score out of the wallet when the player bails out to the yard', async () => {
    const before = career().profile.walletBalance;
    inner().earn(800);
    await inner().goHome();
    expect(career().profile.walletBalance - before).toBe(0);
    expect(inner().town.home).toBeDefined();
    expect(location.search).toContain('home=1');
    // Proving-ground wrecks pay nothing.
    expect(inner().earn(500)).toBe(0);
    expect(inner().escrow).toBe(0);
  });

  it('opens the Heavy Shop on the apron, installs a purchase, and rolls out upgraded', async () => {
    await inner().goHome();
    career().bank(1_000_000, 0, 0.5);
    const stock = inner().loadout.topSpeed;
    park(inner().town.home!.apron);
    internal.step(SIM_DT);
    expect(internal.mode).toBe('shop');
    expect(career().profile.wearLevel).toBe(0);
    const shop = document.querySelector<HTMLElement>('.heavy-shop')!;
    expect(shop.hidden).toBe(false);
    shop.querySelector<HTMLButtonElement>('[data-buy-core="drivetrain"]')!.click();
    shop.querySelector<HTMLButtonElement>('[data-buy-core="drivetrain"]')!.click();
    expect(career().profile.coreUpgrades.drivetrain).toBe(2);
    shop.querySelector<HTMLButtonElement>('[data-shop-close]')!.click();
    expect(internal.mode).toBe('play');
    expect(inner().loadout.topSpeed).toBeGreaterThan(stock);
    // Rolled out clear of the apron: the shop does not reopen.
    internal.step(SIM_DT);
    expect(internal.mode).toBe('play');
  });

  it('demolishes a shop with the blade, files once, and restores without paying or losing the work order', async () => {
    const { RENEWAL_KEY, resetRenewal } = await import('./renewal');
    const host = internal as unknown as {
      town: import('../world/town').Town;
      rules: { homeYard: import('./session').HomeYardLayoutInputs };
      homeYard: import('./homeController').HomeYardController;
    };
    resetRenewal();
    await inner().goHome();
    const balance = career().profile.walletBalance;
    const front = host.town.buildings.find(b => b.lotId === 'vp.marisol')!;
    game.lookAtWorld(front.x + front.w * front.cellSize / 2, 137, -Math.PI / 2);
    key(' '); key('w');
    for (let i=0; i<380; i++) internal.step(SIM_DT);
    key('w','keyup'); key(' ','keyup');
    expect(front.cells.some(c=>c.hp < c.maxHp) || front.retired).toBe(true);
    expect(host.rules.homeYard.renewal!.pending).toHaveProperty(['vp.marisol']);
    expect(inner().escrow).toBe(0);
    expect(career().profile.walletBalance).toBe(balance);
    window.dispatchEvent(new Event('pagehide'));
    expect(JSON.parse(localStorage.getItem(RENEWAL_KEY)!).pending).toHaveProperty(['vp.marisol']);
    const stage = host.rules.homeYard.stage;
    await inner().goHome();
    expect(host.rules.homeYard.renewal!.lots['vp.marisol'].count).toBe(1);
    host.homeYard.read();
    document.querySelector<HTMLButtonElement>('#villa-map [data-go=restore]')!.click();
    expect(internal.mode).toBe('play');
    expect(host.rules.homeYard.stage).toBe(stage);
    expect(host.rules.homeYard.renewal!.lots['vp.marisol']).toMatchObject({count:1,phase:'open'});
    expect(career().profile.walletBalance).toBe(balance);
    expect(host.town.buildings.every(b => !b.fullyDown)).toBe(true);
    resetRenewal();
  }, 20000);

  it('unfolds the atlas from the Spruce Moose ramp', async () => {
    await inner().goHome();
    park(inner().town.home!.lowboy);
    internal.step(SIM_DT);
    expect(internal.mode).toBe('pause');
    // Dispatch is the atlas itself now: no setup page in between.
    await vi.waitFor(() => expect(document.querySelector('.atlas-macro')).not.toBeNull());
  });
});

describe('county checklist', () => {
  it('starts the local attraction directly and restores it on retry', { timeout: 120_000 }, async () => {
    // Full Clay City frontage, placement and damage run in world/exhibit.
    // Exercise the real attraction installer and checklist on fresh lots here.
    useSmallCountyLayouts('landmark');
    await internal.hud.onStart!({ kind: 'challenge', season: 'summer', regionId: 'US-IL', countyIndex: 1,
      destinationId: 'gn-4243951', weather: 'clear', effects: 'on', mapSeed: 17 });
    frames(1);
    expect(internal.mode).toBe('play');
    expect(internal.town).toHaveProperty('exhibit.kind', 'cow');
    const original = internal.town;
    const seed = original.seed;
    internal.frame(5);
    internal.hud.onMenu!();
    frames(1);
    expect(hud('.my-list').textContent).toContain('Gladys');
    expect(hud('.my-list').textContent).toContain('Optional');
    internal.hud.onRestart!();
    frames(1);
    expect(internal.town).toHaveProperty('exhibit.kind', 'cow');
    // Vitest also traverses both graphs for a negated toBe on objects.
    expect(Object.is(internal.town, original)).toBe(false);
    expect(internal.town.seed).toBe(seed);
    expect(internal.mode).toBe('play');
  });
});
