// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { CareerStore } from '../game/career';
import { coreTrackCost } from '../game/careerShop';
import { HeavyShop } from './heavyShop';

function garage(balance: number) {
  const career = new CareerStore({getItem: () => null, setItem: vi.fn()});
  career.profile.walletBalance = balance;
  const actions = {close: vi.fn(), click: vi.fn(), purchased: vi.fn(), testDrive: vi.fn()};
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  const shop = new HeavyShop(host, career, actions);
  shop.show();
  const button = (selector: string) => host.querySelector<HTMLButtonElement>(selector)!;
  return {career, actions, host, button};
}

describe('Heavy Shop', () => {
  it('offers one purchase at a time and keeps the selected upgrade after installation', () => {
    const {career, actions, host, button} = garage(50000);
    expect(host.querySelectorAll('[data-buy-core]')).toHaveLength(1);
    button('[data-shop-tab=business]').click();
    expect(host.querySelector('[data-part="2"]')).toBeNull();
    button('[data-part="1"]').click();
    button('[data-buy-core=drone]').click();
    expect(career.profile.coreUpgrades.drone).toBe(1);
    expect(career.profile.walletBalance).toBe(50000 - coreTrackCost('drone',1)!);
    expect(button('[data-buy-core=drone]')).toBeTruthy();
    expect(actions.purchased).toHaveBeenCalledOnce();
    expect(actions.purchased).toHaveBeenCalledWith('wrench');
    expect(host.querySelector('.turntable')?.getAttribute('data-install')).toBe('wrench');
    button('[data-test-drive]').click();
    expect(actions.testDrive).toHaveBeenCalledOnce();
  });

  it('matches paint, equipment and construction feedback to successful transactions', () => {
    const {career,actions,button} = garage(10000000);
    button('[data-shop-tab=prestige]').click();
    button('[data-part="1"]').click();
    button('[data-buy-prestige]').click();
    expect(actions.purchased).toHaveBeenLastCalledWith('spray');
    career.profile.coreUpgrades.engine = 3;
    button('[data-shop-tab=skunkworks]').click();
    button('[data-buy-attachment]').click();
    button('[data-equip]').click();
    expect(actions.purchased).toHaveBeenLastCalledWith('latch');
    button('[data-shop-tab=prestige]').click();
    const parts = document.querySelectorAll<HTMLButtonElement>('[data-part]');
    for (const part of Array.from(parts)) {
      button('[data-part="' + part.dataset.part + '"]').click();
      const upgrade = button('[data-buy-prestige]');
      if (upgrade && !upgrade.disabled && upgrade.dataset.buyPrestige?.startsWith('yard')) {
        upgrade.click();
        break;
      }
    }
    expect(actions.purchased).toHaveBeenLastCalledWith('construction');
  });

  it('explains shortfalls and locked equipment without spending', () => {
    const {career, host, button} = garage(0);
    expect(button('[data-buy-core]').disabled).toBe(true);
    expect(button('[data-buy-core]').textContent).toContain('short');
    button('[data-shop-tab=skunkworks]').click();
    expect(host.textContent).toContain('level 3');
    expect(host.querySelector('[data-buy-attachment]')).toBeNull();
    button('[data-shop-tab=prestige]').click();
    button('[data-part="1"]').click();
    expect(career.profile.walletBalance).toBe(0);
  });
});
