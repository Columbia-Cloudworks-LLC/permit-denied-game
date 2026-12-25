import type { FloorFinish, Material } from "../structure/types";
import type { ClimateEnvelope } from "../world/climate";
import type { SeasonId, WeatherPreset } from "../world/season";
import { matColors, PAL, shade } from "./palette";

/** Horizontal direction points TO the sun. Rays travel along (dx, dy, -1). */
export type WallFace = "south" | "east";

const skies = {
  // Azimuth, elevation in degrees, warmth, direct light, tint of cast shade.
  "early-morning": [153, 23, .68, .86, 0x263758],
  morning: [128, 40, .27, .98, 0x203451],
  night: [120, 36, 0, .28, 0x101931],
  midday: [-32, 62, .11, 1, 0x172942],
  "late-afternoon": [-62, 33, .57, 1, 0x242747],
  "golden-hour": [-72, 19, 1, 1.1, 0x302451],
  overcast: [-48, 51, 0, .18, 0x283748],
  default: [-63, 39, .32, 1, 0x192940],
} as const;
export type Daylight = keyof typeof skies;

export function daylightPreset(search: string): Daylight {
  const name = new URLSearchParams(search).get("daylight");
  return name && Object.hasOwn(skies, name) ? name as Daylight : "default";
}

export interface Sunlight {
  tint: number;
  contrast: number;
  shadow: number;
  shadowStrength: number;
  key: string;
  x: number;
  y: number;
  elevation: number;
  /** Ground travel per unit of caster height. */
  slope: number;
  dx: number;
  dy: number;
  warmth: number;
  direct: number;
  shade: number;
  opacity: number;
  highlight: number;
}

const NEUTRAL_SHADOW_ALPHA = 0.22;
/** Cloud, rain, fog and dust scatter the light: flatter faces, softer shadows. */
function skyDiffusion(weather: Pick<WeatherPreset, "condition">): number {
  switch (weather.condition) {
    case "clear":
      return 1;
    case "heat":
      return 1.06;
    case "overcast":
      return 0.82;
    case "precip":
      return 0.8;
    case "storm":
    case "dust":
      return 0.7;
    case "fog":
      return 0.62;
    default: {
      const _never: never = weather.condition;
      return _never;
    }
  }
}

/** Bind once per combination of sky, climate and visual season. No simulation clock. */
export function sunlightFor(climate: Pick<ClimateEnvelope, "sun">, weather: Pick<WeatherPreset, "condition" | "light">,
  look: SeasonId, preset: Daylight = "default"): Sunlight {
  const { sun } = climate;
  const [azimuth, altitude, amber, intensity, cool] = skies[preset];
  const winter = look === "winter";
  const diffusion = skyDiffusion(weather) * (winter ? .94 : 1);
  const contrast = Math.round(sun.contrast * diffusion * 100) / 100;
  const shadowStrength = Math.round((sun.shadowAlpha / NEUTRAL_SHADOW_ALPHA) * Math.min(1, diffusion) * 100) / 100;
  // Storm light already attenuates the scene. Keep reflective paint legible at night.
  const skyTint = preset === 'night' ? 0xa9bfeb : preset === 'golden-hour' ? 0xffd5ac : preset === 'early-morning' ? 0xffe7d7 : 0xffffff;
  const tint = multiplyTint(multiplyTint(weather.light, sun.tint), skyTint);
  const angle = azimuth * Math.PI / 180;
  const elevation = (altitude - (winter ? 6 : 0)) * Math.PI / 180;
  const x = Math.cos(angle), y = Math.sin(angle);
  const length = 1 / Math.tan(elevation);
  const direct = intensity * Math.min(1, skyDiffusion(weather) ** 3);
  const warmth = amber * Math.min(1, direct) * (winter ? .72 : look === "autumn" ? 1.1 : 1);
  const shade = winter ? 0x335180 : sun.contrast > 1.2 && preset === "default" ? sun.shadow : cool;
  const opacity = Math.min(.49, (.36 + amber * .053) * direct * Math.sqrt(shadowStrength));
  return {
    tint, contrast, shadow: sun.shadow, shadowStrength,
    x, y, elevation, slope: length, dx: -x * length, dy: -y * length, direct, warmth,
    shade, opacity, highlight: warmth > .55 ? 0xffdc95 : 0xfff3cf,
    key: [tint, contrast, sun.shadow, shadowStrength, preset, look, weather.condition].join(":"),
  };
}

export const NEUTRAL_SUN = sunlightFor({ sun: { tint: 0xffffff, contrast: 1, shadow: PAL.shadow, shadowAlpha: .22 } },
  { light: 0xffffff, condition: "clear" }, "summer");
function multiplyTint(a: number, b: number): number {
  const mul = (shift: number) => Math.round((((a >> shift) & 255) * ((b >> shift) & 255)) / 255) << shift;
  return mul(16) | mul(8) | mul(0);
}

/** The light thrown over the whole view: warm for a fuel fireball, blue-white for an electrical arc. */
const FLASH_COLOR = { fire: 0xffc27a, arc: 0xd4e6ff };
const FLASH_ALPHA = 0.3;

/**
 * Screen wash for a fireball at brightness `level` (1 at detonation, fading to 0). Kept gentle,
 * halved under reduced effects and absent with effects off.
 */
export function blastFlash(level: number, detail: "on" | "reduced" | "off", tint: keyof typeof FLASH_COLOR = "fire"): { color: number; alpha: number } | null {
  const strength = detail === "off" ? 0 : detail === "reduced" ? 0.5 : 1;
  const alpha = Math.round(Math.max(0, Math.min(1, level)) ** 1.5 * FLASH_ALPHA * strength * 100) / 100;
  return alpha > 0 ? { color: FLASH_COLOR[tint], alpha } : null;
}

let active = NEUTRAL_SUN;

/** The renderer sets the town's sun before drawing; every face and shadow colour below reads it. */
export function setSunlight(sun: Sunlight): void {
  active = sun;
}

/** A face brightness step under the active sun: its distance from flat grows with contrast. */
function lit(step: number): number {
  return 1 + (step - 1) * active.contrast;
}

/** Ground shadow under the active sun: its colour, and `alpha` scaled by the sun's strength. */
export function shadowFill(alpha: number): { color: number; alpha: number } {
  return { color: active.shadow, alpha: Math.min(0.6, alpha * active.shadowStrength) };
}

export function daylight(): Sunlight {
  return active;
}

/** A small sky fill in shade and a warm key on exposed planes. Roll off bright
 * finishes gradually so even white membranes and snow retain their detail. */
function channel(n: number): number {
  return n < 223 ? n | 0 : 255 - 1024 / (n - 191) | 0;
}

export function illuminate(color: number, exposure: number, response = 1): number {
  const key = exposure * active.direct * response;
  const warm = active.warmth * Math.max(0, exposure);
  const sky = Math.max(0, -key);
  const energy = 1 + key * .165 * active.contrast;
  const r = (color >> 16) * (energy + warm * .19 - sky * .052) + 8 * warm + 3 * sky;
  const g = (color >> 8 & 255) * (energy + warm * .015) + 4 * sky;
  const b = (color & 255) * (energy - warm * .23 + sky * .09) + 13 * sky;
  return channel(r) << 16 | channel(g) << 8 | channel(b);
}

export function sideLight(nx: number, ny: number): number {
  return Math.min(1, (nx * active.x + ny * active.y) * 1.35);
}

/** A wall's authored paint is its albedo, before sun and damage. */
export function wallLight(base: number, face: WallFace, damaged = false, material?: Material): number {
  const dot = face === "east" ? active.x : active.y;
  const response = material === "concrete" ? 1.08 : material === "brick" ? 1.46 : material === "metal" ? 1.53 : 1.35;
  const color = illuminate(base, Math.min(1, dot * 1.7), response);
  return damaged ? shade(color, .86) : color;
}

export function wallFaceColor(material: Material, face: WallFace, damaged = false): number {
  return wallLight(matColors(material).side, face, damaged, material);
}

export function topFaceColor(material: Material, damaged = false): number {
  const c = matColors(material);
  const sunlit = shade(c.top, lit(1.06));
  return damaged ? shade(sunlit, 0.88) : sunlit;
}

export function floorFinishColor(finish: FloorFinish, edge = false): number {
  switch (finish) {
    case "concrete":
      return edge ? PAL.concreteDark : PAL.concrete;
    case "plank":
      return edge ? PAL.plankDark : PAL.plank;
    case "tile":
      return edge ? PAL.tileDark : PAL.tile;
    case "linoleum":
      return edge ? PAL.linoleumDark : PAL.linoleum;
    default: {
      const _never: never = finish;
      return _never;
    }
  }
}

export function brokenEdgeColor(material: Material): number {
  const c = matColors(material);
  return shade(c.dark, 0.72);
}

/** Roof slope brightness from the active sun, not camera facing, spread by the active sun's contrast. */
export function roofSlopeLight(verts: { x: number; y: number; z: number }[]): number {
  if (verts.length < 3) return 0;
  const a = verts[0]!;
  const b = verts[1]!;
  const c = verts[2]!;
  let nx = (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y);
  let ny = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
  let nz = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  if (nz < 0) {
    nx = -nx;
    ny = -ny;
    nz = -nz;
  }
  const len = Math.hypot(nx, ny, nz) || 1;
  return ((nx * active.x + ny * active.y) / len) * active.contrast;
}
