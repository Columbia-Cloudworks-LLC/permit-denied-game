import type { Pen } from "./residentialDraw";

const teak = 0xb87e4b, iron = 0x36444a, cream = 0xffebc4;
const flowers = [0xff7257, 0xffcc53, 0xe99ecc, 0xc2a1ff];

/** A low stepped edge follows the scallops of the planting. One cached
 * command and a single collider even on a long ornamental border. */
export function foundation({ p, season, winter, cap, v, box, disc, line, nx }: Pen) {
  const len = Math.max(p.w, p.d), depth = Math.min(p.w, p.d);
  const n = Math.max(1, Math.floor(len / .52)), spacing = len / n;
  const gravel = v === 4 || v === 8, formal = v === 0 || v === 2;
  const seed = Math.abs(Math.floor(p.x * 17 + p.y * 41));
  const edge = v === 1 ? 0xb96844 : formal ? 0xe2cd9f : gravel ? 0x998771 : 0x7e573d;
  const soil = cap(gravel ? v === 4 ? 0xdab481 : 0x7b7266 : v === 7 ? 0x9e6344 : 0x5b3b2a);
  const fall = season === "autumn";
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * spacing * nx, k = (i * 7 + seed) % 11;
    const w = formal ? depth : depth * (i === 0 || i === n - 1 ? .77 : 1 - .014 * k);
    box(edge, x, 0, .005, spacing - .008, w, .094, true);
    box(soil, x, 0, .099, spacing, w - .132, .022);
    const size = Math.min(w * .75, spacing * .81);
    const h = v === 2 ? .57 : v === 0 ? .47 : v === 6 ? .19 : v === 5 ? .39 + k * .036 : .25 + k * .025;
    if (v === 7) {
      if (i === 0 || i === n - 1) box(teak, x, 0, .12, .062, .062, .36);
      if (i === 1) for (const j of [0, 1, 2]) box(0xcb8258, x, 0, .12 + j * .09, .32, .21, .083, true);
    } else if (v === 2) {
      box(0x457244, x, 0, .12, spacing - .01, w * .81, h, true);
    } else if (gravel && (k % 3 === 0 || i === 1)) {
      box(v === 4 ? 0xbc7750 : 0x7e8385, x, 0, .12, size, size * .82, size * .56, true);
      box(0xaba390, x + nx * size * .36, .06, .12, .14, .18, .092, true);
    } else if (v === 4 || v === 5 || (v === 8 && i % 2)) {
      const blade = v === 4 ? 0x58917e : fall || winter ? 0xc49849 : 0x88a638;
      for (let j = -2; j <= 2; j++) {
        const dx = j * size * .21;
        line(j % 2 ? blade : v === 4 ? 0x92a268 : 0x67833b, v === 4 ? 2.35 : 1.47,
          [x, 0, .12], [x + dx * .4, 0, .12 + h * .51], [x + dx, .052 * j, .12 + h * (1 - .21 * Math.abs(j))]);
      }
      if (!winter && v === 5) disc(0xf9c632, x, 0, h + .136, .063);
    } else {
      const bush = v === 6 ? size * .61 : size;
      const green = v === 0 ? 0x42733d : v === 3 ? (k % 2 ? 0x315c48 : 0x4d754f) :
        fall ? 0x989535 : 0x5c913f;
      box(green, x, 0, .12, bush, bush * .86, h * .77);
      for(const sign of [-1,1]) {
        const side = sign * size * .32;
        box(fall ? 0xbd7c32 : k%2 ? 0x72974c : 0x54844b, x+side, .055*sign, .13, bush*.46,bush*.55,h*(sign>0?.72:.51),true);
      }
      box(green, x, 0, .12 + h * .75, bush * .73, bush * .7, h * .25, true);
      if (!winter && (v === 1 || v === 8 || v === 0 && i % 2)) {
        const bloom = fall ? 0xff7a31 : season === "spring" ? 0xffabd3 : flowers[seed % 4];
        box(bloom, x - .073, -.017, h + .12, .14, .14, .11);
        box(i % 2 ? cream : bloom, x + .078, .074, h + .11, .113, .108, .087);
      }
    }
  }
}

export function bench({ box, line, legs, v }: Pen) {
  const slat = [teak, 0x436d57, 0xe3d3ba][v];
  legs(iron, .55, .2, .38);
  for (const i of [-1, 0, 1]) box(slat, 0, i * .17, .38, 1.45, .15, .067, true);
  for (const i of [-1, 1]) {
    const x = i * .55;
    line(iron, 1.8, [x, .17, .43], [x, .17, .61], [x, -.19, .61], [x, -.24, .91]);
  }
  for (const z of [.6, .774]) box(slat, 0, -.222, z, 1.45, .068, .15, true);
}

export function barrel({ drum, disc, box, ny, cap }: Pen) {
  drum(0x376553, 0, 0, .01, .293, .82);
  for (const z of [.088, .63]) drum(0x24483f, 0, 0, z, .305, .047);
  drum(cap(iron), 0, 0, .82, .312, .045);
  disc(cap(0x638575), 0, 0, .87, .235);
  box(0xe3bf69, 0, .31 * ny, .17, .083, .114, .093);
}

export function condenser({ disc, line, box, ny }: Pen) {
  box(0x898a7c, 0, 0, 0, .82, .72, .086);
  box(0xbfc4b6, 0, 0, .08, .72, .62, .66, true);
  for (let z = .2; z < .66; z += .092) line(iron, .82, [-.29, .315 * ny, z], [.29, .315 * ny, z]);
  disc(iron, 0, 0, .75, .25);
  for (const r of [.11, .19]) disc(0xd9d7c6, 0, 0, .76, r, .86);
}

/** The garage sale has a lamp, old radio, books and a box of odds and ends.
 * On the hobby table a four-car train rounds a tiny municipal hall. */
export function trestle({ p, legs, box, line, drum, v, ny, color }: Pen) {
  const sale = p.assetId === "yard-sale";
  legs(iron, .73, sale ? .28 : .53, .73);
  box(sale ? cream : 0x66854c, 0, 0, .73, 1.92, sale ? .82 : 1.42, .09, true);
  if (sale) {
    box(teak, -.61, 0, .82, .54, .49, .28);
    for (let i = 0; i < 3; i++) {
      box(flowers[i], -.73 + .129 * i, 0, 1.1, .12, .21, .14 - i * .044);
      box([color, cream, iron][i], .12, .16 * ny, .82 + i * .067, .32, .24, .064);
    }
    box(iron, -.03, -.16 * ny, .82, .42, .16, .3);
    box(0xccd0bd, -.03, -.07 * ny, .96, .31, .024, .078);
    drum(iron, .6, 0, .82, .14, .06);
    drum(teak, .6, 0, .88, .035, .33);
    drum([cream, color, 0xdd9165][v], .6, 0, 1.18, .235, .22);
    return;
  }
  for (const r of [.71, .84]) {
    const loop: [number, number, number][] = [];
    for (let i = 0; i <= 18; i++) loop.push([r * Math.cos(i * Math.PI / 9), r * .72 * Math.sin(i * Math.PI / 9), .835]);
    line(iron, .95, ...loop);
  }
  box(cream, 0, 0, .82, .59, .36, .32);
  box(iron, 0, 0, 1.14, .68, .44, .09);
  box(cream, 0, 0, 1.23, .18, .18, .19);
  box(0xc74d2d, 0, 0, 1.42, .22, .22, .077);
  for (const sign of [-1, 1]) {
    box(0x35543a, sign * .49, 0, .82, .18, .18, .33);
    box(iron, .16 * sign, .19 * ny, .95, .096, .03, .124);
  }
  for (let i = 0; i < 4; i++) box([0xe53823, 0xffb538, 0x5aa0af, iron][i],
    (i - 1.5) * .268, ny * (i === 0 || i === 3 ? .46 : .55), .84, .21, .14, .15);
  box(iron, -.4, ny * .46, .99, .083, .084, .136);
}
