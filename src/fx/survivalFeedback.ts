import type { AudioBus } from '../audio/synth';
import type { Survival } from '../sim/survival';
import type { Dozer } from '../vehicle/dozer';
import type { ParticlePool } from './particles';

/** Play a single fixed step's response cues in order after resolving the dozer's condition. */
export function playSurvivalFeedback(
  s: Survival,
  d: Dozer,
  armor: number,
  restarted: boolean,
  dt: number,
  audio: AudioBus,
  particles: ParticlePool
) {
  if (s.fired) {
    audio.noiseBurst(0.055, 0.17, 1400);
    audio.blip(108, 0.075, 0.09, 'triangle');
  }
  if (s.hit === 0.22) {
    particles.burst('spark', d.x, d.y, 1, 0.7);
    audio.clatter(0.85, 'metal');
    if (armor && !s.armor) {
      particles.sheets(d.x, d.y, 0.9, 5, 3);
      audio.radio('alert');
    }
  }
  if (s.repair === 0.65) {
    particles.arcSparks(d.x, d.y, 1, 0.3);
    audio.blip(820, 0.12, 0.07, 'sine');
  }
  if (restarted) audio.milestone(12);
  const health = s.engine / s.maxEngine;
  if (health < 0.75 && Math.floor(s.time * 3) !== Math.floor((s.time - dt) * 3)) {
    if (health < 0.5) particles.sootPlume(d.x, d.y, 1.4, 0.65);
    else particles.refrigerantPuff(d.x, d.y, 1.4, 0.2);
    if (health < 0.25) {
      particles.flames(d.x, d.y, 1.1, 4);
      if (Math.floor(s.time) !== Math.floor(s.time - dt)) audio.blip(290, 0.16, 0.085, 'square');
    }
  }
}
