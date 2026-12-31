import type { Graphics } from 'pixi.js';
import type { Town } from '../world/town';
import { drawGroundPoly, drawOrientedGround, drawOrientedIsoBox, headingOffset } from './drawIso';
import { paintStreetSurface } from './streetSurface';
import { depthKey, worldToScreen } from '../world/iso';
import { labelPixels } from './facadeDetails';
import type { PublicWorks } from '../game/publicWorks';
import { junctionGround, yardTrim } from './fieldPaint';
import { glyph } from './glyph';
import { vehicleDefinition } from '../vehicle/definitions';
import './publicWorks.css';

const brass = 0xffbf40,
  white = 0xfff5ce,
  ink = 0x242f32,
  orange = 0xf5791b;

/** Only the job card owns these three small local stills. Copy the game's
 * canvas synchronously after presentation, before WebGL discards it. */
export class CrossingCard {
  private node?: HTMLElement;
  private last = '';
  private stills: { canvas: HTMLCanvasElement; caption: string }[] = [];
  private strip?: HTMLElement;

  constructor(
    private job: PublicWorks,
    private pick: (lane: number) => void,
    private reset: () => void
  ) {}

  paint(el: HTMLElement, progress: number) {
    const w = this.job;
    if (el !== this.node) {
      this.node = el;
      el.innerHTML =
        '<header>' + glyph('target') + '<strong>Permit booth</strong><em></em>' +
        '<button type="button" title="Retry (R)" aria-label="Retry Public Works">' + glyph('reset') +
        '</button></header><div class="pw-body"><div class="pw-lane"></div><div class="pw-line"></div>' +
        '<div class="pw-pick" role="group" aria-label="Starting line">' +
        ['Cab', 'Center', 'Tail']
          .map(
            (n, i) =>
              '<button type="button" aria-label="Aim at ' +
              n +
              '" title="' +
              n +
              ' (' +
              (i + 1) +
              ')"><svg viewBox="0 0 52 28" aria-hidden="true"><path fill="currentColor" d="M2 18V10l6-6h9v14zm17-15h31l-3 15H19zM5 21h42v2H5z"/><path d="M6 10h7V6H9Z" fill="#43666c"/><g fill="#111f26" stroke="currentColor" stroke-width="1.5"><circle cx="11" cy="22" r="4"/><circle cx="33" cy="22" r="4"/><circle cx="42" cy="22" r="4"/></g><circle cx="' +
              (10 + i * 16) +
              '" cy="12" r="5.8" fill="#f04d31" stroke="#fff2bd" stroke-width="1.6"/></svg></button>'
          )
          .join('') +
        '</div><small class="sr-only"></small></div>';
      el.querySelectorAll('button').forEach((b, i) => {
        b.onclick = () => {
          b.blur();
          if (i) this.pick(i - 1);
          else this.reset();
        };
      });
    }
    const pct = Math.floor(progress * 100);
    const key = [pct, w.lane, w.started, w.instruction, w.police.phase, w.plow.phase, w.pieSafe, w.touched].join('|');
    if (this.last === key) return;
    this.last = key;
    el.classList.toggle('pw-started', w.started);
    el.querySelector('em')!.textContent = pct + '%';
    const tip = el.querySelector<HTMLElement>('.pw-line')!;
    const lane = el.querySelector<HTMLElement>('.pw-lane')!;
    lane.textContent = ['Pivot the cab', 'Shove through', 'Swing the tail → free No. 14'][w.lane]!;
    if (w.started) tip.textContent = w.instruction;
    else {
      const controls = el.closest('.touch-ui')
        ? '<span>Drive + ' + glyph('blade') + '<i class="sr-only">blade</i></span>'
        : '<span>W + Space</span>';
      tip.innerHTML = controls + (w.lane===1 ? 'Keep pushing' : 'Ease off on hit');
    }
    el.title = w.instruction;
    el.querySelectorAll('.pw-pick button').forEach((b, i) => b.setAttribute('aria-pressed', String(w.lane === i)));
    el.querySelector('small')!.textContent =
      (w.pieSafe ? 'Spare the pie shop  +$350' : 'Pie shop damaged') +
      (w.touched ? '   ·   Direct hit' : '   ·   County assist  +$900');
  }

  capture(source: HTMLCanvasElement) {
    const w = this.job;
    const n = this.stills.length;
    const caption =
      n === 0
        ? w.released
          ? w.hit + ' hit'
          : w.touched
            ? 'Contact'
            : ''
        : n === 1
          ? w.fired
            ? 'No. 14'
            : w.touched
              ? 'Breach'
              : ''
          : n === 2 && w.paid
            ? 'Settled'
            : '';
    if (!caption || !source.width || !source.height) return;
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 239;
    const context = canvas.getContext('2d');
    if (!context) return;
    const scale = Math.max(canvas.width / source.width, canvas.height / source.height);
    const width = source.width * scale,
      height = source.height * scale;
    context.drawImage(source, (384 - width) / 2, (239 - height) / 2, width, height);
    this.stills.push({ canvas, caption });
    this.showStills();
  }

  private showStills() {
    if (!this.strip) return;
    this.strip.replaceChildren();
    for (const { canvas, caption } of this.stills) {
      const item = document.createElement('span');
      item.append(canvas, caption);
      this.strip.append(item);
    }
  }

  receipt(elapsed: number, cash: number) {
    const w = this.job;
    queueMicrotask(() => {
      this.strip = document.querySelector<HTMLElement>('.pw-stills') ?? undefined;
      this.showStills();
    });
    return (
      '<span class="pw-bill"><span>PUBLIC WORKS   /   ORDER 014</span><span class="pw-stills"></span>' +
      '<b>' +
      (w.county ? 'Department of Public Works' : 'Independent contractor') +
      '</b>' +
      '<span>Permit booth  $1,200' +
      (w.pieSafe ? '  ·  Pie shop spared  +$350' : '  ·  Pie shop damaged') +
      '</span>' +
      (w.county
        ? '<span>County Expense  +$900</span><i>“Good. Keep the part where you did it.”</i>'
        : '<i>Try letting No. 14 sweep the inspection car.</i>') +
      '<strong>$' +
      Math.floor(cash).toLocaleString('en-US') +
      ' total   /   ' +
      elapsed.toFixed(1) +
      ' s</strong></span>'
    );
  }
}

/** Two-colour signwriting in the same pixel alphabet as the shop fronts. */
export function placard(g: Graphics, x: number, y: number, z: number, text: string, tint: number, scale=1) {
  const p = worldToScreen(x, y, z);
  const logical = text.length * 8 + 10, width = logical * scale;
  const left = p.x - width / 2, top = p.y - 18 * (scale - 1);
  g.roundRect(left-scale, top-2*scale, width+2*scale, 21*scale, 3*scale).fill(ink);
  g.roundRect(left, top-scale, width, 18*scale, 2*scale).fill(tint);
  labelPixels(logical, text, 0, 10, 1, (u, v, size) => {
    g.rect(left+u*scale, top+(11-v)*scale, (size+.06)*scale, (size+.06)*scale);
  });
  g.fill(ink);
}

/** A short projected path teaches the chosen fulcrum before the first hit.
 * The subsequent plow route is guidance only. Collisions still decide the job. */
function course(g: Graphics, route: {x:number;y:number}[], clock: number, color: number, width: number) {
  const last=route[route.length-1], before=route[route.length-2];
  const angle=Math.atan2(last.y-before.y,last.x-before.x);
  for (let i=1;i<route.length;i++) {
    const a=route[i-1], b=route[i];
    if(i===route.length-1) continue;
    const pulse=(clock*9+route.length-i)%route.length;
    g.moveTo(a.x,a.y).lineTo(a.x+(b.x-a.x)*.66,a.y+(b.y-a.y)*.66)
      .stroke({width:width+2.6,cap:'round',color:ink,alpha:.86});
    g.moveTo(a.x,a.y).lineTo(a.x+(b.x-a.x)*.66,a.y+(b.y-a.y)*.66)
      .stroke({width,cap:'round',color:pulse<2 ? white : color,alpha:pulse<2 ? 1 : .81});
  }
  const c=Math.cos(angle)*width, s=Math.sin(angle)*width;
  g.poly([last.x,last.y,last.x-c*3.9-s*2.26,last.y-s*3.9+c*2.26,
    last.x-c*2.96,last.y-s*2.96,last.x-c*3.9+s*2.26,last.y-s*3.9-c*2.26])
    .fill(color).stroke({width:1.8,color:ink});
}

/** The ghost demonstrates the selected hit, using the same planted axle
 * as pry(). The real truck can swing less, depending on speed and obstacles. */
function guide(job: PublicWorks) {
  const side = job.lane - 1, truck = job.truck;
  const shape = vehicleDefinition(truck.definitionId);
  const length = shape.length * truck.scale, width = shape.width * truck.scale;
  const arm = side * length * .36;
  const pin = headingOffset(truck.x,truck.y,truck.heading,arm,0);
  const pose = (t:number) => {
    const h = truck.heading - side * t * 1.33;
    return { ...headingOffset(pin.x,pin.y,h,-arm,side ? 0 : 4.5*t), h };
  };
  return {side,length,width,pose};
}

function ghost(g: Graphics, job: PublicWorks, clock: number) {
  const {length,width,pose} = guide(job);
  const {x,y,h} = pose(1);
  const alpha = .49 + .09 * Math.sin(clock * 4.6);
  const corner = (a:number, b:number, z:number) => {
    const q = headingOffset(x,y,h,a*length,b*width);
    const p = worldToScreen(q.x,q.y,z);
    return [p.x,p.y];
  };
  // An open-top bed with stiffeners and the shorter, solid cab distinguish
  // which end is going to swing even when the arrow is foreshortened.
  const cap = (start:number,end:number,wide:number,z:number) => {
    const fp = (a:number,b:number) => corner(a,b,z);
    g.poly([...fp(start,wide),...fp(end,wide),...fp(end,-wide),...fp(start,-wide)])
      .fill({ color:brass,alpha:alpha*.38 }).stroke({width:3,color:white,alpha:alpha+.19});
    for(const a of [start,end]) for(const b of [-wide,wide]){
      const [u,v] = fp(a,b);
      g.moveTo(u,v).lineTo(u,v+17).stroke({width:2.3,color:brass,alpha});
    }
  };
  drawOrientedIsoBox(g,x,y,h,length,width,.09,.56,brass,ink,ink,alpha*.68);
  cap(-.5,.13,.48,1.93);
  cap(.16,.48,.43,2.1);
  for(const a of [-.34,-.19,-.04]){
    const [x0,y0] = corner(a,.47,1.93), [x1,y1] = corner(a,-.47,1.93);
    g.moveTo(x0,y0).lineTo(x1,y1).stroke({width:2,color:brass,alpha});
  }
}

function swing(g: Graphics, job: PublicWorks, clock: number) {
  const {side,pose} = guide(job);
  const route = Array.from({length:10},(_,i) => {
    const {x,y,h} = pose(i/9);
    const p = headingOffset(x,y,h,-side*2.5,0);
    return worldToScreen(p.x,p.y,2.57);
  });
  course(g,route,clock,brass,5.1);
  const p=route[0];
  g.circle(p.x,p.y,12).fill(ink).circle(p.x,p.y,8.3).fill(0xef5032)
    .stroke({width:2.8,color:white});
  g.circle(p.x,p.y,15+Math.sin(clock*4.6)*2).stroke({width:2.6,color:brass,alpha:.95});
}

export function dressCrossing(town: Town) {
  town.streetPaint = (g, t) => {
    paintStreetSurface(g, t.network);
    for (const [x, y, w, d] of [
      [17, 18, 11, 10],
      [36, 20, 8, 8],
      [22, 36, 6, 13],
      [36, 36, 6, 13],
    ]) {
      drawGroundPoly(g, x, y, w, d, 0xaba99b);
      for (let i = 0; i < w; i += 2) drawGroundPoly(g, x + i, y, 0.025, d, 0x797e70, 0.63);
      for (let i = 0; i < d; i += 2) drawGroundPoly(g, x, y + i, w, 0.025, 0x797e70, 0.63);
    }
    for (const [x, y, w, d] of [
      [14, 21, 3, 7],
      [14, 36, 8, 9],
      [44, 21, 4, 7],
    ]) {
      drawGroundPoly(g, x, y, w, d, 0x77746a);
      for (let i = 0; i < w; i += 2) drawGroundPoly(g, x + i, y, 0.055, d - 0.5, white, 0.8);
    }
    for (const x of [29.5, 32, 34.5]) {
      const color = white;
      for (let i = 0; i < 4; i++) {
        const y = 37 + i * 2.2;
        for (const sign of [-1, 1]) drawOrientedGround(g, x + sign * 0.3, y, sign * 0.77, 0.93, 0.22, color, 0.9);
      }
      drawGroundPoly(g, x - 1, 45, 2, 0.15, color);
    }
    for (let i = 0; i < 9; i++) {
      drawGroundPoly(g, 27.9 + i * 0.93, 26.9, 0.42, 1, white, 0.7);
      drawGroundPoly(g, 37, 28 + i * 0.93, 1, 0.42, white, 0.7);
    }
    for (const x of [36.2, 40.2]) drawGroundPoly(g, x, 21.65, 0.1, 4.6, brass);
    for (const y of [21.65, 26.15]) drawGroundPoly(g, 36.2, y, 4.1, 0.1, brass);
    for (let i = 0; i < 6; i++) drawOrientedGround(g, 38.3 + i * 0.65, 38, -0.84, 2, 0.14, white, 0.88);
    // Continue the road to the horizon on tall phones. The road graph and
    // demolition limits remain inside the playable crossing.
    for (const a of [-16,80]) {
      for (const angle of [0, Math.PI/2]) {
        const x = angle ? 32 : a, y = angle ? a : 32;
        drawOrientedGround(g,x,y,angle,32,8,0x4d4946);
        for (const side of [-1,1]) {
          const q = headingOffset(x,y,angle,0,side*3.63);
          drawOrientedGround(g,q.x,q.y,angle,32,.07,white,.64);
        }
        for (let i=-7;i<=7;i++){
          const q = headingOffset(x,y,angle,i*2.13,0);
          drawOrientedGround(g,q.x,q.y,angle,1.08,.095,brass,.72);
        }
      }
    }
    // Furrows and mown headlands frame the two service lots on the long axis.
    for (const [x,y,w,h,color] of [[-14,-14,27,29,0xb39346],[14,-11,12,25,0xaeb45c],
      [39,53,11,21,0xaba653],[51,41,25,28,0x809346],[53,70,16,17,0xa99854]]) {
      drawGroundPoly(g,x,y,w,h,color,.34);
      for (let j=.78;j<w-.56;j+=.82)
        drawGroundPoly(g,x+j,y+.78,.36,h-1.56,0x405427,.24);
      for (const s of [0,h-.46]) drawGroundPoly(g,x,y+s,w,.46,0xcdb675,.4);
    }
    junctionGround(g);
  };
  const motion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : undefined;
  town.placeDecor = (t, _d, clock) => {
    if (motion?.matches) clock = 0;
    const j = t.works!,
      v = j.plow.v,
      blade = j.blade;
    const signal = Math.floor(clock * 4) % 2 === 0;
    const piece = (x: number, y: number, size: number, run: (g: Graphics) => void, priority = 3) => ({
      x: x - size / 2,
      y: y - size / 2,
      w: size,
      d: size,
      h: 6,
      cmd: { depth: depthKey(x, y, 0) + priority * 1000, run },
    });
    const light = (g: Graphics, x: number, y: number, z: number, color: number) => {
      const p = worldToScreen(x, y, z);
      g.circle(p.x, p.y, 9)
        .fill({ color, alpha: 0.25 })
        .circle(p.x, p.y, 4)
        .fill(color)
        .circle(p.x, p.y, 1.7)
        .fill(white);
    };
    const pieces = [
      piece(
        32,
        39,
        15,
        (g) => {
          if (j.truck.parkingBrake) {
            const x = 29.5 + j.lane * 2.5;
            for (let i = 0; i < 4; i++)
              for (const sign of [-1, 1]) {
                drawOrientedGround(g, x + sign * 0.3, 37 + i * 2.2, sign * 0.77, 0.96, 0.25, brass);
              }
            drawGroundPoly(g, x - 1, 45, 2, 0.15, brass);
          }
          for (const p of j.scrubs)
            for (const side of [-1, 1]) {
              const tire = headingOffset(p.x, p.y, p.heading, 0, 1.05 * side);
              drawOrientedGround(g, tire.x, tire.y, p.heading, 0.29, 0.55, 0x171a19, 0.45);
            }
        },
        -24
      ),
      piece(v.x, v.y, 6, (g) => {
        const { x, y, heading: h } = blade;
        const z = j.plow.phase === 'clearing' || j.fired ? 0 : 0.37;
        for (const side of [-1, 1]) {
          const a = headingOffset(v.x, v.y, v.heading, 1.7, side * 0.59);
          drawOrientedIsoBox(g, a.x, a.y, v.heading, 2, 0.18, 0.36, 0.24, orange, 0xa44412, 0x7e3918);
        }
        drawOrientedIsoBox(g, x, y, h, 0.32, 3.65, z, 0.92, orange, 0xbb540e, 0x833a15);
        drawOrientedIsoBox(g, x, y, h, 0.38, 3.68, z + 0.87, 0.1, brass, ink, ink);
        for (let i = -4; i <= 4; i++) {
          const a = headingOffset(x, y, h, 0, i * 0.39);
          drawOrientedIsoBox(g, a.x, a.y, h, 0.4, 0.18, z + 0.97, 0.04, ink, ink, ink);
        }
        drawOrientedIsoBox(g, v.x, v.y, v.heading, 1.22, 1.5, 2.06, 0.13, orange, 0xb75410, ink);
        if (v.status === 'operational') {
          light(g, v.x, v.y, 2.4, signal ? brass : orange);
          placard(g, v.x, v.y, 4.7, '14', brass, 1.68);
        }
      }),
      piece(j.police.v.x, j.police.v.y, 3, (g) => {
        const car = j.police.v;
        if (car.status === 'operational') light(g, car.x, car.y, 1.35, signal ? 0xe2342c : 0x66bfff);
      }),
    ];
    if (j.truck.parkingBrake) {
      pieces.push(piece(j.truck.x,j.truck.y,12,g=>swing(g,j,clock),9));
      if (!j.started) pieces.push(piece(j.truck.x,j.truck.y,16,g=>ghost(g,j,clock),-24));
    }
    if (!j.fired && j.plow.phase!=='disabled' && j.plow.phase!=='complete') {
      pieces.push(piece(38,28,22,g=>{
        const fromX=Math.max(33.65,v.x);
        const n=Math.round((fromX-33.65)/1.2);
        const road=Array.from({length:n},(_,i)=>worldToScreen(fromX-i*1.2,30.7,.18));
        const start=Math.min(30.7,v.y);
        for(let y=start;y>j.load.y+.6;y-=1.08) road.push(worldToScreen(33.65,y,.18));
        if(road.length>2) course(g,road,clock,0xa2e8d9,j.truck.parkingBrake ? 2.75 : 3.5);
      },-34));
    }
    if (!j.target.fullyDown && !j.target.retired && j.target.cells.some((c) => c.state === 'intact')) {
      pieces.push(
        piece(
          38.3,
          23.9,
          4,
          (g) => {
            placard(g, 38.3, 23.9, 5.5, 'PERMITS', brass);
            const p = worldToScreen(38.3, 23.9, 5.5);
            g.poly([p.x - 6, p.y + 19, p.x + 6, p.y + 19, p.x, p.y + 25]).fill(brass);
          },
          6
        )
      );
    }
    if (!j.fired && j.plow.phase !== 'complete' && j.plow.phase !== 'disabled')
      pieces.push(
        piece(j.load.x, j.load.y, 3, (g) => {
          const path=Array.from({length:6},(_,i)=>{
            const u=.15+i*.134;
            return worldToScreen(j.load.x+(38.3-j.load.x)*u,j.load.y+(23.9-j.load.y)*u,1.22);
          });
          course(g,path,clock,0xa2e8d9,3.25);
        })
      );
    pieces.push(piece(15.15, 44, 12, (g) => yardTrim(g, 15.15, 44, 'pit', clock)));
    for (const [x, y] of [
      [2.8, 15], [6, 16.4], [8.2, 15.5], [13.2, 13], [15.75, 13.8], [17.85, 14.2],
      [13.4, 8.2], [13.6, 5.2], [12.6, 3.6], [24.8, 15], [26.4, 12.2],
      [45.6, 51], [50, 47.4], [50.5, 54.3], [51.2, 56], [50, 59.2], [50.2, 62.7],
      [54.3, 68], [57.1, 67.4], [59.5, 68.6], [64.7, 68.6], [67.6, 68.4],
      [14, 37],
      [16.8, 37.4],
      [9.6, 41.3],
      [9.7, 47.6],
      [19, 55.49],
      [23.4, 54.7],
      [42.4, 50.5],
      [47.6, 54.8],
      [47.8, 49],
      [48.3, 42],
      [42.1, 55],
      [46.5, 37.4],
    ])
      pieces.push(piece(x, y, 4, (g) => yardTrim(g, x, y, 'tree', clock)));
    for (const x of [27.4, 36.63])
      for (const y of [37, 40.55, 44.12, 47.61]) pieces.push(piece(x, y, 1, (g) => yardTrim(g, x, y, 'cone', clock)));
    for (const x of [27.1, 36.9]) pieces.push(piece(x, 27.3, 6, (g) => yardTrim(g, x, 27.3, 'signal', clock)));
    if (j.truck.parkingBrake)
      pieces.push(
        piece(
          j.truck.x,
          j.truck.y,
          7,
          (g) => {
            for (const side of [-1, 1])
              light(g, j.truck.x + side * 2.48, j.truck.y + 1.31, 1.25, signal ? 0xff5022 : 0xa73722);
          },
          5
        )
      );
    for (const [x, y] of [
      [27, 39],
      [36.9, 39],
      [27, 43],
      [36.9, 43],
    ]) {
      const barrier = t.props.find((p) => p.assetId === 'barricade' && p.x === x && p.y === y);
      if (barrier && !barrier.broken)
        pieces.push(
          piece(x + 0.5, y, 2, (g) => {
            const cx = barrier.x + barrier.w / 2;
            drawOrientedIsoBox(g, cx, y + 0.12, 0, 1.42, 0.14, 0.42, 0.33, white, orange, white);
            for (const offset of [-0.48, 0, 0.48])
              drawOrientedIsoBox(g, cx + offset, y + 0.12, 0, 0.21, 0.16, 0.41, 0.36, ink, ink, ink);
          })
        );
    }
    if (j.pieSafe)
      pieces.push(
        piece(24.5, 26.9, 2, (g) => {
          drawOrientedIsoBox(g, 24.5, 26.9, 0, 0.15, 0.15, 0, 4.55, 0x8e806b, ink, ink);
          const p = worldToScreen(24.5, 26.9, 4.55);
          g.circle(p.x, p.y, 18).fill(0x146961).stroke({ color: white, width: 2 });
          g.circle(p.x, p.y, 13).fill(0xd28439).circle(p.x, p.y, 10).fill(0xa24325);
          for (let i = 0; i < 4; i++) {
            const a = clock * 0.7 + (i * Math.PI) / 2;
            const dx = 9 * Math.cos(a),
              dy = 9 * Math.sin(a);
            g.moveTo(p.x + dx * 0.5 - dy, p.y + dy * 0.5 + dx)
              .lineTo(p.x + dx * 0.5 + dy, p.y + dy * 0.5 - dx)
              .stroke({ color: brass, width: 3 });
          }
        })
      );
    return pieces;
  };
}
