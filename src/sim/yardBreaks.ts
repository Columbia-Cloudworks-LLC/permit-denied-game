import { preserveEffects } from '../fx/fidelity';
import type { ParticlePool } from "../fx/particles";
import { spill } from './deluge';
import { DEBRIS } from "../game/constants";
import type { DebrisSkin, Material, Prop } from "../structure/types";
import type { AssetDef } from "../world/catalog";
import { privacyFinishes } from "../world/residentialAssets";
import type { Town } from "../world/town";
import { addDebrisBody } from "./debris";

/** Short-lived ground effects. Physical pieces go through the normal rubble budget. */
export interface YardBreak {
  x: number; y: number;
  prop: Prop;
  heading: number;
  radius: number;
  age: number;
  life: number;
}

export const MAX_YARD_BREAKS = 12;

/** The ladder gets extra space during placement. Only the vessel stops the machine. */
export function roundRadius(p: Prop): number {
  return p.assetId === "yard-pool" ? p.w * .425 :
    p.assetId === "trampoline" || p.assetId === "paddling-pool" ? p.w * .5 : 0;
}

interface Piece {
  skin?: DebrisSkin;
  material?: Material;
  heading?: number;
  speed?: number;
  up?: number;
  side?: number;
  spin?: number;
}

/**
 * Only the pieces that need to read as the original article get special handling.
 * A run of twelve boards is one tipping panel plus its snapped post. A thrown
 * piece carries its share of the mass even after the body budget fills.
 * Return the sound of the break, or undefined to use the normal catalog recipe.
 */
export function breakYardAsset(town: Town, prop: Prop, def: AssetDef, nx: number, ny: number, particles: ParticlePool): Material | "splash" | undefined {
  if (def.family !== "residential") return;
  const { assetId: id, heading, variant } = prop;
  const x = prop.x + prop.w / 2, y = prop.y + prop.d / 2;
  const h = def.footprint.h;
  if (!nx && !ny) nx = 1;
  const direction = Math.atan2(ny, nx);
  const handed = Math.sin(x * 37 + y * 9);
  const fabric = [0xe34c36, 0x26a9ad, 0xffc840][variant];

  function footprint(radius: number, life: number) {
    const list = town.yardBreaks ??= [];
    if (list.length >= MAX_YARD_BREAKS) list.shift();
    list.push({ x, y, prop, heading: direction, radius, age: 0, life });
  }

  function toss(share: number, w: number, d: number, z: number, tint: number, opts: Piece = {}) {
    const mass = share * def.mass, material = opts.material ?? def.material;
    if (!preserveEffects && town.rubble.length >= DEBRIS.remnantCap + DEBRIS.fragmentCap) {
      town.pile.addMass(x, y, mass, material);
      return;
    }
    const speed = opts.speed ?? 2.3, side = opts.side ?? 0;
    addDebrisBody(town, {
      x: x - ny * side, y: y + nx * side, w, d, mass, material, tint,
      layer: share >= .35 ? "remnant" : "fragment",
      skin: opts.skin, shape: w > 3 * d ? "beam" : "panel",
      elev: (town.network.grade ? 0 : prop.elev) + z, heading: opts.heading ?? heading, omega: opts.spin ?? side * 4,
      vx: nx * speed - ny * side * 2.6, vy: ny * speed + nx * side * 2.6, vz: opts.up ?? 1.6,
    });
  }

  switch (id) {
    case "yard-pool":
    case "hot-tub":
    case "paddling-pool": {
      const big = id === "yard-pool", tub = id === "hot-tub";
      const radius = roundRadius(prop) || prop.w / 2;
      const uncovered = town.look !== "winter" || tub;
      if (uncovered) {
        footprint(radius, big ? 5 : 3.2);
        town.yardBreaks!.at(-1)!.heading += .34 * handed;
        spill(town,'pool',x,y,radius,nx,ny,big ? .86 : tub ? .54 : .29);
      }
      for (const sign of [-1, 1]) {
        toss(big ? (uncovered ? .41 : .46) : .5, radius, h * .62, h * .45, tub ? 0xb4764c : big ? 0x76aac4 : 0xffb931,
          { side: sign * radius * .58, heading: direction, speed: 1.4 });
      }
      if (big) toss(.08, 1.31, .49, h, 0xdce3dc, { skin: "ladder", side: .72, up: 3, spin: -4.45, speed: 3 });
      if (big && uncovered) toss(.1, .62, .62, h, 0xff743c, { skin: "float", side: -.32, up: 4.1, speed: 4.5, spin: 6 });
      return uncovered ? "splash" : def.material;
    }
    case "chain-fence":
    case "privacy-fence":
    case "weathered-fence":
    case "picket-fence":
    case "rail-fence": {
      const picket = id === "picket-fence", rail = id === "rail-fence";
      const wire = id === "chain-fence";
      const tint = wire ? (variant === 2 ? 0x607e72 : 0xa0adb3) :
        picket ? 0xf9f0d7 : rail ? 0xb88654 : id === "weathered-fence" ? 0x9d8b71 : privacyFinishes[variant];
      const run = Math.max(prop.w, prop.d);
      const forward = ny * Math.cos(heading) - nx * Math.sin(heading) >= 0;
      // Vary how high and how far each bay tips. A latch releases before
      // its hinges, so the departing leaf turns in the direction of impact.
      const failure = Math.abs(Math.floor(13 * x + 9 * y)) % 4;
      const spin = prop.gate ? prop.gate * (forward ? 4 : -4) : .47 * (failure - 1.5);
      if ((prop.gate || (prop.lotId && !failure)) && (town.yardBreaks?.length ?? 0) < 8) footprint(0, 9);
      toss(.74, run * .87, h * .9, h * .45, tint, {
        skin: wire ? "wire" : picket ? "pickets" : rail ? "rails" : "boards", heading: heading + (forward ? 0 : Math.PI),
        up: prop.gate ? 2.4 : .32 + failure * .43, spin, speed: wire ? 1.36 : 1.43 + failure * .24,
      });
      toss(.26, h * .92, .13, h * .62, tint, { side: .38 * run, heading: direction, up: wire ? 1.45 : 2.5 });
      return def.material;
    }
    case "garden-shed":
    case "greenhouse": {
      const glass = id === "greenhouse";
      footprint(0, 9);
      toss(.46, 1.68, 1.1, 1.56, 0x465662, {
        skin: "roofing", material: glass ? "metal" : "wood",
        heading: heading + Math.PI * .5, spin: -2.7 + handed, side: -.45, speed: 3.3 + handed,
      });
      toss(.32, 1.46, .94, .83, [0xad5641, 0x729686, 0x7897a4][variant]!, { side: .61 });
      toss(.13, .49, .35, .45, glass ? 0xd58150 : variant === 1 ? 0xffc829 : 0xd74636,
        { skin: glass ? undefined : "toolbox", material: glass ? "brick" : "metal", up: 3, spin: 5 });
      toss(.09, 1.2, .11, .81, 0xd8b774, { side: -.25, material: "wood", up: 2.8, spin: 6, speed: 4 });
      if (glass) particles.spawn("glass", x, y, 1.5, 9, 3.2, 3);
      return def.material;
    }
    case "foundation-bed":
    case "flower-border":
    case "planter":
    case "raised-bed": {
      if (id !== "planter" && (town.yardBreaks?.length ?? 0) < 9) footprint(0, 8);
      const long = Math.max(prop.w, prop.d);
      particles.cropFrags(x, y, .36, 7, town.look === "winter" ? 0xdeedf2 : variant === 4 ? 0xdba26a : 0x74a23d);
      toss(.63, long * .56, .145, .17, id === "planter" ? 0xc97041 : 0x9f734a, { side: -.14, spin: 2.3 });
      toss(.37, .3, .23, .3, variant === 4 ? 0xd9af80 : 0x53753d, { side: .16, up: 2.7, spin: -5 });
      return def.material;
    }
    case "yard-sale":
    case "model-town":
      toss(.61, 1.76, .56, .73, 0xb87e4b, { heading, spin: handed * 4 });
      for (const side of [-1, 0, 1]) toss(.13, .28, .2, .94,
        [0xd34628, 0xffb842, 0x465662][1 + side], { side: side * .59, up: 4 + side, spin: side * 5 });
      return def.material;
    case "trampoline":
      toss(.66, 2.38, 2.38, .62, 0x26a9ad, { skin: "mat", up: 4.7, heading: direction, spin: 2.4 });
      for (const side of [-.8, .8]) toss(.17, .82, .09, .32, 0xa0adb3, { side });
      return def.material;
    case "patio-table":
      toss(.57, 1.17, .86, 1.56, fabric, { skin: "parasol", spin: -5, speed: 3.1 });
      toss(.36, 1.55, .07, .83, 0xe4ecf2, { side: .43, spin: 4 });
      toss(.07, .19, .14, .86, 0xfbcb39, { side: -.27, spin: 7, up: 4.2 });
      return def.material;
    case "patio-chair":
    case "lounger":
      toss(.68, def.footprint.w * .9, .42, .36, fabric, { side: handed * .35, spin: 6 * handed, speed: 4 + handed, up: 3.6 });
      toss(.32, .53, .18, .65, 0xefd3a6, { side: .3, spin: 4 });
      return def.material;
    case "recycling-bin":
      toss(.83, .68, .44, .45, 0x3276ad, { spin: 4 });
      toss(.17, .47, .32, .74, 0x224869, { spin: -6, side: .29, up: 3.2 });
      particles.cropFrags(x, y, .55, 6, 0xebe2c5);
      return def.material;
    case "flamingo":
      toss(1, .4, .21, .53, 0xff7197, { spin: 7, up: 4, speed: 4.3 });
      return def.material;
    default:
      return;
  }
}
