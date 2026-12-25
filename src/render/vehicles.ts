import { Graphics } from "pixi.js";
import { DOZER } from "../game/constants";
import type { Dozer } from "../vehicle/dozer";
import { groundPoint } from "./groundProjection";
import { drawTrim } from "./trim";
import { depthKey } from "../world/iso";
import { daylight } from "./lighting";
import { flightPainter } from "./freewayFlight";
import { drawOrientedIsoBox, headingOffset, mixHex, PAL } from "./drawIso";

export function drawDozer(g: Graphics, d: Dozer, emphasis = false, bladeWidth = 1): void {
  const flight = d.fall ? flightPainter(d) : undefined;
  const box = flight?.box ?? drawOrientedIsoBox;
  const h = d.heading;
  const look = d.look;
  const [paint, dark, top] = liveryColors(look);
  const sun = daylight();
  const facing = Math.max(0, Math.cos(h) * sun.x + Math.sin(h) * sun.y);
  const flash = Math.min(1, facing * sun.direct);
  const steel = mixHex(0x8da4b8, sun.highlight, flash * .56);
  const bladeZ = .04 + .28 * d.lift * d.lift * (3 - 2 * d.lift);
  const pulse = Math.sin(d.motorTime * 32);
  const rumble = pulse * (.012 + .024 * Math.abs(d.throttle ?? 0) + .09 * Math.exp(-4 * d.motorTime));
  const reach = DOZER.bladeReach - 0.08 + (d.bladeDown ? 0.04 : 0);

  if (emphasis && !flight) {
    box(g, d.x, d.y, h, 3.6, 2.7, 0, 0.06, 0x1a140c, 0x1a140c, 0x1a140c, 0.85);
    box(g, d.x, d.y, h, 0.42, 0.42, 2.55, 1.05, 0xfff1b0, 0xc48a20, 0xffe08a, 1);
  }


  for (const side of [-1, 1]) {
    const track = headingOffset(d.x, d.y, h, -0.08, side * 0.62);
    box(g, track.x, track.y, h, 2.15, 0.4, 0.0, 0.3, PAL.dozerTrack, 0x151514, 0x33332e, 1);
    for (let i = 0; i < 6; i++) {
      const travel = (d.odo - side * .62 * h) * .55;
      const grouserAlong = -1.08 + i * .36 + (travel - Math.floor(travel / .36) * .36);
      const wrap = Math.max(0, Math.abs(grouserAlong) - .88);
      const pad = headingOffset(track.x, track.y, h, grouserAlong, 0);
      box(g, pad.x, pad.y, h, 0.16, 0.44, 0.22 - wrap, 0.1, 0x4a4a44, 0x1a1a18, 0x3a3a36, 1);
      if (flight) box(g, pad.x, pad.y, h, .13, .43, -.043, .05, 0x43433f, 0x48463e, 0x24241e);
    }
    const idlerF = headingOffset(track.x, track.y, h, 0.88, 0);
    const idlerR = headingOffset(track.x, track.y, h, -0.88, 0);
    box(g, idlerF.x, idlerF.y, h, 0.28, 0.36, 0.08, 0.22, 0x5a5a54, 0x2a2a26, 0x44443e, 1);
    box(g, idlerR.x, idlerR.y, h, 0.28, 0.36, 0.08, 0.22, 0x5a5a54, 0x2a2a26, 0x44443e, 1);
  }

  // Hull pitch, roll and impact compression ride on the tracks; the tracks stay on the ground.
  const fx = Math.cos(h), fy = Math.sin(h), squash = d.lastImpact * 0.22;
  const zAt = (p: { x: number; y: number }, z: number) => {
    const dx = p.x - d.x, dy = p.y - d.y;
    return Math.max(0, z + rumble - d.pitch * (dx * fx + dy * fy) + d.roll * (dy * fx - dx * fy) - squash);
  };

  const belly = headingOffset(d.x, d.y, h, -0.12, 0);
  box(g, belly.x, belly.y, h, 1.55, 0.92, zAt(belly, 0.2), 0.22, dark, 0x6a5410, dark, 1);

  if (flight) {
    box(g, belly.x, belly.y, h, 1.48, .86, .13, .08, 0x665735, 0x433f32, 0x353333);
    for (const u of [-.61, .54]) {
      const axle = headingOffset(d.x, d.y, h, u, 0);
      box(g, axle.x, axle.y, h, .23, 1.12, .06, .1, 0x635637, 0x292922, 0x393934);
    }
  }
  const engine = headingOffset(d.x, d.y, h, -0.52, 0.04);
  box(g, engine.x, engine.y, h, 1.05, 1.08, zAt(engine, 0.38), 0.58, paint, dark, top, 1);
  // Recessed access vent and the folded edge of the engine cover.
  for (let i = 0; i < 4; i++) {
    const p = headingOffset(engine.x, engine.y, h, -.37 + i * .083, 0);
    box(g, p.x, p.y, h, .039, .63, zAt(p, .959), .014, 0x353831, dark, dark, 1);
  }
  const grill = headingOffset(d.x, d.y, h, -1.02, 0.04);
  box(g, grill.x, grill.y, h, 0.12, 0.86, zAt(grill, 0.42), 0.42, 0x3a3a36, 0x1a1a18, 0x555550, 1);
  // Segmented blue-steel guards retreat from the engine as plating breaks away.
  const damage = look?.engineDamage ?? 0;
  if (damage) {
    // Split hood panels remain legible even without particle effects.
    for (const side of [-1, 1]) {
      const panel = headingOffset(d.x, d.y, h, -.61, side * .23);
      box(g, panel.x, panel.y, h + side * damage * .055, .91, .38, zAt(panel, .96),
        .04 + damage * .065 + (damage === 4 ? .07 * pulse : 0), dark, 0x281e16,
        damage >= 3 ? 0x392f27 : 0x806849, 1);
    }
    const seam = headingOffset(d.x,d.y,h,-.64,0);
    box(g,seam.x,seam.y,h,.82,.10 + .05 * damage,zAt(seam,1.06 + damage * .065),.09,
      dark,dark,damage >= 3 ? 0xff6824 : damage >= 2 ? 0xffab39 : 0xffed92,1);
  }
  if (look?.plates !== undefined) {
    for (const side of [-1,1]) {
      const rail = headingOffset(d.x,d.y,h,-.49,side*.61);
      box(g,rail.x,rail.y,h,1.15,.1,zAt(rail,.54),.12,steel,dark,steel,1);
      for (let i=look.plates;i<4;i++) {
        const lug=headingOffset(d.x,d.y,h,-.9+i*.275,side*.62);
        box(g,lug.x,lug.y,h,.17,.21,zAt(lug,.64),.19,0x874521,dark,0xffdc89,1);
      }
    }
    const thick = look.reinforced ? .27 : .21;
    for (const side of [-1, 1]) for (let i = 0; i < look.plates; i++) {
      const at = headingOffset(d.x, d.y, h, -.9 + i * .275, side * .57);
      const bent = look.dentedPlate && i === look.plates - 1;
      const yaw = bent ? h + side * .48 : h;
      box(g, at.x, at.y, yaw, .25, thick, zAt(at,.42), bent ? .46 : .62, 0x486c84, 0x223e52, 0xa6cde0);
      box(g, at.x, at.y, yaw, .21, thick, zAt(at,bent ? .88 : 1.04), .115, 0x86cadd, dark, bent ? 0xff933c : 0xc5faff);
    }
  }
  const stack = headingOffset(d.x, d.y, h, -0.72, 0.28);
  box(g, stack.x, stack.y, h, 0.12, 0.12, zAt(stack, 0.94), 0.55, 0x4a4844, 0x2a2824, 0x6a6864, 1);
  const cap = headingOffset(stack.x, stack.y, h, 0, 0);
  box(g, cap.x, cap.y, h, 0.18, 0.18, zAt(cap, 1.46 + .045 * (pulse + 1) + .07 * Math.abs(d.throttle ?? 0)), 0.08, 0x2a2824, 0x1a1814, 0x3a3834, 1);

  const ripper = headingOffset(d.x, d.y, h, -1.28, 0);
  if (look?.aux === 'seismic_ripper') {
    // A heavier shank; down, it bites into the ground.
    const down = !!look.auxActive;
    box(g, ripper.x, ripper.y, h, 0.34, 0.32, zAt(ripper, down ? 0 : .76), down ? .86 : .91, 0xb05620, 0x4a1e10, down ? 0xf56422 : 0xffef93, 1);
    for (const side of [-1,1]) {
      const rod=headingOffset(d.x,d.y,h,-1.22,side*.19);
      box(g,rod.x,rod.y,h,.1,.11,zAt(rod,down?.18:.67),down?.87:.34,steel,dark,0xffffff,1);
    }
  } else box(g, ripper.x, ripper.y, h, 0.22, 0.18, zAt(ripper, 0.18), 0.42, PAL.blade, 0x4a4c50, 0x8a9094, 1);
  drawRearAttachment(g, d, h, zAt, box);

  const bladeCenter = headingOffset(d.x, d.y, h, reach, 0);
  const cabCenter = headingOffset(d.x, d.y, h, 0.02, -0.16);
  const bladeInFront = depthKey(bladeCenter.x, bladeCenter.y, 0.4) > depthKey(cabCenter.x, cabCenter.y, 0.9);

  const drawArmsAndBlade = () => {
    for (const side of [-1, 1]) {
      const root = headingOffset(d.x, d.y, h, 0.28, side * 0.42);
      const mid = headingOffset(d.x, d.y, h, 0.72, side * 0.5);
      box(g, root.x, root.y, h, 0.55, 0.13, zAt(root, 0.28), 0.16, dark, 0x6a5410, paint, 1);
      // A two-stage ram, with more chrome exposed as the blade drops.
      const rod = headingOffset(d.x, d.y, h, .66, side * .55);
      box(g, rod.x, rod.y, h, .12, .12, zAt(rod, bladeZ + .28), .38 - .27*d.lift, steel, 0x738190, 0xf4faff, 1);
      box(g, rod.x, rod.y, h, .16, .16, zAt(rod, .69), .2, top, dark, paint, 1);
      box(g, mid.x, mid.y, h, 0.7, 0.1, zAt(mid, bladeZ + 0.18), 0.12, PAL.blade, 0x4a4c50, 0x8a9094, 1);
    }
    for (let i = -2; i <= 2; i++) {
      const t = i / 2;
      const yaw = h + t * 0.38;
      const p = headingOffset(d.x, d.y, h, reach + Math.abs(t) * 0.14, t * DOZER.bladeHalf * bladeWidth * 0.9);
      box(g, p.x, p.y, yaw, 0.2, DOZER.bladeHalf * bladeWidth * 0.46, zAt(p, bladeZ), 0.58, steel, 0x414b5b, mixHex(0x788791, steel, .74), 1);
    }
    const lip = headingOffset(d.x, d.y, h, reach + 0.06, 0);
    box(g, lip.x, lip.y, h, 0.08, DOZER.bladeHalf * bladeWidth * 1.72, zAt(lip, bladeZ + 0.5), 0.1, mixHex(0xcbd6de, sun.highlight, flash), 0x525960, steel, 1);
    if (look?.blade) {
      // Shaped-charge pucks along the blade top: cold while charging, hot orange when ready.
      const hot = look.blade === 'armed' ? (look.flicker ? 0xfff2a0 : 0xff9a30) : look.blade === 'ready' ? 0xff7a1e : 0x5a4636;
      for (let i = -2; i <= 2; i++) {
        const puck = headingOffset(d.x, d.y, h, reach + 0.02, i * DOZER.bladeHalf * bladeWidth * 0.36);
        const lit = i + 2 < (look.bladePucks ?? 5);
        const color = lit ? look.blade === 'charging' ? 0xffcc54 : hot : 0x403632;
        box(g, puck.x, puck.y, h, .22, .25, zAt(puck, bladeZ + 0.6), lit ? look.blade === 'armed' ? .38 : look.blade === 'ready' ? .26 : .13 : .06, color, 0x2a1a10, color, 1);
      }
    }
  };

  const drawCab = () => {
    const cab = headingOffset(d.x, d.y, h, 0.02, -0.16);
    box(g, cab.x, cab.y, h, 0.78, 0.74, zAt(cab, 0.72), 0.7, PAL.dozerCabin, 0x1a2830, 0x3a5568, 1);
    const glass = headingOffset(d.x, d.y, h, 0.18, -0.16);
    box(g, glass.x, glass.y, h, 0.53, 0.758, zAt(glass, 0.92), 0.38, PAL.cabGlass, 0x1a3040, mixHex(0x5084a3, sun.highlight, flash * .69), .96);
    box(g, glass.x, glass.y, h, .54, .76, zAt(glass, 1.21), .054, steel, 0x477083, steel, .78);
    for (const side of [-1, 1]) {
      const post = headingOffset(cab.x, cab.y, h, .35, side * .365);
      box(g, post.x, post.y, h, .054, .065, zAt(post, .85), .52, paint, dark, paint, 1);
    }
    for (const s of [-1, 1]) {
      const mirror = headingOffset(cab.x, cab.y, h, .25, s * (.5 + rumble * .6));
      box(g, mirror.x, mirror.y, h, .06, .23, zAt(mirror, 1.25), .045, dark, dark, dark, 1);
      box(g, mirror.x, mirror.y, h, .075, .12, zAt(mirror, 1.14), .2, steel, 0x192230, 0x7791a3, 1);
      if ((d.throttle ?? 0) < 0) {
        const lamp = headingOffset(d.x,d.y,h,-1.06,s*.4);
        box(g,lamp.x,lamp.y,h,.12,.16,zAt(lamp,.72),.12,0xfffbd2,0xffecaf,0xfffddd,1);
      }
    }
    const roof = headingOffset(d.x, d.y, h, 0.02, -0.16);
    box(g, roof.x, roof.y, h, 0.82, 0.78, zAt(roof, 1.38), 0.1, paint, dark, top, 1);
    const lightL = headingOffset(d.x, d.y, h, 0.42, -0.38);
    const lightR = headingOffset(d.x, d.y, h, 0.42, 0.08);
    box(g, lightL.x, lightL.y, h, 0.08, 0.1, zAt(lightL, 0.86), 0.1, PAL.asphaltLine, 0x8a7a30, 0xf0e080, 1);
    box(g, lightR.x, lightR.y, h, 0.08, 0.1, zAt(lightR, 0.86), 0.1, PAL.asphaltLine, 0x8a7a30, 0xf0e080, 1);
    if (look?.blade === 'ready' || look?.blade === 'armed') {
      // ROPS amber beacon.
      const lit = look.blade === 'ready' || look.flicker;
      box(g, roof.x, roof.y, h, 0.16, 0.16, zAt(roof, 1.48), 0.14, lit ? 0xffc030 : 0x7a5a10, 0x8a5a10, lit ? 0xffe080 : 0x9a7020, 1);
    }
  };

  if (bladeInFront) {
    drawCab();
    drawArmsAndBlade();
  } else {
    drawArmsAndBlade();
    drawCab();
  }
  flight?.paint(g);
  const project = flight?.corner ?? groundPoint;
  drawTrim(g, d, project(cabCenter.x, cabCenter.y, zAt(cabCenter, 1.49)));
  if (look?.cable && !flight) drawCable(g, d, look.cable);
}

const LIVERIES: Record<string, readonly [number, number, number]> = {
  'livery:hazard': [0x24241f, 0x12120f, 0xf2c218],
  'livery:black-ops': [0x2c2f2c, 0x171917, 0x3e423e],
  'livery:chrome': [0xc2c7cc, 0x737a80, 0xf4f8fa],
  'livery:gold': [0xe2b02c, 0x8a6410, 0xffe27a],
};

function mix(a: number, b: number, t: number): number {
  const ch = (c: number, s: number) => (c >> s) & 0xff;
  const m = (s: number) => Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * t) << s;
  return m(16) | m(8) | m(0);
}

/** Paint for the hull, its shaded side and its lit top, dulled by stage grime. */
function liveryColors(look: Dozer['look']): [number, number, number] {
  const base = (look && LIVERIES[look.livery]) ?? [PAL.dozer, PAL.dozerDark, 0xf0cc42];
  const grime = Math.max(0, Math.min(1, look?.wear ?? 0)) * 0.42;
  return [mix(base[0], 0x4a3d2a, grime), mix(base[1], 0x2a2218, grime), mix(base[2], 0x5a4a30, grime)];
}

/** Everything about the look that changes the drawing, for the render cache. */
export function lookKey(d: Dozer): string {
  const l = d.look;
  if (!l) return '';
  const c = l.cable;
  return [l.engineDamage, l.bladePucks, l.reload, l.plates, l.dentedPlate, l.reinforced, l.outfit?.hat, l.outfit?.eyes, l.outfit?.nose, l.livery, Math.round(l.wear * 10), l.blade ?? '', l.aux ?? '', l.auxActive ? 1 : 0, l.blade === 'armed' && l.flicker ? 1 : 0,
    c ? `${c.x.toFixed(1)},${c.y.toFixed(1)}` : ''].join('/');
}

/** Rear slot hardware: JATO tubes (and flame), or the harpoon winch. */
function drawRearAttachment(g: Graphics, d: Dozer, h: number, zAt: (p: { x: number; y: number }, z: number) => number, box: typeof drawOrientedIsoBox): void {
  const look = d.look;
  const steel = 0xa2b4bf, dark = 0x34383c;
  if (look?.aux === 'jato_thrusters') {
    for (const side of [-1, 1]) {
      const tube = headingOffset(d.x, d.y, h, -1.08, side * 0.46);
      box(g, tube.x, tube.y, h, 0.62, 0.2, zAt(tube, 0.78), 0.2, 0x6a6e72, 0x3a3c40, 0x9aa0a4, 1);
      const nozzle=headingOffset(d.x,d.y,h,-1.4,side*.46);
      const gap = look.reload === undefined ? .23 : look.reload * .026;
      box(g,nozzle.x,nozzle.y,h,.16,.32,zAt(nozzle,.76),.26,0xff6727,dark,look.reload === undefined ? 0xffed99 : 0xee6331,1);
      for (const lip of [-1,1]) {
        const fin=headingOffset(d.x,d.y,h,-1.46,side*.46+lip*(.06+gap));
        box(g,fin.x,fin.y,h,.31,.14,zAt(fin,.76),look.reload === undefined ? .52 : .27,steel,dark,look.reload === undefined ? 0xfff3a5 : steel,1);
      }
      if (!look.auxActive) continue;
      const flame = headingOffset(d.x, d.y, h, -1.62, side * 0.46);
      box(g, flame.x, flame.y, h, 0.6, 0.16, zAt(flame, 0.8), 0.16, 0xffe080, 0xff8a20, 0xfff4c0, 0.9);
    }
  } else if (look?.aux === 'wrecking_harpoon') {
    if (!look.cable) {
      const bolt=headingOffset(d.x,d.y,h,-.95-(look.reload ?? 7)*.09,-.34);
      box(g,bolt.x,bolt.y,h,.72,.12,zAt(bolt,1.17),.13,steel,dark,steel,1);
      if (look.reload === undefined) for (const side of [-1,1]) {
        const barb=headingOffset(d.x,d.y,h,-1.84,-.34+side*.17);
        box(g,barb.x,barb.y,h+side*.75,.58,.19,zAt(barb,1.2),.23,0xffab38,dark,0xfff297,1);
      }
    }
    const drum = headingOffset(d.x, d.y, h, -1.02, -0.34);
    box(g, drum.x, drum.y, h, 0.3, 0.42, zAt(drum, 0.9), 0.3, 0x3a3a36, 0x1a1a18, 0x5a5a54, 1);
  }
}

/** The harpoon's steel cable, as a run of thin links from the winch to its anchor. */
function drawCable(g: Graphics, d: Dozer, to: { x: number; y: number; z: number }): void {
  const from = headingOffset(d.x, d.y, d.heading, -1.02, -0.34);
  const dx = to.x - from.x, dy = to.y - from.y, length = Math.hypot(dx, dy);
  const links = Math.max(2, Math.min(24, Math.ceil(length / 1.2)));
  const heading = Math.atan2(dy, dx);
  for (let i = 0; i < links; i++) {
    const t = (i + 0.5) / links;
    const sag = Math.sin(t * Math.PI) * 0.18;
    drawOrientedIsoBox(g, from.x + dx * t, from.y + dy * t, heading, length / links, 0.06, Math.max(0.05, 1.05 + (to.z - 1.05) * t - sag), 0.06, 0x2a2a28, 0x121210, 0x4a4a46, 1);
  }
}
