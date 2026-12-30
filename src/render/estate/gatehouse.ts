import type { Building } from '../../structure/types';
import type { Town } from '../../world/town';
import type { DetailPen } from '../facadeDetails';
import { shade } from '../palette';
import { Exterior } from './exterior';
import { gate } from './style';

const gold = 0xe8b568,
  iron = 0x233539,
  lit = 0xffdf8b;
export type GateRole = 'lookout' | 'guardhouse' | 'porter';

// Only dress the actual inspection lots and the estate's entrance lodge.
// The garden pavilion uses the same building kit but serves a different purpose.
export function gateRole(t: Town, b: Building): GateRole | undefined {
  const approach = t.estateApproach;
  if (b.archetypeId !== gate || !approach?.villages.length) return;
  const x = b.x + (b.w * b.cellSize) / 2 - approach.gate.x;
  const y = b.y + (b.d * b.cellSize) / 2 - approach.gate.y;
  if (Math.abs(y) < 0.2 && Math.abs(Math.abs(x) - 9) < 0.2) return x < 0 ? 'lookout' : 'guardhouse';
  const site = t.estatePlan;
  if (site) {
    const pad = site.pads['gate-south'];
    if (Math.hypot(b.x - site.X - pad.x, b.y - site.Y - pad.y) < 0.1) return 'porter';
  }
}

function insignia(pen: DetailPen, state: string, z: number, size: number, ink: number, far: boolean) {
  const x = pen.w / 2;
  for (const [s, c] of [
    [1, gold],
    [0.87, ink],
  ]) {
    const r = s * size;
    pen.poly(
      [
        [x - r * 0.5, z + r * 0.39],
        [x, z + r * 0.56],
        [x + r * 0.5, z + r * 0.39],
        [x + r * 0.444, z - r * 0.18],
        [x, z - r * 0.54],
        [x - r * 0.444, z - r * 0.18],
      ],
      c,
      0.178,
    );
  }
  if (far) return;
  const w = size * 0.855;
  pen
    .plane((u, v, o) => pen.point(x - w / 2 + u, z + v * 1.16, o), w)
    .label(state, -size * 0.17, size * 0.335, 0xffe7a1, 0.189, 0.99);
  pen.poly(
    [
      [x - 0.073, z + size * 0.314],
      [x, z + size * 0.39],
      [x + 0.073, z + size * 0.314],
      [x, z + size * 0.253],
    ],
    gold,
    0.19,
  );
}

function casement(pen: DetailPen, z: number, h: number, n: number, arch: boolean, e: Exterior) {
  const w = pen.w,
    trim = e.timber ? e.p.frame : e.p.trim;
  const span = (w - 0.34) / n;
  for (let i = 0; i < n; i++) {
    const x = 0.17 + span * i,
      a = span - 0.055;
    const glass = (u: number, v: number, s: number, r: number, c: number) => {
      if (arch) e.arch(pen, u, v, s, r, c);
      else pen.rect(u, v, s, r, c);
    };
    glass(x, z, a, h, trim);
    glass(x + 0.05, z + 0.05, a - 0.1, h - 0.1, iron);
    if (e.far) continue;
    glass(x + 0.098, z + 0.1, a - 0.196, h - 0.204, 0x669198);
    pen.rect(x + 0.098, z + 0.1, a - 0.196, h * 0.318, 0x263f48);
    if (!arch)
      pen.poly(
        [
          [x + 0.12, z + h * 0.65],
          [x + 0.12, z + h - 0.14],
          [x + a * 0.72, z + h - 0.14],
        ],
        0xa1c7c8,
      );
    else pen.rect(x + 0.09, z + h * 0.57, a - 0.18, 0.059, iron);
    if (i === n - 1 || i === 0) pen.rect(x + 0.135, z + 0.16, a * 0.46, 0.118, lit);
  }
  pen.box(0.06, 0.028, z - 0.14, w - 0.12, 0.137, 0.141, trim);
}

// The tower grows out of the west inspection office, so damage, cutaways
// and removing the building also remove the lookout and the flag.
function pedestal(e: Exterior, w: number, d: number, state: string) {
  const { m, p, timber, far } = e;
  const block = timber ? 0x938a7c : p.wall;
  m.box(0, 0, w, d, 0, 2.73, block);
  for (const east of [false, true]) {
    const pen = m.panel(east ? w : 0, east ? 0 : d, 0, east ? d : w, east);
    if (!far && (timber || e.classical || p.form === 'shingle')) {
      for (let j = 1; j < 8; j++) {
        pen.rect(0, 0.33 * j, w, 0.027, shade(block, 0.61));
        for (let u = j % 2 ? 0.44 : 0.99; u < w; u += 1.08) pen.rect(u, 0.33 * j, 0.026, 0.33, shade(block, 0.61));
      }
    }
    if (east) casement(pen, 0.67, 1.72, 3, !e.glass, e);
    else {
      e.panel(pen, 0.46, 0.67, 1.21, 1.58, 1, 1, !e.glass);
      e.panel(pen, w * 0.625 - 0.667, 0.18, 1.334, 2.07, 0, 0, !e.glass);
    }
    for (const u of [0.04, w - 0.36]) pen.box(u, 0.045, 0, 0.32, 0.134, 2.65, timber ? p.frame : p.trim);
  }
  m.stairs(w * 0.625 - 0.916, d, 1.83, 0.215, 3);
  m.box(-0.13, -0.13, w + 0.26, d + 0.26, 2.59, 0.19, p.trim);
  m.box(-0.07, -0.07, w + 0.14, d + 0.14, 2.78, 0.172, p.frame);
  const shaft = w * 0.692,
    inset = (w - shaft) / 2;
  m.box(inset, inset, shaft, shaft, 2.95, 3.79, p.wall);
  for (const east of [false, true]) {
    const face = m.panel(east ? w - inset : inset, east ? inset : d - inset, 2.95, shaft, east);
    const beam = timber ? p.frame : p.trim;
    for (const u of [0.04, shaft - 0.34]) face.box(u, 0.03, 0, 0.3, 0.136, 3.68, beam);
    if (timber) {
      for (const s of [1, -1]) {
        const start = s > 0 ? 0.31 : shaft - 0.31,
          end = shaft - start;
        face.poly(
          [
            [start, 0.07],
            [end, 3.03],
            [end, 3.37],
            [start, 0.41],
          ],
          beam,
          0.12,
        );
      }
    } else if (east) {
      for (const u of [0.66, shaft - 1.218]) e.arch(face, u, 0.63, 0.558, 2.29, iron);
    } else {
      face.rect(shaft / 2 - 0.083, 0, 0.166, 3.72, shade(p.wall, 0.74));
      face.rect(0.33, 0.4, shaft - 0.66, 0.125, beam);
    }
    if (!east || timber) insignia(face, state, 1.739, 1.855, p.frame, far);
    for (const u of [0.285, shaft - 0.58]) face.box(u, 0.04, 2.91, 0.295, 0.35, 0.53, beam);
  }
}

function roofLantern(e: Exterior, x: number, y: number, z: number, w: number) {
  const { m, p } = e;
  const r = w / 2;
  m.box(x - r, y - r, w, w, z, 0.82, p.trim);
  m.box(x - r + 0.064, y - r + 0.064, w - 0.128, w - 0.128, z + 0.16, 0.5, iron);
  for (const east of [true, false]) {
    const face = m.panel(x + (east ? r : -r), y + (east ? -r : r), z, w, east);
    for (let j = 0; j < 3; j++)
      face.rect(0.135 + (j * (w - 0.22)) / 3, 0.16, (w - 0.22) / 3 - 0.052, 0.49, lit, 0.025);
  }
  e.roof(x - r, y - r, w, w, z + 0.899, 0.535, true, 0.115);
}

function lookout(e: Exterior, w: number, d: number, state: string) {
  const { m, p } = e,
    x = w / 2,
    y = d / 2;
  pedestal(e, w, d, state);
  const deck = e.timber ? p.frame : p.trim;
  m.box(0.32, 0.32, w - 0.64, d - 0.64, 6.39, 0.235, p.frame);
  m.box(-0.21, -0.21, w + 0.42, d + 0.42, 6.625, 0.265, deck);
  m.box(0.234, 0.234, w - 0.468, d - 0.468, 6.89, 2.193, p.wall);
  const round = e.tile || p.form === 'gallery' || p.form === 'creole';
  for (const east of [true, false]) {
    const pane = m.panel(east ? w - 0.234 : 0.234, east ? 0.234 : d - 0.234, 6.89, w - 0.468, east);
    casement(pane, 0.335, 1.746, round ? 3 : 4, round, e);
    const rail = m.panel(east ? w + 0.155 : -0.155, east ? -0.155 : d + 0.155, 6.89, w + 0.31, east);
    rail.box(0, 0, 0.595, w + 0.31, 0.072, 0.085, iron);
    for (let i = 0; i <= 12; i += e.far ? 3 : 1) rail.rect((i * (w + 0.24)) / 12, 0, 0.068, 0.63, iron);
    for (const u of [0.01, w + 0.04]) rail.box(u, 0.04, 0, 0.23, 0.165, 2.239, deck);
    if (e.timber || p.form === 'lanai') {
      rail.poly(
        [
          [0.18, 1.21],
          [1.19, 2.125],
          [0.94, 2.125],
          [0.18, 1.49],
        ],
        p.frame,
        0.15,
      );
      rail.poly(
        [
          [w + 0.13, 1.21],
          [w - 0.88, 2.125],
          [w - 0.63, 2.125],
          [w + 0.13, 1.49],
        ],
        p.frame,
        0.15,
      );
    }
  }
  m.box(-0.31, -0.31, w + 0.62, d + 0.62, 9.02, 0.234, deck);
  const z = 9.28;
  if (p.form === 'modern' || p.form === 'prairie' || p.form === 'pueblo') {
    m.box(-0.48, -0.48, w + 0.96, d + 0.96, z, 0.16, p.frame);
    m.box(-0.46, -0.46, w + 0.92, d + 0.92, z + 0.16, 0.235, e.snow ? e.cover : p.trim);
    m.box(0.64, 0.64, w - 1.28, d - 1.28, z + 0.395, 0.24, p.frame);
    if (p.form === 'pueblo') {
      for (let u = 0.1; u < w; u += 0.73) m.box(u, -0.67, 0.173, d + 1.34, z + 0.38, 0.175, p.frame);
    } else m.box(0.32, 0.32, w - 0.64, d - 0.64, z + 0.635, 0.165, e.snow ? e.cover : p.trim);
    m.cylinder(x, y, z + 0.64, 0.64, 0.565, 0xe5eee3, 10);
  } else if (e.classical || p.form === 'shingle' || p.form === 'creole') {
    // Copper cupola over an octagonal lantern.
    m.cylinder(x, y, z, 2.41, 0.12, p.frame, 8);
    m.cylinder(x, y, z + 0.12, 1.72, 0.53, deck, 8);
    m.turn(
      x,
      y,
      z + 0.65,
      [
        [0, 2.03],
        [0.18, 2.03],
        [0.88, 1.64],
        [1.37, 0.98],
        [1.62, 0.318],
      ],
      e.cover,
      12,
    );
    m.turn(
      x,
      y,
      z + 2.27,
      [
        [0, 0.319],
        [0.291, 0.187],
        [0.4, 0.247],
        [0.695, 0],
      ],
      gold,
      8,
    );
  } else {
    e.roof(0, 0, w, d, z + 0.085, e.timber ? 1.929 : 1.37, true, e.timber ? 0.416 : 0.345);
    if (e.timber) e.gable(x - 1.51, y, 3.02, y + 0.47, z + 0.056, 1.64, true);
    else roofLantern(e, x, y, z + 1.16, 1.074);
  }
  // A pennant on a corner staff stays clear of the ridgeline.
  const poleX = w - 0.18,
    poleY = 0.34;
  m.cylinder(poleX, poleY, z + 0.25, 0.051, 3.18, iron, 6);
  m.cylinder(poleX, poleY, z + 3.43, 0.09, 0.155, gold, 7);
  m.face(
    e.timber ? 0x973b31 : p.frame,
    [poleX, poleY, z + 3.32],
    [poleX + 1.92, poleY - 0.235, z + 3.09],
    [poleX + 1.46, poleY - 0.181, z + 2.69],
    [poleX + 1.92, poleY - 0.235, z + 2.28],
    [poleX, poleY, z + 2.41],
  );
  m.face(
    0xffeca7,
    [poleX + 0.73, poleY - 0.103, z + 2.874],
    [poleX + 1.008, poleY - 0.134, z + 3.102],
    [poleX + 1.26, poleY - 0.166, z + 2.87],
    [poleX + 1.008, poleY - 0.134, z + 2.605],
  );
  m.face(
    gold,
    [poleX + 0.25, poleY - 0.04, z + 3.31],
    [poleX + 0.53, poleY - 0.071, z + 3.25],
    [poleX + 0.53, poleY - 0.071, z + 2.37],
    [poleX + 0.25, poleY - 0.04, z + 2.39],
  );
}

function lodge(e: Exterior, w: number, d: number, state: string, porter: boolean) {
  const { m, p } = e,
    arched = e.tile || e.classical || p.form === 'creole';
  e.facade(0, 0, w, d, 0, 1, 3, 3, 1);
  const sill = e.timber ? p.frame : p.trim;
  m.box(-0.16, -0.16, w + 0.32, d + 0.32, 2.22, 0.23, sill);
  m.box(0, 0, w, d, 2.45, 2.32, p.wall);
  for (const east of [true, false]) {
    const pen = m.panel(east ? w : 0, east ? 0 : d, 2.45, east ? d : w, east);
    casement(pen, 0.296, 1.852, arched ? 3 : 4, arched, e);
    for (const u of [0, pen.w - 0.179]) pen.box(u, 0.035, 0, 0.179, 0.19, 2.35, sill);
  }
  const top = 4.85;
  if (e.timber) {
    e.roof(0, 0, w, d, top, 1.42, false, 0.38);
    e.gable(0.693, d / 2, w - 1.386, d / 2 + 0.296, top, 1.95, true);
    e.stack(w - 0.969, 0.85, top + 0.59, 1.5);
  } else if (e.glass || p.form === 'pueblo') {
    m.box(-0.35, -0.35, w + 0.7, d + 0.7, top - 0.2, 0.29, sill);
    m.box(0.35, 0.35, w - 0.7, d - 0.7, top + 0.09, 0.49, p.frame);
    m.box(0.16, 0.16, w - 0.32, d - 0.32, top + 0.58, 0.19, e.snow ? e.cover : p.trim);
    for (let u = 0.32; u < w - 0.29; u += 0.671) m.box(u, -0.546, 0.167, 0.552, top - 0.225, 0.173, p.frame);
  } else {
    e.roof(0, 0, w, d, top, 1.37, true, 0.423);
    if (e.classical || p.form === 'shingle') e.gable(0.66, d / 2, w - 1.32, d / 2 + 0.41, top, 1.33, false);
    if (!porter) roofLantern(e, w / 2, d / 2, top + 1.13, 1.29);
  }
  m.stairs(w / 2 - 1, d, 2, 0.225, 3);
  for (const u of [0.41, w - 0.41]) {
    if (e.timber || e.glass || e.tile) m.box(u - 0.143, d + 0.443, 0.286, 0.29, 0.025, 2.235, sill);
    else m.column(u, d + 0.53, 0.01, 0.164, 2.217, p.trim);
  }
  m.box(0.027, d, w - 0.054, 0.824, 2.186, 0.208, sill);
  const beam = m.panel(0.09, d + 0.813, 0, w - 0.18);
  beam.box(0, 0, 1.978, w - 0.18, 0.075, 0.369, p.frame);
  if (!e.far) beam.label(porter ? 'ESTATE' : 'GUARD', 2.016, 0.29, lit, 0.119, 0.98);
  insignia(m.panel(w, 0, 0, d, true), state, 2.36, 1.12, p.frame, e.far);
}

export function drawGatehouse(e: Exterior, role: GateRole, state: string, w: number, d: number) {
  if (role === 'lookout') lookout(new Exterior(e.m.frame(0, 0, 0, 1, 1, 1.218), e.p, e.snow, e.far), w, d, state);
  else lodge(e, w, d, state, role === 'porter');
}
