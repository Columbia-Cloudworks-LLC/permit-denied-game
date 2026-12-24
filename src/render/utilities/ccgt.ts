import type { DetailPen } from "../facadeDetails";
import { shade } from "../palette";
import { amber, dark, steel, zinc, copper, cream } from "./style";

// All vertices use the host panel's local plane, including during hinge failure.
export function powerEquipment(p: DetailPen, stack: boolean) {
  const w = p.w, c = w / 2, n = 20;
  const point = (r: number, i: number, z: number) => {
    const a = i * Math.PI * 2 / n;
    return p.point(c + r * Math.cos(a), z, c + r * Math.sin(a));
  };
  function drum(r: number, z: number, h: number, color: number, top: number) {
    for (let i = -3; i < 8; i++) {
      const light = .77 - .23 * Math.cos((i + .5) * Math.PI * 2 / n);
      p.world([point(r,i,z), point(r,i+1,z), point(r,i+1,z+h), point(r,i,z+h)], shade(color,light));
    }
    p.world(Array.from({length:n}, (_,i) => point(r,i,z+h)),top);
  }
  if (!stack) {
    p.box(.03,.03,0,w-.06,w-.06,.31,steel);
    p.box(.09,.09,.31,w-.18,w-.18,.09,zinc);
    drum(1.13,.4,.17,steel,cream);
    drum(1.02,.57,.01,dark,dark);
    for (let i=0; i<n; i+=2) {
      p.world([point(.15,i,.59),point(.91,i+.35,.59),point(.98,i+1.36,.59),point(.24,i+.65,.59)],zinc);
    }
    drum(.23,.6,.13,steel,amber);
    return;
  }
  // Paired heat recovery casings, ribbed access face and insulated flue.
  p.box(-.65,-.6,0,3.3,3.2,.21,dark);
  p.box(-.53,-.5,.21,3.06,3,1.69,copper);
  for (let i=0;i<9;i++) p.rect(-.46+i*.34,.26,.08,1.58,zinc,2.51);
  p.box(-.61,-.58,1.9,3.22,3.16,.14,zinc);
  // Insulated bypass and ductwork along the east face.
  for (const y of [-.27,.06,.39]) {
    p.box(2.53,y,.26,.17,.16,1.54,zinc);
    p.box(2.53,y,.12,.66,.16,.2,steel);
  }
  drum(1,2.04,.22,steel,dark);
  drum(.83,2.26,3.41,0xe0e9e6,steel);
  for (const z of [2.6,3.55,4.5,5.45]) drum(.86,z,.064,steel,zinc);
  drum(.84,4.93,.39,0xe36b36,cream);
  drum(.92,5.67,.16,steel,cream);
  drum(.73,5.83,.01,dark,0x14212b);
  for (const x of [-.49,2.42]) p.box(x,2.45,2.04,.055,.055,.48,steel);
  p.box(-.49,2.45,2.47,2.97,.065,.07,amber);
}
