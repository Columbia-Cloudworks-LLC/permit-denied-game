import type { Graphics } from 'pixi.js';
import { worldToScreen, depthKey } from '../world/iso';
import type { HomeYardLayout } from '../world/town';
import { yardDisplays } from './yardDisplays';

type Point = [number, number, number];
const cream = 0xffedd1,
  silver = 0xa8b4ae,
  navy = 0x193748,
  dark = 0x102631,
  red = 0xc54a2b,
  gold = 0xffb643;

export { cream as moosePaint };
export const porthole = {x:2.53,z:3.34,frame:navy,glass:0x80a8b4};
// The open stern faces the yard aisle. The aircraft and its shadow live in
// the same isometric display list as the depot and trophy cabinets.
export function installMoose(home: HomeYardLayout) {
  const pad = home.lowboy,
    x = pad.x + pad.w / 2,
    y = pad.y;
  const list = yardDisplays.get(home) ?? [];
  list.push({ key: 'spruce-moose:' + x, depth: depthKey(x, y, 0), run: (g) => paint(g, x, y) });
  yardDisplays.set(home, list);
}

function paint(g: Graphics, cx: number, cy: number) {
  const project = ([x, y, z]: Point) => worldToScreen(cx + x, cy + y, z);
  function polygon(color: number, verts: Point[], alpha = 1) {
    g.poly(
      verts.flatMap((v) => {
        const p = project(v);
        return [p.x, p.y];
      })
    ).fill({ color, alpha });
  }
  function line(color: number, w: number, ...pts: Point[]) {
    const a = project(pts[0]);
    g.moveTo(a.x, a.y);
    for (const v of pts.slice(1)) {
      const p = project(v);
      g.lineTo(p.x, p.y);
    }
    g.stroke({ width: w, color, cap: 'round', join: 'round' });
  }
  mooseGeometry(polygon,line,y=>{
    const p = project([porthole.x, y, porthole.z]);
    g.ellipse(p.x, p.y, 6.7, 8.7).fill(navy).stroke({ color: cream, width: 1.6 });
    g.ellipse(p.x - 1, p.y - 2, 3.5, 3).fill(porthole.glass);
  });
}

export function mooseGeometry(
  polygon: (color:number, verts:Point[], alpha?:number)=>void,
  line: (color:number, width:number,...pts:Point[])=>void,
  porthole: (y:number)=>void,
) {
  function disk(x: number, y: number, z: number, r: number, color: number, alpha = 1) {
    polygon(
      color,
      Array.from({ length: 20 }, (_, i) => [
        x + Math.cos((i * Math.PI) / 10) * r,
        y,
        z + Math.sin((i * Math.PI) / 10) * r,
      ]),
      alpha
    );
  }
  function engine(x: number, y: number, z: number, r: number) {
    const back: Point[] = [];
    for (let i = 0; i < 14; i++) {
      const a = (i * Math.PI) / 7;
      back.push([x + Math.cos(a) * r, y, z + Math.sin(a) * r]);
    }
    for (let i = 13; i >= 0; i--) {
      const a = back[i],
        b = back[(i + 1) % 14];
      polygon(i < 5 ? cream : i < 9 ? silver : navy, [[a[0], y - 1.64, a[2]], [b[0], y - 1.64, b[2]], b, a]);
    }
    disk(x, y, z, r, red);
    disk(x, y + 0.015, z, r * 0.81, dark);
    disk(x, y + 0.03, z, r * 0.55, 0x445866);
    for (let i = 0; i < 3; i++) {
      const a = x * 0.38 + (i * 2 * Math.PI) / 3,
        v = (t: number, w = 0): Point => [
          x + t * Math.cos(a) - w * Math.sin(a),
          y + 0.08,
          z + t * Math.sin(a) + w * Math.cos(a),
        ];
      polygon(navy, [v(0), v(0.55, -0.11), v(1.17, -0.07), v(1.17, 0.05), v(0.49, 0.095)]);
      line(gold, 2.6, v(1.04), v(1.17));
    }
    disk(x, y + 0.12, z, 0.19, silver);
    disk(x, y + 0.14, z, 0.12, cream);
  }
  function wing(s: number) {
    const pt = (d: number, v: number, h = 0): Point => [s * d, -9.35 + d * 0.15 + v, 4.78 + 0.028 * d + h];
    polygon(0x65777a, [pt(1, 2), pt(17, 1), pt(18, 0.4), pt(18, 0.4, -0.19), pt(17, 1, -0.22), pt(1, 2, -0.5)]);
    polygon(cream, [pt(1, -2.4), pt(17, -1), pt(18, -0.6), pt(18, 0.4), pt(17, 1), pt(1, 2)]);
    for (let j = 3; j < 17; j++) line(0xd1c9b6, 0.8, pt(j, -2.4 + 0.086 * (j - 1)), pt(j, 2 - 0.063 * (j - 1)));
    line(silver, 1.4, pt(2, 1.16), pt(17, 0.57));
    polygon(red, [pt(15, -1.18), pt(17, -1), pt(18, -0.6), pt(18, 0.4), pt(17, 1), pt(15, 1.13)]);
    polygon(navy, [pt(14, -1.25), pt(14.55, -1.21), pt(14.55, 1.17), pt(14, 1.2)]);
    // Rescue bands and removable inspection covers over the four nacelles.
    for(const d of [7.9,8.54])polygon(red,[pt(d,-1.697),pt(d+.314,-1.65),pt(d+.314,1.53),pt(d,1.55)]);
    polygon(navy,[pt(3.16,.94),pt(13.44,.584),pt(13.33,.907),pt(3.16,1.344)]);
    line(gold,2.6,pt(3.16,1.348),pt(13.33,.909));
    line(silver,1.8,pt(3,-2.09),pt(14,-1.18));
    // Suspended float and crossed struts under each outer wing.
    for (const v of [12.8, 14.5]) {
      line(navy, 3, pt(v, 0, -0.15), pt(13.6, 0.14, -3.4));
    }
    polygon(navy, [
      pt(13.2, -1.8, -3.1),
      pt(14, -1.8, -3.1),
      pt(14, 1.5, -3.4),
      pt(13.6, 1.8, -3.7),
      pt(13.2, 1.5, -3.4),
    ]);
    for (const d of [4,6.85,9.7,12.55]) {
      polygon(navy,[pt(d-.54,-1.46),pt(d+.54,-1.46),pt(d+.48,-.072),pt(d-.48,-.072)]);
      for(let j=0;j<4;j++)line(silver,2.1,pt(d-.39,-1.29+j*.307),pt(d+.39,-1.29+j*.307));
    }
    for (const d of s === 1 ? [4, 6.85, 9.7, 12.55] : [12.55, 9.7, 6.85, 4])
      engine(s * d, -9.05 + 0.15 * d, 4.36 + 0.03 * d, 0.62);
  }
  polygon(
    0x342d27,
    [
      [-16, -9, 0],
      [-1, -11, 0],
      [1, -17, 0],
      [4, -15, 0],
      [5, -10, 0],
      [18, -7, 0],
      [19, -5, 0],
      [5, -6, 0],
      [4, 1, 0],
      [0, 1, 0],
      [-1, -6, 0],
      [-16, -7, 0],
    ],
    0.29
  );
  wing(-1);
  for (const side of [-1, 1])
    for (const at of [-11, -3]) {
      const x = side * 2.34;
      line(dark, 7, [x * 0.86, at, 1.6], [x, at, 0.5]);
      for (let i = 0; i < 2; i++) {
        disk(x, at + i * 0.23, 0.54, 0.55, 0x1f282c);
      }
      disk(x, at + 0.24, 0.54, 0.27, 0x808886);
      disk(x, at + 0.25, 0.54, 0.14, navy);
    }
  // Ribbed flying-boat hull with a stepped bow and a window band.
  const sections = [
    [-18, 0.32, 1.6, 2.45],
    [-16.6, 1.46, 0.98, 3.35],
    [-14.7, 2.22, 0.55, 4.45],
    [-12, 2.58, 0.52, 4.9],
    [-8, 2.7, 0.54, 4.98],
    [-4, 2.68, 0.57, 4.9],
    [0, 2.54, 0.68, 4.56],
  ];
  const rings = sections.map(([y, w, b, t]): Point[] => [
    [-w, y, 2.9],
    [-w * 0.85, y, t - 0.45],
    [-w * 0.5, y, t],
    [w * 0.5, y, t],
    [w * 0.85, y, t - 0.45],
    [w, y, 2.9],
    [w, y, 2.53],
    [w * 0.97, y, 1.37],
    [w * 0.74, y, b],
    [0, y, b - 0.18],
    [-w * 0.74, y, b],
    [-w, y, 1.37],
  ]);
  for (let j = 1; j < rings.length; j++) {
    const a = rings[j - 1],
      b = rings[j];
    for (const i of [9, 10, 8, 7, 6, 5, 4, 3, 0, 1, 2]) {
      polygon([silver, 0xd2d4c7, cream, 0xece7d7, 0xd6d3be, red, 0x9eaca9, navy, dark, navy, silver][i], [
        a[i],
        a[i + 1],
        b[i + 1],
        b[i],
      ]);
    }
    line(0xa0a79c, 0.85, ...b.slice(1, 6));
  }
  for (let y = -11.8; y < -0.6; y += 1.05) {
    porthole(y);
  }
  polygon(0x214356, [
    [1.55, -16.4, 3.03],
    [2.22, -14.7, 3.43],
    [2.48, -12.3, 3.61],
    [2.32, -12.45, 4.08],
    [1.86, -14.7, 4.03],
    [1.25, -16.4, 3.33],
  ]);
  line(cream, 2.5, [2.22, -14.7, 3.43], [1.86, -14.7, 4.03]);
  // Twin skylights just behind the flight deck, with a service hatch between.
  for(const y of [-13.75,-12.98]){
    for(const s of [-1,1]){
      const x=s*.578;
      polygon(navy,[[x-.419,y,4.121],[x+.419,y,4.121],[x+.419,y+.49,4.23],[x-.419,y+.49,4.23]]);
    }
  }
  line(cream,2.5,[2.47,-13.7,3.491],[2.13,-13.68,4.112]);
  line(gold,2.8,[2.34,-13.67,2.733],[2.517,-2.31,2.833]);
  polygon(navy,[[-.74,-5.855,4.96],[.74,-5.855,4.96],[.74,-3.702,4.851],[-.74,-3.702,4.851]]);
  for(const x of [-.324,.324])line(silver,6,[x,-5.685,4.98],[x,-3.884,4.872]);
  line(red,4,[0,-11.573,4.714],[0,-6.037,4.98]);
  wing(1);
  // Split empennage leaves clearance over the loading door.
  for (const s of [-1, 1]) {
    const top = (w: number, y: number, h: number): Point => [s * w, y, h];
    polygon(cream, [top(0, -3, 4.8), top(6, -0.74, 5), top(6, 0.65, 5), top(0, -0.21, 4.7)]);
    polygon(red, [top(4.55, -2, 4.88), top(4.55, 0.1, 8), top(4.55, 1.1, 8.15), top(4.55, 0.78, 4.9)]);
    line(cream, 6, top(4.55, -0.59, 6.86), top(4.55, 1.04, 6.86));
    line(navy, 3, top(4.55, -0.86, 6.54), top(4.55, 1, 6.54));
  }
  const door = (w: number, b: number, t: number): Point[] => [
    [-w, 0, b],
    [-w, 0, t - 0.51],
    [-w + 0.51, 0, t],
    [w - 0.51, 0, t],
    [w, 0, t - 0.51],
    [w, 0, b],
  ];
  polygon(navy, door(2.53, 0.64, 4.47));
  polygon(0x607378, door(2.28, 0.7, 4.18));
  polygon(0x111b23, door(2.1, 0.75, 3.97));
  for (let i = 0; i < 3; i++) line(0x43515a, 2, ...door(1.89 - i * 0.18, 1 + i * 0.13, 3.78 - i * 0.23));
  line(0xffd982, 4, [-0.68, 0, 3.68], [0.68, 0, 3.68]);
  for (const side of [-1, 1])
    for (let i = 0; i < 5; i++) disk(side * 2.24, 0.01, 1.02 + i * 0.52, 0.084, i % 2 ? gold : red);
  // Drop ramp, steel treads and painted chevrons.
  const ramp = (x: number, y: number): Point => [x, y, 0.8 * (1 - y / 4.65) + 0.025];
  polygon(0x595f5e, [ramp(-2.1, 0), ramp(2.1, 0), ramp(2.1, 4.65), ramp(-2.1, 4.65)]);
  for (let i = 0.2; i < 4.6; i += 0.31) line(0x83867e, 1.7, ramp(-2.06, i), ramp(2.06, i));
  for (const s of [-1, 1]) {
    line(0xf88a33, 6, ramp(2.08 * s, 0), ramp(2.08 * s, 4.65));
    for (let j = 0.86; j < 4.3; j += 1.34) line(gold, 4, ramp(0, j), ramp(0.82 * s, j + 0.48));
  }
}
