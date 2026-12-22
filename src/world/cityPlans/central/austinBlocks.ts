import { wallPen } from '../../../render/boulevards';
import { shade } from '../../../render/palette';
import { drawIsoBox, drawWorldPoly } from '../../../render/drawIso';
import type { Prop } from '../../../structure/types';
import type { Town } from '../../town';
import { sidewalkProp } from '../sidewalkProp';
import type { Wall } from './facades';

const storefronts = new Set(['storefront','corner-shop','brick-brewpub','bakery-walkup','rivertown']);
const houses = new Set(['ranch','cottage','porch-house','rowhouse-unit']);
const bands = [0xd56631,0xffbc45,0x258d8b,0x23495e];
const porches = [0x849f91,0xedcc95,0x9bb8bb,0xce8468,0xc5cbb0];

// The wall pen follows surviving spans. Use original bay numbers even when
// the blade cuts a run in two, so murals and balcony stacks stay registered.
const local: Wall = (g,b,s,alpha,detail) => {
  const p = wallPen(g,b,s,alpha), south = s.dir === 'south';
  const start = south ? s.gx0 : s.gy0, count = 1 + (south ? s.gx1 : s.gy1) - start;
  const cs=b.cellSize, f=s.floor, east=b.x>176, soco=b.y>226 && b.x>96 && b.x<150;
  const campus=b.y<86 && b.x>53 && b.x<150;
  if (houses.has(b.archetypeId)) {
    const infill = east && b.id%4===0;
    const paint=infill ? 0x373e40 : porches[b.id%porches.length];
    p.rect(0,0,p.w,.35,0xc8b798);
    p.rect(0,1.87,p.w,.44,paint);
    for(let i=0;i<count;i++) {
      const x=i*cs;
      if (infill) {
        for(let j=0;j<5;j++) p.rect(x+j*.23,0,.05,2.32,0x263038);
        p.rect(x+.12,.45,.86,1.32,0x51707a);
        p.rect(x+.18,.55,.7,.12,0xc79463);
      } else {
        p.rect(x,0,.1,2.3,0xffebcd);
        if (detail) for(let j=0;j<3;j++) p.rect(x,1.89+j*.14,cs,.022,shade(paint,.7));
        if (south && !f) {
          p.box(x,0,1.89,cs,.65,.1,0x78877f);
          p.box(x,.49,0,.09,.1,1.9,0xfff1ca);
          p.poly([[x,1.87],[x+.38,1.87],[x,1.5]],0xffe5b0,.58);
          if ((start+i)%3 !==1) p.box(x,.51,.64,cs,.08,.07,0xffeac6);
        }
      }
    }
    return;
  }
  if (storefronts.has(b.archetypeId)) {
    const accent = soco ? 0xe35436 : east ? 0x00857d : campus ? 0xbc551d : 0x296560;
    if (!f) {
      p.box(0,0,1.76,p.w,.68,.22,accent);
      p.rect(0,1.75,p.w,.05,0xffe781,.7);
      if (detail) for(let j=0;j<count;j++) p.rect(j*cs+.06,1.77,.3,.19,0xffecbc,.71);
    }
    if (f===1 && south && start===0 && count===b.w) {
      const names = soco ? ['BOOTS','VINTAGE','VINYL'] : east ? ['PAN DULCE','BBQ','MIGAS'] :
        campus ? ['BOOKS','TEXAS','COFFEE'] : b.y>225 ? ['TWO STEP','TACOS','VINYL'] : ['TIRES','TACOS','BRAKES'];
      p.box(0,0,1.2,p.w,.14,.97,accent);
      p.label(names[b.id%3],1.38,.68,0xffe8af,.17,1);
    }
    if (east && !south && f===0) {
      // Painted sunset, rolling hills and a flock of bats along the side wall.
      for(let j=0;j<count;j++){
        const u=j*cs, k=j+start;
        for(let n=0;n<4;n++) p.rect(u,.05+n*.41,cs,.42,bands[3-n]);
        if(k===1) p.poly(Array.from({length:16},(_,i)=>[u+.56+.5*Math.cos(i*Math.PI/8),1+.5*Math.sin(i*Math.PI/8)]),0xffda71);
        p.poly([[u,.04],[u,k%2?.32:.65],[u+cs,k%2?.65:.32],[u+cs,.04]],0x164857);
        p.poly([[u+.1,1.44],[u+.4,1.3],[u+.67,1.49],[u+.43,1.19]],0x29233c);
      }
    }
    return;
  }
  if(campus) {
    p.rect(0,0,p.w,.24,0xedcf9f);
    p.rect(0,2.06,p.w,.28,0xbc511b);
    if(f) for(let i=0;i<count;i+=2){
      const u=i*cs;
      p.box(u,0,.02,cs,.39,.1,0xe6c696);
      p.rect(u,.74,cs,.08,0x333840,.38);
      if(detail) for(let j=0;j<4;j++) p.rect(u+j*.28,.1,.04,.66,0x383b3e,.38);
      if ((start+i+f)%5===0) {
        p.rect(u+.1,.23,.86,.54,0xbf4f10,.41);
        p.rect(u+.44,.32,.16,.35,0xffefce,.42);
        p.rect(u+.27,.59,.5,.09,0xffefce,.42);
      }
    }
  } else if (east || soco) {
    for(let i=0;i<count;i++) {
      const u=i*cs;
      if((i+start)%3===0) p.rect(u,0,cs,2.35,east ? 0x9c5141 : 0xe0bc94);
      if(!f) p.box(u,0,1.81,cs,.45,.11,0x394845);
    }
    p.rect(0,2.21,p.w,.14,0x343d42);
  } else if(b.y<85) {
    p.rect(0,1.97,p.w,.38,f ? 0xbcb4a4 : 0x367174);
    if(!f) p.box(0,0,1.88,p.w,.68,.1,0xd4bea0);
  }
};

type Artist = NonNullable<Prop['drawSiteProp']>;
type Spot = 'mural'|'patio'|'boot'|'tacos'|'smoker'|'barrel'|'scooter'|'agave'|'wire'|'dino'|'guitar'|'chair'|'crane';
function artwork(kind:Spot):Artist {
  return (g,p) => {
    if (p.broken) return;
    const cx=p.x+p.w/2, cy=p.y+p.d/2;
    function box(x:number,y:number,z:number,w:number,d:number,h:number,c:number) {
      drawIsoBox(g,cx+x,cy+y,w,d,p.elev+z,h,c,shade(c,.7),shade(c,.86));
    }
    function face(c:number,pts:number[][],dy=0) {
      drawWorldPoly(g,pts.map(([x,z,y=dy])=>({x:cx+x,y:cy+y,z:p.elev+z})),c);
    }
    const black=0x252c32, cream=0xffe8b2, orange=0xf56c24;
    switch(kind) {
      case 'mural': {
        // Freestanding painted timber fence with a sunset, bridge arches and bats.
        box(-3.5,-.09,0,7,.18,2.84,0x5d4138);
        for(let i=0;i<6;i++) box(-3.5,.1,i*.45,7,.04,.46,[0x206e83,0x289a98,0xfc9b4a,0xed634a,0xb64159,0x49377a][i]);
        face(0xffd367,Array.from({length:24},(_,i)=>[1.43+.85*Math.cos(i*Math.PI/12),1.52+.85*Math.sin(i*Math.PI/12)]),.16);
        for(let i=0;i<5;i++) {
          const x=-3.5+i*1.4;
          face(0x1e2841,[[x,.37],[x,1.19],[x+1.4,1.19],[x+1.4,.37],[x+1.24,.37],[x+1.17,.77],[x+.93,.94],[x+.48,.94],[x+.22,.76],[x+.13,.37]],.18);
          const u=x+.63,z=1.48+(i*7%5)*.21;
          face(black,[[u-.52,z+.18],[u-.16,z+.14],[u,z],[u+.23,z+.16],[u+.5,z+.17],[u+.19,z-.03],[u,z-.22],[u-.18,z-.05]],.2);
        }
        for(let j=0;j<14;j++) box(-3.49+j*.5,.22,.02,.014,.02,2.67,0x483b47);
        break;
      }
      case 'patio':
        for(const x of [-1.1,.9]) box(x,-.61,0,.12,1.2,.67,0x593c2d);
        for(const y of [-.84,.57]) box(-1.31,y,.41,2.62,.31,.12,0xd28a45);
        box(-1.38,-.39,.71,2.76,.78,.12,0xeaa75c);
        box(-.05,-.05,.82,.1,.1,1.73,cream);
        for(let i=0;i<8;i++) {
          const edge=(a:number)=>[1.64*Math.cos(a),2.28,1.64*Math.sin(a)];
          face(i%2?0xffce5e:0xdf5136,[edge(i*Math.PI/4),edge((i+1)*Math.PI/4),[0,2.92,0]]);
        }
        break;
      case 'boot':
        box(-1.12,-.44,0,2.67,.88,.24,black);
        face(0xa13c21,[[-1,.22],[-1.17,3.67],[-.48,3.28],[.28,3.67],[.23,1.18],[1.43,.68],[1.62,.22]],.15);
        face(orange,[[-1.1,3.35],[-.46,3.01],[.26,3.39],[.24,3.08],[-.46,2.68],[-1.11,3.04]],.2);
        face(cream,Array.from({length:10},(_,i)=>{const r=i%2?.24:.56;return [-.41+r*Math.sin(i*Math.PI/5),2.04+r*Math.cos(i*Math.PI/5)]}),.23);
        break;
      case 'barrel':
        box(-.31,-.31,0,.62,.62,.1,black);
        for(let j=0;j<5;j++) box(-.23,-.23,.1+j*.21,.46,.46,.21,j%2?cream:orange);
        break;
      case 'agave':
        for(let i=0;i<11;i++){
          const a=i*2.4, r=.42+.23*Math.sin(i*4);
          face([0x417c66,0x89aa82,0x5e9984][i%3],[[-.09,.04],[r*Math.cos(a),1.33-r,r*Math.sin(a)],[.09,.04]]);
        }
        break;
      case 'scooter':
        for(const u of [-.61,.54]) box(u,0,0,.2,.17,.24,black);
        box(-.53,0,.18,1.17,.14,.09,0x86e351);
        face(black,[[.53,.24],[.62,.24],[.49,1.41],[.39,1.41]]);
        box(.39,-.23,1.39,.11,.62,.09,black);
        box(.42,0,.8,.13,.12,.43,0x93db44);
        break;
      case 'wire':
        for(const x of [-3,3]) box(x,-.08,0,.13,.16,4.8,0x664633);
        face(black,[[-3,4.6],[0,4.28],[3,4.6],[0,4.22]]);
        for(let j=0;j<10;j++){
          const x=j*.54-2.45,z=4.25+Math.abs(x)*.106;
          face(j%2?0x171a29:0x292443,[[x-.32,z-.1],[x-.04,z+.24],[x+.06,z+.38],[x+.23,z+.29],[x+.09,z+.22],[x+.04,z+.04]]);
        }
        break;
      case 'chair':
        for(const x of [-.26,.23]) box(x,-.23,0,.055,.52,.44,black);
        box(-.3,-.24,.42,.6,.56,.07,0x31768a);
        box(-.3,-.24,.48,.6,.07,.52,0x327481);
        break;
      case 'smoker':
        for(const x of [-.83,.62]) box(x,-.24,0,.12,.55,.63,black);
        box(-.96,-.41,.55,1.93,.82,.81,0x383b3e);
        box(-.83,-.2,1.36,.19,.21,1.13,black);
        box(.12,.41,1.04,.48,.1,.06,cream);
        box(.95,-.33,.42,.49,.69,.62,black);
        break;
      case 'tacos':
        for(const x of [-1.2,.8]) box(x,-.7,0,.44,1.44,.52,black);
        box(-1.83,-.69,.37,3.66,1.38,1.94,0x16988c);
        for(const u of [-1.2,.8]) box(u,.74,.09,.44,.08,.44,black);
        box(-.63,-.39,2.42,.74,.71,.36,0x858d8a);
        box(-1.86,-.72,2.3,3.72,1.44,.13,cream);
        box(-1.34,.7,.99,2.28,.08,1.06,black);
        box(-1.39,.71,.94,2.39,.36,.11,cream);
        for(let i=0;i<9;i++) box(-1.44+i*.28,.65,2.04,.28,.68,.12,i%2?cream:0xe84127);
        for(let i=0;i<6;i++) box(1.06+(i%2)*.29,.71,.91+Math.floor(i/2)*.36,.24,.03,.31,i===2?orange:cream);
        break;
      case 'guitar':
        box(-.09,-.07,0,.18,.16,4,black);
        face(0xed5430,[[-.88,1.7],[-.64,2.64],[-.3,2.8],[-.45,3.36],[0,3.59],[.52,3.32],[.3,2.75],[.79,2.56],[.88,1.7],[0,1.39]],.1);
        box(-.14,.11,2.66,.27,.1,2.98,cream);
        box(-.23,.11,5.54,.45,.1,.69,orange);
        box(-.24,.2,2.15,.48,.07,.46,black);
        break;
      case 'dino':
        box(-.49,-.24,0,.38,.55,1.71,0x56853c);
        box(.29,-.24,0,.38,.55,1.71,0x75a841);
        face(0x699e43,[[-2.4,.62],[-.7,1.67],[.41,3.64],[1.02,3.38],[.64,1.23],[-.33,1.03]]);
        box(.17,-.37,3.22,1.6,.76,.86,0x81b749);
        box(.86,.39,3.32,.92,.06,.21,0x943b29);
        box(.64,.39,3.76,.19,.05,.19,black);
        for(let i=0;i<4;i++) box(.93+i*.2,.46,3.43,.09,.03,.11,cream);
        break;
      case 'crane':
        box(-.62,-.62,0,1.24,1.24,.52,0x928876);
        for (let n=0;n<10;n++) {
          const z=n*1.2+.52;
          face(0xe49226,[[-.37,z],[-.22,z],[.37,z+1.2],[.22,z+1.2]]);
          box(-.38,-.21,z,.76,.42,.1,orange);
        }
        for (const x of [-.38,.29]) box(x,-.2,.52,.1,.4,12,orange);
        box(-3,-.27,12.4,9.4,.54,.46,0xf5a722);
        box(-3,-.31,11.46,1.42,.62,.94,0x787c7a);
        box(.48,-.36,11.36,.98,.72,1,0x537a82);
        box(5.39,0,8.11,.05,.04,4.32,black);
        box(5.19,-.14,7.86,.42,.28,.29,orange);
    }
  };
}

export function dressBlocks(t:Town) {
  for (const b of t.buildings) {
    if (b.cityLandmark || b.campaignLandmark || b.commandHq) continue;
    if (houses.has(b.archetypeId)) b.wallColor = porches[b.id%porches.length];
    if (houses.has(b.archetypeId) || storefronts.has(b.archetypeId) || b.x>176 || b.y<86 || b.y>226) {
      b.placeWall=local;
      b.trimStoreys=true;
    }
  }
  const add = (kind:Spot,x:number,y:number) => {
    const p = sidewalkProp(t, kind==='tacos'?'dumpster':kind==='agave'?'shrub':'stop-sign',x,y);
    if (p) p.drawSiteProp=artwork(kind);
    return p;
  };
  for(const [x,y] of [[39,45],[55,52],[83,53],[189,102],[214,131],[84,270],[116,249],[118,271]]) add('tacos',x,y);
  for(const [x,y] of [[192,97],[215,125],[211,52],[188,142],[116,246],[163,271]]) add('mural',x,y);
  for(const [x,y] of [[53,49],[52,53],[82,56],[191,105],[186,99],[214,134],[81,269],[115,274],[119,249]]) add('patio',x,y);
  for(const [x,y] of [[121,263],[136,266],[120,246]]) add('boot',x,y);
  for(const [x,y] of [[58,51],[187,104],[210,129],[87,269],[113,248]]) add('smoker',x,y);
  for(let i=0;i<7;i++) add('chair',182+i*1.13,106);
  for(const x of [29,37,56,63,81]) add('wire',x,30);
  for(const y of [69,81,97,121,132,149,157,180]) {
    for(const x of [172.3,179.7]) for(let j=0;j<3;j++) add('barrel',x,y+j*1.25);
  }
  for(const [x,y] of [[182,134],[164,120],[157,193]]) add('crane',x,y);
  for(const [x,y] of [[40,244],[39,242],[39,247]]) if(add('dino',x,y)) break;
  for(const [x,y] of [[120,240],[128,264],[141,159],[118,159]]) add('guitar',x,y);
  for(const [x,y] of [[94,74],[95,79],[97,194],[129,159],[120,233],[120,234],[128,255],[120,269],[111,194],[119,196],[50,193]]) add('scooter',x,y);
  for(const x of [35,52,68,93,103,120,143,156,170,183,197,211,224]){
    for(let y=17;y<292;y+=13) {
      const n=Math.floor(x+y/13);
      if(y>187 && y<230) continue;
      if(n%3===0) add('agave',x,y);
      else sidewalkProp(t,n%2?'oak':'mature-tree',x,y);
    }
  }
}
