import type { VehicleState } from '../vehicle/types';
import type { Vertex } from './vehiclePainter';
import type { PartSkin } from './modularVehicle';

export type Wheel = Pick<PartSkin, 'd' | 'p' | 'q' | 'poly'>;
type Paint = (part: Wheel, vehicle: VehicleState, road: boolean) => void;
interface Shape {
  artist: Paint;
  model: string;
  length: number;
  width: number;
  height: number;
  panels: { points: Vertex[]; tint: number }[];
}

// Road wheels have no odometer-driven spokes. Retain only the unprojected
// part, never a world transform, clipped polygon or lighting calculation.
// One shape per authored wheel and trim prevents growth as vehicles turn.
const rings = new WeakMap<Wheel['p'], Shape[]>();
export function wheelPanels(m: PartSkin, v: VehicleState, road: boolean, paint: Paint) {
  if (!road || !m.painter || m.s.detached || v.custom) return paint(m,v,road);
  const {p,d,q} = m;
  let variants = rings.get(p);
  if (!variants) rings.set(p,variants=[]);
  const trim = +(v.variant === 1);
  let shape = variants[trim];
  if (!shape || shape.artist !== paint || shape.model !== d.id || shape.length !== q.length ||
      shape.height !== q.height || shape.width !== q.width) {
    const panels: Shape['panels'] = [];
    paint({p,d,q,poly(points,tint) { panels.push({points,tint}); }},v,true);
    variants[trim] = shape = { artist:paint, model:d.id, length:q.length, width:q.width, height:q.height, panels };
  }
  for (const panel of shape.panels) m.poly(panel.points,panel.tint);
}
