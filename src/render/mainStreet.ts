import type { Graphics } from "pixi.js";
import type { Building } from "../structure/types";
import { rooftopCells } from "../structure/rooftop";
import { drawIsoBox, drawTopCap } from "./drawIso";
import type { FlatDeck } from "./buildingSurfaces";
import type { DetailPen } from "./facadeDetails";
import type { FacadeDetailDef } from "../structure/facadeDetails";
import { shade } from "./palette";

const cream = 0xffedc4,
  steel = 0xc6d6d4,
  ink = 0x192f39,
  cherry = 0xc33936,
  gold = 0xffbc48;
const colors: Record<string, number> = {
  "burger-drive-thru": 0xc03222,
  "school-gym": 0x284c94,
  "automatic-car-wash": 0x008fac,
  "indoor-mall": 0x186866,
  "pizza-arcade": 0xa51963,
  "used-car-lot": 0xb32823,
  "roller-rink": 0x682ac4,
  "trampoline-park": 0x3058b8,
  "mini-golf-karts": 0x148451,
  "drive-in-cinema": 0x913544,
  bakery: 0xb44738,
  "roadside-diner": 0x148488,
  "small-grocery": 0x37744b,
  "neighborhood-theater": 0x902237,
  "bowling-alley": 0x245080,
  laundromat: 0x188caa,
  "hardware-store": 0xaf4922,
  "furniture-showroom": 0x8c5034,
  "department-store": 0x20453f,
};

export function shopColor(id: string, d: FacadeDetailDef) {
  if (id === "strip-retail-block")
    return d.gx < 5 ? 0x984131 : d.gx < 10 ? 0x275475 : 0x427450;
  return colors[id];
}

function disc(
  p: DetailPen,
  x: number,
  z: number,
  r: number,
  color: number,
  out: number,
) {
  p.poly(
    Array.from({ length: 12 }, (_, i) => [
      x + r * Math.cos((i * Math.PI) / 6),
      z + r * Math.sin((i * Math.PI) / 6),
    ]),
    color,
    out,
  );
}

// Window stock is part of the pane art. A knocked-out pane keeps only the dark recess.
export function shopWindow(
  p: DetailPen,
  id: string,
  x: number,
  w: number,
  color: number,
  i: number,
) {
  const mid = x + w / 2;
  p.rect(x, 0.22, w, 0.79, ink, 0.07);
  if (id === "school-gym") {
    p.poly([[x,.99],[x+w,.99],[mid,.29]],i%2 ? gold : color,.08);
    p.rect(x+.08,.76,w-.16,.055,cream,.09);
  } else if (id === "automatic-car-wash") {
    for (let j=0;j<4;j++) disc(p,x+w*(j+.5)/4,.44+(j%2)*.24,.13,j%2?cream:0x31cfff,.08);
  } else if (id === "used-car-lot") {
    p.rect(x,.44,w,.47,i%2?gold:cherry,.08);
    for(let j=0;j<3;j++) p.rect(x+w*(.12+j*.28),.54,w*.17,.26,ink,.09);
  } else if (id === "mini-golf-karts" || id === "drive-in-cinema") {
    if (id === "mini-golf-karts") {
      for(let j=0;j<4;j++) for(let k=0;k<3;k++)
        p.rect(x+j*w/4,.3+k*.2,w/4,.2,(j+k+i)%2?cream:ink,.08);
    } else {
      p.rect(x,.32,w,.58,cream,.08);
      p.rect(x,.32,w,.17,cherry,.09);
      for(let j=0;j<3;j++) p.rect(x+j*w/3,.59,w*.26,.18,ink,.09);
    }
  } else if (id === "pizza-arcade" || id === "roller-rink" || id === "trampoline-park") {
    for(let j=0;j<5;j++) p.rect(x+j*w/5,.3,w*.15,.14+.14*((i+j)%4),j%2?0xff47b2:0x46ffef,.09);
  } else if (id === "laundromat") {
    p.rect(x + 0.08, 0.25, w - 0.16, 0.68, steel, 0.08);
    disc(p, mid, 0.54, 0.255, 0xf2f2df, 0.09);
    disc(p, mid, 0.54, 0.196, ink, 0.1);
    disc(p, mid + 0.04, 0.58, 0.11, 0x4a8196, 0.11);
    p.rect(x + 0.13, 0.82, 0.2, 0.065, cherry, 0.105);
  } else if (id === "burger-drive-thru" || id === "roadside-diner" || id === "furniture-showroom") {
    p.rect(
      x + 0.07,
      0.3,
      w - 0.14,
      0.46,
      id === "roadside-diner" ? cherry : 0x999454,
      0.08,
    );
    p.rect(x + 0.11, 0.66, w - 0.22, 0.04, cream, 0.09);
    p.rect(mid - 0.025, 0.23, 0.05, 0.33, steel, 0.1);
    p.rect(x + 0.16, 0.53, w - 0.32, 0.07, cream, 0.11);
  } else if (id === "small-grocery" || id === "bakery") {
    for (const z of [0.35, 0.69]) {
      p.rect(x + 0.035, z, w - 0.07, 0.09, 0xc59562, 0.08);
      for (let j = 0; j < 3; j++)
        disc(
          p,
          x + (w * (j + 0.5)) / 3,
          z + 0.16,
          0.108,
          id === "bakery" ? gold : z > 0.5 ? 0x99ba43 : 0xea5639,
          0.09,
        );
    }
  } else if (
    id === "hardware-store" ||
    (id === "strip-retail-block" && color === 0x275475)
  ) {
    for (let j = 0; j < 5; j++)
      p.rect(
        x + 0.06 + j * w * 0.18,
        0.36,
        w * 0.145,
        0.32 + 0.12 * ((i + j) % 3),
        [gold, cherry, steel][(j + i) % 3]!,
        0.08,
      );
    p.rect(x, 0.3, w, 0.08, cream, 0.1);
  } else {
    const accent = i % 2 ? cherry : gold;
    p.rect(mid - 0.31, 0.27, 0.62, 0.7, cream, 0.08);
    p.rect(mid - 0.27, 0.31, 0.54, 0.62, accent, 0.09);
    p.poly(
      [
        [mid - 0.27, 0.31],
        [mid + 0.27, 0.31],
        [mid + 0.27, 0.87],
      ],
      color,
      0.1,
    );
    disc(p, mid - 0.1, 0.77, 0.09, cream, 0.11);
  }
}

export function canopy(p: DetailPen, id: string, color: number, width: number) {
  const stripes =
    id === "bakery" || id === "small-grocery" || id === "strip-retail-block" ||
    id === "burger-drive-thru" || id === "pizza-arcade";
  const out = stripes ? 0.55 : 0.34;
  const step = p.w / (stripes ? width * 4 : 1);
  const pt = p.point;
  for (let i = 0; i < (stripes ? width * 4 : 1); i++) {
    const x = i * step,
      c = i % 2 ? cream : color;
    p.world(
      [
        pt(x, 1.68, 0),
        pt(x + step, 1.68, 0),
        pt(x + step, 1.46, out),
        pt(x, 1.46, out),
      ],
      c,
    );
    p.rect(x, 1.32, step, 0.14, shade(c, 0.78), out);
  }
  if (!stripes) {
    p.rect(
      0,
      1.38,
      p.w,
      0.045,
      id === "roadside-diner" ? steel : gold,
      out + 0.01,
    );
    p.box(0, 0, 0.04, p.w, 0.16, 0.18, color);
    if (id === "roadside-diner")
      for (let j = 0; j < width * 5; j++)
        p.rect(
          (j * p.w) / (width * 5),
          0.06 + (j % 2) * 0.08,
          p.w / (width * 5),
          0.08,
          cream,
          0.17,
        );
  }
}

// Both the frame and its emblem travel with the roof section.
export function shopCrest(
  p: DetailPen,
  id: string,
  d: FacadeDetailDef,
  edge: number,
  color: number,
) {
  const mid = p.w / 2,
    out = edge + 0.24;
  for (const x of [0.18, p.w - 0.28]) p.box(x, edge, 0, 0.1, 0.12, 0.6, ink);
  p.box(0, edge, 0.38, p.w, 0.22, 0.92, d.trimColor ?? ink);
  p.rect(0.06, 0.44, p.w - 0.12, 0.8, d.faceColor ?? color, out);
  for (const z of [0.49, 1.15])
    p.rect(0.09, z, p.w - 0.18, 0.045, gold, out + 0.01);
  p.label(d.text ?? "OPEN", 0.61, 0.46, d.textColor ?? cream, out + 0.02, 1);
  // Each silhouette is painted in the sign's local plane so it folds with the roof.
  const bar = (dx:number,z:number,w:number,h:number,c:number) => p.rect(mid+dx,z,w,h,c,out+.04);
  const dot = (dx:number,z:number,r:number,c:number) => disc(p,mid+dx,z,r,c,out+.05);
  if (id === "burger-drive-thru") {
    dot(0,1.64,.56,gold);
    bar(-.65,1.3,1.3,.14,gold);
    bar(-.7,1.44,1.4,.2,0x673426);
    bar(-.72,1.64,1.44,.1,0x90ce41);
    for (const x of [-.26,0,.26]) dot(x,1.95,.045,cream);
  } else if (id === "school-gym") {
    dot(0,1.87,.62,ink);
    dot(0,1.87,.56,0xff8421);
    bar(-.56,1.84,1.12,.06,ink);
    bar(-.03,1.31,.06,1.12,ink);
    for (const x of [-.37,.37]) bar(x,1.48,.045,.78,ink);
  } else if (id === "automatic-car-wash") {
    for (const x of [-.65,.6,0]) {
      const z=x?1.68:2, r=x ? .38 : .53;
      dot(x,z,r,cream);
      dot(x,z,r-.05,0x36dcff);
      dot(x-.09,z+.1,.09,cream);
    }
  } else if (id === "indoor-mall") {
    for (const x of [-.46,.32]) {
      const z=x<0?1.3:1.56;
      dot(x,z+.68,.28,cream);
      dot(x,z+.68,.2,ink);
      bar(x-.38,z,.76,.72,x<0?gold:cherry);
    }
  } else if (id === "pizza-arcade") {
    p.poly([[mid-.78,2.51],[mid+.78,2.51],[mid,1.26]],gold,out);
    bar(-.83,2.47,1.66,.16,0xdb7121);
    for(const x of [-.33,.33,0]) dot(x,x?2.23:1.8,.13,cherry);
  } else if (id === "used-car-lot") {
    bar(-.55,1.68,1.1,.52,gold);
    bar(-.43,1.69,.86,.4,ink);
    bar(-1,1.4,2,.42,gold);
    for (const x of [-.62,.62]) {
      dot(x,1.42,.25,ink);
      dot(x,1.42,.12,steel);
    }
  } else if (id === "roller-rink") {
    bar(-.68,1.55,.73,.99,0xff53af);
    bar(-.68,1.55,1.42,.49,0xff53af);
    for(const x of [-.42,.48]) dot(x,1.47,.2,0x5afaff);
    for(const z of [2.12,2.31]) bar(-.66,z,.68,.075,cream);
  } else if (id === "trampoline-park") {
    for (const z of [1.3,1.82]) p.poly([[-.77,0],[0,.45],[.77,0],[.77,.32],[0,.77],[-.77,.32]]
      .map(([u,v])=>[mid+u!,z+v!]),z===1.3?cream:0xc7ff38,out);
  } else if (id === "mini-golf-karts") {
    bar(-.26,1.26,.52,1.7,cream);
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2+.53;
      p.poly([[0,-.07],[1.18,-.21],[1.18,.21],[0,.07]].map(([u,v])=>
        [mid+u!*Math.cos(a)-v!*Math.sin(a),2.52+u!*Math.sin(a)+v!*Math.cos(a)]),i%2?cherry:gold,out+.06);
    }
    disc(p,mid,2.52,.19,ink,out+.07);
  } else if (id === "drive-in-cinema") {
    bar(-2.8,1.28,5.6,2.8,ink);
    bar(-2.66,1.42,5.32,2.52,cream);
    dot(.98,3.13,.52,0xff9942);
    p.poly([[mid-2.66,1.42],[mid-2.66,2],[mid-1.1,3.1],[mid+.3,1.87],[mid+1.55,2.43],
      [mid+2.66,1.75],[mid+2.66,1.42]],color,out+.06);
  } else if (id === "bowling-alley") {
    for (const dx of [-0.24, 0.24, 0]) {
      const x = mid + dx,
        z = 1.25 + (dx ? 0 : 0.19);
      p.poly(
        [
          [-0.11, 0],
          [-0.16, 0.24],
          [-0.06, 0.53],
          [-0.09, 0.72],
          [0, 0.81],
          [0.09, 0.72],
          [0.06, 0.53],
          [0.16, 0.24],
          [0.11, 0],
        ].map(([u, v]) => [x + u!, z + v!]),
        dx ? steel : cream,
        out,
      );
      p.rect(x - 0.075, z + 0.49, 0.15, 0.085, cherry, out + 0.01);
    }
    disc(p, mid + 0.47, 1.52, 0.29, cherry, out + 0.02);
    for (const dx of [0.42, 0.53])
      disc(p, mid + dx, 1.62, 0.036, ink, out + 0.03);
  } else if (id === "neighborhood-theater") {
    for (let j = -2; j <= 2; j++)
      p.rect(
        mid + j * 0.33 - 0.15,
        1.3,
        0.3,
        0.9 - Math.abs(j) * 0.24,
        color,
        out,
      );
    p.poly(
      Array.from({ length: 10 }, (_, j) => [
        mid + Math.sin((j * Math.PI) / 5) * (j % 2 ? 0.2 : 0.48),
        1.8 + Math.cos((j * Math.PI) / 5) * (j % 2 ? 0.2 : 0.48),
      ]),
      gold,
      out + 0.01,
    );
  } else if (id === "laundromat") {
    for (const dx of [-0.35, 0.35, 0]) {
      disc(p, mid + dx, 1.49, 0.26, cream, out);
      disc(p, mid + dx, 1.49, 0.2, color, out + 0.01);
      disc(p, mid + dx - 0.065, 1.56, 0.05, cream, out + 0.02);
    }
  } else
    for (const j of [0, 1, 2])
      p.box(
        0.27 + j * 0.31,
        edge,
        1.3 + j * 0.11,
        p.w - 0.54 - j * 0.62,
        0.18,
        0.11,
        j === 1 ? gold : color,
      );
}

// Each raised monitor fits on a surviving strip of roof. Keep clear of mechanical plant.
export function shopRoof(
  g: Graphics,
  b: Building,
  deck: FlatDeck,
  alpha: number,
) {
  const id = b.archetypeId;
  const lanes = id === "bowling-alley",
    theater = id === "neighborhood-theater";
  const mall = id === "indoor-mall", gym = id === "school-gym";
  if (!lanes && !theater && !mall && !gym && id !== "furniture-showroom") return;
  const s = b.cellSize;
  const box = (
    x: number,
    y: number,
    w: number,
    d: number,
    h: number,
    t: number,
    c: number,
  ) =>
    drawIsoBox(
      g,
      x,
      y,
      w,
      d,
      deck.z + h,
      t,
      c,
      shade(c, 0.61),
      shade(c, 0.82),
      alpha,
    );
  const color = colors[id]!;
  const end = theater && deck.floor ? 8 : b.d - 1;
  if (deck.gy1 === end) {
    for (let gx = deck.gx0; gx <= deck.gx1; gx++) {
      const x = b.x + gx * s,
        y = b.y + end * s;
      if (
        b.facadeDetails.some(
          (d) =>
            d.kind === "rooftop-sign" &&
            d.floor === deck.floor &&
            gx >= d.gx &&
            gx < d.gx + d.width,
        )
      )
        continue;
      const h = theater ? 0.54 : 0.32;
      box(x, y + 0.75 * s, s, 0.19, 0, h, color);
      box(x, y + 0.74 * s, s, 0.21, h, 0.065, gold);
      if (theater)
        for (const u of [0.16, 0.35, 0.54])
          box(x + u * s, y + 0.89 * s, 0.08, 0.08, 0, h + 0.13, cream);
    }
  }
  if (theater) return;
  const occupied = b.rooftop.flatMap(rooftopCells);
  if (mall || gym) {
    // A glazed arcade down the mall spine, or raised roof ribs across the gym.
    for (let gy=deck.gy0;gy<=deck.gy1;gy++) for (let gx=deck.gx0;gx<=deck.gx1;gx++) {
      if (gy>=b.d-1 || occupied.some(c=>c.gx===gx && c.gy===gy)) continue;
      const x=b.x+gx*s, y=b.y+gy*s;
      if (mall && gx>=4 && gx<=7) {
        box(x,y,s,s,0,.22,steel);
        box(x+.04,y+.04,s-.08,s-.08,.22,.06,0x58afbf);
      } else if (gym && gy%3===1) box(x,y,s,.15,0,.24,color);
    }
    return;
  }
  for (const gy of lanes ? [3, 7, 11] : [2, 4])
    for (const gx of lanes ? [2, 6] : [1, 4, 7]) {
      if (
        gx < deck.gx0 ||
        gx + 1 > deck.gx1 ||
        gy < deck.gy0 ||
        gy > deck.gy1 ||
        occupied.some((c) => c.gy === gy && c.gx >= gx && c.gx <= gx + 1)
      )
        continue;
      const x = b.x + gx * s,
        y = b.y + gy * s,
        w = s * 1.93,
        d = 0.76 * s;
      drawTopCap(
        g,
        x - 0.24,
        y + 0.22,
        w + 0.16,
        d,
        deck.z + 0.01,
        ink,
        alpha * 0.38,
      );
      box(x, y, w, d, 0, 0.22, steel);
      box(x + 0.04, y + 0.04, w - 0.08, d - 0.08, 0.22, 0.06, ink);
      for (let j = 0; j < 5; j++) {
        const u = x + 0.08 + (j * (w - 0.12)) / 5;
        box(
          u,
          y + 0.08,
          (w - 0.12) / 5 - 0.04,
          d - 0.16,
          0.28,
          0.04,
          j % 2 ? 0x90b5bf : 0x729aa9,
        );
      }
    }
}
