import { landmarkTop, palacePanel, hasShopBoard, shopBoard, officeWall, bransonGold as gold, linerPaint as cream, bransonGlass as glass, officeSign } from '../../render/scenery/landmarks';
import { DetailPen, labelPixels } from '../../render/facadeDetails';
import { FLOOR_Z } from '../../game/constants';
import { wallPen } from '../../render/boulevards';
import { flatRoofDecks } from '../../render/buildingSurfaces';
import { drawGroundPoly, drawIsoBox, drawWorldPoly } from '../../render/drawIso';
import { illuminate, sideLight } from '../../render/lighting';
import { shade } from '../../render/palette';
import type { Building } from '../../structure/types';
import { depthKey } from '../iso';
import type { Town } from '../town';

const velvet = 0x8e153b, lamp = 0xfffaad;
const titles: Record<string,string> = {
  trailer: officeSign.text, booth: 'FREE', club: 'TRAVEL CLUB', palace: 'VELVET PALACE',
  porcelain: 'RESTROOMS', liner: 'OZARK QUEEN', inverted: 'TOPSY', guitar: 'TWANG',
  annex: 'CONVENTIONS', shop: 'LANDING', box: 'TICKETS', pump: 'FOUNTAIN', police: 'POLICE',
};

// Keep the bulb chase off the letters, even on the narrow ticket
// booths. Both halves use the unbroken face as their reference.
function chase(p: DetailPen, title: string, out: number, start = 0, end = p.w) {
  const clear = Math.min((p.w-.2)/(4*title.length),.62/5) * (4*title.length-1)/2 + .16;
  for (let i=.08;i<p.w-.12;i+=.28) {
    if (i<start || i>=end || Math.abs(i+.05-p.w/2)<clear) continue;
    for (const h of [1.29,1.99]) p.rect(i,h,.1,.1,lamp,out);
  }
}

// The seam sits between the two words. Both halves keep the same label
// coordinates and bulb spacing as the fixed awning, even on the east face.
function palaceSign(p: DetailPen, south: boolean, half: 0 | 1, lit: boolean) {
  const w = p.w, start = half*w/2, end = start+w/2;
  p.box(start,0,2.1,w/2,1.04,.19,gold);
  p.rect(start,1.25,w/2,.88,velvet,1.06);
  labelPixels(w,titles.palace!,1.37,.62,1,(x,y,size) => {
    const u = south ? x : w-x-size;
    if (u>=start && u<end) p.rect(u,y,size,size,cream,1.08);
  });
  if (lit) chase(p,titles.palace!,1.1,start,end);
}

// Read the broken supports rather than running a second clock. A corner
// support can start both signs at once. Each unbroken end hangs for a beat.
function looseMarquee(b: Building, south: boolean) {
  let t = -1, lead = 0;
  const count = south ? b.w : b.d;
  for (let i=0;i<count;i++) {
    const c = b.grid[0]?.[south ? i : b.w-1]?.[south ? b.d-1 : i];
    if (!c || (c.state !== 'falling' && c.state !== 'gone') || c.fallT<=t) continue;
    t=c.fallT;
    lead=i;
  }
  if (t<0 || t>=1) return;
  const w=b.w*b.cellSize, d=b.d*b.cellSize, width=count*b.cellSize;
  const x=b.x+(south ? 0 : w), y=b.y+(south ? d : 0);
  return {x,y,w:south ? w : 4,d:south ? 4 : d,h:b.elev+FLOOR_Z,
    cmd:{depth:depthKey(b.x+w+1,b.y+d+1,b.elev+FLOOR_Z),run(g: Graphics) {
      for (const half of [0,1] as const) {
        const delay = half===(lead<count/2 ? 0 : 1) ? 0 : .14;
        const a = Math.max(0,(t-delay)/(1-delay));
        const drop = Math.min(1,a*a*2.15), side = half ? 1 : -1;
        const roll = 1.15*drop, sin=Math.sin(roll), cos=Math.cos(roll);
        const rebound = Math.sin(Math.PI*Math.max(0,a-.68)/.32)*.13;
        const pen = new DetailPen(g,(u,v,out=0)=>{
          const edge = side*(u-width/2)/(width/2);
          const tilt = .46*edge*Math.sin(Math.PI*drop);
          const h=v-1.25, l=out-1.1;
          const z=b.elev+.06+1.19*(1-drop)+tilt+h*cos-l*sin+rebound;
          const away=1.1+1.14*drop+l*cos+h*sin;
          const along=u+side*.39*drop;
          return {x:x+(south ? along : away),y:y+(south ? away : along),z};
        },Math.min(1,(1-a)*5),width);
        palaceSign(pen,south,half,a<.44);
      }
    }}};
}

const wall: NonNullable<Building['placeWall']> = (g,b,s,alpha,detail) => {
  const p = wallPen(g,b,s,alpha), south = s.dir === 'south';
  const sign = south ? p : p.plane((u,v,out) => p.point(p.w-u,v,out),p.w);
  const id = b.archetypeId.slice(4), cs = b.cellSize, w = p.w;
  const full = w >= (south ? b.w : b.d)*cs-.01;
  const palace = id === 'palace', marble = id === 'porcelain', show = id === 'show' || palace;
  const accent = marble ? 0x006961 : show ? velvet : id === 'booth' ? 0xe72b29 : glass;
  if (id === 'trailer') {
    officeWall(p,w,full,south,()=>{
      const {x,width,text,z,height,offset}=officeSign;
      p.plane((u,v,o)=>p.point(u+x,v,o),width).label(text,z,height,cream,offset,1);
    });
    return;
  }
  for (let i=0; i<w-.01; i+=cs) {
    p.rect(i+.1,.11,cs-.2,1.67,marble ? 0x34807a : glass);
    p.rect(i+.12,1.21,cs-.24,.29,marble ? 0xa7e9ce : 0x467691);
    if (show || marble || id === 'police') {
      p.box(i,0,0,.17,.16,FLOOR_Z,marble || id === 'police' ? cream : gold);
      p.rect(i,.23,.21,.11,gold,.18);
      if (detail) for (let j=0; j<6; j++) p.rect(i+.04,.4+j*.31,.09,.09,lamp,.18);
    }
    if (s.floor && palace) palacePanel(p,i,cs);
  }
  p.rect(0,FLOOR_Z-.16,w,.15,show || marble ? gold : cream,.03);
  if (hasShopBoard(b.archetypeId) && !s.floor) {
    shopBoard(p,b.archetypeId,(south ? b.w : b.d)*cs,(south ? s.gx0 : s.gy0)*cs,south);
    if (full && detail && (marble || id === 'booth')) chase(p,titles[id]!,.38);
    return;
  }
  if (!full || s.floor) return;
  if (palace) {
    palaceSign(p,south,0,detail);
    palaceSign(p,south,1,detail);
    return;
  }
  const out = show ? 1.04 : .32;
  p.box(0,0,2.1,w,out,.19,gold);
  p.rect(0,1.25,w,.88,accent,out+.02);
  const title = titles[id] ?? (b.x<50 ? 'OZARK OPRY' : 'FAMILY SHOW');
  sign.label(title,1.37,.62,cream,out+.04,1);
  if (detail && (show || marble || id === 'booth')) chase(p,title,out+.06);
};

// A panel leaves the merged deck at the first deflection, several ticks
// before it is officially sagging. Hand the artwork to the moving pass then.
function deckSplit(b: Building) {
  return b.roofs.some(r => r.state !== 'intact' || r.sag > 0);
}

function roof(b: Building): NonNullable<Building['placeRoof']> {
  return (g,deck,alpha) => {
    if (deck.floor !== b.floors-1 || deckSplit(b)) return;
    const front = flatRoofDecks(b).decks.reduce((a,d) => a.x1+a.y1 > d.x1+d.y1 ? a : d);
    if (front !== deck) return;
    drawTop(g,b,deck.z,alpha,0);
  };
}

type Graphics = Parameters<NonNullable<Building['placeRoof']>>[0];

// Carry the novelty signs through the actual roof failure. The guitar pivots
// at its foot, the liner goes down bow first and the house drops vertically.
function drawTop(g: Graphics,b: Building,z: number,alpha: number,fall: number) {
  const w=b.w*b.cellSize, d=b.d*b.cellSize, m=w/2, n=d/2;
  // The prow is at +u. It hits first. Rotate the stern down around the
  // grounded bow, then fold the upper decks into the crushed hull.
  const liner = b.archetypeId === 'bmo-liner';
  const depth = z - b.elev;
  const pitch = Math.asin(Math.min(.65, depth * 1.7 / m)) * fall*fall;
  const angle = liner ? Math.min(pitch, Math.asin(Math.min(1,depth*(1-fall*fall)/m))) :
    b.archetypeId === 'bmo-guitar' ? fall*fall*1.42 : 0;
  const settle = Math.min(1, Math.max(0, (fall-.65)/.35));
  const crush = settle*settle*(3-2*settle);
  const cos = Math.cos(angle), sin = Math.sin(angle);
  // Each stepped cornice is a rigid piece. The anchored sign goes last,
  // with its lamp sockets and lettering still on the same plane.
  let tier = 0;
  const motion = b.archetypeId === 'bmo-palace' ? b.crownMotion ?? b.blastCrown : undefined;
  function projectTier(u:number,v:number,h:number) {
    const {dx,dy,age}=motion!;
    const t = Math.max(0,age-.016*tier);
    const a = t*(tier === 5 ? .82 : .42+.35*tier), twist = t*(tier%2 ? -.52 : .54);
    const du = u-m, dv = v-n, hinge = .42*tier;
    const along = dx*du+dy*dv, across = dx*dv-dy*du;
    const fore = along*Math.cos(a)+(h-hinge)*Math.sin(a);
    const side = across*Math.cos(twist)-fore*Math.sin(twist);
    const run = fore*Math.cos(twist)+across*Math.sin(twist)+(2.2+tier*1.1)*t;
    const lift = t*(2.4+tier*2.19-17*t);
    const height = z + hinge + (h-hinge)*Math.cos(a) - along*Math.sin(a) + lift;
    if (tier === 5 && b.blastCrown) {
      // A charge below the balcony throws the sign back over the
      // auditorium. Tip it face-up as it hits the debris, keeping the
      // bulbs, brackets and lettering in the same local frame.
      const s = Math.min(1, Math.max(0, (age-.32)/.49));
      const blend = s*s, phi = blend*1.44;
      const bounce = .23*Math.sin(Math.PI*Math.min(1,Math.max(0,(age-.81)/.13)));
      const deep = v - (d-.91), top = h-2.1;
      const yaw = -.47;
      const flat = deep*Math.cos(phi) - top*Math.sin(phi);
      const xe = du*Math.cos(yaw) - flat*Math.sin(yaw) + 1.5*dx;
      const ye = du*Math.sin(yaw) + flat*Math.cos(yaw) + 1.5*dy;
      const bed = b.elev + 1.02 + bounce + deep*Math.sin(phi) + top*Math.cos(phi);
      return {
        x:b.x + m + (dx*run-dy*side)*(1-blend) + xe*blend,
        y:b.y + n + (dy*run+dx*side)*(1-blend) + ye*blend,
        z:Math.max(b.elev+.08,height*(1-blend)+bed*blend),
      };
    }
    return {x:b.x+m+dx*run-dy*side, y:b.y+n+dy*run+dx*side,
      z:Math.max(b.elev,height)};
  }
  // These landmarks have a second level of detail built onto the deck.
  // Split it into rigid pieces attached to the failing roof, keeping the
  // original positions on the first frame the level deck is no longer drawn.
  const broken = fall > 0 && b.archetypeId !== 'bmo-liner' && hasShopBoard(b.archetypeId);
  let ox=m, oy=n, turn=0, spin=0, lift=0, drift=0;
  function release(x:number,y:number,roll:number,yaw:number,kick:number,slide:number) {
    ox=x; oy=y;
    turn=roll*fall;
    spin=yaw*fall;
    lift=fall*(kick-(kick+z-b.elev+.4)*fall);
    drift=slide*fall;
  }
  function fragment(u:number,v:number,h:number) {
    const du=u-ox,dv=v-oy;
    const pitch=du*Math.cos(turn)+h*Math.sin(turn);
    return {
      x:b.x+ox+pitch*Math.cos(spin)-dv*Math.sin(spin)+drift,
      y:b.y+oy+pitch*Math.sin(spin)+dv*Math.cos(spin)+.33*drift,
      z:Math.max(b.elev+.04,z+lift+h*Math.cos(turn)-du*Math.sin(turn)),
    };
  }
  function ship(u:number,v:number,h:number) {
    // The stack bases stay welded. The mouths continue moving forward
    // as momentum folds them over the bridge.
    const high = Math.max(0,h-3.55);
    const lean = crush*(1.1+.09*Math.sin(2*u));
    const along = u-m+high*Math.sin(lean);
    const up = (h-high*(1-Math.cos(lean)))*(1-.94*crush);
    return { x:b.x+m+along*cos+up*sin, y:b.y+v,
      z:Math.max(b.elev+.02,z-depth*fall*fall+up*cos-along*sin) };
  }
  const point = ([u,v,h]: number[]) => liner ? ship(u,v,h) : broken ? fragment(u,v,h) : motion ? projectTier(u,v,h) : ({
    x: b.x+m+(u-m)*cos+h*sin, y:b.y+v,
    z: Math.max(b.elev,z+h*cos-(u-m)*sin-fall*fall*(z-b.elev+4)),
  });
  const face = (color:number,...pts:number[][]) => drawWorldPoly(g,pts.map(point),color,alpha);
  const box = (u:number,v:number,a:number,c:number,h:number,rise:number,color:number) => {
    if (!fall && !motion) return drawIsoBox(g,b.x+u,b.y+v,a,c,z+h,rise,color,shade(color,.65),shade(color,.86),alpha);
    const r=u+a, f=v+c, t=h+rise;
    // Keep the lighting of drawIsoBox through the handoff. The painted
    // checkerboard is especially sensitive to a change in exposure.
    face(illuminate(shade(color,.86),sideLight(1,0),.68),[r,v,h],[r,f,h],[r,f,t],[r,v,t]);
    face(illuminate(shade(color,.65),sideLight(0,1),.68),[u,f,h],[r,f,h],[r,f,t],[u,f,t]);
    face(illuminate(color,.58),[u,v,t],[r,v,t],[r,f,t],[u,f,t]);
  };
  switch (b.archetypeId.slice(4)) {
    case 'palace': {
      // Shed the large, low base first. The exposed roof bays are already
      // drawn separately underneath the independently moving cornices.
      const opacity=alpha;
      if (motion) alpha *= Math.max(0,1-motion.age*3.9);
      box(0,0,w,d,0,.3,velvet);
      alpha=opacity;
      for (let i=0;i<4;i++) {
        tier=i+1;
        if (motion) alpha=opacity*Math.min(1,Math.max(0,(.41+i*.14-motion.age)*5));
        box(1+i,1+i,w-2-2*i,d-2-2*i,.3+i*.55,.44,velvet);
        box(1+i,1+i,w-2-2*i,d-2-2*i,.74+i*.55,.11,gold);
        box(1.2+i,1.2+i,w-2.4-2*i,d-2.4-2*i,.85+i*.55,.02,0x641438);
      }
      tier=5;
      alpha=opacity;
      for (const u of [.7,w-1.6]) {
        box(u,d-1.3,.9,.9,.3,2.1,velvet);
        box(u-.08,d-1.38,1.06,1.06,2.4,.21,gold);
        box(u+.21,d-1.09,.48,.48,2.61,.85,lamp);
      }
      for (let i=-3;i<=3;i++) {
        const tall = 4-Math.abs(i)*.91;
        box(m+i*.52-.21,d-.68,.42,.52,.3,tall,gold);
        box(m+i*.52-.09,d-.14,.18,.07,.55,tall-.32,lamp);
      }
      box(.65,d-1.3,w-1.3,.36,1.02,2.7,gold);
      const board = new DetailPen(g,(u,v)=>point([.8+u,d-.91,1.2+v]),alpha,w-1.6);
      board.rect(0,0,w-1.6,2.31,0x430f2c);
      board.label('VELVET',1.06,1.05,lamp,0,1);
      board.label('PALACE',.19,.68,cream,0,1);
      // Twin starbursts stay on the sign plane as it pitches forward.
      for (const side of [-1,1]) {
        const x=board.w/2 + side*(board.w/2 - 1.39);
        for (let j=-1;j<=1;j++) {
          const length = 1.05 - Math.abs(j)*.26;
          board.rect(x-length,1.11+j*.23,length*2,.09,gold);
        }
        board.poly([[x-.43,1.16],[x,.4],[x+.43,1.16],[x,1.92]],velvet);
        board.poly([[x-.33,1.16],[x,.54],[x+.33,1.16],[x,1.78]],gold);
        board.poly([[x-.16,1.16],[x,.82],[x+.16,1.16],[x,1.5]],lamp);
        for(let i=.14;i<board.w/2-2.57;i+=.32) {
          for (const h of [.07,2.13]) board.rect(side<0 ? i : board.w-i-.1,h,.1,.1,lamp);
        }
      }
      break;
    }
    case 'porcelain': {
      // Open cutaway into the billiard lounge, on its own foundation.
      for (let i=0;i<8;i++) for (let j=0;j<7;j++) {
        const seed = Math.sin(i*32.8+j*8.14);
        release((i+.5)*w/8,(j+.5)*d/7,seed*.83,.12*seed,1.1+seed,.16*(i-4));
        box(i*w/8,j*d/7,w/8,d/7,0,.09,(i+j)%2 ? 0xe7cfaf : 0xfff7e8);
      }
      // Give each lamp a cast brass foot. Keep contact shadows on the
      // tile plane, losing them as the separate fittings leave the deck.
      const opacity = alpha;
      release(m,n,0,0,0,0);
      alpha *= .24*Math.max(0,1-7*fall);
      box(m-1.94,n-.53,3.62,1.86,.094,.004,0x473136);
      for (const u of [1.25,w-1.25]) {
        box(u-.23,n-.12,.42,.4,.094,.004,0x46353c);
        box(u-.82,n,.74,.1,.094,.004,0x46353c);
        box(u-1,n-.16,.43,.39,.094,.004,0x46353c);
      }
      alpha = opacity;
      release(m,0,.13,-.09,2,-.38);
      box(0,0,w,.2,.09,1.8,0x13685e);
      box(0,0,.2,d,.09,1.8,0x13685e);
      for (const h of [.12,1.83]) {
        box(0,.2,w,.06,h,.08,gold);
        box(.2,0,.06,d,h,.08,gold);
      }
      for (let i=1;i<7;i++) {
        box(i,.23,.68,.12,.62,1.08,gold);
        box(i+.07,.36,.54,.04,.72,.88,0x98ced8);
        face(0xe7faf5,[i+.08,.41,1.05],[i+.08,.41,1.26],[i+.4,.41,1.58],[i+.58,.41,1.58]);
        box(i+.2,.46,.31,.3,.1,.37,0xbfa388);
        box(i,.42,.72,.53,.45,.18,cream);
        box(i+.12,.54,.48,.29,.63,.015,0x7597a1);
        box(i+.3,.39,.1,.19,.63,.16,gold);
      }
      // Walnut feet, a narrow apron and six dark leather pockets. All
      // fitted parts pitch about the same hinge through the roof break.
      release(m,n,.78,-.8,10.8,-2.3);
      for (const u of [m-1.57,m+1.37]) for (const v of [n-.52,n+.78]) {
        box(u-.025,v-.025,.25,.25,.1,.09,gold);
        box(u,v,.2,.2,.19,.5,0x502739);
      }
      box(m-1.8,n-.7,3.6,1.84,.6,.28,0x793327);
      box(m-1.81,n-.71,3.62,1.86,.81,.055,gold);
      box(m-1.8,n-.7,3.6,1.84,.865,.12,0x6a3021);
      box(m-1.62,n-.54,3.24,1.52,.986,.01,0x084f43);
      box(m-1.56,n-.48,3.12,1.4,.997,.01,0x0c9262);
      for (const v of [n-.58,n+1.02]) {
        for (const u of [m-1.65,m,m+1.65]) {
          box(u-.105,v-.105, .21,.21,1.008,.011,0x201526);
        }
        for (const du of [-1.2,-.8,-.4,.4,.8,1.2]) box(m+du-.035,v-.03,.07,.06,1,.01,cream);
      }
      // A loose rack breaks apart before the heavier slate lands.
      const balls = [cream,gold,0x426dd2,velvet,0xe84d30,0x211f30,0xf9dd84];
      for (let i=0;i<balls.length;i++) {
        const row = i<2 ? 0 : i<4 ? 1 : 2;
        const u = i ? m+.47+row*.18 : m-.97;
        const v = i ? n+.22+(i-1-row*(row+1)/2-row/2)*.185 : n+.22;
        release(u,v,i*.64-2,.27,9+3.4*Math.sin(i*4),i*.89-4.6);
        box(u-.07,v-.07,.14,.14,1.01,.13,balls[i]!);
      }
      for (const u of [1.25,w-1.25]) {
        const side = u<m ? -1 : 1;
        release(u,n,side*1.3,.17*side,side<0 ? 4 : 7,side*2);
        box(u-.14,n-.14,.38,.38,.1,.1,0x423037);
        box(u-.08,n-.08,.26,.26,.2,.13,gold);
        box(u,n,.09,.09,.33,2.55,0xb4773b);
        box(u-.43,n-.13,.94,.34,2.47,.15,lamp);
        box(u-.5,n-.16,1.09,.41,2.62,.1,gold);
        box(u-.46,n-.14,.99,.37,2.72,.18,0x0b6657);
        box(u-.34,n-.1,.76,.29,2.9,.12,0x31896b);
        box(u-.07,n-.05,.22,.19,3.02,.13,gold);
      }
      break;
    }
    case 'trailer': case 'liner':
      landmarkTop(b.archetypeId==='bmo-liner'?'liner':'trailer',w,d,box,face);
      break;
    case 'inverted': {
      // A full red gable rests on its ridge. The eaves project past the
      // clapboard walls and the upside-down front steps lead to the lawn.
      const eave=d+.17, ridge=.08;
      face(0xb25d3c,[w,0,3],[w,n,ridge],[w,d,3]);
      face(0xf5bf75,[w+.01,.26,3],[w+.01,n,.45],[w+.01,d-.26,3]);
      for (let i=0;i<7;i++) {
        const a=i/7, end=(i+1)/7;
        const edge=(u:number,t:number)=>[u,n+(eave-n)*t,ridge+2.94*t];
        face(i%2 ? 0xba3e31 : 0xc94932,edge(-.15,a),edge(w+.15,a),edge(w+.15,end),edge(-.15,end));
        face(0xf5d8a7,edge(w-.04,a),edge(w+.16,a),edge(w+.16,end),edge(w-.04,end));
      }
      box(-.19,-.16,w+.38,d+.32,3,.22,cream);
      box(0,0,w,d,3.22,3.03,0xe8b462);
      for (let i=1;i<8;i++) box(0,0,w+.03,d+.03,3.22+.38*i,.045,0xc08a54);
      for (const side of [0,1]) {
        const len=side ? d : w;
        const facade=(u:number,h:number,width:number,height:number,c:number,out=.07) =>
          side ? box(w,u,out,width,h,height,c) : box(u,d,width,out,h,height,c);
        for (const u of [.13,len-.33]) facade(u,3.21,.2,3.08,cream);
        for (const f of [.23,.5,.77]) {
          const x = len*f, door = !side && f===.5;
          const bottom = door ? 4.03 : 3.98, height = door ? 2.19 : 1.36;
          facade(x-.73,bottom-.14,1.46,height+.28,cream);
          facade(x-.58,bottom,1.16,height,door ? 0xa72b24 : glass,.13);
          for (const dx of [-1,1]) facade(x+dx*.94-.11,bottom,.22,height,0x18615e,.14);
          if (door) {
            facade(x-.36,4.29,.72,.52,glass,.17);
            facade(x+.31,5.32,.12,.13,gold,.2);
          } else {
            facade(x-.046,bottom,.092,height,cream,.16);
            facade(x-.58,bottom+.64,1.16,.1,cream,.17);
          }
        }
      }
      box(-.09,-.09,w+.18,d+.18,6.24,.22,0x815b47);
      box(-.14,-.14,w+.28,d+.28,6.46,.27,0x579147);
      for(let i=0;i<7;i++) box(i*w/7,0,w/7,d,6.73,.02,i%2 ? 0x74a348 : 0x64963c);
      box(m-1.03,d-.28,2.06,.4,6.18,.57,0xad815e);
      for (let i=0;i<5;i++) box(m-.62,d-.92-i*.8,1.24,.69,6.75,.05,0xf2d197);
      for (const x of [.48,w-1]) for (let i=0;i<4;i++) {
        box(x,.46+i*.52,.55,.51,6.75,.36,0x305e39);
        box(x+.08,.57+i*.52,.25,.27,7.11,.15,i%2 ? 0xffdd5c : 0xe94534);
      }
      break;
    }
    case 'guitar': {
      // Draw the two bouts as tapered wooden ribs. All of the binding,
      // frets, pins and strings move with the instrument as it falls.
      const radii = [1.12,1.93,2.39,2.58,2.66,2.56,2.34,1.87,1.52,1.39,1.54,1.83,1.94,1.9,1.68,1.21,.56];
      for (let k=0;k<radii.length-1;k++) {
        const h=k*.375,t=h+.375,r=radii[k]!,s=radii[k+1]!;
        face(0x7e3324,[m+r,n-.53,h],[m+r,n+.53,h],[m+s,n+.53,t],[m+s,n-.53,t]);
        if (r>s) for (const side of [-1,1]) face(0xb64323,
          [m+side*r,n-.53,h],[m+side*s,n-.53,t],[m+side*s,n+.53,t],[m+side*r,n+.53,h]);
        for (const [size,color] of [[1,0x59242a],[.94,0xffd777],[.89,0xac371d],[.77,0xf38a27],[.59,0xffb94e]]) {
          face(color,[m-r*size,n+.54,h],[m+r*size,n+.54,h],[m+s*size,n+.54,t],[m-s*size,n+.54,t]);
        }
      }
      for(const [r,color] of [[.99,0xc45a23],[.88,cream],[.78,0x381c24]]) {
        face(color,...Array.from({length:20},(_,i)=>[m+r*Math.cos(i*Math.PI/10),n+.57,3.53+r*Math.sin(i*Math.PI/10)]));
      }
      box(m-1.12,n+.56,2.24,.14,1.18,.51,0x482526);
      box(m-.43,n-.11,.86,.69,4.39,7.82,0x4d2821);
      box(m-.68,n-.27,1.36,.8,12,1.72,0xad4623);
      box(m-.56,n+.53,1.12,.07,12.07,1.59,0x50291d);
      for(let j=0;j<10;j++) box(m-.44,n+.58,.88,.06,4.7+.39*j+.044*j*j,.061,gold);
      for(let j=0;j<3;j++) for(const dx of [-1,1])
        box(m+dx*.8-.16,n+.05,.32,.32,12.21+.52*j,.26,cream);
      for(let j=0;j<4;j++) box(m-.31+j*.19,n+.72,.045,.04,1.41,11.57,cream);
      break;
    }
    case 'booth':
      for (let i=0;i<6;i++) {
        // The six canvas strips come loose separately from their battens.
        const side = i-2.5;
        release((i+.5)*w/6,n,.66*side,.36*Math.sin(i*7.7),3.7+1.7*Math.cos(i*5),.58*side);
        box(i*w/6,0,w/6,d,0,.33,i%2 ? cream : 0xff4531);
      }
      break;
    case 'police':
      release(m,n,-.54,.4,8,-2.85);
      box(m-1,n-1,2,2,0,1.5,cream);
      box(m-.8,n-.8,1.6,1.6,1.5,.55,glass);
      release(m,n,.47,-.64,12.2,-4);
      box(m-.5,n-.5,1,1,2,.46,cream);
      break;
    default:
      if (broken) {
        for (let i=0;i<4;i++) {
          const a=(w-.24)/4, side=i-1.5;
          release(.12+(i+.5)*a,n,.62*side,-.24*side,i%2 ? 2.3 : 1.2,.6*side);
          box(.12+i*a,.12,a,d-.24,0,.19,cream);
        }
        release(1.25,1.1,-1.42,.57,5.85,-1.4);
      } else box(.12,.12,w-.24,d-.24,0,.19,cream);
      box(.6,.6,1.3,1,.19,.5,0x7d8683);
  }
}

function fallingSigns(sites: Building[]): import('../../render/cityDecor').DecorPiece[] {
  return sites.flatMap(b => {
    if (b.retired || b.fullyDown || !b.roofs.length) return [];
    const fall = b.roofs.reduce((t,r) => Math.max(t,r.state === 'gone' ? 1 : r.fallT),0);
    if (fall>=1 || !deckSplit(b)) return [];
    const {x,y}=b, w=b.w*b.cellSize,d=b.d*b.cellSize,z=b.elev+b.floors*FLOOR_Z;
    return [{x,y,w,d,h:z+14,cmd:{depth:depthKey(x+w+1,y+d+1,z+8),run(g) {
      const rest=Math.max(0,Math.min(1,(1-fall)/.28));
      const opacity=b.archetypeId === 'bmo-liner' ? rest*rest*(3-2*rest) : 1-fall*fall;
      drawTop(g,b,z,opacity,fall);
    }}}];
  });
}

export function dress(town: Town) {
  for (const b of town.buildings) if (b.archetypeId.startsWith('bmo-')) {
    b.placeWall = wall;
    b.placeRoof = roof(b);
    b.placeRoofHeight = b.archetypeId === 'bmo-guitar' ? 14 : b.archetypeId === 'bmo-inverted' ? 7.4 : 7;
  }
  town.placeGround = g => {
    for (const [y,end,color] of [[21,181,0xcd4242],[45,148,0x337dc5],[114,181,0xf2cb38]]) {
      for (let x=43;x<end;x+=6) drawGroundPoly(g,x,y+.94,3,.34,color);
    }
    for (let i=0;i<12;i++) drawGroundPoly(g,12+i*2,75,.26,2,0xff9924);
    for (const [x,y,w,d] of [[14,63,24,9],[46,63,32,9],[88,56,29,16.5],[124,62,16,11],
      [153,71,11,11],[202,93,15,17],[223,68,9,14],[223,90,9,20]]) {
      drawGroundPoly(g,x,y,w,d,0x64636a);
      for (let i=1;i<w;i+=2) drawGroundPoly(g,x+i,y+d-2.9,.065,2.8,cream);
    }
    drawGroundPoly(g,93.5,69.4,3.6,3.2,velvet);
    for (const x of [93.5,97]) drawGroundPoly(g,x,69.4,.1,3.2,gold);
  };
  const pump = town.buildings.find(b=>b.archetypeId === 'bmo-pump')!;
  const signs = town.buildings.filter(b=>['bmo-liner','bmo-inverted','bmo-guitar'].includes(b.archetypeId));
  town.placeDecor = (view,__,time) => {
    const pieces = fallingSigns(view === town ? signs : view.buildings.filter(b =>
      ['bmo-liner','bmo-inverted','bmo-guitar'].includes(b.archetypeId) || hasShopBoard(b.archetypeId)));
    if (view !== town) for (const b of view.buildings) {
      const motion=b.crownMotion ?? b.blastCrown;
      if (b.archetypeId !== 'bmo-palace' || !motion) continue;
      if (b.crownMotion) for (const south of [true,false]) {
        const sign = looseMarquee(b,south);
        if (sign) pieces.push(sign);
      }
      if (motion.age >= .96) continue;
      const {x,y}=b, w=b.w*b.cellSize,d=b.d*b.cellSize,z=b.elev+b.floors*FLOOR_Z;
      pieces.push({x,y,w,d,h:z+14,cmd:{depth:depthKey(x+w+1,y+d+1,z+8),run(g) {
        drawTop(g,b,z,Math.min(1,(.96-motion.age)*(b.blastCrown ? 7.5 : 3.4)),motion.age);
      }}});
    }
    if (town.frozen || pump.retired || pump.fullyDown) return pieces;
    return pieces.concat(
    [80,86,92].map(y => {
      const x=239, h=1+4*Math.max(0,Math.sin(time*3+y*.5));
      return {x,y,w:1,d:1,h,cmd:{depth:depthKey(x,y,h),run(g) {
        for (const [r,c] of [[.56,0xfc6115],[.29,0xffef89]])
          drawWorldPoly(g,[{x:x-r,y:y+r,z:0},{x:x+r,y:y-r,z:0},{x,y,z:h*r*1.8}],c,.93);
      }}};
    }));
  };
}
