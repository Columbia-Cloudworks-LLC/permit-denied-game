import type { RoofVertex } from '../structure/types';

export function beamFaces(
  emit: (face: RoofVertex[], color: number, alpha: number) => void,
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number },
  halfW: number,
  top: number,
  side: number,
  alpha: number,
): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const px = (-dy / len) * halfW;
  const py = (dx / len) * halfW;
  const thick = 0.09;
  const topQuad = [
    { x: a.x + px, y: a.y + py, z: a.z },
    { x: a.x - px, y: a.y - py, z: a.z },
    { x: b.x - px, y: b.y - py, z: b.z },
    { x: b.x + px, y: b.y + py, z: b.z },
  ];
  const under = topQuad.map((v) => ({ x: v.x, y: v.y, z: v.z - thick }));
  emit(under, side, alpha * 0.9);
  emit([topQuad[0]!, topQuad[3]!, under[3]!, under[0]!], side, alpha);
  emit([topQuad[1]!, topQuad[2]!, under[2]!, under[1]!], side, alpha);
  emit(topQuad, top, alpha);
}
