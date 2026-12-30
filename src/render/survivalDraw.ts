import { drawStory, lightFootprints, stampWave, streetBeat } from './victoryDetails';
import { noise } from './blast';
import { daylight } from './lighting';
import { ISO_W, ISO_H, ISO_Z } from '../game/constants';
import { drawRecovery, aircraftShadow } from './recoveryDraw';
import type { Graphics } from 'pixi.js';
import type { Burst, Encore } from '../fx/encore';
import { WARNING, type Survival } from '../sim/survival';
import type { Dozer } from '../vehicle/dozer';
import { heightAt } from '../world/elevation';
import { worldToScreen } from '../world/iso';
import type { Town } from '../world/town';

const tau = 2 * Math.PI;
const dark = 0x15222b,
  gold = 0xffbd28,
  cyan = 0x70faff;
const tint = (n: number) => (n >= 30 ? 0xff7930 : n >= 20 ? gold : n >= 10 ? 0xca85ff : n >= 5 ? 0x59baff : 0xd6ecf5);

type Fittings = {
  plates: number;
  change?: { from: number; at: number };
  cable?: NonNullable<Dozer['look']>['cable'];
  released?: number;
};
const fittings = new WeakMap<Survival, Fittings>();

// Derive short transitions from the last presented pose, without changing combat or replay input.
function drawFittings(g: Graphics, dz: Dozer, state: Survival) {
  const plates = dz.look?.plates ?? 0;
  const prior = fittings.get(state) ?? { plates };
  if (plates !== prior.plates) {
    prior.change = { from: prior.plates, at: state.time };
    prior.plates = plates;
  }
  fittings.set(state, prior);
  const c = Math.cos(dz.heading), s = Math.sin(dz.heading);
  const change = prior.change;
  if (change && state.time - change.at < .38) {
    const age = (state.time - change.at) / .38;
    const loss = plates < change.from;
    const spread = loss ? age : 1 - age;
    for (let i = Math.min(plates, change.from); i < Math.max(plates, change.from); i++) {
      for (const side of [-1, 1]) {
        const back = .9 - i * .275, lateral = side * (.62 + spread * (1 + .17 * i));
        const p = worldToScreen(dz.x - c*back - s*lateral, dz.y - s*back + c*lateral,
          (dz.elev ?? 0) + .85 + (loss ? age*(2.8 - age*3.6) : spread));
        const u = Math.sin(spread*5)*5, v = Math.cos(spread*5)*5;
        g.poly([p.x-u,p.y-v,p.x+v,p.y-u,p.x+u,p.y+v,p.x-v,p.y+u])
          .fill({color:0x486c84,alpha:1-spread}).stroke({width:1.5,color:0xb4eaff,alpha:1-spread});
      }
    }
  }
  if (dz.look?.cable) {
    prior.cable = dz.look.cable;
    prior.released = undefined;
  } else if (prior.cable && dz.look?.aux === 'wrecking_harpoon') {
    prior.released ??= state.time;
    const left = 1 - (state.time - prior.released) / .42;
    if (left <= 0) { prior.cable = undefined; return; }
    const a = worldToScreen(dz.x-c+.34*s,dz.y-s-.34*c,(dz.elev ?? 0)+1.1);
    const b = worldToScreen(prior.cable.x,prior.cable.y,prior.cable.z);
    const x = a.x+(b.x-a.x)*left, y = a.y+(b.y-a.y)*left;
    g.moveTo(a.x,a.y).lineTo(x,y).stroke({color:dark,width:2});
    g.circle(x,y,3).fill(gold);
  }
}

export function drawSurvival(g: Graphics, town: Town, dz: Dozer, state?: Survival, show?: Encore, pavement: Graphics = g) {
  g.clear();
  const ground = (x: number, y: number) => (town.network.grade ? heightAt(town.network.grade, x, y) : 0);
  if (state && !show?.flight?.airborne) {
    const t = state.time + (show?.age ?? 0);
    const p = worldToScreen(dz.x, dz.y, (dz.elev ?? 0) + 0.95);
    if (!show) {
      drawFittings(g, dz, state);
      const h = dz.heading, c = Math.cos(h), s = Math.sin(h);
      const rear = (back: number, side: number, height: number) =>
        worldToScreen(dz.x - c*back - s*side, dz.y - s*back + c*side, (dz.elev ?? 0) + height);
      // Stressed shoes glow and spit sparks at ground level, separate from
      // hood smoke and the higher welding arcs of a drone repair.
      if (dz.track >= 50 && !dz.fall) {
        const critical = dz.track >= 75;
        for (const side of [-1, 1]) {
          const from = rear(.88, side * .84, .18);
          const to = rear(-.88, side * .84, .18);
          g.moveTo(from.x, from.y).lineTo(to.x, to.y)
            .stroke({ color: critical ? 0xfa3210 : 0xff9719, width: 5, alpha: .78 });
          for (let i = 0; i < (critical ? 5 : 2); i++) {
            const age = (t * 3 + i * .37) % 1;
            const shoe = rear(.74 - i * (critical ? .37 : 1.48), side * .84, .18);
            const tip = rear(.74 - i * (critical ? .37 : 1.48) + age * .35,
              side * (.84 + age * .47), .18 + age * (1 - age));
            g.moveTo(shoe.x, shoe.y).lineTo(tip.x, tip.y)
              .stroke({ color: 0xffee95, width: 2, alpha: 1 - age * .7 });
          }
        }
      }
      const hood = rear(.68,0,1.23);
      const damage = dz.look?.engineDamage ?? 0;
      if (damage && !dz.fall) {
        // Steam starts at the first breach. Soot and the hot seam persist through armor repairs.
        const count = Math.ceil(damage) + 2;
        const steam = damage < 1;
        for (let i = 0; i < count; i++) {
          const age = (t * (.48 + .13 * damage) + i / count) % 1;
          // Drift away from the cab mast even when the tail faces the camera.
          const drift = hood.x < p.x ? -1 : 1;
          const x = hood.x + age * drift * (25 + 5 * Math.sin(i * 2 + t));
          const y = hood.y - age * (29 + damage * 12);
          const r = 3 + age * (5 + damage * 2);
          g.circle(x, y, r + 1).fill({ color: steam ? 0x393e46 : 0xe0c7a4, alpha: .42 * (1 - age) });
          g.circle(x, y, r).fill({ color: steam ? 0xfff8db : damage > 1 ? 0x211f20 : 0x65564c, alpha: .87 * (1 - age) });
        }
        if (damage >= 2) {
          g.ellipse(hood.x, hood.y, 4 + damage, 2 + damage).fill({ color: 0xff4d13, alpha: .74 });
          g.circle(hood.x, hood.y, damage).fill(0xffdb68);
        }
      }
      const welding = state.repair > .32;
      if (welding || (damage >= 3 && (t*(damage===4?5:2))%1 < .32)) {
        for (const side of [-1,1]) {
          const at = welding ? rear(.55,side*.69,1.03) : hood;
          const reach = 6+7*Math.abs(Math.sin(48*t));
          g.moveTo(at.x,at.y).lineTo(at.x+side*6,at.y-5).lineTo(at.x+side*4,at.y-8)
            .lineTo(at.x+side*reach,at.y-reach-3).stroke({color:welding?cyan:0xffb732,width:2});
          g.circle(at.x,at.y,2.5).fill(0xffffed);
        }
      }
      if (dz.look?.aux==='jato_thrusters' && dz.look.reload !== undefined) {
        for (const side of [-1,1]) {
          const age=(t*2+side*.2)%1, vent=rear(1.5+.4*age,side*.49,1+age);
          g.circle(vent.x,vent.y,2+age*5).fill({color:0xf1f6fc,alpha:.55*(1-age)});
        }
      }
      for (const s of state.scrap) {
        if (s.life <= 0 || Math.hypot(dz.x - s.x, dz.y - s.y) > 38) continue;
        const { x, y } = worldToScreen(s.x, s.y, ground(s.x, s.y) + 0.3);
        const c = tint(s.value),
          z = y - 3 - Math.sin(t * 4 + x);
        g.ellipse(x, y + 3, 6, 2).fill({ color: dark, alpha: 0.44 });
        g.circle(x, z, 7).fill({ color: c, alpha: 0.24 });
        g.poly([x - 5, z, x, z - 4, x + 5, z, x, z + 4])
          .fill(dark)
          .stroke({ color: c, width: 1.15 });
        g.rect(x - 2.4, z - 0.6, 4.8, 1.2)
          .rect(x - 0.6, z - 2.4, 1.2, 4.8)
          .fill(c);
      }
      for (const a of state.attacks) {
        const v = a.source;
        const from = worldToScreen(v.x, v.y, (v.elev ?? 0) + 1.25);
        const to = a.hit ? p : worldToScreen(a.x, a.y, ground(a.x, a.y) + 0.35);
        if (a.delay > 0) {
          const r = 45 + (22 * a.delay) / WARNING;
          // The footprint is the actual 1.45-unit impact radius. The outer light converges onto it.
          g.ellipse(to.x,to.y,45,22.5).fill({color:0xff5422,alpha:.19});
          g.poly([from.x,from.y,to.x-12,to.y,to.x+12,to.y]).fill({color:0xff8144,alpha:.16});
          g.ellipse(to.x, to.y, r, r * 0.5).stroke({ color: dark, width: 8, alpha: 0.9 });
          g.ellipse(to.x, to.y, r, r * 0.5).stroke({ color: 0xfff4ce, width: 6 });
          g.ellipse(to.x, to.y, r, r * 0.5).stroke({ color: 0xff4924, width: 3 });
          g.moveTo(from.x, from.y).lineTo(to.x, to.y).stroke({ color: 0xff592e, width: 1.6, alpha: 0.64 });
          g.circle(from.x, from.y, 5).fill(0xff592e).stroke({ color: 0xffeed7, width: 1.6 });
        } else {
          g.moveTo(from.x, from.y).lineTo(to.x, to.y).stroke({ color: 0xff681d, width: 5, alpha: 0.7 });
          g.moveTo(from.x, from.y).lineTo(to.x, to.y).stroke({ color: 0xfffbb7, width: 2 });
          g.circle(from.x, from.y, 7).circle(to.x, to.y, 4).fill(0xffffcc);
        }
      }
      if (state.hit || state.repair) {
        const r = state.hit ? 30 - state.hit * 50 : 42 - state.repair * 32;
        g.ellipse(p.x, p.y, r, r * 0.62).stroke({
          color: state.hit ? 0xff6635 : cyan,
          width: 2.6,
          alpha: state.hit ? 1 : state.repair * 1.4,
        });
      }
    }
  }
  if (!show || show.reduced) return;
  if (show.flight) aircraftShadow(g, show.flight);
  const overPaper = ['Insurance Nightmare', 'Final Notice', 'Permit Denied'].includes(show.show);
  if (show.show === 'Full Clear') lightFootprints(g, pavement, show);
  if (!overPaper) drawStory(g, show);
  if (show.signal) {
    // A last form blows off the ruined traffic office. As it skims the
    // asphalt the shadow catches up, leaving the intersection quiet again.
    const t = sat((show.age - 0.5) / 5);
    const u = t * t * (3 - 2 * t);
    const lift = Math.sin(Math.PI * u) * (32 + 18 * sin(14 * u)) + 4 * sin(Math.PI * sat((u - .9)*10));
    // A gust carries the sheet beyond the edge stripe before its
    // last turn, into a clear patch of the far shoulder.
    const gust = sat((u - .46) / .4);
    const x = show.signal.x - 22 + 285 * u + sin(15 * u) * 10 + 78*gust*gust*(3-2*gust);
    const y = show.signal.y - 144 + 270 * u;
    const alpha = sat(t * 8);
    const flip = cos(3 * tau * u), settle = sat((u - .85) / .15);
    const roll = 4 * sin(23*u) * (1-settle) + 5*settle;
    const crease = 2.8 + sin(28*u) * (1-settle) - 1.8*settle*settle;
    const point = (i: number, j: number): [number, number] => [
      x + i * 18 - 8 * j * settle,
      y - lift + i * roll + j * (10 - 4*settle) * flip - (1 - Math.abs(i)) * crease,
    ];
    // Project each fold along the same sunlight as the posts. Keep a
    // footprint when the sheet turns edge-on to the camera.
    const sun = daylight();
    const projectFold = (i: number, j: number) => {
      const [a,b] = point(i,j);
      const ground = y + i * roll + j * (6 + 4*(1-settle)) * flip;
      const h = Math.max(0,ground - b + j * 7 * sin(3*tau*u) * (1-settle) + 1 - settle) / ISO_Z;
      return [a + (sun.dx-sun.dy)*ISO_W*h, ground + (sun.dx+sun.dy)*ISO_H*h];
    };
    // Pass below the hanging signal and wire, even when a corner
    // of the silhouette lines up with the top of the lamp.
    // Each half can turn through the sun independently of its
    // neighbour. A single outline can cross itself at grazing angles.
    for (const side of [-1,1]) {
      pavement.poly([...projectFold(0,-1),...projectFold(side,-1),...projectFold(side,1),...projectFold(0,1)])
        .fill({color:sun.shade,alpha:alpha*sun.opacity*(.94-.012*lift)});
    }
    for (const side of [-1,1]) {
      const front = side < 0 ? 0xfff4cc : 0xfffdf3;
      const back = side < 0 ? 0xf1dfbb : 0xfff6d9;
      g.poly([...point(0,-1),...point(side,-1),...point(side,1),...point(0,1)])
        .fill({color:flip>0 ? front : back,alpha}).stroke({color:0x957759,width:.9,alpha});
    }
    // A doubled edge catches the sun even on the frame in which
    // both faces turn edge-on. Let it disappear as the paper lands.
    const edge = alpha * sat((.42 - Math.abs(flip)) * 3.6);
    if (edge > 0) {
      const [a,b] = point(-1,-1), [c,d] = point(0,-1), [e,f] = point(1,-1);
      g.moveTo(a,b+.8).lineTo(c,d+.8).lineTo(e,f+.8).stroke({width:2.2,color:0x5c3d2a,alpha:edge});
      g.moveTo(a,b).lineTo(c,d).lineTo(e,f).stroke({width:1.58,color:0xfff9d9,alpha:edge});
    }
    // A little of the red ink shows through the backlit sheet.
    const ink = alpha * Math.abs(flip) * (flip > 0 ? 1 : .36);
    if (ink > .01) {
      for (let i=0;i<3;i++){
        const j = -.61 + .45 * i;
        const [a,b] = point(-.86,j), [c,d] = point(i===2 ? -.43 : -.12,j);
        g.moveTo(a!,b!).lineTo(c!,d!).stroke({width:i===0 ? 2.5 : 1,color:i===0 ? 0xbe3029 : 0x595464,alpha:ink});
      }
      const [a,b] = point(.56,.15);
      g.ellipse(a!,b!,3.9,3.5*Math.abs(flip)).stroke({color:0xb92721,width:1.65,alpha:ink});
    }
  }
  for (const [i, b] of show.bursts.entries()) {
    const age = show.age - b.at;
    if (b.target && (b.lamp || age > -(b.convoyLead ?? 1.8)))
      streetBeat(g, show, b, age, i, pavement);
    if (age > -1 && age < (b.kind === 'star' ? 2.62 : 2) && !show.failure) {
      const last = show.bursts[i - 1];
      if (b.kind === 'dust' && b.size > 2) stampWave(pavement,b,age);
      if (b.target) setPiece(g, show, b, age, last);
      burst(g, b, age, show, last);
    }
  }
  if (overPaper) drawStory(g, show);
  if (show.show === 'Act of God' && show.bursts[0]?.target) {
    const start = show.bursts[0]!.at,
      end = show.bursts.at(-1)!.at;
    const f = sat(Math.min((show.age - start + 0.7) * 1.6, (end + 0.86 - show.age) * 1.22));
    const next = show.bursts.findIndex((b) => b.at >= show.age);
    const j = next < 0 ? show.bursts.length - 1 : next;
    const b = show.bursts[j]!,
      a = show.bursts[j - 1] ?? b;
    const k = sat((show.age - a.at) / Math.max(0.01, b.at - a.at));
    const u = k * k * (3 - 2 * k);
    const bend = Math.min(42, Math.hypot(b.x - a.x, b.y - a.y) * 0.11) * sin(u * Math.PI);
    const x = a.x + (b.x - a.x) * u + bend,
      y = a.y + (b.y - a.y) * u - 0.45 * bend;
    if (f > 0) funnel(g,x,y,show.age,f);
    // The same sign exits the vortex and comes to rest on one hinge.
    const land = sat((show.age - end + 0.16) / 0.91);
    const theta = 24 * .734 + show.age * 7.4;
    const dx = x + sin(.936 + show.age * 1.8) * 19 + cos(theta) * 77;
    const dy = y - 136 + sin(theta) * 21;
    const finish = b.landing ?? b;
    const sx = dx + (finish.x + 91 - dx) * land;
    const sy = dy + (finish.y - 63 - dy) * land - 215 * land * (1-land);
    const angle = .09 + (land > 0 ? tau*land*land*(3-2*land)+7.4*.91*land*(1-land)**2 : 7.4*(show.age-end+.16));
    const c=cos(angle), s=sin(angle);
    const free = 1-land*land*(3-2*land);
    const yaw = (show.age-5.5)*5.28 + 1.57;
    const face = cos(yaw)*free + 1-free;
    const opacity = Math.max(land, f*(1-free*sat(.44-.73*sin(theta))));
    const q = (u: number, v: number) => [sx+u*face*c-v*s,sy+u*face*s+v*c];
    const base = q(0,64);
    if (land>0) {
      const alt = Math.max(0,finish.y-sy-63);
      g.ellipse(sx-6-alt*.61,finish.y+alt*.16,21+alt*.09,5+alt*.03)
        .fill({color:dark,alpha:land*.48});
    }
    g.moveTo(sx,sy).lineTo(base[0],base[1]).stroke({color:dark,width:7,alpha:opacity});
    g.moveTo(sx,sy).lineTo(base[0],base[1]).stroke({color:0xada99c,width:3,alpha:opacity});
    const plate = [...q(-43,-14),...q(43,-14),...q(43,14),...q(-43,14)];
    g.poly(plate).fill({color:face>0 ? 0x115746 : 0x6e7d80,alpha:opacity})
      .stroke({color:0x242c35,width:5,alpha:opacity});
    g.poly(plate).stroke({color:face>0 ? 0xffefcf : 0xb4bfbb,width:2.5,alpha:opacity});
    if(face>0) {
      g.poly([...q(-29,-3),...q(6,-3),...q(6,-10),...q(29,0),...q(6,10),...q(6,3),...q(-29,3)])
        .fill({color:0xffefcf,alpha:opacity*sat(face*4)});
    } else {
      for(const v of [-6,6]) {
        const p=q(-39,v), r=q(39,v);
        g.moveTo(p[0],p[1]).lineTo(r[0],r[1]).stroke({color:0x343844,width:3,alpha:opacity*sat(-face*4)});
      }
    }
  }
  if (show.flight) drawRecovery(g, show.flight, town, dz, show.frameZoom);
  if (show.failure && show.age < 1.9) {
    const phase = 9 * show.age - 2.36 * show.age ** 2;
    const q = worldToScreen(dz.x - Math.cos(dz.heading), dz.y - Math.sin(dz.heading), (dz.elev ?? 0) + 1);
    g.circle(q.x, q.y, 11).fill(dark);
    for (let i = 0; i < 5; i++)
      shard(
        g,
        q.x + 5 * cos(phase + (i * tau) / 5),
        q.y + 5 * sin(phase + (i * tau) / 5),
        5,
        phase + (i * tau) / 5,
        0xabb8b9,
        0.82
      );
  }

}

type At = { x: number; y: number };
const sat = (t: number) => Math.min(1, Math.max(0, t));
const { sin, cos } = Math;
function shard(g: Graphics, x: number, y: number, r: number, a: number, color: number, alpha: number) {
  const u = r * cos(a),
    v = r * sin(a);
  g.poly([x - u, y - v, x + v * 0.42, y - u * 0.42, x + u, y + v, x - v * 0.3, y + u * 0.3]).fill({ color, alpha });
}
function form(g: Graphics, x: number, y: number, phase: number, bill: boolean, alpha: number) {
  const r = bill ? 20 : 15.5,
    tilt = 3 * sin(phase * 1.6),
    fold = (bill ? 9 : 14) * cos(phase),
    edge = 2.1 * sin(phase);
  const face = fold > 0;
  const color = bill ? (face ? 0xc0ff99 : 0x1d7345) : face ? 0xffecd2 : 0xc5b49a;
  g.poly([x - r, y - tilt, x, y - edge, x, y + fold - edge, x - r, y + fold - tilt]).fill({ color, alpha });
  g.poly([x, y - edge, x + r, y + tilt, x + r, y + fold + tilt, x, y + fold - edge]).fill({
    color: bill ? (face ? 0x6cde85 : 0x218051) : face ? 0xfffcdf : 0xae9985,
    alpha,
  });
  if (Math.abs(fold) > 3) {
    g.moveTo(x - r * 0.76, y - tilt * 0.76 + fold * 0.31)
      .lineTo(x - 1, y - edge + fold * 0.31)
      .stroke({ color: bill ? 0x204335 : 0x684939, width: 1.15, alpha });
    shard(g, x + r * 0.44, y + tilt * 0.44 + fold * 0.65, 2.9, phase * 0.38, bill ? 0x2a5834 : 0xc12721, alpha);
  }
}

// Each parcel spirals upward around the same bending axis. Let the warm
// dust at street level mix into the cooler cloud shadow overhead.
function funnel(g: Graphics, x: number, y: number, t: number, f: number) {
  const axis = (h: number) => x + h*(53*sin(3*h + t*1.8) + 11*sin(8*h-t*2.4));
  const width = (h: number) => 14 + h*(46 + 82*h) + 6*sin(12*h + 2*t)*h;
  g.ellipse(x,y,65,19).fill({color:dark,alpha:.35*f});
  for(let j=0;j<23;j++) {
    const a=j*2.4+t*5.9, r=22+29*(1+sin(j*39.2));
    const px=x+cos(a)*r, py=y+sin(a)*r*.31-8;
    g.ellipse(px,py,26,13+5*cos(a)).fill({color:j%3?0xbd9772:0x73584b,alpha:f*.27});
    shard(g,px,py-4,5+j%7,a,0x41332e,f*.72);
  }
  // Overlapping silhouettes shade the solid centre. The flanks
  // feather out into intermittent puffs and thinner strands.
  for(let i=0; i<6; i++) {
    const rim = [];
    const size = [1.07,.93,.8,.47,.42,.26][i]!;
    for(let k=0;k<=24;k++) {
      const h=k/24, r=width(h);
      const offset = i < 3 ? 0 : i===3 ? .31 : -.34;
      rim.push({x:axis(h)+offset*r,y:y-h*339,r:r*size});
    }
    const path = rim.flatMap(p=>[p.x-p.r,p.y]);
    for(const p of rim.reverse()) path.push(p.x+p.r,p.y);
    g.poly(path).fill({color:i<4 ? 0x262638 : 0xc7b297,alpha:f*[.16,.34,.49,.44,.18,.13][i]!});
  }
  for(let i=0;i<132;i++) {
    const h=(i*.618034 + t*(.22+.046*sin(13*i)))%1;
    const a=i*17.88 + t*(5.1+.66*sin(7*i)) - h*4;
    const r=width(h);
    const z=sin(a);
    const px=axis(h)+cos(a)*r*(.8+.15*cos(i*112));
    const py=y-h*339+z*r*.21;
    const l=11+r*(.37+.12*cos(17*i));
    const lit=(1-cos(a))*.5;
    const tint=i%4===0 ? 0xc19673 : i%3 ? 0xcdc0ae : 0xaabcd5;
    const alpha=f*sat(Math.min(h*16,(1-h)*11))*(.21+.075*z);
    g.ellipse(px,py,l,l*.6).fill({color:0x333346,alpha});
    g.ellipse(px-4,py-5,l*.91,l*.58).fill({color:tint,alpha:alpha*lit});
  }
  // Bank of ragged cloud around the eye.
  const top=axis(1);
  g.ellipse(top,y-339,137,35).fill({color:0x2b2934,alpha:.74*f});
  for (let i=0;i<38;i++) {
    const a=i*2.4+t*(1.72+.33*cos(6*i)), r=93+22*cos(61*i);
    const px=top+cos(a)*r, py=y-338+sin(a)*r*.26+8*cos(i*5);
    const size=40+9*sin(i*29);
    g.ellipse(px,py,size,size*.59).fill({color:0x505361,alpha:.36*f});
    g.ellipse(px-6,py-7,size*.92,size*.49).fill({color:0xd1d1cb,alpha:f*(.18-.12*cos(a))});
  }
  for(let i=0;i<68;i++) {
    const h=(i*.4379 + t*(.29+.08*sin(i*9)))%1;
    const r=width(h)*(1+.18*sin(i*4.1));
    const a=i*2.4 + t*(6.5+.85*sin(i*83));
    const z=sin(a), u=axis(h)+r*cos(a), v=y-h*337+z*r*.27;
    const alpha=f*sat(Math.min(h,1-h)*11)*sat(.44+.63*z);
    if(i<28) {
      const q=a-.93, p=a+.53;
      g.moveTo(axis(h)+r*cos(q),y-h*337+r*.27*sin(q)+12)
        .quadraticCurveTo(u*1.33-axis(h)*.33,v+.07*r*z,axis(h)+r*cos(p),y-h*337+r*.27*sin(p)-9)
        .stroke({color:i%4 ? 0xefe1ca : dark,width:1.9+.026*r,alpha:.39*alpha,cap:'round'});
    } else if(i%3===0) form(g,u,v,a*1.5+i*13,false,alpha);
    else shard(g,u,v,6+5*cos(i),a*2,i%4 ? 0x211d2a : 0xcc6743,alpha);
  }
}

// Split a channel into a few big deflections, then break the straight
// stretches into finer steps. Keep the seed fixed during return strokes.
function discharge(g: Graphics, p: At, q: At, seed: number, energy: number, width: number, forks = false) {
  const length = Math.hypot(q.x - p.x, q.y - p.y);
  if (length < 1 || energy <= .002) return;
  const levels = Math.min(7, Math.max(2, Math.ceil(Math.log2(length / 15))));
  const path: At[] = [p];
  function split(a: At, b: At, depth: number, id: number) {
    if (!depth) { path.push(b); return; }
    const dx = b.x - a.x, dy = b.y - a.y;
    const f = .36 + noise(seed + id) * .28;
    const m = (noise(seed + id + 200) - .5) * (depth === levels ? .19 : .48);
    const c = {x: a.x + f * dx - m * dy, y: a.y + f * dy + m * dx};
    split(a, c, depth - 1, id * 2);
    split(c, b, depth - 1, id * 2 + 1);
  }
  split(p, q, levels, 1);
  if (forks) {
    const count = Math.min(6, Math.ceil(length / 215));
    for (let i = 0; i < count; i++) {
      const key = seed + 303 + 7 * i;
      const node = path[Math.floor((i + .3 + .42 * noise(key)) / count * (path.length - 1))]!;
      const side = noise(key + 1) < .5 ? -1 : 1;
      const size = Math.min(230, length * .24, (q.y - node.y) * .83);
      const end = {x: node.x + side * size * (.43 + .7 * noise(key+2)), y: node.y + size * (.41 + .55 * noise(key+3))};
      discharge(g, node, end, key, energy * .75, width * .45);
    }
  }
  for (const [color, k, alpha] of [[0x304dff,8,.085],[0x5bbcff,3.2,.33],[0xdcfbff,1.25,.9],[0xffffff,.66,1]] as const) {
    g.moveTo(p.x, p.y);
    for (let i=1; i<path.length; i++) g.lineTo(path[i]!.x, path[i]!.y);
    g.stroke({color, width: k * width, alpha: alpha * energy, join: 'round'});
  }
}

function fault(g: Graphics, p: At, q: At, seed: number, alpha: number, width: number) {
  const dx = q.x - p.x,
    dy = q.y - p.y,
    len = Math.hypot(dx, dy) || 1;
  const n = Math.max(4,Math.min(51,Math.ceil(len / 36)));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n,
      r = sin(f * Math.PI) * (sin(seed + i * 721) + .46 * sin(i * 99 - seed)) * Math.min(28, len * 0.084);
    const x = p.x + dx * f - (r * dy) / len,
      y = p.y + dy * f + (r * dx) / len;
    pts.push(x, y);
    if (i % 7 === 4 && i < n - 1) {
      const dir = sin(seed * 2 + i) * Math.min(1.48,len/530);
      g.moveTo(x, y)
        .lineTo(x + dir * 37, y + 5)
        .lineTo(x + dir * 28, y + 22)
        .lineTo(x + dir * 76, y + 49)
        .stroke({ color: 0x9be5ff, width: 1.35, alpha });
    }
  }
  for (const [color, k, a] of [
    [0x285bff, 6, 0.14],
    [0x5cfaff, 2.65, 0.52],
    [0xf4ffff, 1, 1],
  ] as const) {
    g.moveTo(pts[0]!, pts[1]!);
    for (let j = 2; j < pts.length; j += 2) g.lineTo(pts[j]!, pts[j + 1]!);
    g.stroke({ color, width: width * k, alpha: alpha * a });
  }
}

// Each beat uses the previous physical hit, never a random screen coordinate.
// The stamp throws folded notices from its rim. Independent drag and
// tumbling keep the sheets from turning over in mirrored rows.
function notices(g: Graphics, x: number, y: number, t: number) {
  for (let i = 0; i < 23; i++) {
    const u = t - .165 * noise(i + 72);
    if (u <= 0) continue;
    const side = i % 2 ? -1 : 1;
    const drag = 1 - Math.exp(-1.55 * u);
    const flight = 1.28 + .51 * noise(i + 327);
    const f = sat(u / flight);
    const alpha = sat(u * 24) * sat((2-t)*3) * sat((flight+.19-u)*4.4);
    if (!alpha) continue;
    const phase = noise(i+365) * tau + (6 + 7*noise(i+16)) * (u - .24*u*u);
    const flutter = sin(Math.PI*f);
    const offset = 28 + 82*noise(i+83) + (43 + 176*noise(i+116))*drag;
    const cx = x + side*offset + flutter * 14 * sin(phase * .65);
    const ground = y - (8 + 92 * noise(i+275))*drag;
    const height = f*(1-f)*(212 + 445*noise(i+31)) + 6*flutter*sin(phase);
    const cy = ground - height;
    const bank = (noise(i+244)-.5)*.96 + .54*flutter*sin(phase*.87);
    const c = cos(bank), s = sin(bank);
    const width = 10 + 6 * noise(i+207);
    const fold = cos(phase)*flutter + .52*(1-flutter);
    const point = (a: number, b: number) => {
      const dx = width*a, dy = width*.54*fold*b + 2.1 * flutter * sin(phase) * Math.abs(a);
      return [cx + c*dx - s*dy, cy + s*dx + c*dy];
    };
    if (height < 65) g.ellipse(cx,ground+4,width,3.4)
      .fill({color:dark,alpha:alpha*.23*(1-height/65)});
    const face = fold >= 0;
    for (const k of [-1,1]) {
      const color = face ? (k < 0 ? 0xffedd4 : 0xfff9e9) : (k < 0 ? 0xe1c6a7 : 0xcfb99e);
      g.poly([...point(k,-1),...point(0,-1),...point(0,1),...point(k,1)]).fill({color,alpha});
    }
    const ink = sat(Math.abs(fold)*4) * alpha;
    if (face) {
      g.poly([...point(.44,-.74),...point(.83,-.74),...point(.83,-.05),...point(.44,-.05)])
        .fill({color:0xc63825,alpha:ink});
      for (const h of [0,.44])
        g.poly([...point(-.76,h),...point(-.1-h*.4,h)],false).stroke({color:0x644437,width:1.2,alpha:ink});
    } else {
      g.poly([...point(-1,-1),...point(0,.4),...point(1,-1)],false).stroke({color:0x8a6954,width:1,alpha:ink});
    }
  }
}
function setPiece(g: Graphics, show: Encore, b: Burst, t: number, previous?: Burst) {
  const { x, y } = b,
    name = show.show;
  const alpha = sat(Math.min(1 + t, 2 - t));
  if (name === 'Controlled Demolition' && t < 0.28 && b.target) {
    const w = b.target;
    for (let i = 0; i < 6; i++) {
      const p = worldToScreen(w.x + w.cellSize * (0.4 + (i * (w.w - 0.8)) / 5), w.y + w.cellSize * w.d, w.elev);
      const u = t + 0.69 - i * 0.119;
      if (u < 0 || u > 0.51) continue;
      for (let j = 0; j < 8; j++) {
        const dx = sin(j * 7.71 + i) * u * 87,
          dy = (j * 19 - 72) * u;
        shard(
          g,
          p.x + dx,
          p.y + dy,
          3 + u * 31,
          j * 0.7 + u * 6,
          u < 0.085 ? 0xffe6b2 : 0xb8a38d,
          0.86 * (1 - u / 0.51)
        );
      }
    }
  }
  if (name === 'Meteor Shower' && t < 0) {
    // The first arrival shares the shot with the Fulton. Keep the
    // incoming rock and its tail to the right of the lifting envelope.
    const slope = previous ? .7 + .065 * sin(b.at * 6.1) : .285;
    const u = x + slope * 580 * t,
      v = y + 580 * t;
    const light = sat((1 + t) * 4);
    g.ellipse(u,y+40*t, 35 + 13*t, 13 + 6*t).fill({color:0x201527,alpha:.42*alpha});
    for (const [radius,color,opacity] of [[66,0xff5c12,.09],[47,0xff7212,.15],[35,0xff9816,.23],[28,0xffb937,.36],[22,0xffe478,.68]] as const)
      g.circle(u,v,radius).fill({color,alpha:light*opacity});
    // Carry the wake along the velocity vector, behind the spinning core.
    for (let j=0;j<13;j++){
      const drift=sin(j*4.55);
      const length=(103+38*cos(j*16+show.age*8))*(1-.54*Math.abs(drift));
      const start=u+drift*16, end=u-slope*length+drift*3;
      g.poly([start-9,v,start+9,v,end,v-length]).fill({color:j%3 ? 0xff6717:0xffcc33,alpha:light*.53});
      const age = (j * .38 + show.age * 1.74) % 1;
      const q = (109 + 36 * cos(j * 16)) * (.19 + 1.15 * age);
      const heat = sin(age * Math.PI);
      shard(g, u - slope * q + drift * (17 + age * 19), v - q,
        2 + 5 * heat, Math.atan2(1, slope), j % 3 ? 0xff8b1a : 0xffe685, light * heat);
    }
    const pts=Array.from({length:9},(_,j)=>{
      const a=t*4.88+j*tau/9, r=18+3*sin(7.6*j+x);
      return [u+r*cos(a),v+r*sin(a)] as const;
    });
    const cx=u+7*cos(t*4.88), cy=v+7*sin(t*4.88);
    for(const [j,p] of pts.entries()){
      const q=pts[(j+1)%pts.length]!;
      const color = j % 3 === 0 ? 0x983b1b : j % 3 === 1 ? 0x492631 : 0x6d3021;
      g.poly([cx,cy,...p,...q]).fill({color,alpha:light});
      const rim = sat(.5 + (v - (p[1] + q[1]) / 2) / 29);
      g.poly([...p,...q, cx + (p[0] - cx) * .56, cy + (p[1] - cy) * .56])
        .fill({color: 0xff9321, alpha: rim * light * .73});
      if (j % 3 === 1) {
        const mx = cx * .4 + p[0] * .6 + sin(j + t * 4.88) * 3;
        const my = cy * .4 + p[1] * .6 + cos(j + t * 4.88) * 3;
        g.moveTo(cx,cy).lineTo(mx,my).lineTo(...p).stroke({color:0xffb937,width:2.35,alpha:light*.89});
      }
    }
  }
  if (name === 'Chain Reaction' && previous && t < 0) {
    const u = 1 + t / Math.max(0.035, b.at - previous.at);
    if (u < 0) return;
    // Start in the previous flash and carry the tail along the actual arc.
    // Fade the head into the next flash so it never draws a ring on it.
    const source = previous;
    const crest = Math.min(126, 43 + 0.14 * Math.hypot(x - source.x, y - source.y));
    const f = (a: number) => ({
      x: source.x + (x - source.x) * a,
      y: source.y + (y - source.y) * a - 4 * crest * a * (1 - a),
    });
    // A cue can land between two display frames. Keep the incoming
    // spark lit right up to the impact and let the flash take it over.
    const fade = sat(u * 12);
    const head = f(u);
    for (let i = 0; i < 13; i++) {
      const a = u - i * .021;
      if (a < 0) break;
      const pt = f(a), next = f(Math.max(0, a - .022)), strength = 1 - i / 13;
      g.moveTo(pt.x, pt.y).lineTo(next.x, next.y).stroke({color: 0xff6414, width: 20 * strength, alpha: .22 * strength * fade});
      g.moveTo(pt.x, pt.y).lineTo(next.x, next.y).stroke({color: i < 4 ? 0xfff2ab : 0xff9623, width: 6 * strength, alpha: strength * fade});
    }
    // Detached embers fall away from fixed points on the path. They
    // shouldn't bunch up at the apex or turn back into the next lot.
    for (let i=0; i<32; i++) {
      const launch = (i + .45 * sin(i * 8.17)) / 32;
      const age = u - launch;
      if (age < 0 || age > .37) continue;
      const pt = f(launch), seed = i * 32.23 + x;
      const dx = 62 * sin(seed), dy = 47 * cos(seed) + 80 * age;
      const light = sat(1 - age / .37) * fade;
      shard(g, pt.x + age * dx, pt.y + age * dy, 2.1 + light * 2.6,
        Math.atan2(dy, dx), i % 3 ? 0xffab39 : 0xfff2a7, light);
    }
    const heading = Math.atan2(y-source.y-4*crest*(1-2*u), x-source.x);
    for (let j=1; j<=7; j++) {
      const r = 3 + j*j*.64;
      g.circle(head.x, head.y, r).fill({color:j<3 ? 0xffef9b:0xff7219, alpha:fade*(.24-.031*j)});
    }
    shard(g, head.x, head.y, 10.5, heading, 0xfffbd7, fade);
    shard(g, head.x, head.y, 5, heading + 1.57, 0xfffbca, fade*.85);
  }
  if (name === 'Wrong Address' && t < 0) {
    const f = sat((1 + t) * 1.55);
    shard(g, x + 52 + 27 * f, y - 115 + 105 * f * f, 10, f * 4.1, 0x986248, alpha);
  }
  if ((name === 'Final Notice' || name === 'Permit Denied') && b.size > 2) {
    if (t < 0.34) {
      const close = sat(1 - t * t * (t < 0 ? 2.1 : 9));
      for (let i = 0; i < 4; i++) {
        const blur = i * (2 + 9 * (1 - close));
        g.roundRect(x - 122 - blur, y - 17 - blur, 244 + 2 * blur, 36 + 2 * blur, 7 + blur)
          .fill({ color: 0x261d2b, alpha: close * (0.25 - 0.04 * i) });
      }
    }
    if (t < .75) {
      // Accelerate into the lot. The rubber stays put as the handle
      // compresses it, then springs back before the stamp is lifted.
      const press = sin(Math.PI * sat(t / .092));
      const lift = Math.max(0, t - .092);
      // Even at the widest zoom a stamp starts and ends above the frame.
      const travel = y - (show.frameTop ?? y - 700) + 65;
      const base = t < 0 ? y + t * (1110 + 310 * t) * Math.max(1, travel / 800)
        : y - lift * (402 + 2010 * lift) * Math.max(1, travel / 1100);
      const v = base + 8 * press;
      const opacity = 1;
      const brass = name === 'Permit Denied';
      g.roundRect(x - 45, v - 159, 90, 130, 37)
        .fill({ color: brass ? 0x864824 : 0x682d24, alpha: opacity })
        .stroke({ color: dark, width: 6, alpha: opacity });
      g.roundRect(x - 37, v - 151, 55, 110, 27).fill({ color: brass ? 0xb87631 : 0x964932, alpha: opacity });
      g.roundRect(x - 29, v - 138, 10, 57, 6).fill({ color: 0xffc485, alpha: 0.57 * opacity });
      g.roundRect(x - 57, v - 80, 114, 20, 7)
        .fill({ color: 0xe9a749, alpha: opacity })
        .stroke({ color: dark, width: 4, alpha: opacity });
      g.roundRect(x - 126, v - 66, 252, 54, 9)
        .fill({ color: 0xd19147, alpha: opacity })
        .stroke({ color: dark, width: 6, alpha: opacity });
      g.roundRect(x + 104, v - 62, 18, 47, 6).fill({ color: 0x9b5220, alpha: opacity });
      g.rect(x - 122, v - 23, 238, 8).fill({ color: 0xad672a, alpha: opacity });
      // Reflections along the bevel and two steps of red rubber.
      const shine = sin(t*6);
      const edge = x - 28 + 55*shine;
      g.poly([edge,v-58,edge+21,v-58,edge+8,v-24,edge-13,v-24])
        .fill({color:0xffedb5, alpha:.36*opacity});
      g.poly([edge+25,v-58,edge+31,v-58,edge+18,v-24,edge+12,v-24])
        .fill({color:0xffedb5, alpha:.26*opacity});
      const lip = 120 + 4 * press;
      g.roundRect(x-lip, v-14, lip*2, base+4-(v-14), 3).fill({color:dark,alpha:opacity});
      g.rect(x-lip+4, v-11, lip*2-8, 8-6*press).fill({color:0x792d31,alpha:opacity});
      g.rect(x-lip+6, v-11, lip*1.6, 2).fill({color:0xc65b45,alpha:opacity});
      for (let i = -4; i <= 4; i++) {
        g.circle(x + i * 26, v - 37, 5).fill({ color: 0x73361b, alpha: opacity });
        g.circle(x + i * 26, v - 39, 3).fill({ color: 0xffe18b, alpha: opacity });
      }
      g.rect(x - 113, v - 64, 226, 6).fill({ color: 0xffdf86, alpha: opacity });
    }
    if (t > 0) notices(g,x,y,t);
  }
}
function burst(g: Graphics, b: Burst, t: number, show: Encore, previous?: Burst) {
  const { x, y, kind, size: s, hue } = b;
  if (kind === 'star') {
    // Separate the last rising shell from the falling curtain of gold.
    const pearl = show.show === 'Full Clear' && b === show.bursts.at(-1);
    const h = 162 * s;
    // Ignite from the final booth as it blows. This faster shell uses
    // the same continuous wake instead of an independent row of sparks.
    if (t < 0) t /= b.ascent ?? 1;
    // Follow the shell's actual flight. Sparks separate at fixed times
    // along that arc, keeping the wake in place as the shell slows.
    if (t < .38) {
      const drift = 21 * sin(x * .037 + y * .11 + b.at);
      // Both endpoints are fixed. Drift belongs to the flight, so it
      // cannot move the launch off a narrow roof.
      const foot = b.mortar ?? b;
      const px = (u: number) => x + (x-foot.x)*u + drift * u * (1 + u) * 2 + 6 * sin(u * Math.PI);
      const py = (u: number) => foot.y - (foot.y-y+h) * (1 + u) * (1 - .79 * u);
      const head = Math.min(0, t);
      const light = sat((1 + t) * 20) * sat(1 - 7*t);
      const r = Math.sqrt(s) * (pearl ? 1.65 : 1);
      for (let j = 0; j < 10; j++) {
        const from = head - j * .027;
        if (from <= -1) break;
        const to = Math.max(-1, from - .027);
        const a = (1 - j * .1) * light;
        g.moveTo(px(from),py(from)).lineTo(px(to),py(to))
          .stroke({color:hue,width:(.48 + 2.7*a)*r,alpha:.86*a});
      }
      for (let i=0; i<39; i++) {
        const u = (i + .42 * sin(i*13.92)) / 39 - 1;
        const age = t - u;
        if (age < 0 || age >= .38) continue;
        const seed = 53.2*i + b.at;
        const a = sat(age*25) * sat(1 - age/(.31+.07*cos(seed)));
        const sx = px(u) + age * (34*sin(seed) + 10);
        const sy = py(u) + age*(80*age + 24*cos(seed));
        const size = r * (.85 + a * (1.2 + .7*sin(7*seed)));
        g.circle(sx,sy,size).fill({color:i%3 ? hue : 0xffedac,alpha:a*.93});
      }
      if (light > 0) {
        const u = px(head), v = py(head);
        for (let j=1; j<=5; j++)
          g.circle(u,v,(2.1+.78*j*j)*r).fill({color:j>1 ? hue : 0xffedc5,alpha:light*(.28-.044*j)});
        shard(g,u,v,6*r,Math.atan2(py(head)-py(head-.04),px(head)-px(head-.04)),0xfff9dc,light);
      }
    }
    if (t < 0) return;
    // Long willow tails for the gold sky, a flatter fan on the lap
    // and two concentric shells for the last salvo over a cleared city.
    const willow = show.show === 'Full Clear' || (show.show === 'Fireworks' && b.at >= 9)
      || (show.show === 'Grand Finale' && b.at >= 9 && b.hue === 0xffc04f);
    const goldenRain = willow && show.show === 'Grand Finale';
    const gravity = goldenRain ? 36 * s : 36;
    const life = willow ? 2.6 : 2.05;
    if (t > life) return;
    const mode = willow
      ? 2
      : show.show === 'Victory Lap'
        ? 1
        : show.show === 'American Dream'
          ? 0
          : Math.floor(b.at * 26) % 3;
    const alpha = sat(1 - t / life) * sat((show.duration - show.age - .05) * 2.8);
    // Opposing mortars fire in unison. Give each its own spread,
    // drag and burnout, all deterministic under frame stepping.
    const seed = sin(x * .071 + y * .033 + b.at * 7.61) * 137;
    const shell = sin(b.at * 27 + seed) * .19;
    const flare = sat(1 - t * 4.6);
    if (flare > 0) {
      // The primer flares into unequal spokes. A broad, low-opacity halo
      // tapers into the first particles without a disk left in the middle.
      const radius = s * (.72 + .28 * flare);
      for (let j = 1; j <= 7; j++)
        g.circle(x, y-h, (4 + j*j*1.22)*radius).fill({
          color:j<3 ? 0xfffadf : hue, alpha:flare*flare*(.22-.028*j),
        });
      for (let j = 0; j < 13; j++) {
        const a = shell + j*tau/13 + .17*sin(j*7.4);
        const r = radius * (17 + 12 * sin(j*42 + 6*shell)) * (1.7-.7*flare);
        g.moveTo(x,y-h).lineTo(x+cos(a)*r,y-h+sin(a)*r)
          .stroke({color:j%3 ? 0xfff8db : hue,width:(1.2+flare)*s,alpha:flare*.91});
      }
    }
    for (let i = 0; i < 66; i++) {
      const angle = shell + (tau * i) / 66 + sin(i * 82.1 + shell * 8) * 0.065;
      const speed = (1 - Math.exp(-2.9 * t)) * s * (mode === 0 ? (i % 3 === 2 ? 161 : 115) * (show.show === 'American Dream' ? 1 + .13 * sin(73.77 * i + 19 * shell) : 1) : 130 + sin(i * 233.5 + seed) * 36);
      const dx = cos(angle) * speed,
        dy = sin(angle) * speed * (mode === 1 ? 0.72 : 1);
      const v = y - h + t * t * (willow ? gravity : mode === 2 ? 54 : 38) + t * sin(i * 120 + seed) * 16;
      const u = x + dx + t * 13;
      const k = (0.33 - 0.108 * t) * sat(1 - t * 0.38);
      const core = i % 5 === 0 ? 0xfffdeb : hue;
      const fade = Math.sqrt(alpha) * sat((life - t - .13 + .24 * sin(i * 37)) * 3.2) * (0.82 + 0.18 * sin(i * 61 + seed + t * 17));
      const grain = i * 37 + seed;
      const age = t * (1 + .15 * sin(grain));
      const tail = k * (1.32 + sin(i * 39 + seed) * .42);
      const tx = u - tail * dx, ty = v + dy * (1 - tail) - age * 8;
      const width = 3.1 * s * (1 - sat(age / life) * .66);
      if (willow) {
        // Sample the parabola at earlier times. The trail shortens
        // to a point at the apex and follows the star back down.
        const burn = fade * sat((life - t - .37 + .39 * cos(grain)) * 2);
        if (burn <= 0) continue;
        const fall = sin(i * 120 + seed) * 16;
        const d = 1 - Math.exp(-2.9*t);
        const amber = i % 3 === 0 ? 0xffefbc : pearl ? 0xffb646 : hue;
        let ax = u, ay = v + dy;
        const span = Math.min(t, (goldenRain ? .34 : pearl ? .242 : .13) + .056 * cos(grain * 2.6) + .063 * t);
        const w = width * (1.05 + .19*cos(grain));
        g.circle(u,ay,2.7*w).fill({color:hue,alpha:burn*.094});
        for (let j=1; j<=4; j++) {
          const f = j * .25, a = t - f * span;
          const r = d > 0 ? (1 - Math.exp(-2.9*a))/d : 0;
          const bx = x + dx*r + 13*a, by = y - h + dy*r + a*(gravity*a + fall);
          const strength = (1.18 - f) * burn;
          if (d > 0) g.moveTo(bx,by).lineTo(ax,ay)
            .stroke({color:amber,width:w*(1.14 - .94*f),alpha:strength});
          if ((i+j)%2) g.circle(bx,by,w*(.84-.37*f)).fill({color:core,alpha:strength*.85});
          ax = bx; ay = by;
        }
        g.circle(u,v+dy,w*.7).fill({color:0xfffbd7,alpha:burn});
      } else {
        if (i % 3 === 1) g.circle(u,v+dy,width * 2.6).fill({color:hue,alpha:fade * .16});
        g.moveTo(tx,ty).lineTo(u,v+dy).stroke({color:core,width:width * .45,alpha:fade * .57});
        g.moveTo((tx+u)*.5,(ty+v+dy)*.5).lineTo(u,v+dy).stroke({color:core,width,alpha:fade});
        if (i % 3 !== 1) shard(g, u, v + dy, width * 1.61, angle, 0xfffbd3, fade);
      }
      const delay = pearl ? .226 : .105;
      if (i % 3 === 0 && t > delay) {
        const q = 1 - Math.exp(-5.2 * (t - delay));
        const radial = sin(17.6 * i + seed);
        const inset = (pearl ? .53 + .055 * radial : .26 + .43 * (.5 + .5 * radial)) * q;
        if (show.show === 'American Dream' && i % 6 === 0) {
          const glint = sat(1 - Math.abs((t - .43 - .21 * sin(i * 52 + shell * 8)) * 4));
          if (glint) {
            const gx=x+dx*inset+t*9, gy=v+dy*inset;
            for (const a of [0,tau*.25]) {
              const r=(a?7:4)*s*glint;
              g.moveTo(gx-r*cos(a),gy-r*sin(a)).lineTo(gx+r*cos(a),gy+r*sin(a))
                .stroke({color:0xfffdf3,width:1.7*s,alpha:glint*fade});
            }
          }
        }
        if (pearl) {
          const gx = x + dx * inset + t*9, gy = v + dy * inset;
          const glint = .5 + .5 * sin(grain + t*14);
          const shine = fade * q * sat((1.8 + .24 * cos(grain) - t)*3);
          const r = s * (1.45 + .72*glint);
          g.circle(gx,gy,5*r).fill({color:0xddefff,alpha:.07*shine});
          g.circle(gx,gy,2.5*r).fill({color:0xddefff,alpha:.18*shine});
          g.circle(gx,gy,r).fill({color:0xffffff,alpha:shine});
          if (glint > .5) {
            const a = (glint - .5) * 2;
            shard(g,gx,gy,3.6*r*a,0,0xe6f7ff,shine*a);
            shard(g,gx,gy,2.5*r*a,Math.PI/2,0xffffff,shine*a);
          }
        } else shard(g, x + dx * inset + t*9, v + dy * inset, 4.4 * s, angle + 1.57, willow || i % 2 ? 0xfff4bc : hue, fade * q);
      }
      if (mode === 2 && !willow && i % 4 === 0) shard(g, u - dx * 0.14, v + dy - 9, 2.8, angle, 0xffbb49, fade);
    }
    return;
  }
  if (t < 0) return;
  const alpha = 1 - t * 0.5;
  if (kind === 'arc') {
    if (t > 0.43) return;
    const seed = x + 0.71 * sin(27 * t) + 0.22 * sin(81 * t);
    if (show.show === 'Grid Down') {
      const p = b.lamp?.head ?? previous ?? { x, y: y - 115 };
      const energy = sat(1 - t/.43) * (.74 + .26*cos(47*t));
      discharge(g, p, b, b.at*73, energy, 4.8);
      if (previous?.lamp && Math.hypot(previous.lamp.head.x-p.x,previous.lamp.head.y-p.y)<490)
        discharge(g, previous.lamp.head, p, b.at*37, energy * .63, 2.9);
    } else {
      const antenna = show.show === 'Storm Front' ? { x, y: y - 49 } : b;
      const strength = sat(1 - t / 0.43) * (0.7 + 0.3 * cos(t * 42));
      const sky = Math.min(y - 214, (show.frameTop ?? y - 980) - 85);
      const origin = { x: x + 208 * sin(b.at * 5), y: sky };
      if (antenna === b) fault(g, origin, antenna, seed, strength, 4.5);
      else {
        const key = 81 * b.at;
        const energy = sat(1 - t / .4) * (.67 + .33 * cos(43 * t));
        discharge(g, origin, antenna, key, energy, 5.6, true);
        discharge(g, antenna, b, key + 4, energy, 3.5);
        if (previous && Math.hypot(previous.x - x, previous.y - y) < 540)
          discharge(g, antenna, previous, key + 10, sat(1 - t * 3.6) * .8, 2.9);
      }
    }
    return;
  }
  if (kind === 'money' || kind === 'claim') {
    const bill = kind === 'money';
    for (let i = 0; i < 22; i++) {
      if (!bill) {
        const seed = 4.7 * b.at + i * 2.397;
        const dt = t - .074 * (1 + sin(21 * seed));
        if (dt < 0) continue;
        const gust = 1 - Math.exp(-2.6 * dt);
        const dx = (120 + 52 * sin(8 * seed)) * cos(seed) * gust + dt * (27 + 24 * sin(seed * 3 + dt * 6));
        const dy = -(317 + 136 * sin(17 * seed)) * dt + 202 * dt * dt + 16 * sin(seed + dt * 8) * gust;
        const phase = seed + dt * (8 + 3 * cos(3 * seed));
        form(g,x+dx,y+Math.min(27,dy),phase,false,sat(alpha*1.38)*sat(dt*21)*sat((39-dy)*.026));
        continue;
      }
      const u = x + cos(i * 8.2) * 185 * t + sin(i + t * 6) * t * 14;
      const v = y - (215 + i * 7) * t + 128 * t * t;
      form(g, u, Math.min(y + 26 + sin(i * 6.6) * 23, v), i + t * 8, bill, alpha);
    }
  }
}
