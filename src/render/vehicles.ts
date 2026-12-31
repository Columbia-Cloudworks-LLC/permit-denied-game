import { Graphics } from "pixi.js";
import { DOZER } from "../game/constants";
import type { Dozer } from "../vehicle/dozer";
import { groundPoint, groundZ, currentGround } from "./groundProjection";
import { drawTrim } from "./trim";
import { depthKey } from "../world/iso";
import { daylight } from "./lighting";
import { flightPainter } from "./freewayFlight";
import { drawOrientedIsoBox, drawWorldPoly, headingOffset, mixHex, PAL } from "./drawIso";

// With a track plane but no relief map, drawWorldPoly takes absolute
// heights. Flight and terrain-aware painters apply their own transform.
function panelBed(x: number, y: number, flying: boolean) {
  return flying || currentGround() ? 0 : groundZ(x, y);
}

export function drawDozer(g: Graphics, d: Dozer, emphasis = false, bladeWidth = 1, rigged = false): void {
  const flight = d.fall || rigged ? flightPainter(d) : undefined;
  const box = flight?.box ?? drawOrientedIsoBox;
  const h = d.heading;
  const look = d.look;
  const [paint, dark, top] = liveryColors(look);
  const finish = look?.paint;
  const kit = look?.upgrades;
  const roofColor = finish ? mix(finish.roof, 0x5a4a30, (look?.wear ?? 0)*.42) : top;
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
    for (let i = 0; i < 10; i++) {
      const travel = (d.odo - side * .62 * h) * .55;
      const grouserAlong = -1.075 + i * .215 + (travel - Math.floor(travel / .215) * .215);
      const wrap = Math.max(0, Math.abs(grouserAlong) - .88);
      const pad = headingOffset(track.x, track.y, h, grouserAlong, 0);
      box(g, pad.x, pad.y, h, 0.17, 0.434, 0.24 - wrap, 0.09, 0x51585b, 0x1b242a, 0x33393c, 1);
      if (kit?.drivetrain && i % 2 === 0) {
        // Replaceable track shoes wrap round the idlers with the tread.
        box(g, pad.x, pad.y, h, .074, .444 + .005 * kit.drivetrain, .33 - wrap, .047, steel, 0x273a41, 0x909da3);
      }
      if (flight) box(g, pad.x, pad.y, h, .13, .43, -.043, .05, 0x43433f, 0x62635a, 0x24241e);
    }
    const idlerF = headingOffset(track.x, track.y, h, 0.88, 0);
    const idlerR = headingOffset(track.x, track.y, h, -0.88, 0);
    box(g, idlerF.x, idlerF.y, h, 0.28, 0.36, 0.08, 0.22, 0x5a5a54, 0x2a2a26, 0x44443e, 1);
    box(g, idlerR.x, idlerR.y, h, 0.28, 0.36, 0.08, 0.22, 0x5a5a54, 0x2a2a26, 0x44443e, 1);
  }

  // Submit both roller banks when the undercarriage can turn over.
  for (const side of flight ? [-1,1] : [Math.sign(Math.cos(h) - Math.sin(h))]) {
    const hub = headingOffset(d.x, d.y, h, -.08, side * .82);
    const roller = (x: number, r: number, color: number) => {
      const points = Array.from({ length: 12 }, (_, i) => {
        const t = i * Math.PI / 6;
        const p = headingOffset(d.x, d.y, h, x + Math.cos(t) * r, side * .827);
        const bed = panelBed(p.x, p.y, !!flight);
        return { ...p, z: bed + .153 + Math.sin(t) * r };
      });
      if (flight) flight.surface(side > 0 ? points.reverse() : points, color, {...hub,z:.15});
      else drawWorldPoly(g, points, color);
    };
    if (side) for (let i = -3; i <= 3; i++) {
      const x = -.08 + i * .307, radius = Math.abs(i) === 3 ? .147 : .122;
      roller(x, radius, 0x151d25);
      roller(x, radius * .8, Math.abs(i) === 3 ? finish?.accent ?? paint : 0x646f74);
      roller(x, radius * .46, 0x212b31);
      roller(x, radius * .215, steel);
    }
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
    // Skid rails and the bolted transmission cover are visible through a full roll.
    for (const flank of [-1, 1]) {
      const runner = headingOffset(d.x, d.y, h, -.06, flank * .345);
      box(g, runner.x, runner.y, h, 1.36, .135, .039, .105, 0x977331, 0xffc454, 0x8c6939);
    }
    const sump = headingOffset(d.x, d.y, h, -.081, 0);
    box(g, sump.x, sump.y, h, .68, .54, .074, .067, 0x445053, 0xaabdc1, 0x353639);
    for (const u of [-.61, .54]) {
      const axle = headingOffset(d.x, d.y, h, u, 0);
      box(g, axle.x, axle.y, h, .23, 1.12, .06, .1, 0x635637, 0x795b39, 0x393934);
    }
  }
  const deck = headingOffset(d.x, d.y, h, .141, 0);
  box(g, deck.x, deck.y, h, 1.051, 1.049, zAt(deck,.367), .234, paint, dark, top);
  const engine = headingOffset(d.x, d.y, h, -0.52, 0.04);
  box(g, engine.x, engine.y, h, 1.05, 1.08, zAt(engine, 0.38), 0.58, paint, dark, top, 1);
  // Recessed access vent and the folded edge of the engine cover.
  const intake = headingOffset(d.x, d.y, h, -.821, .04);
  box(g, intake.x, intake.y, h, .393, .855, zAt(intake, .96), .019, 0x18242a, dark, dark);
  for (const side of [-1, 1]) {
    const rail = headingOffset(d.x, d.y, h, -.558, .04 + side * .483);
    box(g, rail.x, rail.y, h, .973, .049, zAt(rail, .956), .043, top, dark, paint);
  }
  for (let i = 0; i < 4; i++) {
    const p = headingOffset(engine.x, engine.y, h, -.37 + i * .083, 0);
    box(g, p.x, p.y, h, .031, .788, zAt(p, .98), .018, 0x626e70, 0x263641, 0x3c4e56, 1);
  }
  const grill = headingOffset(d.x, d.y, h, -1.02, 0.04);
  box(g, grill.x, grill.y, h, 0.12, 0.86, zAt(grill, 0.42), 0.42, 0x3a3a36, 0x1a1a18, 0x555550, 1);
  if (flight) {
    const host = {...headingOffset(d.x, d.y, h, -1.045, .04), z:zAt(engine,.67)};
    const grille = (y:number, z:number, width:number, height:number, color:number) => {
      const pt = (v:number,t:number) => ({...headingOffset(d.x,d.y,h,-1.101,v+.04),z:zAt(grill,t)});
      flight.surface([pt(y,z),pt(y,z+height),pt(y+width,z+height),pt(y+width,z)], color, host);
    };
    grille(-.43,.42,.86,.42,0x262c2b);
    for (let j=0;j<4;j++) grille(-.39,.485+.087*j,.78,.031,steel);
    for (const side of [-1,1]) grille(side*.475-.055,.721,.11,.108,0xff6542);
  } else if (Math.cos(h) + Math.sin(h) < 0) {
    for (let j = 0; j < 4; j++) {
      const f = headingOffset(d.x, d.y, h, -1.088, .04);
      box(g, f.x, f.y, h, .024, .78, zAt(f, .485 + .087 * j), .031, 0x76868f, 0x283640, steel);
    }
    for (const side of [-1, 1]) {
      const tail = headingOffset(d.x, d.y, h, -1.059, .04 + side * .475);
      box(g, tail.x, tail.y, h, .066, .131, zAt(tail,.721), .108, 0xff7954, 0xa82c25, 0xff4627);
    }
  }
  // Stacked counterweights on the rear face with a central opening for the hitch.
  if (kit?.ballast) for (const side of [-1, 1]) {
    const weight = headingOffset(d.x, d.y, h, -1.145, side * .516);
    const count = Math.ceil(kit.ballast / 2);
    for (let i = 0; i < count; i++) {
      box(g, weight.x, weight.y, h, .227 + kit.ballast * .009, .46, zAt(weight, .327 + i * .108), .093,
        i === count - 1 ? top : steel, 0x252f34, 0x586670);
    }
  }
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
      box(g,rail.x,rail.y,h,1.15,.15,zAt(rail,.54),.12,steel,dark,steel,1);
      for (let i=look.plates;i<4;i++) {
        const lug=headingOffset(d.x,d.y,h,-.9+i*.275,side*.62);
        box(g,lug.x,lug.y,h,.14,.174,zAt(lug,.64),.095,0x505d68,0x212b34,0x43505b,1);
      }
    }
    const thick = kit?.armor ? .24 + kit.armor * .008 : look.reinforced ? .27 : .21;
    for (const side of [-1, 1]) for (let i = 0; i < look.plates; i++) {
      const at = headingOffset(d.x, d.y, h, -.9 + i * .275, side * .57);
      const bent = look.dentedPlate && i === look.plates - 1;
      const yaw = bent ? h + side * .48 : h;
      box(g, at.x, at.y, yaw, .25, thick, zAt(at,.42), bent ? .46 : .62, 0x486c84, 0x223e52, 0xa6cde0);
      box(g, at.x, at.y, yaw, .21, thick, zAt(at,bent ? .88 : 1.04), .115, 0x86cadd, dark, bent ? 0xff933c : 0xc5faff);
    }
  }
  if (kit?.engine && damage < 3) {
    // High-capacity radiator with a separate intake, short of the exhaust stack.
    const intake = headingOffset(d.x, d.y, h, -.828, -.15);
    const cap = 1.145 + .024 * kit.engine;
    box(g, intake.x, intake.y, h, .417, .418, zAt(intake, .98), cap - .98, 0x1f3237, 0x334651, steel);
    for (let i = 0; i < 4; i++) {
      const fin = headingOffset(intake.x, intake.y, h, -.152 + i * .101, 0);
      box(g, fin.x, fin.y, h, .049, .404, zAt(fin, cap), .04, 0xd1eaf0, 0x223641, steel);
    }
  }
  const stack = headingOffset(d.x, d.y, h, -0.72, 0.28);
  box(g, stack.x, stack.y, h, 0.12, 0.12, zAt(stack, 0.94), 0.55, 0x4a4844, 0x2a2824, 0x6a6864, 1);
  const muffler = headingOffset(stack.x, stack.y, h, 0, 0);
  box(g, muffler.x, muffler.y, h, .169, .164, zAt(muffler, .998), .319, steel, 0x36404a, 0x687883);
  const cap = headingOffset(stack.x, stack.y, h, 0, 0);
  box(g, cap.x, cap.y, h, 0.18, 0.18, zAt(cap, 1.46 + .045 * (pulse + 1) + .07 * Math.abs(d.throttle ?? 0)), 0.08, 0x2a2824, 0x1a1814, 0x3a3834, 1);

  const hitch = headingOffset(d.x, d.y, h, -1.129, 0);
  box(g, hitch.x, hitch.y, h, .232, .34, zAt(hitch,.29), .198, 0x677881, 0x283338, 0x455461);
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
  if (look?.aux === 'wrecking_harpoon') {
    for (let i=0;i<5;i++) {
      const spool=headingOffset(d.x,d.y,h,-1.171,-.494+.077*i);
      box(g,spool.x,spool.y,h,.045,.04,zAt(spool,.919),.252,steel,0x21252a,steel);
    }
  }

  const bladeCenter = headingOffset(d.x, d.y, h, reach, 0);
  const cabCenter = headingOffset(d.x, d.y, h, 0.02, -0.16);
  const bladeInFront = depthKey(bladeCenter.x, bladeCenter.y, 0.4) > depthKey(cabCenter.x, cabCenter.y, 0.9);

  const drawArmsAndBlade = () => {
    for (const side of [-1, 1]) {
      const root = headingOffset(d.x, d.y, h, 0.28, side * 0.42);
      const mid = headingOffset(d.x, d.y, h, (reach + .36) / 2, side * .5);
      box(g, root.x, root.y, h, 0.55, 0.13, zAt(root, 0.28), 0.16, dark, 0x6a5410, paint, 1);
      // A two-stage ram, with more chrome exposed as the blade drops.
      const rod = headingOffset(d.x, d.y, h, .66, side * .55);
      box(g, rod.x, rod.y, h, .12, .12, zAt(rod, bladeZ + .28), .38 - .27*d.lift, steel, 0x738190, 0xf4faff, 1);
      box(g, rod.x, rod.y, h, .16, .16, zAt(rod, .69), .2, top, dark, paint, 1);
      box(g, mid.x, mid.y, h, reach - .36, .114, zAt(mid, bladeZ + .218), .123, steel, 0x35404d, 0x8a9094);
      if (kit?.hydraulics) {
        const sleeve = headingOffset(d.x, d.y, h, .86, side * .5);
        box(g, sleeve.x, sleeve.y, h, .387 + kit.hydraulics * .032, .175, zAt(sleeve, bladeZ + .206), .183,
          0xe65f28, 0x763625, 0xffac52);
        for (const along of [.72, 1.02]) {
          const collar = headingOffset(d.x, d.y, h, along, side * .5);
          box(g, collar.x, collar.y, h, .06, .192, zAt(collar, bladeZ + .197), .207, steel, dark, 0xd4e2e1);
        }
      }
      const joint = headingOffset(d.x, d.y, h, reach - .153, side * .5);
      box(g, joint.x, joint.y, h, .19, .173, zAt(joint, bladeZ + .165), .248, paint, dark, top);
    }
    const half = DOZER.bladeHalf * bladeWidth;
    drawBlade(g, d, zAt, reach, bladeZ, half, finish ? mix(finish.blade, sun.highlight, flash * .48) : steel, paint, finish?.accent ?? top, flight);
    if (kit?.salvage) for (const side of [-1, 1]) {
      const magnet = headingOffset(d.x, d.y, h, reach - .08, side * (half - .114));
      box(g, magnet.x, magnet.y, h, .22, .216, zAt(magnet, bladeZ + .485), .204, 0x77f2ca, 0x244147, 0x209592);
    }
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
    const surface = (p: { x: number; y: number }, z: number) =>
      ({ ...p, z: panelBed(p.x, p.y, !!flight) + zAt(p, z) });
    const cab = headingOffset(d.x, d.y, h, 0.02, -0.16);
    box(g, cab.x, cab.y, h, .874, .824, zAt(cab, .562), .36, paint, dark, top);
    box(g, cab.x, cab.y, h, .846, .819, zAt(cab, .908), .488, 0x304f63, 0x213a4b, 0x365c70);
    box(g, cab.x, cab.y, h, .852, .823, zAt(cab, 1.222), .117, 0x315062, 0x406880, mixHex(0x5c8496, sun.highlight, flash * .52));
    // Keep the far-side pillars behind the glass at every heading.
    const front = Math.sign(Math.cos(h) + Math.sin(h)), side = Math.sign(Math.cos(h) - Math.sin(h));
    for (const end of [-1, 1]) for (const flank of [-1, 1]) {
      if (!flight && end !== front && flank !== side) continue;
      const post = headingOffset(cab.x, cab.y, h, end * .403, flank * .386);
      box(g, post.x, post.y, h, .081, .078, zAt(post, .878), .536, top, dark, paint);
    }
    if (!flight) {
      for (const end of [true,false]) {
        const pane = (u:number,z:number) => {
          const p=headingOffset(cab.x,cab.y,h,end?front*.429:u,end?u:side*.416);
          return surface(p, z);
        };
        drawWorldPoly(g,[pane(-.324,.953),pane(-.251,.953),pane(-.063,1.319),pane(-.139,1.319)],0x50768b);
        drawWorldPoly(g,[pane(-.222,.953),pane(-.201,.953),pane(-.011,1.319),pane(-.033,1.319)],0x698c9c);
        drawWorldPoly(g,[pane(-.366,.918),pane(.366,.918),pane(.366,.945),pane(-.366,.945)],0x142732);
      }
    }
    const divider = headingOffset(cab.x, cab.y, h, -.115, side * .414);
    box(g, divider.x, divider.y, h, .043, .037, zAt(divider, .918), .451, steel, 0x151f25, 0x17242b);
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
    box(g, roof.x, roof.y, h, .957, .942, zAt(roof, 1.35), .066, 0x34434f, 0x131c26, 0x243443);
    box(g, roof.x, roof.y, h, .918, .907, zAt(roof, 1.416), .064, roofColor, dark, paint);
    for (const s of [-1, 1]) {
      const ridge = headingOffset(roof.x, roof.y, h, -.017, s * .359);
      box(g, ridge.x, ridge.y, h, .754, .037, zAt(ridge, 1.479), .015, mixHex(roofColor, 0xffffff, .28), dark, paint);
      if (front > 0 || flight) {
        const beam = headingOffset(roof.x, roof.y, h, .471, s * .235);
        box(g, beam.x, beam.y, h, .099, .214, zAt(beam, 1.306), .114, 0x3f4b56, 0x121e24, 0x24343d);
        const face = headingOffset(beam.x, beam.y, h, .049, 0);
        box(g, face.x, face.y, h, .021, .166, zAt(beam, 1.318), .071, 0xfff6d7, 0xffe991, 0xfffdf4);
      }
    }
    const decal = (points: {x:number;y:number;z:number}[], color:number) => {
      if (flight) flight.surface(points,color,{...roof,z:zAt(roof,1.48)});
      else drawWorldPoly(g,points,color);
    };
    if (finish) {
      const mark = (x:number, y:number, w:number, size:number, skew=0) => {
        const points = [[x,y],[x+w,y],[x+w+skew,y+size],[x+skew,y+size]].map(([a,b])=>{
          const q = headingOffset(roof.x,roof.y,h,a,b);
          return surface(q, 1.482);
        });
        decal(points,finish.accent);
      };
      if(finish.pattern==='Twin stripes') for(const y of [-.15,.04])mark(-.45,y,.9,.11);
      if(finish.pattern==='Checker') for(let i=0;i<6;i++)for(let j=0;j<4;j++){
        if((i+j)%2===0)mark(-.45+i*.15,-.30+j*.15,.15,.15);
      }
      if(finish.pattern==='Chevron')for(const x of [-.41,-.14,.13]){
        mark(x,-.315,.133,.315,.157);
        mark(x+.157,0,.133,.315,-.157);
      }
    } else if (look?.livery === 'livery:hazard') {
      for (const s of [-1,1]) {
        const stripe = (x:number, y:number) => {
          const p = headingOffset(roof.x,roof.y,h,x,y*s);
          return surface(p, 1.481);
        };
        for (let i=0;i<5;i++) {
          const x=-.392+i*.156;
          const points = [stripe(x,.304),stripe(x+.072,.304),stripe(x+.16,.194),stripe(x+.088,.194)];
          decal(s>0 ? points.reverse() : points,0x30291d);
        }
      }
    }
    const lightL = headingOffset(d.x, d.y, h, 0.42, -0.38);
    const lightR = headingOffset(d.x, d.y, h, 0.42, 0.08);
    if (front > 0 || flight) {
      box(g, lightL.x, lightL.y, h, 0.08, 0.1, zAt(lightL, 0.86), 0.1, PAL.asphaltLine, 0x8a7a30, 0xf0e080, 1);
      box(g, lightR.x, lightR.y, h, 0.08, 0.1, zAt(lightR, 0.86), 0.1, PAL.asphaltLine, 0x8a7a30, 0xf0e080, 1);
    }
    if (kit?.drone) {
      const mast = headingOffset(roof.x, roof.y, h, -.32, -.29);
      const height = 1.73 + .021 * kit.drone;
      box(g, mast.x, mast.y, h, .048, .049, zAt(mast, 1.49), height - 1.49, steel, dark, steel);
      box(g, mast.x, mast.y, h, .135, .137, zAt(mast, height), .078, 0xbcfff3, 0x386765, 0x86d9ca);
    }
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

// A shallow U in plan and a rolled section in elevation. Every segment
// shares its edges with its neighbours, including at maximum blade width.
function drawBlade(g: Graphics, d: Dozer, zAt: (p: {x:number; y:number}, z:number)=>number,
  reach: number, lift: number, half: number, steel: number, paint: number, top: number, flight?: ReturnType<typeof flightPainter>) {
  const h = d.heading;
  const along = Math.cos(h) + Math.sin(h), across = Math.cos(h) - Math.sin(h);
  const right = Math.cos(h) > Math.sin(h);
  const pt = (u: number, z: number, x: number) => {
    const p = headingOffset(d.x, d.y, h, reach + .165 * u * u + x, half * u);
    const bed = panelBed(p.x, p.y, !!flight);
    return { ...p, z: bed + zAt(p, lift + z) };
  };
  if (flight) return flight.blade(pt, steel, paint, top);
  const band = (a:number,b:number,z:number,t:number,x:number,r:number,color:number) =>
    drawWorldPoly(g,[pt(a,z,x),pt(b,z,x),pt(b,t,r),pt(a,t,r)],color);
  const side = (s:number) => {
    const outline = [[.165,0],[.096,.129],[.062,.409],[.125,.627],[-.087,.627],[-.119,.06]];
    drawWorldPoly(g, outline.map(([x,z])=>pt(s,z,x)),paint);
    drawWorldPoly(g,[pt(s,.526,-.092),pt(s,.526,.098),pt(s,.627,.125),pt(s,.627,-.087)],top);
  };

  for (let i=0;i<6;i++) {
    const a = (right ? i : 5-i)/3 - 1, b=a+1/3;
    const front = along - across * .165 * (a+b) / half > 0;
    const wall = mixHex(steel,0x34485a,(right ? b : -a)*.1+.189);
    // The lower bevel remains visible looking along the width of the blade.
    if (Math.abs(along) < .65) {
      drawWorldPoly(g,[pt(a,0,.165),pt(b,0,.165),pt(b,.627,-.087),pt(a,.627,-.087)],0x536472);
    }
    if (front) {
      band(a,b,.09,.273,.104,.055,wall);
      band(a,b,.273,.481,.055,.078,mixHex(wall,0xffffff,.22));
      band(a,b,.481,.614,.078,.12,wall);
      band(a,b,0,.102,.165,.108,0x465767);
      band(a,b,0,.044,.17,.148,0xe2e8e6);
      const u=(a+b)/2;
      band(u-.024,u+.024,.052,.089,.147,.12,0x162737);
    } else {
      band(a,b,0,.612,-.119,-.087,0x435461);
      band(a,b,.041,.143,-.129,-.129,steel);
      band(a+.03,a+.069,.121,.549,-.127,-.101,0xa6b9bf);
    }
    band(a,b,.567,.627,front?.109:-.099,front?.125:-.087,0x627485);
    drawWorldPoly(g,[pt(a,.627,-.087),pt(b,.627,-.087),pt(b,.627,.125),pt(a,.627,.125)],0xd7e3e4);
    if (a<-.65 || b>.65) drawWorldPoly(g,[pt(a,.627,-.083),pt(b,.627,-.083),pt(b,.627,.06),pt(a,.627,.06)],top);
  }
  if (Math.abs(across) > .001) side(right ? 1 : -1);
}

const LIVERIES: Record<string, readonly [number, number, number]> = {
  'livery:hazard': [0xcb481d, 0x632619, 0xff8419],
  'livery:black-ops': [0x2c2f2c, 0x171917, 0x3e423e],
  'livery:chrome': [0xc2c7cc, 0x737a80, 0xf4f8fa],
  'livery:gold': [0x443523, 0x201e1e, 0xffdb74],
};

function mix(a: number, b: number, t: number): number {
  const ch = (c: number, s: number) => (c >> s) & 0xff;
  const m = (s: number) => Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * t) << s;
  return m(16) | m(8) | m(0);
}

/** Paint for the hull, its shaded side and its lit top, dulled by stage grime. */
export function liveryColors(look: Dozer['look']): [number, number, number] {
  const body=look?.paint?.body;
  const base = body===undefined ? (look && LIVERIES[look.livery]) ?? [PAL.dozer, PAL.dozerDark, 0xf0cc42]
    : [body,mix(body,0x0c151d,.43),mix(body,0xffffff,.19)];
  const grime = Math.max(0, Math.min(1, look?.wear ?? 0)) * 0.42;
  return [mix(base[0], 0x4a3d2a, grime), mix(base[1], 0x2a2218, grime), mix(base[2], 0x5a4a30, grime)];
}

/** Everything about the look that changes the drawing, for the render cache. */
export function lookKey(d: Dozer): string {
  const l = d.look;
  if (!l) return '';
  const c = l.cable;
  const p=l.paint;
  const u = l.upgrades;
  return [u && [u.drivetrain,u.ballast,u.hydraulics,u.engine,u.armor,u.salvage,u.drone].join(','),p && [p.body,p.roof,p.blade,p.accent,p.pattern].join(','),l.engineDamage, l.bladePucks, l.reload, l.plates, l.dentedPlate, l.reinforced, l.outfit?.hat, l.outfit?.eyes, l.outfit?.nose, l.livery, Math.round(l.wear * 10), l.blade ?? '', l.aux ?? '', l.auxActive ? 1 : 0, l.blade === 'armed' && l.flicker ? 1 : 0,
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
