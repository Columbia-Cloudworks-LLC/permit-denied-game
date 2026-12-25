import type { Graphics } from "pixi.js";
import { FLOOR_Z } from "../game/constants";
import type { DebugView } from "../debug/view";
import { cellPresent, cellWorldBox, impactWear, type Building } from "../structure/types";
import { tankLegs, tankPose } from "../structure/elevatedTank";
import { depthKey } from "../world/iso";
import { drawIsoBox, drawWorldPoly } from "./drawIso";
import { shade } from "./palette";
import { drawFallingCell } from "./facadeDraw";

type Point = { x: number; y: number; z: number };
type Cmd = { depth: number; run: (g: Graphics) => void };

const addPoly = (commands: Cmd[], points: Point[], color: number) =>
  commands.push({
    depth: Math.max(...points.map((p) => depthKey(p.x, p.y, p.z))),
    run: (g) => drawWorldPoly(g, points, color),
  });
/** A square member from a to c, as two crossed flat faces. */
const addBeam = (commands: Cmd[], a: Point, c: Point, color: number) => {
  addPoly(
    commands,
    [
      { ...a, x: a.x - 0.045 },
      { ...c, x: c.x - 0.045 },
      { ...c, x: c.x + 0.045 },
      { ...a, x: a.x + 0.045 },
    ],
    color,
  );
  addPoly(
    commands,
    [
      { ...a, y: a.y - 0.045 },
      { ...c, y: c.y - 0.045 },
      { ...c, y: c.y + 0.045 },
      { ...a, y: a.y + 0.045 },
    ],
    shade(color, 0.75),
  );
};
export function elevatedTankCommands(b: Building, view: DebugView) {
  const commands: Cmd[] = [];
  const s = b.elevatedTank!;
  if (view.walls) pushTowerCells(commands, b, view.maxFloor, view.details);
  if (view.walls) pushLegBracing(commands, b, view.maxFloor);
  if (s.phase === "gone" || view.maxFloor < b.floors - 1) return commands;
  const frameDepth = Math.max(0, ...commands.map((c) => c.depth));
  // The convex tank is a single raised assembly. Keep rear bracing from painting
  // through its cap, while retaining painter order among the tank's own panels.
  const tank = tankPanels(b, view).sort((a, c) => a.depth - c.depth);
  if (tank.length)
    commands.push({
      depth: Math.max(frameDepth + 0.5, ...tank.map((c) => c.depth)),
      run: (g) => {
        for (const c of tank) c.run(g);
      },
    });

  return commands;
}
function pushTowerCells(commands: Cmd[], b: Building, maxFloor: number, detail: boolean): void {
  for (const c of b.cells) {
    if (c.floor > maxFloor || c.state === "gone") continue;
    const box = cellWorldBox(b, c);
    commands.push({
      depth: depthKey(box.x + box.w / 2, box.y + box.d / 2, c.floor * FLOOR_Z),
      run: (g) => {
        if (c.state === "falling") drawFallingCell(g, b, c, 1);
        else {
          const x = box.x + box.w / 2,
            y = box.y + box.d / 2,
            z = c.floor * FLOOR_Z;
          const slab = (w: number, v: number, h: number, col: number) =>
            drawIsoBox(g, x - w / 2, y - w / 2, w, w, z + v, h, col, shade(col, 0.59), shade(col, 0.83));
          if (!c.floor) slab(0.79, 0, 0.29, 0xb1a999);
          if (c.state === 'breached') {
            slab(.317, 0, .47, 0x54585a);
            return;
          }
          slab(0.317, 0, FLOOR_Z, 0x9bb9b9);
          slab(0.412, c.floor ? 0.017 : 0.271, 0.14, 0x2e6070);
          slab(0.385, FLOOR_Z - 0.16, 0.155, 0x3f6571);
          const wear = impactWear(c.hp, c.maxHp);
          if (wear) slab(.38, .6, wear * .13 + (c.state === 'cracked' ? .22 : 0), 0x5d4941);
          if (detail) {
            drawIsoBox(
              g,
              x - 0.139,
              y + 0.151,
              0.048,
              0.038,
              z + 0.18,
              FLOOR_Z - 0.39,
              0xb3cbc9,
              0x5a7376,
              0x92a9a8,
            );
            drawIsoBox(
              g,
              x + 0.151,
              y - 0.129,
              0.038,
              0.056,
              z + 0.18,
              FLOOR_Z - 0.39,
              0xb3cbc9,
              0x5a7376,
              0x92a9a8,
            );
            if (c.gx === 0 && c.gy === b.d - 1) {
              for (const u of [-0.22, 0.22])
                drawIsoBox(g, x + u, y + 0.21, 0.036, 0.044, z, FLOOR_Z, 0xe0bb67, 0x935727, 0xaa7330);
              for (let j = 0; j < 9; j++)
                drawIsoBox(
                  g,
                  x - 0.21,
                  y + 0.211,
                  0.44,
                  0.038,
                  z + (j * FLOOR_Z) / 9,
                  0.042,
                  0xf4c951,
                  0x966330,
                  0xc1842e,
                );
            }
          }
        }
      },
    });
  }
}
/** X-bracing and a top strut between each pair of standing legs, floor by floor. */
function pushLegBracing(commands: Cmd[], b: Building, maxFloor: number): void {
  const cs = b.cellSize,
    legs = tankLegs(b),
    faces = [
      [0, 1],
      [0, 2],
      [1, 3],
      [2, 3],
    ];
  const standing = (floor: number, leg: (typeof legs)[number]) =>
    cellPresent(b.grid[floor]![leg.gx]![leg.gy]!);
  const x = b.x + (b.w * cs) / 2,
    y = b.y + (b.d * cs) / 2;
  if (b.elevatedTank!.phase === "standing" || b.elevatedTank!.phase === "warning") {
    const h = Math.min((maxFloor + 1) * FLOOR_Z, b.floors * FLOOR_Z - 1);
    commands.push({
      depth: depthKey(x, y),
      run: (g) => {
        drawIsoBox(g, x - 0.13, y - 0.13, 0.26, 0.26, 0, h, 0x6c9daf, 0x33576a, 0x6194a5);
        for (let z = 0.32; z < h; z += 1.14)
          drawIsoBox(g, x - 0.185, y - 0.185, 0.37, 0.37, z, 0.094, 0x82a6ad, 0x293e4a, 0x465d65);
      },
    });
  }
  for (let floor = 0; floor < b.floors && floor <= maxFloor; floor++)
    for (const [a, c] of faces) {
      const left = legs[a!]!,
        right = legs[c!]!;
      if (!standing(floor, left) || !standing(floor, right)) continue;
      const point = (p: typeof left, z: number) => ({
        x: b.x + (p.gx + 0.5) * cs,
        y: b.y + (p.gy + 0.5) * cs,
        z,
      });
      if (floor === b.floors - 1) {
        const p = point(left, b.floors * FLOOR_Z - 0.11),
          q = point(right, b.floors * FLOOR_Z - 0.11);
        for (const a of [p, q])
          for (const dz of [0, 0.086, 0.17])
            addBeam(
              commands,
              { ...a, z: a.z - dz },
              { x: x + (a.x - x) * 0.56, y: y + (a.y - y) * 0.56, z: a.z - dz },
              0x335869,
            );
      }
      addBeam(
        commands,
        point(left, floor * FLOOR_Z + 0.15),
        point(right, (floor + 1) * FLOOR_Z - 0.15),
        0x526d79,
      );
      addBeam(
        commands,
        point(right, floor * FLOOR_Z + 0.15),
        point(left, (floor + 1) * FLOOR_Z - 0.15),
        0x526d79,
      );
      addBeam(
        commands,
        point(left, (floor + 1) * FLOOR_Z - 0.08),
        point(right, (floor + 1) * FLOOR_Z - 0.08),
        0x4f7585,
      );
    }
}
// The balcony, bands and roof travel with the vessel. Segmented braces,
// anchor shoes and the access ladder below are owned by individual leg cells.
function tankPanels(b: Building, view: DebugView): Cmd[] {
  const s = b.elevatedTank!,
    pose = tankPose(b),
    segments = 32,
    r = pose.radius,
    H = pose.height;
  const cos = Math.cos(pose.tilt),
    sin = Math.sin(pose.tilt);
  const point = (x: number, y: number, z: number): Point => ({
    x: pose.x + x + z * s.dx * sin,
    y: pose.y + y + z * s.dy * sin,
    z: Math.max(0.12, pose.z + z * cos - (x * s.dx + y * s.dy) * sin),
  });
  const at = (i: number, z: number, R = r) =>
    point(Math.cos((i * Math.PI) / 16) * R, Math.sin((i * Math.PI) / 16) * R, z);
  const water = 0x257693,
    white = 0xf4eed6,
    iron = 0x374957;
  return [
    {
      depth: depthKey(pose.x + r, pose.y + r, pose.z),
      run(g) {
        const poly = (points: Point[], col: number) => drawWorldPoly(g, points, col);
        const disc = (radius: number, h: number, col: number) =>
          poly(
            Array.from({ length: segments }, (_, i) => at(i, h, radius)),
            col,
          );
        const band = (i: number, h: number, t: number, low: number, high: number, c: number) =>
          poly([at(i, h, low), at(i + 1, h, low), at(i + 1, t, high), at(i, t, high)], c);
        const rail = (i: number) => {
          const R = r + 0.4;
          band(i, -0.152, -0.063, R, R, iron);
          band(i, -0.063, -0.063, r - 0.015, R, 0xabb4ad);
          if (!view.details) return;
          for (const z of [0.226, 0.55]) band(i, z, z + 0.034, R, R, 0x415761);
          if (!(i % 2))
            poly(
              [
                at(i - 0.044, -0.12, R),
                at(i + 0.044, -0.12, R),
                at(i + 0.044, 0.602, R),
                at(i - 0.044, 0.602, R),
              ],
              iron,
            );
        };
        if (view.walls) {
          for (let i = 12; i < 28; i++) rail(i);
          for (let i = -4; i < 12; i++) {
            const light = 0.67 + 0.37 * Math.sin(((i + 4.5) * Math.PI) / 20);
            band(i, -1.09, -0.58, 0.22, r * 0.79, shade(iron, light));
            band(i, -0.58, -0.079, r * 0.79, r, shade(water, light));
          }
          // The near plates hide the underside of the dished bottom.
          for (let i = -4; i < 12; i++) {
            const light = 0.67 + 0.37 * Math.sin(((i + 4.5) * Math.PI) / 20);
            band(i, -0.08, H, r, r, shade(white, light));
            band(i, -0.081, 0.236 * H, r, r, shade(water, light));
            band(i, 0.236 * H, 0.28 * H, r, r, shade(0x56b4be, light));
            band(i, H - 0.194, H, r, r, shade(water, light));
            if (view.details) {
              band(i, H * 0.53, H * 0.53 + 0.022, r, r, shade(0xb5b5ac, light));
              if (i % 2 === 0) {
                poly(
                  [at(i - 0.021, 0), at(i + 0.021, 0), at(i + 0.021, H), at(i - 0.021, H)],
                  shade(0xa9a697, light),
                );
                for (let j = 1; j < 10; j++)
                  poly(
                    [
                      at(i - 0.035, (j * H) / 10),
                      at(i + 0.035, (j * H) / 10),
                      at(i + 0.035, (j * H) / 10 + 0.032),
                      at(i - 0.035, (j * H) / 10 + 0.032),
                    ],
                    shade(0x797e79, light),
                  );
              }
            }
          }
          // Hand-painted droplet and ripples on the central plates.
          const xy = (u: number, v: number) => at(4 + u, H * v, r + 0.014);
          poly(
            [
              xy(0, 0.864),
              xy(1, 0.632),
              xy(0.91, 0.531),
              xy(0.54, 0.466),
              xy(-0.54, 0.466),
              xy(-0.91, 0.531),
              xy(-1, 0.632),
            ],
            water,
          );
          poly([xy(-0.16, 0.735), xy(-0.38, 0.6), xy(-0.207, 0.531), xy(-0.66, 0.577)], white);
          for (let j = 0; j < 2; j++)
            for (let i = -4; i < 4; i++) {
              const z = (u: number) => 0.348 + j * 0.06 + 0.036 * Math.cos((u * Math.PI) / 2);
              poly(
                [
                  xy(i * 0.63, z(i)),
                  xy((i + 1) * 0.63, z(i + 1)),
                  xy((i + 1) * 0.63, z(i + 1) + 0.034),
                  xy(i * 0.63, z(i) + 0.034),
                ],
                water,
              );
            }
          for (let i = -4; i < 12; i++) rail(i);
          if (view.details) {
            for (const u of [8.1, 8.83])
              poly(
                [
                  at(u - 0.038, -0.09, r + 0.13),
                  at(u + 0.038, -0.09, r + 0.13),
                  at(u + 0.038, H + 0.25, r + 0.13),
                  at(u - 0.038, H + 0.25, r + 0.13),
                ],
                iron,
              );
            for (let j = 0; j < 10; j++)
              poly(
                [
                  at(8.1, (j * H) / 9, r + 0.13),
                  at(8.83, (j * H) / 9, r + 0.13),
                  at(8.83, (j * H) / 9 + 0.032, r + 0.13),
                  at(8.1, (j * H) / 9 + 0.032, r + 0.13),
                ],
                iron,
              );
          }
        }
        if (view.roofs) {
          disc(r + 0.102, H + 0.015, iron);
          for (let i = 0; i < segments; i++) {
            const c = shade(0x5991a3, 0.88 + 0.27 * Math.cos((i * Math.PI) / 16 + 0.28));
            band(i, H + 0.088, H + 0.79, r + 0.093, 0.29, c);
            if (view.details && i % 2 === 0)
              poly(
                [
                  at(i - 0.052, H + 0.091, r + 0.09),
                  at(i + 0.052, H + 0.091, r + 0.09),
                  at(i + 0.052, H + 0.795, 0.29),
                  at(i - 0.052, H + 0.795, 0.29),
                ],
                shade(c, 0.69),
              );
          }
          for (let i = -4; i < 12; i++) band(i, H + 0.77, H + 1.045, 0.268, 0.268, iron);
          disc(0.338, H + 1.05, white);
          disc(0.115, H + 1.14, 0xde582e);
        } else if (view.walls) {
          disc(r, H, iron);
          disc(r - 0.095, H, 0x368799);
          for (const i of [-0.83, 0.14])
            poly(
              [
                point(i, 0.6, H),
                point(i + 0.61, 0.6, H),
                point(i + 0.77, 0.68, H),
                point(i + 0.11, 0.68, H),
              ],
              0x90c5c0,
            );
        }
      },
    },
  ];
}
