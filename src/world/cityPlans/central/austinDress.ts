import { dressBlocks } from './austinBlocks';
import { LETTERS } from '../../../render/facadeDetails';
import { drawGroundPoly, drawIsoBox, drawWorldPoly } from '../../../render/drawIso';
import { standPlanProp } from '../../../sim/planGimmick';
import { heightAt } from '../../elevation';
import type { Town } from '../../town';
import type { Prop } from '../../../structure/types';
import { sidewalkProp } from '../sidewalkProp';

type Paint = NonNullable<Prop['drawSiteProp']>;
const fixture: Paint = (g,p) => {
  const x = p.x+p.w/2, y = p.y+p.d/2;
  const box = (u:number,v:number,w:number,d:number,z:number,h:number,c:number) =>
    drawIsoBox(g,x+u,y+v,w,d,p.elev+z,h,c,c,c);
  if (p.broken) {
    box(-.38,-.16,.76,.32,0,.09,0x736b65);
    return;
  }
  if (p.austinFixture === 'divider') {
    box(-.09,-.09,.18,.18,0,.7,0xf37822);
    box(-.1,-.1,.2,.2,.45,.13,0xfffbe1);
  } else if (p.austinFixture === 'gantry') {
    box(-.19,-.19,.38,.38,0,3.8,0x666d73);
    box(-.26,-.14,6,.28,3.48,.32,0xb7bbba);
    box(.4,-.1,4.7,.22,3,1.44,0x19322d);
    box(.4,.12,4.7,.03,4.32,.1,0xf8e3ab);
    // Dot-matrix express price.
    const price = [' 4.25','12.75','24.00','48.50'][p.expressPrice ?? 2];
    const digits = [...price].map(c => c === '.' ? '000000000000010' : LETTERS[c]);
    digits.forEach((bits,i) => {
      for(let k=0;k<15;k++) if(bits[k]==='1')
        box(.76+i*.84+(k%3)*.21,.14,.17,.04,4.07-Math.floor(k/3)*.216,.17,0xffbe39);
    });
    for(const u of [1,4]) box(u,-.21,.42,.48,2.64,.34,0x4a535c);
  } else {
    box(-1,-.42,2,.84,0,.24,0x716967);
    const stripe = (points:number[][],color:number) => drawWorldPoly(g,points.map(([u,z])=>({x:x+u,y:y+.12,z:p.elev+z})),color);
    stripe([[-1,.24],[-.59,1.46],[.03,2.9],[1,.24],[.52,.24],[0,1.8],[-.45,.24]],0x008c9e);
    stripe([[-1,.55],[-.38,1.24],[.4,.9],[.9,1.28],[.52,.55],[-.36,.83]],0xff9136);
  }
};

function roadside(t:Town, x:number, y:number, lines:string[], color:number) {
  const sign=standPlanProp({assetId:'light',x,y});
  sign.elev=heightAt(t.terrain,x,y);
  sign.drawSiteProp=(g,p) => {
    if(p.broken) return;
    const w=Math.max(...lines.map(line=>line.length))*.52+.7;
    drawIsoBox(g,x-.13,y-.13,.26,.26,p.elev,3.6,0xbfb8a6,0x756e66,0x979489);
    drawIsoBox(g,x-w/2,y-.12,w,.24,p.elev+2.35,2.05,0xffca68,color,0x53352d);
    const ink=(u:number,v:number,a:number,h:number,c:number) => drawWorldPoly(g,
      [[u,v],[u+a,v],[u+a,v+h],[u,v+h]].map(([dx,dz])=>({x:x+dx,y:y+.14,z:p.elev+dz})),c);
    for(const [row,line] of lines.entries()) for(const [i,ch] of [...line].entries()) {
      const bits=LETTERS[ch];
      for(let k=0;k<15;k++) if(bits[k]==='1')
        ink((i-line.length/2)*.52+(k%3)*.13,4.06-row*.91-Math.floor(k/3)*.14,.135,.145,0xfff3bf);
    }
    ink(-w/2,2.36,w,.09,0xffcb5a);
  };
  t.props.push(sign);
}

export function austinDress(t:Town) {
  roadside(t,50.8,25,['CHILIS','45TH LAMAR'],0x992522);
  roadside(t,50.3,264,['BROKEN','SPOKE'],0x9e2419);
  roadside(t,38,24,['BIDS','REJECTED'],0x294b52);
  roadside(t,117,178,['APPROVED','VENDORS ONLY'],0x174540);
  roadside(t,50,277,['AUTHENTIC ATX','NOW LEASING'],0x3b4049);
  roadside(t,39,236,['MINI GOLF','SINCE 1948'],0x337359);
  // Read these from the street. Keep the billboard bases on vacant frontage.
  roadside(t,37,53,['BURNET','DURN IT'],0x225e55);
  roadside(t,66,25,['WELCOME TO ATX','SORRY YOU MISSED IT'],0x983f2b);
  roadside(t,109,54,['WEST CAMPUS','PARKING EXTRA'],0xad5218);
  roadside(t,168,106,['I 35 TEMPORARY','THRU 2041'],0x964315);
  roadside(t,182,158,['ONE MORE LANE','WE SWEAR'],0x9e4615);
  roadside(t,193,108,['BRISKET','SOLD OUT'],0x592c29);
  roadside(t,216,136,['THE LOFTS AT','FORMERLY'],0x2e464b);
  roadside(t,145,160,['LIVE MUSIC','QUIET AFTER 9'],0x74243e);
  roadside(t,104,195,['TOWN LAKE','SCOOTER RETURN'],0x235860);
  roadside(t,115,244,['KEEP ATX WEIRD','NOW LEASING'],0x5f3278);
  roadside(t,136,262,['LOCAL BOOTS','DALLAS TX'],0x78483b);
  roadside(t,93,273,['TACOS 3','PERMITS 47'],0x994328);
  roadside(t,27,151,['MOPAC EXPRESS','SAME TRAFFIC'],0x194f4d);
  roadside(t,29,127,['SMALL BIZ WANTED','5M BOND REQUIRED'],0x263f56);
  roadside(t,132,56,['HYDE PARK','SAVE THE PORCH'],0x266357);
  roadside(t,58,56,['BREAKFAST TACOS','ALL DAY TIL 11'],0x9c3325);
  roadside(t,210,81,['OPEN HOUSE','BRING CASH'],0x253e50);
  roadside(t,87,82,['PRE LEASING','FALL 2048'],0xb14718);
  roadside(t,184,55,['HISTORIC HOMES','BUILT TUESDAY'],0x463947);
  roadside(t,155,278,['OLD AUSTIN','FROM 899K'],0x205764);
  dressBlocks(t);
  function add(kind:Prop['austinFixture'],x:number,y:number) {
    const p=standPlanProp({assetId:kind==='divider'?'stop-sign':'light',x,y});
    p.austinFixture=kind;
    p.drawSiteProp=fixture;
    p.elev=heightAt(t.terrain,x,y);
    t.props.push(p);
  }
  for (const y of [121,148,175]) {
    add('gantry',12.3,y);
    for (const offset of [-4,-2,0,2,4]) add('divider',15,y+offset);
  }
  for(const x of [103,108,113]) add('logo',x,178.5);
  for(const y of [25,40,50,66,73,92,102,118,129,147,159,180,236,260,273])
    for(const x of [42.4,49.6,179.6,205.5]) sidewalkProp(t,'oak',x,y);
  const base=t.placeGround;
  t.placeGround=(g,...args) => {
    base?.(g,...args);
    for(let i=0;i<8;i++) {
      drawGroundPoly(g,50+i*2,23,.065,2.8,0xfff3cf);
      drawGroundPoly(g,50+i*2,27,.065,2.8,0xfff3cf);
    }
    for(const x of [37,40]) for(const y of [231,239,245]){
      drawGroundPoly(g,x,y,2,4.8,0xecdfaa);
      drawGroundPoly(g,x+.16,y+.16,1.68,4.48,0x3c9961);
      drawGroundPoly(g,x+.86,y+.6,.28,.28,0x303924);
    }
    // The long, spring-fed swimming channel west of the creek.
    drawGroundPoly(g,2,231,9,17,0xdacbb0);
    drawGroundPoly(g,3,232,7,15,0x389395);
    for(let i=0;i<5;i++) drawGroundPoly(g,3.8,233+i*3,4.6,.11,0x84cfbd);
  };
  for(const [x,y,w,d] of [[50,23,16,7],[50,265.5,17,3],[25,22,16,7],[102,177.5,15,2]]) {
    t.ground.unshift({x,y,w,d,cover:'parking',seed:x+y,z:0,heading:0});
  }
}
