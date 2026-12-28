import type { EquipmentPainter } from './equipment';
import { shade } from '../palette';
import { ivory, iron, zinc } from './style';
type V = [number, number, number];
const tau = Math.PI * 2,
  steel = 0x768486,
  rust = 0x995332,
  rubber = 0x292c2b,
  red = 0xb54229;
// The same model supplies the live paint and projected shadow. The tank's
// gauge, draw-off and blue enamel band stay legible at driving zoom.
export const waterPaint = [0x418a9d, 0x347592, 0x47908a];
const tankSides = 20;
function enamelBand(col: number, angle: number, i: number) {
  return shade(col, 0.84 + 0.19 * Math.cos(angle + 0.67) + 0.04 * (i % 2));
}
const tankRoof = (c: number) => shade(c, 1.15);
export function waterBodyColors(c: number) {
  return [c,tankRoof(c)].flatMap(col => Array.from({length:tankSides}, (_,i) =>
    enamelBand(col, ((i + .5) * tau) / tankSides, i)));
}
export function supply(m: EquipmentPainter, id: string, color?: number) {
  const raised = id === 'farm-standpipe',
    process = id === 'process-reservoir',
    trailer = id === 'water-trailer',
    oval = id === 'irrigation-tank';
  const base = raised ? 3.43 : trailer ? 0.44 : 0.12;
  const rx = raised ? 1.08 : process ? 1.22 : trailer ? 0.89 : oval ? 1.16 : 0.79;
  const ry = trailer ? 0.49 : oval ? 0.8 : rx;
  const h = raised ? 2.49 : process ? 3.11 : trailer ? 0.98 : oval ? 1.43 : 1.76;
  const x0 = trailer ? -0.21 : 0;
  const paint = color ?? waterPaint[m.variant % waterPaint.length]!;
  const enamel = oval || trailer ? paint : [0xc3d5d6, 0xeadfc5, 0xc8d4d1][m.variant % 3]!;
  const belt = oval || trailer ? ivory : paint;
  const top = base + h;
  if (raised) {
    for (const [x, y] of [
      [-0.7, -0.7],
      [-0.7, 0.7],
      [0.7, -0.7],
      [0.7, 0.7],
    ] as const) {
      m.box(x, y, 0, 0.29, 0.29, 0.22, steel);
      m.rod([x, y, 0.19], [x * 0.82, y * 0.82, base + 0.15], 0.072, iron);
      if (m.shadow) continue;
      for (const j of [0, 1]) {
        const z = 0.26 + j * 1.54;
        if (x > 0) m.rod([x * 0.94, y * 0.94, z], [x * 0.87, -y * 0.87, z + 1.56], 0.022, zinc);
        if (y > 0) m.rod([x * 0.94, y * 0.94, z], [-x * 0.87, y * 0.87, z + 1.56], 0.025, steel);
      }
    }
    m.rod([0, 0, 0], [0, 0, base + 0.08], 0.12, paint);
    m.box(0, 0, base - 0.1, 1.68, 1.68, 0.18, iron);
  } else if (trailer) {
    m.box(-0.08, 0, 0.26, 1.94, 1, 0.18, iron);
    m.rod([0.5, 0, 0.25], [1.17, 0, 0.25], 0.064, rust);
    m.rod([0.88, 0, 0], [0.88, 0, 0.3], 0.034, iron);
    m.drum(-0.25, -0.545, 0.31, 0.31, 0.18, rubber);
  } else m.box(0, 0, 0, rx * 1.66, ry * 1.66, 0.15, steel);
  const n = m.shadow ? 10 : tankSides;
  const rim = (a: number, z: number, r = 1): V => {
    const k =
      r * (1 - m.wear * 0.16 * Math.max(0, Math.cos(a - 0.8)) ** 6 * Math.sin(((z - base) * Math.PI) / h));
    return [x0 + Math.cos(a) * rx * k, Math.sin(a) * ry * k, z];
  };
  const wrap = (z: number, to: number, col: number, r = 1, end = r) => {
    for (let i = 0; i < n; i++) {
      const a = (i * tau) / n,
        b = ((i + 1) * tau) / n,
        t = (a + b) / 2;
      if (end === r && !m.shadow && (Math.cos(t) * m.front) / rx + (Math.sin(t) * m.side) / ry < 0) continue;
      m.face(
        enamelBand(col,t,i),
        rim(a, z, r),
        rim(b, z, r),
        rim(b, to, end),
        rim(a, to, end),
      );
    }
  };
  wrap(base, top, enamel);
  const roof = top + (raised ? 0.41 : 0.115);
  if (!m.shadow) {
    wrap(base + 0.15 * h, base + 0.34 * h, belt, 1.006);
    for (const v of [0.02, 0.88, 0.98]) wrap(base + h * v, base + h * v + 0.04, process ? iron : steel, 1.014);
    if (oval || process)
      for (const v of [0.41, 0.55, 0.69]) wrap(base + h * v, base + h * v + 0.028, shade(enamel, 0.76), 1.012);
  }
  wrap(top, roof, m.winter ? 0xf6f4eb : tankRoof(enamel), 1.014, 0.18);
  m.box(x0, 0, roof - 0.01, 0.31, 0.24, 0.084, iron);
  if (m.shadow) return;
  if (trailer) m.drum(-0.25, 0.545, 0.31, 0.31, 0.18, rubber);
  if (trailer) {
    // Protected feed hose, rear pump and sight glass follow the existing Shop pose.
    const s=Math.sign(m.side)||1;
    m.box(-.252,s*.545,.635,.762,.25,.054,iron);
    m.box(-.252,s*.551,.684,.56,.075,.092,ivory);
    m.box(-.25,s*.562,.798,.428,.065,.106,rust);
    m.box(-.25,s*.601,.831,.253,.014,.037,ivory);
    m.box(x0,0,roof+.076,.24,.197,.05,zinc);
    m.box(x0,0,roof+.126,.167,.133,.036,iron);
    for(const j of [-1,1]){
      m.rod([.61,j*.312,.309],[1.096,0,.288],.044,zinc);
      const u=x0+j*.39;
      // Only the near strap crosses the visible side of the vessel.
      m.rod([u,s*.447,base+.055],[u,s*.447,top],.027,iron);
      for(const y of [-.447,.447])m.rod([u,y,top],[u,0,roof-.039],.027,zinc);
    }
    for(let j=0;j<14;j++){
      const pt=(i:number):V=>[.378+.156*Math.cos(i*tau/14),s*.427,.971+.22*Math.sin(i*tau/14)];
      m.rod(pt(j),pt(j+1),.027,rubber);
    }
    m.rod([.534,s*.427,.971],[.723,s*.322,.649],.033,rubber);
    m.box(.719,s*.327,.574,.123,.137,.18,red);
  }
  const x = x0 + rx * 0.74,
    y = ry * 0.69;
  if (raised || process) {
    for (const a of [-0.12, 0.12]) m.rod([x + a, y - a, 0.34], [x + a, y - a, top + 0.14], 0.026, steel);
    for (let v = 0.41; v < top + 0.1; v += 0.31)
      m.rod([x - 0.12, y + 0.12, v], [x + 0.12, y - 0.12, v], 0.016, ivory);
  } else {
    m.rod([x, y, base + 0.14], [x, y, top - 0.12], 0.04, ivory);
    m.rod([x + 0.02, y + 0.02, base + 0.16], [x + 0.02, y + 0.02, top - 0.35], 0.024, 0x153b52);
  }
  m.rod([x0 + rx * 0.32, ry * 0.83, 0.25], [x0 + rx * 0.32, ry + 0.13, 0.25], 0.053, iron);
  m.box(x0 + rx * 0.32, ry + 0.09, 0.31, 0.12, 0.1, 0.06, red);
}
