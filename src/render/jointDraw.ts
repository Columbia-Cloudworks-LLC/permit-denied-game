import type { Graphics } from 'pixi.js';
import type { Point } from '../game/worksSites';
import { offset } from '../game/worksSites';
import type { Command, Sortie } from '../sim/command';
import { slingPoint } from '../sim/jointSupport';
import { worldToScreen } from '../world/iso';
import { drawOrientedIsoBox as box, headingOffset } from './drawIso';
import { placard } from './publicWorks';
import { armor } from './armor';
import { ARMOR } from '../vehicle/armor';
import { combatFormation, combatPass, line, type Run } from './commandFlight';
import { clearance, ease, type Pilot } from './airRoute';
import { Flight } from './airframe';
import { helicopter } from './airlift';
import { sling } from './airRigging';
import { vehicleDefinition } from '../vehicle/definitions';

const milk = 0xfff4d5,
  ice = 0xdbecf0,
  navy = 0x192a3c,
  steel = 0x537383,
  red = 0xd52c39,
  amber = 0xffbb46,
  signal = 0xff5d47,
  mint = 0x67ffdb;
const at = (p: Point, z: number) => worldToScreen(p.x, p.y, z);
import type { WorksPiece as Piece } from './worksStreet';

function chinook(g: Graphics, a: Sortie, shadowOnly: boolean, driver?:Pilot) {
  if (!a.sling) return;
  const { age } = a,
    { source, cargo } = a.sling;
  const load = slingPoint(a);
  const away = Math.max(0, age - 137) * 0.44;
  const u = Math.max(0, Math.min(1, (age - 30) / 82));
  const moving = Math.sin(Math.PI * u);
  const h = Math.hypot(a.x - source.x, a.y - source.y) > 0.5 ? Math.atan2(a.y - source.y, a.x - source.x) : a.angle;
  const path = offset(load, h, away + moving * 0.93);
  const floor = source.z + (a.z - source.z) * u * u * (3 - 2 * u);
  const z = floor + 9.96 + (load.z - floor) * 0.81 + Math.sin(age * 0.11) * 0.16 + away * 0.32;
  const p = clearance(a,h,driver,148,86)(path,z);
  const f = new Flight(p, p.z, h, 0.045 * Math.sin(age * 0.075), -0.124 * Math.sin(Math.PI * u * 2) - 0.13 * Math.min(1, away / 6), 0.386);
  if (shadowOnly && !cargo && age <=137) {
    const at = worldToScreen(load.x,load.y,floor);
    const lift = ease((load.z-floor)/9.7);
    g.ellipse(at.x,at.y,28 + 9*lift,13 + 4*lift).fill({color:navy,alpha:0.31 - 0.19*lift});
  }
  if (!shadowOnly && age <= 153) {
    if (!cargo && age <= 137) {
      box(g, load.x, load.y, h, 1.88, 1.72, load.z, 1.48, 0xf6a849, 0x9c593a, 0x493340);
      for (const i of [-1, 1]) {
        const strap = offset(load, h, i * 0.59);
        box(g, strap.x, strap.y, h, 0.17, 1.76, load.z, 1.51, ice, steel, navy);
      }
    }
    const size = cargo && vehicleDefinition(cargo.definitionId);
    const length = size && cargo ? size.length * cargo.scale * 0.33 : 0.59;
    const width = size && cargo ? size.width * cargo.scale * 0.41 : 0.79;
    const height = size && cargo ? size.height * cargo.scale * 0.68 : 1.48;
    sling(
      g,
      f.point(0, 0, -1.42),
      load,
      cargo?.heading ?? h,
      load.z + height,
      length,
      width,
      Math.min(1, (154 - age) / 17),
      Math.min(2.35, 1.17 + width)
    );
  }
  helicopter(g, f, age / 60, floor, shadowOnly, true);
}
export function sweeper(g: Graphics, p: Point, z: number, h: number, t: number) {
  const scale = .672;
  const q = (i: number, k = 0) => headingOffset(p.x, p.y, h, i*scale, k*scale);
  const part = (i: number, l: number, w: number, d: number, y: number, r: number, c: number, side: number) => {
    const a = q(i, l);
    box(g, a.x, a.y, h, w*scale, d*scale, z + y*scale, r*scale, c, side, navy);
  };
  const screen=(i:number,l:number,y:number)=>at(q(i,l),z+y*scale);
  const face = (v:number[][],color:number) => {
    g.poly(v.flatMap(([x,y,u])=>{const a=screen(x,y,u);return [a.x,a.y]})).fill(color).stroke({color:navy,width:1.1});
  };
  const shadow=screen(-.13,0,.01);
  g.ellipse(shadow.x,shadow.y,48,21).fill({color:navy,alpha:.26});
  for (const side of [-1,1]) {
    for (const axle of [-1.7,-.58,1.54]) {
      part(axle,1.11*side,1.05,.58,.04,1,navy,0x141f28);
      const wheel=screen(axle,1.42*side,.53);
      g.circle(wheel.x,wheel.y,7.3).fill(0x101b24).circle(wheel.x,wheel.y,4.4).fill(steel)
        .circle(wheel.x,wheel.y,2.3).fill(ice);
    }
    line(g,screen(1.48,side,.66),screen(3.02,side*1.54,.47),navy,7);
  }
  part(0,0,4.8,2.79,.93,.56,0xd8ebf3,0x728c9d);
  part(-1.01,0,2.56,2.36,1.49,.89,red,0x902d2a);
  part(-1.01,0,2.6,2.39,2.36,.13,ice,steel);
  for (let i=-3;i<=3;i++) part(-1.04+i*.31,0,.16,1.58,2.49,.05,steel,navy);
  part(1.05,0,1.82,2.55,1.48,.57,red,0x962a26);
  part(.88,0,1.6,2.31,2.03,1.01,steel,0x305267);
  face([[1.85,-1.12,2.02],[1.85,1.12,2.02],[1.56,1.12,3.06],[1.56,-1.12,3.06]],0x6092ac);
  for (const s of [-1,1]) {
    for (let i=-2;i<=2;i++) part(-1.01+.49*i,s*1.2,.07,.09,1.5,.91,ice,steel);
    line(g,screen(.13,s*1.19,2.16),screen(1.58,s*1.19,2.16),navy,3);
    line(g,screen(.71,s*1.19,2.16),screen(.71,s*1.19,3.05),navy,2);
    line(g,screen(.91,s*1.19,2.66),screen(1.24,s*1.19,2.97),ice,2,.72);
    part(1.96,.92*s,.15,.41,1.73,.22,milk,amber);
    const tip=screen(2.03,.92*s,1.91);
    g.circle(tip.x,tip.y,8).fill({color:milk,alpha:.31});
  }
  part(.86,0,1.87,2.5,3.03,.16,ice,steel);
  part(.67,0,.28,1.74,3.19,.15,navy,navy);
  for (const s of [-1,1]) {
    const q=screen(.67,.71*s,3.47);
    g.circle(q.x,q.y,12).fill({color:amber,alpha:.19+.15*s*Math.sin(t*11)}).circle(q.x,q.y,4).fill(amber);
    const edge=s*2.48;
    face([[3.37,0,.08],[2.47,edge,.16],[2.32,edge,1.53],[3.2,0,1.45]],0xb02b30);
    for (let i=0;i<6;i++) {
      const u=(i+.15)/6;
      line(g,screen(3.32-u*.9,edge*u,.11),screen(3.2-u*.9,edge*u,1.42),i%2?ice:red,4);
    }
    line(g,screen(3.37,0,.08),screen(2.47,edge,.16),navy,5);
    line(g,screen(3.2,0,1.46),screen(2.32,edge,1.54),milk,3);
  }
  for (let i=0;i<32;i++) {
    const u=(i*.137+t*1.77)%1, side=i%2?1:-1;
    const pt=screen(2.84-4.88*u, side*(1.84+u*(1.34+i%4*.39)),.22+Math.sin(u*Math.PI)*(1+(i%5)*.46));
    const r=2+i%6;
    g.poly([pt.x-r,pt.y,pt.x,pt.y-r*1.36,pt.x+r,pt.y+r*.47]).fill({color:i%3?0xeeffff:0x8ccbe7,alpha:1-u});
  }
}
function signalDish(g: Graphics, p: Point, z: number, t: number) {
  const u = at(p, z + 5.75),
    r = offset(p, t * 1.7, 1.42),
    v = at(r, z + 6.52),
    l = at(offset(p, t * 1.7, -1.42), z + 6.52);
  line(g, at(p, z + 1), u, navy, 8);
  g.poly([l.x, l.y, u.x, u.y, v.x, v.y]).fill(ice).stroke({ width: 2, color: navy });
  line(g, l, v, red, 5);
  const w = (t * 1.6) % 1;
  g.ellipse(u.x, u.y, 30 + w * 54, 15 + w * 27).stroke({ color: signal, width: 3, alpha: 1 - w });
}
export function drawJoint(c: Command, piece: Piece, driver?:Pilot) {
  const t = c.w.time;
  for (const e of c.escorts) {
    const v = e.v;
    if (v.status !== 'operational' || !c.w.town.vehicles.includes(v)) continue;
    const aim = e.cover ?? e.target;
    const h = Math.atan2(aim.y - v.y, aim.x - v.x);
    piece(v, 0, (g) => {
      const a = c.flights.find((a) => a === e.target);
      const volley = a?.bursts.find(b => b.tick >= (a.kind === 'aurora' ? 144 : 0) &&
        a.age >= b.tick - 18 && a.age < b.tick - 9);
      const recoil = volley && a ? 1 - (a.age - volley.tick + 18) / 9 :
        e.cover ? Math.max(0, 1 - (t-e.cover.at)*6) : 0;
      armor(g, v, v.elev, v.heading, h, 'escort', recoil);
      const muzzle = offset(v, h, ARMOR.muzzle - recoil*.19);
      const mark = at(v, v.elev + 1.59);
      if (e.cover) {
        const fade = 1 - (t - e.cover.at) / 0.46;
        if (fade > 0) {
          const q = at(e.cover, e.cover.z),
            from = at(muzzle, v.elev + ARMOR.axis);
          line(g, from, q, mint, 7, fade * 0.7);
          line(g, from, q, milk, 2, fade);
          g.circle(q.x, q.y, 4 + 34 * (1 - fade)).stroke({ color: mint, width: 4, alpha: fade });
        }
      } else if (t - e.born > 3)
        g.circle(mark.x, mark.y - 14, 4)
          .fill(mint)
          .stroke({ color: navy, width: 1.3 });
      if (a)
        for (const b of a.bursts) {
          const f = (a.age - b.tick + 18) / 18;
          if (f < 0 || f > 1 || b.tick < (a.kind === 'aurora' ? 144 : 0)) continue;
          const pos = (u: number) =>
            at(
              { x: muzzle.x + (b.x - muzzle.x) * u, y: muzzle.y + (b.y - muzzle.y) * u },
              v.elev + ARMOR.axis + (b.z - v.elev - ARMOR.axis) * u + Math.sin(u * Math.PI) * 3
            );
          line(g, pos(Math.max(0, f - 0.29)), pos(f), amber, 7, 0.73);
          line(g, pos(Math.max(0, f - 0.14)), pos(f), milk, 3);
        }
    }, v);
  }
  const post = c.post;
  if (!post) return;
  for (const u of post.guards) {
    if (u.down) continue;
    const { v, heading: h, role } = u,
      z = v.elev,
      big = role === 'chief';
    piece(v, role === 'relay' ? .008 : 0, (g) => {
      if (role === 'ice') sweeper(g, v, z, v.heading, t);
      else if (role === 'relay') signalDish(g, v, z, t);
      else armor(g, v, z, v.heading, h, big ? 'chief' : 'leopard');
      const danger = c.w.siege?.rounds.find((r) => !r.ours && r.label === u.name);
      const scale = big ? ARMOR.chiefScale : 1;
      if (danger) line(g, at(offset(v,h,ARMOR.muzzle*scale), z + ARMOR.axis*scale), at(danger, danger.z + 0.28), signal, 3, 0.4 + Math.sin(t * 12) * 0.17);
      if (danger || big || c.w.watch)
        placard(g, v.x, v.y, z + (role === 'relay' ? 7.75 : 3.45), u.name.toUpperCase(), danger ? milk : signal);
    }, role === 'relay' ? undefined : v);
  }
  const a = post.aircraft;
  if (a && a.age >= 0) {
    const flight = {center:a, ground:driver?.elev ?? 0, heading:a.angle, type:'hornet' as const,
      frame:a.age-128, hostile:true, driver};
    piece(a, -8, g => combatPass(g, flight, true));
    piece(a, 3000, g => combatPass(g, flight, false));
  }
}
/** Thin, wind-sheared layers. The luminous edge rolls into a higher violet veil. */
function aurora(g: Graphics, a: Sortie) {
  const t = a.age / 60, phase = t * 1.23;
  const fade = Math.max(0, Math.min(1, (t-.12)*1.67, (3.94-t)*1.2));
  if (!fade) return;
  const p = at(a, a.z);
  for (const j of [1,0]) {
    const fold = (i:number) => {
      const n = i/68, x = (n-.5)*1400, u=x*.008+phase+j*.95;
      return { x:p.x+x, y:p.y-282-j*39+Math.sin(u)*47+Math.sin(u*2.7+phase*.5)*13,
        h:153+57*Math.sin(u*1.6-.92)+28*Math.cos(u+phase),
        glow:Math.sqrt(Math.max(0, Math.sin(n*Math.PI))) * (.71+.21*Math.sin(u*5.4)+.08*Math.sin(u*19.3)) };
    };
    let left=fold(0);
    for (let i=1;i<=68;i++) {
      const right=fold(i), light = fade*(left.glow+right.glow)*.5;
      const layer = (lo:number,hi:number,color:number,power:number) => {
        const edge = (q:typeof left,u:number)=>[q.x+q.h*u*.24, q.y-q.h*u];
        g.poly([...edge(left,lo),...edge(right,lo),...edge(right,hi),...edge(left,hi)])
          .fill({color,alpha:light*power});
      };
      const tint = j ? 0x958aff : 0x32fcca;
      layer(-.36,.4,tint,.064);
      layer(-.18,.2,tint,.097);
      layer(-.076,.12,j?0xacc3ff:0x87ffda,.19);
      layer(-.014,.052,j?0xb8d5ff:0xbaffea,.37);
      for (let k=0;k<9;k++) {
        const v=k/9;
        layer(.035+v*1.15,.035+(v+1/9)*1.15,k>5?0x976fff:k>2?(j?0x777cfe:0x43c4ef):tint,
          (1-v)**1.58*.44);
      }
      left=right;
    }
  }
}
export function canadianPass(g: Graphics, a: Sortie, full: boolean, shadowOnly = false, driver?:Pilot) {
  const { age, kind, angle } = a;
  if (kind === 'hook') chinook(g, a, shadowOnly, driver);
  if (kind === 'aurora' && shadowOnly) aurora(g, a);
  if (kind !== 'aurora' && kind !== 'hornet') return;
  const shared = { center:a, ground:a.z, driver, bursts:a.bursts, tight:kind==='aurora' && full };
  // The two crossed cannon lines have independent release times. The
  // second ship passes above the lead. Northern Lights adds the A-10
  // on the outside and a high wing on the final, heaviest blast.
  const passes: Run[] = [
    { ...shared,type:'hornet',heading:angle,frame:age-97,middle:97 },
    { ...shared,type:'hornet',heading:angle+Math.PI/2,frame:age-114,middle:114,
      lane:2.68,spread:-1.21,stagger:-0.82 }
  ];
  if (shared.tight) passes.push(
    { ...shared,type:'warthog',heading:angle,frame:age-110,middle:110,
      lane:1.12,spread:7.4 },
    { ...shared,type:'spirit',heading:angle+0.74,frame:age-174,middle:174,
      lane:3.81,spread:1.3 }
  );
  combatFormation(g,passes,shadowOnly);
}
