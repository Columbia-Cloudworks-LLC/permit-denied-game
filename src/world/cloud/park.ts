import type { Graphics } from 'pixi.js';
import { box } from '../../render/uraniumSigns';
import type { Town } from '../town';
import { cream, paint, label, pavement, slab, stand, steel, stripe, type Painter } from './art';

const pine = 0x265548,
  dirt = 0xb47448,
  rust = 0x983b2e;

// Home plate faces up the diamond toward the water tower. The local team is
// the same one that painted its name on the tower.
export function heronPark(g: Graphics, watered = false) {
  const x = 37.9,
    y = 173.4;
  slab(g, 24.32, 161.14, 24.7, 14.41, 0x92804e);
  slab(g, 24.55, 161.29, 24.24, 14.08, watered ? 0x72813f : 0xaa924e);
  for (let i = 0; i < 6; i++) slab(g, 24.74 + 4 * i, 161.5, 2.03, 13.68, watered ? 0x7f9146 : 0xbca15c);
  const arc = (r: number, c: number) =>
    pavement(
      g,
      [
        [x, y],
        ...Array.from({ length: 23 }, (_, i) => {
          const a = (i * Math.PI) / 44,
            b = r * (1 + 0.124 * Math.sin(a * 2));
          return [x - Math.cos(a) * b, y - Math.sin(a) * b];
        }),
      ],
      c,
    );
  const circle = (u: number, v: number, r: number, c: number) =>
    pavement(
      g,
      Array.from({ length: 14 }, (_, i) => [u + r * Math.cos((i * Math.PI) / 7), v + r * Math.sin((i * Math.PI) / 7)]),
      c,
    );
  arc(11.6, 0xc19660);
  arc(11, watered ? 0x62853d : 0xa88a4b);
  arc(6.08, dirt);
  slab(g, x - 3.82, y - 3.82, 3.32, 3.32, watered ? 0x668841 : 0xab9850);
  circle(x - 2.16, y - 2.16, 0.69, dirt);
  circle(x, y, 0.87, dirt);
  for (const [u, v] of [
    [0, 4.32],
    [4.32, 4.32],
    [4.32, 0],
  ]) {
    circle(x - u, y - v, 0.52, dirt);
    slab(g, x - u - 0.16, y - v - 0.16, 0.32, 0.32, cream);
  }
  slab(g, x - 2.31, y - 2.23, 0.32, 0.115, cream);
  for (const k of [0, 1]) {
    slab(g, x - (k ? 11.65 : 0.048), y - (k ? 0.048 : 11.65), k ? 11.65 : 0.096, k ? 0.096 : 11.65, cream);
  }
  for (const j of [-1, 1]) {
    const u = x + 0.34 * j,
      v = y - 0.34 * j;
    for (const k of [-1, 1]) {
      stripe(g, u - 0.22 + k * 0.11, v - 0.22 - k * 0.11, u + 0.22 + k * 0.11, v + 0.22 - k * 0.11, 0.042, cream);
      stripe(g, u + k * 0.22 - 0.11, v + k * 0.22 + 0.11, u + k * 0.22 + 0.11, v + k * 0.22 - 0.11, 0.042, cream);
    }
  }
  pavement(
    g,
    [
      [x - 0.27, y],
      [x, y - 0.27],
      [x + 0.19, y - 0.08],
      [x + 0.17, y + 0.17],
      [x - 0.08, y + 0.19],
    ],
    cream,
  );
  // Foot-worn strip to the bleachers, gravel around the refreshment window.
  slab(g, 40, 161.21, 1.27, 13.54, 0xbb9c71);
  slab(g, 41, 162.18, 5.3, 2.8, 0xae956f);
  slab(g, 36.51, 161.2, 4.7, 1.21, 0xc8ad83);
}

function scoreboard(open: boolean): Painter {
  return (g, p) => {
    const { x, y } = p;
    for (const a of [0.42, 4.96]) box(g, x + a, y, 0, 0.19, 0.26, 3.35, steel);
    box(g, x, y, 1.14, 5.6, 0.28, 2.46, pine);
    box(g, x - 0.08, y - 0.03, 3.56, 5.76, 0.41, 0.11, cream);
    label(g, x + 0.1, y + 0.31, 3.08, 5.4, 'HERONS', cream, 0.109);
    box(g, x + 0.14, y + 0.29, 1.27, 5.32, 0.04, 1.17, 0x173734);
    label(g, x + 0.16, y + 0.35, 1.86, 5.27, open ? 'PLAY BALL' : 'NO POWER', open ? 0xffce54 : 0xefe1bc, 0.104);
    for (let i = 0; i < 3; i++)
      box(g, x + 2.36 + i * 0.41, y + 0.33, 2.48, 0.19, 0.04, 0.11, open ? 0xffb747 : 0x687165);
  };
}

export function bleachers(t: Town) {
  const panel = stand(t, 'billboard', 30.1, 161.73, 5.6, 0.36, scoreboard(false));
  panel.parcelAligned = true;
  panel.siteFront = panel.x + panel.y + panel.w + 0.5;
  for (const y of [167, 170.3]) {
    stand(t, 'fence', 43.2, y, 3.66, 2.08, (g, p) => {
      for (let i = 0; i < 3; i++) {
        const v = p.y + i * 0.69,
          h = 1.21 - i * 0.38;
        for (const a of [0.28, 3.11]) box(g, p.x + a, v + 0.22, 0, 0.14, 0.16, h, steel);
        for (let j = 0; j < 3; j++) box(g, p.x, v + j * 0.18, h, p.w, 0.16, 0.12, j === 2 ? pine : 0xc49b67);
      }
      box(g, p.x + 0.64, p.y + 1.41, 0.57, 0.51, 0.43, 0.38, 0x9d3e28);
      box(g, p.x + 0.6, p.y + 1.36, 0.95, 0.61, 0.52, 0.11, cream);
    });
  }
  for (const [x, y] of [
    [26.37, 173.42],
    [37.9, 161.87],
  ]) {
    stand(t, 'power-pole', x, y, 0.25, 0.25, (g, p) => {
      for (let i = 0; i < 7; i++) box(g, p.x, p.y, i * 0.59, 0.25, 0.25, 0.59, i % 2 ? cream : 0xe9ae39);
      box(g, p.x + 0.13, p.y, 3.53, 1.13, 0.12, 0.54, rust);
      box(g, p.x + 0.13, p.y + 0.12, 3.74, 1.13, 0.025, 0.1, cream);
    });
  }
  stand(t, 'fence', 43.54, 163.2, 4.05, 1.7, (g, p) => {
    box(g, p.x, p.y, 0, 4, 1.47, 1.1, 0xbdb499);
    for (let i = 0; i < 2; i++) box(g, p.x + i * 3.85, p.y, 1.1, 0.15, 0.21, 1.47, pine);
    for (let i = 0; i < 12; i++) box(g, p.x + i * 0.34, p.y, 2.41, 0.34, 1.7, 0.18, i % 2 ? cream : rust);
    box(g, p.x, p.y + 1.45, 0.45, 4, 0.07, 0.58, pine);
    label(g, p.x, p.y + 1.55, 0.74, 4, 'DOGS 1', cream, 0.065);
    for (const a of [0.34, 0.63, 2.9]) box(g, p.x + a, p.y + 1, 1.1, 0.19, 0.21, 0.4, a === 0.34 ? rust : 0xe3b729);
  });
  for (const [x, y] of [
    [25.63, 165],
    [25.63, 168],
    [25.63, 171],
    [46.82, 167.21],
    [46.82, 171.73],
  ])
    stand(t, 'oak-sapling', x, y);
  return () => {
    if (!panel.broken) panel.drawSiteProp = scoreboard(true);
  };
}

// The two back gardens extend past the last terrain cell. Carry the lawn
// to the rear fence and leave a little room to walk round the greenhouse.
export function gardens(g: Graphics) {
  for (const [x, w] of [
    [56.27, 14.8],
    [78.28, 12.5],
  ]) {
    slab(g, x, 171.72, w, 4.93, 0x787a3d);
    slab(g, x + 0.16, 171.77, w - 0.32, 4.69, 0x70813d);
    for (let j = 0; j < 4; j++) slab(g, x + 0.18 + (j * w) / 4, 171.84, w / 8, 4.5, 0x798942);
    for (let i = 0; i < 19; i++) {
      const dx = (i * 4.31) % (w - 0.84);
      slab(
        g,
        x + 0.33 + dx,
        172.16 + ((i * 1.24) % 3.85),
        0.066 + (i % 4) * 0.037,
        0.08,
        i % 4 === 0 ? 0xc09c52 : 0x627938,
      );
    }
  }
  slab(g, 79.024, 171.94, 3.13, 3.24, 0x8f7046);
  slab(g, 86.17, 172.94, 2.82, 2.12, 0xab9c7e);
  for (let j = 0; j < 6; j++)
    slab(g, 82.21 + j * 0.59, 174.9 + (j % 2) * 0.11, 0.48, 0.53, j % 3 === 0 ? 0xccb89d : 0xc4bd97);
  slab(g, 57.81, 171.12, 1.51, 3.27, 0xbb9e77);
  // A footpath winds round the stacks of cut wood to the grove.
  const trail = [
    [18.19, 145.24],
    [15.64, 145.24],
    [12.11, 144.6],
    [10.1, 147.7],
    [10.3, 150.53],
    [8.52, 154.42],
    [9.37, 159.79],
    [8.62, 164.7],
    [11.25, 166.5],
    [15.87, 166.4],
    [18, 167.33],
  ];
  for (let i = 1; i < trail.length; i++) {
    const [x, y] = trail[i - 1],
      [u, v] = trail[i];
    stripe(g, x, y, u, v, 1.17, 0x937542);
    stripe(g, x, y, u, v, 0.92, 0xc5a572);
    for (let j = 1; j < 6; j++)
      slab(
        g,
        x + ((u - x) * j) / 6 + 0.21 * Math.cos(i * j),
        y + ((v - y) * j) / 6 + 0.23 * Math.sin(i + j),
        0.11,
        0.075,
        0x987144,
      );
  }
  slab(g, 97.35, 162.14, 8.55, 8.27, 0x787d3c);
  slab(g, 97.66, 162.44, 7.93, 7.67, 0xb2905c);
  slab(g, 100.96, 161.18, 1.34, 9.03, 0xcaa871);
  for (let i = 0; i < 5; i++) slab(g, 101.09 + (i % 2) * 0.24, 161.39 + i * 1.71, 0.78, 0.59, 0xd6c394);
}

function planting(row: number, watered = false): Painter {
  return (g, p) => {
    const { x, y, w, d } = p;
    box(g, x, y, 0, w, d, 0.26, 0x915632);
    box(g, x + 0.05, y + 0.06, 0.26, w - 0.1, d - 0.12, 0.03, watered ? 0x5d3f2e : 0x9c7045);
    for (const u of [0, w - 0.12]) box(g, x + u, y + d - 0.09, 0, 0.12, 0.12, 0.36, 0xcfa473);
    for (let i = 0; i < 5; i++) {
      const u = x + 0.27 + i * 0.55,
        v = y + 0.51 + 0.136 * Math.cos(i * 8 + row);
      const z = watered ? 0.48 + 0.15 * ((row + i) % 3) : 0.35;
      box(g, u, v, 0.28, 0.065, 0.065, z - 0.28, watered ? 0x365c32 : 0x89613f);
      box(g, u - 0.14, v - 0.02, z - 0.04, 0.22, 0.105, 0.073, watered ? 0x54873c : 0xbc914e);
      if (!watered) continue;
      box(g, u + 0.038, v - 0.12, z - 0.11, 0.175, 0.18, 0.11, 0x73973e);
      box(g, u - 0.066, v - 0.05, z, 0.18, 0.175, 0.16, [0xd7492b, 0xf7bf47, 0x7ea346, 0xcb552c][row]);
    }
    box(g, x + 0.08, y + 0.18, 0.29, 0.05, 0.06, 0.39, cream);
    box(g, x + 0.015, y + 0.16, 0.61, 0.23, 0.06, 0.15, cream);
    box(g, x + 0.066, y + 0.231, 0.65, 0.124, 0.018, 0.054, [rust, paint, pine, rust][row]);
  };
}

export function allotments(t: Town) {
  for (const [x, w] of [
    [56.5, 14.33],
    [78.6, 12],
  ])
    for (let i = 0; i < 6; i++) {
      const unit = w / 6;
      stand(t, 'weathered-fence', x + unit * (i + 0.5), 176.21, unit, 0.14, (g, p) => {
        box(g, p.x, p.y, 0, 0.13, 0.14, 0.94, 0x735136);
        for (const z of [0.28, 0.69]) box(g, p.x, p.y, z, unit, 0.09, 0.12, 0xbb9162);
        if (i === 5) box(g, p.x + unit - 0.13, p.y, 0, 0.13, 0.14, 0.94, 0x735136);
      });
    }
  const plots = [99.3, 103.98].flatMap((x) =>
    [0, 1, 2, 3].map((i) => ({
      p: stand(t, 'raised-bed', x, 163.28 + i * 1.91, 2.91, 1.22, planting(i)),
      row: i,
    })),
  );
  for (const x of [97.02, 106.16]) stand(t, 'rain-barrel', x, 165.4);
  stand(t, 'picnic-table', 12.14, 164.57);
  stand(t, 'trash-can', 15.89, 165.27);
  return () => {
    for (const { p, row } of plots) if (!p.broken) p.drawSiteProp = planting(row, true);
  };
}
