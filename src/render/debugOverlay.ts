import { Graphics } from "pixi.js";
import { DOZER, FLOOR_Z } from "../game/constants";
import type { DebugView } from "../debug/view";
import { cellPresent, cellWorldBox, type Building, type Cell } from "../structure/types";
import { fixtureSolid, fixtureWorldBox } from "../structure/interior";
import type { Town } from "../world/town";
import type { Dozer } from "../vehicle/dozer";
import { heightAt } from "../world/elevation";
import { worldToScreen } from "../world/iso";

export interface DebugLine { points: { x: number; y: number; z?: number }[]; color: number }
function box(x: number, y: number, w: number, d: number, z = .05): DebugLine["points"] {
  return [{ x, y, z }, { x: x + w, y, z }, { x: x + w, y: y + d, z }, { x, y: y + d, z }, { x, y, z }];
}

/** Geometry comes from live collision/support data, independent of visibility switches. */
export function debugLines(town: Town, dozer: Dozer, view: DebugView): DebugLine[] {
  const lines: DebugLine[] = [];
  if (view.paths) for (const segment of town.network.segments) lines.push(pathLine(town, segment));
  const firstLocal = lines.length;
  for (const lot of town.lots) lotLines(lines, lot, view);
  for (const b of town.buildings) buildingLines(lines, b, view);
  if (view.collision) collisionLines(lines, town, dozer);
  const f = town.network.grade;
  if (f) for (let i = firstLocal; i < lines.length; i++) {
    // Copy the boundary points. The overlay must never write into the parcel model.
    lines[i].points = lines[i].points.map(p => ({ x: p.x, y: p.y, z: (p.z ?? .08) + heightAt(f, p.x, p.y) }));
  }
  return lines;
}

/** The road car's route in yellow, driveways in orange, other roads in blue. */
function pathLine(town: Town, segment: Town["network"]["segments"][number]): DebugLine {
  const color = town.roadCar?.route.includes(segment.id) ? 0xffd24a : segment.roadClass === "driveway" ? 0xffb347 : 0x7ec8ff;
  return { points: segment.points.map(p => ({ x: p.x, y: p.y, z: p.elev + .08 })), color };
}

function lotLines(lines: DebugLine[], lot: Town["lots"][number], view: DebugView): void {
  if (view.lots && lot.boundary.length) lines.push({ points: [...lot.boundary, lot.boundary[0]!], color: 0x5ad68a });
  if (view.buildable && lot.buildable) {
    const r = lot.buildable;
    lines.push({ points: box(r.x, r.y, r.w, r.d), color: 0xe07cff });
  }
}

/** Room outlines, ground-floor collision boxes, support posts, and solid fixtures for one building. */
function buildingLines(lines: DebugLine[], b: Building, view: DebugView): void {
  if (view.rooms) roomLines(lines, b, view.maxFloor);
  for (const cell of b.cells) if (cell.floor <= view.maxFloor) cellLines(lines, b, cell, view);
  if (view.collision) for (const fixture of b.fixtures) {
    if (!fixtureSolid(b, fixture)) continue;
    const r = fixtureWorldBox(fixture);
    lines.push({ points: box(r.x, r.y, r.w, r.d), color: 0xffb347 });
  }
}

function roomLines(lines: DebugLine[], b: Building, maxFloor: number): void {
  const w = b.w * b.cellSize, d = b.d * b.cellSize;
  for (const room of b.layout.rooms) {
    if (room.floor >= b.floors || room.floor > maxFloor) continue;
    lines.push({ points: box(b.x + room.x * w, b.y + room.y * d, room.w * w, room.d * d, room.floor * FLOOR_Z + .15), color: 0xf6d677 });
  }
}

function cellLines(lines: DebugLine[], b: Building, cell: Cell, view: DebugView): void {
  if (view.collision && cell.floor === 0 && cellPresent(cell)) {
    const r = cellWorldBox(b, cell);
    lines.push({ points: box(r.x, r.y, r.w, r.d), color: 0xff697c });
  }
  if (view.supports && cell.isSupport && cell.state !== "gone") {
    const x = b.x + (cell.gx + .5) * b.cellSize, y = b.y + (cell.gy + .5) * b.cellSize;
    lines.push({ points: [{ x, y, z: cell.floor * FLOOR_Z }, { x, y, z: (cell.floor + 1) * FLOOR_Z }],
      color: cellPresent(cell) ? 0x53efb2 : 0xff697c });
  }
}

/** Standing props and the dozer's collision circle. */
function collisionLines(lines: DebugLine[], town: Town, dozer: Dozer): void {
  for (const p of town.props) if (!p.broken) lines.push({ points: box(p.x, p.y, p.w, p.d), color: 0xffb347 });
  const ring = Array.from({ length: 25 }, (_, i) => ({ x: dozer.x + Math.cos(i * Math.PI / 12) * DOZER.radius, y: dozer.y + Math.sin(i * Math.PI / 12) * DOZER.radius, z: .1 }));
  lines.push({ points: ring, color: 0xffffff });
}

export function drawDebugOverlay(g: Graphics, town: Town, dozer: Dozer, view: DebugView): void {
  g.clear();
  if (![view.paths, view.lots, view.buildable, view.rooms, view.collision, view.supports].some(Boolean)) return;
  for (const line of debugLines(town, dozer, view)) {
    if (line.points.length < 2) continue;
    line.points.forEach((p, i) => {
      const s = worldToScreen(p.x, p.y, p.z ?? .08);
      if (i === 0) g.moveTo(s.x, s.y); else g.lineTo(s.x, s.y);
    });
    g.stroke({ color: line.color, width: 1.4, alpha: .9 });
  }
}
