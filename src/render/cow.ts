import type { Graphics } from 'pixi.js';

/** Gladys, a hand-painted fiberglass Holstein. Screen-space pivot at the belly. */
export function drawCow(g: Graphics, x: number, y: number, scale = 1, spin = 0): void {
  g.save().scaleTransform(scale, scale).rotateTransform(spin).translateTransform(x, y - 76 * scale);
  const ink = 0x272937, white = 0xfff5d7, steel = 0xbcb9ad, dark = 0x171c27;
  const oval = (x: number, y: number, w: number, h: number, color: number) =>
    g.ellipse(x, y, w, h).fill(color);
  // Tail, far pair of legs and cast-in hooves.
  g.moveTo(-70,-34).bezierCurveTo(-105,-55,-71,8,-106,15).stroke({width:6,color:steel});
  g.poly([-102,10,-115,13,-122,27,-105,23,-99,16]).fill(ink);
  for (const i of [-71,24,-49,54]) {
    const near = i === -49 || i === 54, h = near ? 71 : 58;
    g.poly([i-10,-2,i+11,-2,i+5,h,i-6,h]).fill(near ? white : steel);
    g.poly([i-7,h-10,i+6,h-10,i+12,h+4,i-9,h+4]).fill(near ? ink : dark);
    g.poly([i-8,13,i+9,15,i+7,30,i-8,34]).fill(ink);
  }
  oval(-31,28,24,15,0xd9807a);
  for (const i of [-42,-32,-22]) g.roundRect(i,35,6,13,3).fill(0xf09b8c);
  g.roundRect(-84,-49,160,86,39).fill(steel);
  g.roundRect(-82,-50,154,77,36).fill(white);
  // Three irregular painted islands around the shoulder and flank.
  g.moveTo(-80,-26).bezierCurveTo(-65,-60,-16,-57,-29,-33)
    .bezierCurveTo(-31,-19,-50,-31,-58,-7).bezierCurveTo(-68,12,-86,-5,-80,-26).fill(ink);
  g.moveTo(-20,16).bezierCurveTo(-39,-7,-16,-24,1,-12)
    .bezierCurveTo(6,-8,25,-9,18,9).bezierCurveTo(14,29,-3,35,-20,16).fill(ink);
  g.moveTo(6,-50).lineTo(40,-50).lineTo(42,-19)
    .bezierCurveTo(24,-26,13,-16,6,-50).fill(ink);
  g.moveTo(-64,-39).bezierCurveTo(-52,-49,-19,-43,-5,-44).stroke({width:4,color:0xffffff,alpha:.45});
  // Collar and brass bell.
  g.poly([37,-43,46,-39,58,28,48,33]).fill(0xcc332c);
  g.poly([43,29,53,29,61,44,38,44]).fill(0xeaa627);
  oval(50,44,11,3,0x975222);
  // Horns, ears, ear tag, blaze and nose.
  for (const i of [-1,1]) {
    const u = 74 + i*23;
    g.poly([u-10,-52,u+i*8,-73,u+i*9,-84,u+12,-54]).fill(0xe8bb6b);
    oval(74+i*34,-49,17,10,ink);
    oval(74+i*34,-47,10,5,0xdf9186);
  }
  g.roundRect(29,-46,10,15,2).fill(0xf7b52b);
  oval(74,-36,34,36,white);
  oval(58,-43,15,18,ink);
  for (const i of [60,91]) {
    oval(i,-41,7,10,white);
    oval(i+2,-40,4.2,7,dark);
    oval(i+3,-44,1.6,2,0xffffff);
  }
  oval(84,-13,34,19,0xc67065);
  oval(84,-17,33,17,0xf6a399);
  for (const i of [73,99]) oval(i,-18,5,7,0x703e41);
  oval(91,-29,10,2,0xffceae);
  g.restore();
}
