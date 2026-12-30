// Coordinates in the plane of the camera, in units of the damage radius.
// This is a closed-form animation. Seeking, culling and a second draw at the
// same simulation tick must all give the same trajectories.
export const enum Plume {
  Fuel,
  Timber,
  Smoke,
  Steam,
  Flash,
  Dust,
  Oil,
  Straw,
  Powder,
  Arc,
  Meteor,
  Haze,
  Tank,
  Motor,
  Window,
  Crest,
  // Compact, independently transformed smoke and blast patches.
  Billow,
  Chaff,
  Roll,
  Jet,
  Skirt,
}

// Four simultaneous events always fit at full detail. Each
// contributes up to 15 trails, 12 billows and 5 ground sheets. A distant
// chain uses 3 trails, 4 billows and 2 sheets instead.
export const SOURCE_LIMIT = 112;
export const RICH_BLASTS = 4;
export const FULL_PATCHES = 32;
export const REDUCED_PATCHES = 9;

// A slot without a detonation never uses its nine secondary patches.
// Let the overlapping victory waves keep their smoke silhouettes until
// they dissipate, without growing FireMesh or exceeding its hard limit.
export function victoryBlastBudget(count: number) {
  const spare = (SOURCE_LIMIT - count) * REDUCED_PATCHES;
  return Math.min(8, RICH_BLASTS + Math.floor(spare / (FULL_PATCHES - REDUCED_PATCHES)));
}

export const noise = (k: number) => {
  const n = Math.sin(k * 133.1 + 45) * 4358.536;
  return n - Math.floor(n);
};
const { min, max, cos, sin, exp, PI } = Math;
const fade = (n: number) => max(0, min(1, n));
export const detonation = (mode: Plume) =>
  mode === Plume.Flash || mode === Plume.Powder || mode === Plume.Meteor || mode === Plume.Tank || mode === Plume.Motor;

export type Patch = (
  mode: Plume,
  x: number,
  y: number,
  radius: number,
  heat: number,
  opacity: number,
  seed: number,
  angle: number,
) => void;

// A front first outruns the burning gas. Ejecta travel on narrow paths,
// the hot pockets decelerate and roll up, and the dust stays near the ground.
// Rate and shape depend on the material. No town or gameplay RNG access.
export function explode(mode: Plume, t: number, wind: number, seed: number, reduced: boolean, emit: Patch) {
  if (t <= 0 || t >= 2.4) return;
  const flour = mode === Plume.Powder,
    oil = mode === Plume.Tank;
  const rock = mode === Plume.Meteor,
    motor = mode === Plume.Motor;
  const width = flour ? 1.24 : motor ? 0.67 : rock ? 1.12 : 0.92 + noise(seed + 12) * 0.18;
  const rise = flour ? 0.67 : oil ? 1.16 : motor ? 1.27 : rock ? 0.79 : 1;
  const burn = flour ? 0.33 : oil ? 0.82 : motor ? 0.39 : rock ? 0.48 : 0.6;
  const bias = wind * (1 - exp(-7 * t)) + (0.24 * noise(seed + 18) - 0.12);
  const smoke = flour ? Plume.Chaff : Plume.Billow;
  const clock = t * (motor ? 1.17 : 1);
  const r = (index: number) => noise(seed * 1.73 + index);
  // Projected debris jets. The head runs ahead of the cloud, the wake
  // gradually separates from the vent and crumbles in the shader.
  if (t < 1.02) {
    const count = reduced ? 3 : (motor ? 5 : rock ? 12 : 8) + Math.floor(4 * r(33));
    for (let i = 0; i < count; i++) {
      const k = 23 * i + 80,
        dt = clock - 0.058 * r(k + 1);
      if (dt <= 0) continue;
      const a = (PI * (i + 0.12 + 0.78 * r(k))) / count;
      const d = (1 - exp(-(7 + r(k + 5) * 4) * dt)) * (1.49 + 1.52 * r(k + 2));
      const dx = d * (width * cos(a) + bias * 0.64),
        dy = d * (sin(a) * rise + 0.06) - dt * dt * 0.8;
      const fraction = 0.39 - 0.23 * fade(dt);
      const length = Math.hypot(dx, dy) * fraction;
      const opacity = fade((0.61 + 0.39 * r(k + 8) - dt) * 2.6);
      if (opacity <= 0 || length < 0.02) continue;
      const halfWidth = (0.043 + 0.153 * r(k + 11)) * (0.72 + dt * 1.74) * min(1, d * 2);
      emit(
        Plume.Jet,
        dx * (1 - fraction),
        dy * (1 - fraction) + 0.07,
        length,
        halfWidth / length,
        opacity,
        seed + k,
        Math.atan2(dy, dx),
      );
    }
  }

  // Hot core, back row, then darker lobes in front. Vary the spacing and
  // delay, as well as radius, to avoid identical contours at peak expansion.
  const count = reduced ? 4 : (motor ? 6 : 9) + Math.floor(r(48) * 4);
  for (let i = 0; i < count; i++) {
    const k = 31 * i + 420;
    const core = i === 0,
      front = i >= count * 0.65;
    const dt = clock - (core ? 0 : r(k) * 0.086);
    if (dt <= 0) continue;
    const a = i * 2.399963 + r(11) * 6.28 + 0.53 * r(k + 3);
    const launch = 1 - exp(-dt * (5.7 + 4 * r(k + 6)));
    const spread = core ? 0.06 : 0.49 + 0.43 * r(k + 5);
    const side = cos(a) * spread * width;
    const up = core ? 0.8 : front ? 0.14 + 0.44 * r(k + 20) : 0.57 + 0.89 * r(k + 2);
    const buoyancy = (0.32 + 0.53 * r(k + 13)) * (front ? 0.54 : 1) * rise;
    const x = (side + bias * (0.46 + up * 0.47)) * launch + dt * (wind * 0.45 + side * 0.084);
    const y = up * rise * launch + buoyancy * dt + 0.06;
    const size =
      (core ? 0.79 : front ? 0.26 + 0.25 * r(k + 14) : 0.39 + 0.29 * r(k + 14)) *
      (launch + 0.21 * dt) *
      (motor ? 0.91 : 1);
    const life = (front ? 1.07 : 1.65) + 0.73 * r(k + 8);
    const opacity = fade((life - dt) * 1.5) * fade((2.39 - t) * 2);
    if (opacity <= 0) continue;
    const heat = fade(1.12 - dt / (burn * (0.69 + 0.65 * r(k + 4))) + (core ? 0.23 : front ? -0.36 : 0));
    emit(smoke, x, y, size, heat, opacity, seed + k, r(k + 19) * 0.58 - 0.29);
  }

  // Short, roiling curtains of displaced soil. Gaps between the sheets
  // keep the impact point visible and prevent a uniform shockwave ring.
  if (motor || t >= 1.14) return;
  const strips = reduced ? 2 : 5;
  for (let j = 0; j < strips; j++) {
    const k = 70 * j + 992;
    const dt = t - r(k + 9) * 0.08;
    if (dt <= 0) continue;
    const dx = (j % 2 ? -1 : 1) * (0.45 + 1.36 * r(k)) * (1 - exp(-9 * dt));
    const ground = -0.24 + 0.45 * r(k + 3);
    const radius = (0.43 + 0.43 * r(k + 7)) * (1 - exp(-11 * dt)) * (1 + 0.42 * dt);
    emit(
      Plume.Skirt,
      dx + wind * dt,
      ground + 0.14 * dt,
      radius,
      0.21 + dt * 0.42,
      fade((1.14 - dt) * 1.17) * 0.78,
      seed + k,
      0.19 * (r(k + 8) - 0.5),
    );
  }
}
