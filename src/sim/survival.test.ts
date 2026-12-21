import { describe, expect, it } from 'vitest';
import { createDozer } from '../vehicle/dozer';
import { createVehicle } from '../vehicle/runtime';
import type { Town } from '../world/town';
import { SIM_DT } from '../game/constants';
import { Survival, FIRE } from './survival';
import { buyCore } from '../game/careerShop';
import { CareerStore, emptyProfile, normalizeProfile } from '../game/career';
import { overtimeRate, Rampage, CLEAR_BONUS } from '../game/rampage';
import { pickShow } from '../fx/encore';

function street(drone = 0) {
  const dz = createDozer(0, 0, 0);
  const town = { vehicles: [], buildings: [] } as unknown as Town;
  const rig = new Survival(4, dz, { armor: 0, engine: 0, drone, recovery: 0 });
  const advance = (n: number) => {
    for (let i = 0; i < n; i++) rig.step(town, dz, [], SIM_DT);
  };
  return { dz, town, rig, advance };
}

describe('response and recovery', () => {
  it.each(Object.keys(FIRE))('telegraphs %s fire and cancels it on destruction', (id) => {
    const { town, rig, advance } = street();
    const v = createVehicle(id, 7, 0);
    v.traffic = { role: 'police' } as NonNullable<typeof v.traffic>;
    town.vehicles.push(v);
    for (let i = 0; i < 120 && !rig.attacks.length; i++) advance(1);
    expect(rig.attacks).toHaveLength(1);
    expect(rig.armor).toBe(100);
    v.status = 'wreck';
    advance(320);
    expect(rig.attacks).toHaveLength(0);
    expect(rig.armor).toBe(100);
    expect(rig.scrap.map((s) => s.value)).toEqual([20]);
  });

  it('gives Guard units faster, more accurate fire, with no civilian attacks', () => {
    const { town, rig, advance } = street();
    const guard = createVehicle('guard-humvee', 8, 0);
    town.vehicles.push(guard);
    advance(300);
    expect(rig.armor).toBe(100);
    guard.traffic = { role: 'police' } as NonNullable<typeof guard.traffic>;
    advance(900);
    expect(rig.armor).toBeLessThan(100);
    expect(FIRE['guard-humvee'].period).toBeLessThan(FIRE['police-cruiser'].period);
    expect(FIRE['guard-humvee'].accuracy).toBeGreaterThan(FIRE['police-cruiser'].accuracy);
  });

  it('only welds delivered salvage and never repairs engine damage', () => {
    const { town, dz, rig, advance } = street();
    rig.damage(112);
    expect(rig.armor).toBe(0);
    expect(rig.engine).toBe(88);
    advance(300);
    expect(rig.armor).toBe(0);
    rig.step(town, dz, [{ kind: 'breach', material: 'metal', x: 11, y: 0, z: 0, mag: 1 }], SIM_DT);
    for (let i = 0; i < 100 && !rig.drones[0].cargo; i++) advance(1);
    expect(rig.drones[0].cargo).toBe(5);
    expect(rig.armor).toBe(0);
    advance(65);
    expect(rig.armor).toBe(5);
    expect(rig.engine).toBe(88);
    rig.damage(5);
    expect(rig.engine).toBe(88);
    advance(120);
    expect(rig.armor).toBe(0);
  });

  it('orbits at cruise height, banks, descends to collect and climbs home before repairing', () => {
    const { town, dz, rig, advance } = street();
    const drone = rig.drones[0],
      start = { ...drone };
    advance(72);
    expect(Math.hypot(drone.x - dz.x, drone.y - dz.y)).toBeCloseTo(2);
    expect(drone.heading).not.toBe(start.heading);
    expect(Math.abs(drone.bank)).toBeGreaterThan(0.1);
    rig.damage(15);
    rig.step(town, dz, [{ kind: 'machine-break', x: 7, y: 0, z: 0, mag: 1 }], SIM_DT);
    for (let i = 0; i < 90 && !drone.cargo; i++) advance(1);
    expect(drone.cargo).toBe(10);
    expect(drone.altitude).toBeLessThan(1);
    expect(rig.armor).toBe(85);
    advance(60);
    expect(drone.altitude).toBeCloseTo(start.altitude);
    expect(rig.armor).toBe(95);
  });

  it('caps outstanding salvage and dispatches multiple faster drones after upgrades', () => {
    const { town, dz, rig, advance } = street(10);
    expect(rig.drones).toHaveLength(3);
    for (let i = 0; i < 90; i++) rig.step(town, dz, [{ kind: 'machine-break', x: 18, y: 0, z: 0, mag: 1 }], SIM_DT);
    expect(rig.scrap).toHaveLength(48);
    rig.damage(60);
    advance(100);
    expect(rig.armor).toBe(100);
    advance(1400);
    expect(rig.scrap).toHaveLength(0);
  });

  it('keeps old saves, prices the new tracks and caps the restart at one per run', () => {
    const p = normalizeProfile({ version: 1, coreUpgrades: { salvage: 3 }, walletBalance: 40000 });
    expect(p.coreUpgrades.drone).toBe(0);
    const store = new CareerStore();
    store.profile = p;
    expect(buyCore(store, 'drone').ok).toBe(true);
    expect(store.loadout().survival?.drone).toBe(1);
    expect(store.profile.walletBalance).toBeLessThan(40000);
    const s = new Survival(1, { x: 0, y: 0 }, { ...emptyProfile().coreUpgrades, engine: 10 });
    s.damage(400);
    expect(s.restart()).toBe(true);
    expect(s.engine).toBe(40);
    expect(s.restart()).toBe(false);
  });
});

it('uses prospective multiplier bands and checks out exactly once', () => {
  expect([0, 30, 60, 120, 180, 300].map(overtimeRate)).toEqual([1.25, 1.5, 2, 2.5, 3, 5]);
  const r = new Rampage(12, 1, 0, 2);
  r.gross = 151;
  expect(r.close('cooked')).toBe(true);
  expect(r.close('cash')).toBe(false);
  expect(r.payout).toBe(75);
  const clear = new Rampage(0, 0, 0, 0);
  clear.close('clear');
  expect(clear.payout).toBe(CLEAR_BONUS);
});

it('never repeats a celebration back to back', () => {
  const rolls = Array.from({ length: 500 }, (_, i) => (i + 0.5) / 500);
  const shows = new Set(rolls.map(roll => pickShow(undefined, roll)));
  expect(shows.size).toBe(22);
  for (const show of shows) expect(rolls.some(roll => pickShow(show, roll) === show)).toBe(false);
});
