import { Texture, type Graphics } from 'pixi.js';

export type FaceGraphics = Graphics & { overviewFaces?: Pick<import('./overviewMesh').OverviewMesh, 'quad' | 'polygon' | 'appendFrame' | 'beam' | 'segment' | 'ellipse' | 'radial' | 'beginSlab' | 'slabFace'> };

/**
 * Projected rectangular faces remain parallelograms under isometric projection.
 * Map Pixi's own solid unit quad onto the two screen axes, bypassing a vector
 * path and polygon triangulation for every window pane. No extra texture or
 * render target. World paint supplies screen coordinates, optionally translated for local FX.
 * Keep the opacity on this instruction, never on the shared fill style.
 */
export function solidFace(g: Graphics, x: number, y: number, bx: number, by: number,
  dx: number, dy: number, color: number, alpha = 1): void {
  const fast = (g as FaceGraphics).overviewFaces;
  if (fast) return fast.quad(x,y,bx,by,dx,dy,color,alpha);
  const context = g.context;
  context.texture(Texture.WHITE, color, 0, 0, 1, 1);
  const face = context.instructions[context.instructions.length - 1]!;
  if (face.action === 'texture') {
    const m = face.data.transform;
    m.set(bx - x, by - y, dx - x, dy - y, x + m.tx, y + m.ty);
    face.data.alpha = alpha;
  }
}

/** The painter clips intersecting panels and damaged metal can deform. Test
 * the actual projected vertices, never assume a four-sided face is affine. */
export function vehiclePanel(g: Graphics, xy: number[], color: number): void {
  if (xy.length === 8 && Math.abs(xy[0]! + xy[4]! - xy[2]! - xy[6]!) < 1e-9 &&
      Math.abs(xy[1]! + xy[5]! - xy[3]! - xy[7]!) < 1e-9) {
    solidFace(g, xy[0]!, xy[1]!, xy[2]!, xy[3]!, xy[6]!, xy[7]!, color);
  } else {
    const fast = (g as FaceGraphics).overviewFaces;
    if (fast) fast.polygon(xy,color,1);
    else g.poly(xy).fill(color);
  }
}
