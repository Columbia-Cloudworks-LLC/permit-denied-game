import { heightAt, type Relief } from "../world/elevation";
import type { Graphics } from "pixi.js";
import type { Prop } from "../structure/types";
import { worldToScreen } from "../world/iso";
import { drawOrientedIsoBox } from "./drawIso";
import { daylight } from "./lighting";

type Vertex = [number, number];
type Face = Vertex[];
const bar = (x: number, z: number, w: number, h: number): Face => [[x,z], [x+w,z], [x+w,z+h], [x,z+h]];
const loop = (d: boolean): Face[] => {
  const outer: Face = [[d ? 0 : 21,0],[76,0],[100,18],[100,82],[76,100],[d ? 0 : 21,100],[0,d ? 100 : 82],[0,d ? 0 : 18]];
  const inner: Face = [[d ? 20 : 31,16],[67,16],[79,25],[79,75],[67,84],[d ? 20 : 31,84],[21,d ? 84 : 75],[21,d ? 16 : 25]];
  return outer.map((p, i) => [p, outer[(i + 1) % 8], inner[(i + 1) % 8], inner[i]]);
};
const panels: Record<string, Face[]> = {
  H: [bar(0,0,21,100),bar(79,0,21,100),bar(21,43,58,15)],
  O: loop(false),
  L: [bar(4,0,23,100),bar(27,0,68,17)],
  Y: [[[0,100],[25,100],[50,59],[75,100],[100,100],[61,41],[61,0],[39,0],[39,41]]],
  W: [[[-5,100],[16,100],[29,32],[41,100],[59,100],[71,32],[84,100],[105,100],[84,0],[61,0],[50,57],[39,0],[16,0]]],
  D: loop(true),
};

/** Upright folded steel. The braces run uphill, independently of the white skins. */
export function drawRidgePanel(g: Graphics, prop: Prop, field?: Relief) {
  const x = prop.x + prop.w / 2, y = prop.y + prop.d / 2, z = prop.elev;
  const h = prop.heading, c = Math.cos(h), s = Math.sin(h);
  const at = (u: number, v: number, dz: number) => {
    const p = worldToScreen(x + u * c - v * s, y + u * s + v * c, z + dz);
    return [p.x, p.y] as Vertex;
  };
  const rod = (a: Vertex, b: Vertex, color: number, width: number) =>
    g.moveTo(...a).lineTo(...b).stroke({ color, width });
  if (prop.ridgePanel === "mast") {
    drawOrientedIsoBox(g, x, y, h, 1.85, 1.22, z - .29, .48, 0xc9bc99, 0x554637, 0x877964);
    drawOrientedIsoBox(g, x - .6, y + .6, h, 1.24, 1.08, z, .94, 0xdedacf, 0x594f52, 0xb99679);
    for (const d of [-1, 1]) {
      rod(at(.42*d,0,0), at(.07*d,0,8.7), 0x3e3b3c, 2.4);
      for (let k = 0; k < 10; k++) {
        const w = .42 - k * .035;
        rod(at(w*d,0,k*.85), at(-(w-.035)*d,0,(k+1)*.85), k % 2 ? 0x964430 : 0xe2d5c1, 1.6);
      }
      for (let k = 0; k < 3; k++) {
        const p = at(.33*d,0,4.8+k*1.4);
        g.ellipse(...p, 4.4, 5.2).fill(0x534b45).ellipse(p[0]+1,p[1]-1,3.1,4.5).fill(0xe7daca);
      }
    }
    rod(at(0,0,8.3), at(0,0,11), 0x402f2c, 2);
    g.circle(...at(0,0,11), 2.1).fill(0xff6132);
    return;
  }
  const base = .46, height = 3.25;
  for (const u of [-.4, .4]) {
    const foot = (v: number) => {
      const px = x + u*c - v*s, py = y + u*s + v*c;
      const soil = field ? heightAt(field,px,py) : z;
      drawOrientedIsoBox(g,px,py,h,.22,.29,soil-.12,.23,0xb8a384,0x5e4936,0x887155);
      return soil - z + .09;
    };
    const rear = at(u,-.78,foot(-.78)), front = foot(0);
    rod(rear, at(u,.01,3.44), 0x554536, 1.9);
    rod(rear, at(-u,0,2.32), 0x72604b, 1.18);
    rod(at(u,0,front), at(u,0,3.57), 0x403b34, 2.4);
    rod(at(u+.025,0,front), at(u+.025,0,3.57), 0xc4bca3, .82);
  }
  const faces = panels[prop.ridgePanel!];
  for (const back of [true, false]) for (const face of faces) {
    const points = face.flatMap(([u, v]) => at((u - 50) * .0115, back ? -.065 : .05, base + v * .01 * height));
    g.poly(points).fill(back ? 0x675a4e : daylight().warmth > .7 ? 0xfff6db : 0xfffdf2);
  }
  for (const face of faces) {
    // Short horizontal joins on corrugated panels.
    for (let v = 12; v < 100; v += 14) {
      const cuts: number[] = [];
      for (let i = 0; i < face.length; i++) {
        const a = face[i], b = face[(i + 1) % face.length];
        if ((v < a[1]) !== (v < b[1])) cuts.push(a[0] + (v-a[1]) * (b[0]-a[0]) / (b[1]-a[1]));
      }
      cuts.sort((a, b) => a - b);
      const seam = (u: number) => at((u-50)*.0115,.05,base+v*.01*height);
      for (let i = 1; i < cuts.length; i += 2) rod(seam(cuts[i-1]), seam(cuts[i]), 0xd3d2c6, .44);
    }
  }
}
