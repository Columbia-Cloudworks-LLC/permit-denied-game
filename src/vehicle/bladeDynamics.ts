import { DOZER } from '../game/constants';
import { clamp } from '../game/math';
import { roadSurfaceAt } from '../world/roads';
import { surfaceAt } from '../world/terrain';
import type { Town } from '../world/town';
import type { Dozer } from './dozer';
import type { VehicleState } from './types';

/** Resolve a single contact patch. Its centre of pressure is measured along
 * the vehicle, so approach bearings, wide blades and mirrored hits agree. */
export function lever(v: VehicleState, length: number, x: number, y: number, fx: number, fy: number) {
    const c = Math.cos(v.heading), s = Math.sin(v.heading);
    const offset = clamp(((x - v.x) * c + (y - v.y) * s) / length, -.5, .5);
    const lateral = c * fy - s * fx;
    return { offset, lateral };
}

/** Local resistance at the axle being lifted. A bank of masonry pins the
 * tyre, while a snowy shoulder offers less purchase than a dry road. */
export function axleResistance(town: Town, v: VehicleState, length: number, offset: number) {
    const arm = Math.sign(offset) * length * .36;
    const x = v.x + Math.cos(v.heading) * arm, y = v.y + Math.sin(v.heading) * arm;
    const surface = surfaceAt(town.surface, x, y);
    const bare = roadSurfaceAt(town.network, x, y, v.layer).on ? 1
        : surface === 'wet-edge' || (surface === 'water' && town.frozen) ? .58
        : surface === 'gravel' || surface === 'sand' ? 1.13 : .94;
    return (town.groundCondition === 'snow' ? bare * .76 : bare)
        + Math.min(.9, town.pile.heightAt(x, y) * .65);
}

/** Break static friction at one axle. Torque has to pay for the full
 * moment arm. A slow glancing bite runs out of energy well short of 90°. */
export function pry(v: VehicleState, length: number, patch: ReturnType<typeof lever>, speed: number, power: number) {
    const { offset, lateral } = patch;
    if (Math.abs(offset) < .195 || Math.abs(lateral) < .63 || speed * power < 1.45) return false;
    const axle = -Math.sign(offset) * length * .36;
    const rate = clamp(speed * power * (1.03 + Math.abs(offset)) / (length * .77), 0, 2.55);
    v.pivot = { axle, rate: Math.sign(offset) * lateral * rate, travel: 0,
        x: v.x + axle * Math.cos(v.heading), y: v.y + axle * Math.sin(v.heading) };
    v.sleeping = false;
    v.rest = v.omega = v.vx = v.vy = 0;
    return true;
}

/** Do not drag the axle after collision separation, or take a shortcut
 * through a corner. Limit tip travel even at a long simulation step. */
export function sweepAxle(v: VehicleState, dt: number, obstructed: () => boolean) {
    const p = v.pivot!;
    const px = v.x + p.axle * Math.cos(v.heading), py = v.y + p.axle * Math.sin(v.heading);
    if (Math.hypot(px - p.x, py - p.y) > .025 || v.status !== 'operational' || Math.hypot(v.vx, v.vy) > .25) {
        v.pivot = undefined;
        return;
    }
    const limit = Math.PI * .49;
    const arc = Math.min(limit - p.travel, Math.abs(p.rate) * dt);
    const n = Math.max(1, Math.ceil(arc * Math.abs(p.axle) * 2.6 / .085));
    for (let i = 0; i < n; i++) {
        const { x, y, heading } = v;
        v.heading += Math.sign(p.rate) * arc / n;
        v.x = p.x - p.axle * Math.cos(v.heading);
        v.y = p.y - p.axle * Math.sin(v.heading);
        if (obstructed()) {
            Object.assign(v, { x, y, heading, pivot: undefined });
            return;
        }
    }
    p.travel += arc;
    p.rate = Math.sign(p.rate) * Math.max(0, Math.abs(p.rate) - 1.24 * dt);
    if (p.travel >= limit - 1e-6 || !p.rate) v.pivot = undefined;
}

/** Mass-weighted normal coupling. A low blade carries a wreck while bearing
 * on it. Lifting it or backing off immediately gives drag control again. */
export function carry(d: Dozer, v: VehicleState, fx: number, fy: number, mass: number, push: number) {
    const closing = (d.vx - v.vx) * fx + (d.vy - v.vy) * fy;
    if (closing <= 0) return;
    const change = Math.min(DOZER.maxSpeed * 1.4, closing) / (mass + push);
    d.vx -= fx * change * mass;
    d.vy -= fy * change * mass;
    v.vx += fx * change * push;
    v.vy += fy * change * push;
    v.sleeping = false;
    v.rest = 0;
}
