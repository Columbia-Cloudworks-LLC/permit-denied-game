import { paintZones } from './crashLab';
import { screenToWorld } from '../world/iso';
import { cellWorldBox } from '../structure/types';
import { partPose } from '../vehicle/runtime';
import { FLOOR_Z } from '../game/constants';
import { effects, sides, vector, type Aim, type Cue } from '../wreck/plan';
import { whole } from '../wreck/targets';
import { box, visible, type Piece, type Point, type Vertex } from './parts';
import { approach } from './wreckReplay';
import type { WreckDesk } from './wreck';

type Project = (v: Vertex) => Point;
type Rim = (polys: Vertex[][], color: string, opacity: number, line?: number) => void;
const dist = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
const stroke = (ctx: CanvasRenderingContext2D, p: Point, q: Point, color: string) => {
  const a = Math.atan2(q.y - p.y, q.x - p.x);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(q.x, q.y);
  for (const n of [-0.6, 0.6]) {
    ctx.moveTo(q.x, q.y);
    ctx.lineTo(q.x - Math.cos(a + n) * 10, q.y - Math.sin(a + n) * 10);
  }
  ctx.stroke();
};
function dot(c: CanvasRenderingContext2D, p: Point, color: string, r = 5) {
  c.lineWidth = 2;
  c.strokeStyle = '#102522';
  c.fillStyle = color;
  c.beginPath();
  c.arc(p.x, p.y, r, 0, Math.PI * 2);
  c.fill();
  c.stroke();
}

export class Brush {
  hover = '';
  private last?: Point;
  private stroke = new Set<string>();
  private marker?: Cue;
  private dragAim?: Aim;
  private trace = '';
  constructor(private w: WreckDesk) {}
  clear() {
    this.hover = '';
    this.stroke.clear();
    this.marker = undefined;
    this.dragAim = undefined;
    this.last = undefined;
    this.trace = '';
  }
  private point(c: Cue) {
    const q = this.w.position(c.target);
    if (!q) return;
    const [dx, dy, dz] = c.offset ?? [0, 0, 0];
    return { x: q.x + dx, y: q.y + dy, z: q.z + dz };
  }
  sample(p: Point, local: Point, item: Piece | string | undefined, project: Project, paint: boolean) {
    const w = this.w;
    if (!w.replay || w.testing) return;
    const lot = w.replay.lot;
    let id = typeof item === 'string' ? item : (item?.p.id ?? '');
    if (!w.parts.has(id)) id = '';
    if (w.tool === 'Impact') {
      const center = approach(lot, { ...w.aim, side: 'south', offset: 0 }).end;
      const north = approach(lot, { ...w.aim, side: 'north', offset: 0 }).end;
      const q = screenToWorld(local.x, local.y, 0);
      const angle =
        Math.atan2((center.x + north.x) * 0.5 - q.x, q.y - (center.y + north.y) * 0.5) -
        (lot.bay.vehicle?.custom ? lot.bay.vehicle.heading : 0);
      const side = sides[(Math.round((angle * 4) / Math.PI) + 8) % 8];
      const a = approach(lot, { ...w.aim, side, offset: 0 }).end;
      const b = approach(lot, { ...w.aim, side, offset: 1 }).end;
      const dx = b.x - a.x,
        dy = b.y - a.y;
      const offset = Math.max(-1, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
      if (paint) this.dragAim = { ...w.aim, side, offset: Math.round(offset * 20) / 20 };
      return;
    }
    let near = lot.bay.vehicle ? 42 : 18;
    if (lot.bay.vehicle) {
      for (const n of w.replay.run.nodes) {
        const q = partPose(lot.bay.vehicle, n.part!);
        const d = dist(project({ ...q, z: q.z + q.height * 0.5 }), p);
        if (d < near) {
          id = n.group;
          near = d;
        }
      }
    }
    const fig = w.position('@monument');
    if (fig && dist(project(fig), p) < 36) id = '@monument';
    if (w.perCell && id) {
      let closest = Infinity;
      for (const n of w.parts.get(id) ?? []) {
        const d = dist(project(n), p);
        if (n.cell && d < closest) {
          closest = d;
          id = n.id;
        }
      }
    }
    this.marker = undefined;
    this.trace = '';
    if (w.tool === 'Inspect' || w.tool === 'Erase' || w.tool === 'Sequence') {
      let best = 21;
      if (w.tool === 'Inspect' && w.frame > 0 && w.e.view.view.layers.effects) {
        let radius = 12;
        for (const particle of w.replay.fx.items) {
          if (!particle.alive || !particle.wreckSource) continue;
          const d = dist(project(particle), p);
          if (d > radius) continue;
          radius = d;
          best = 0;
          const source = particle.wreckSource;
          this.marker = w.plan.cues.find((c) => c.id === source.cue);
          this.trace = source.cue ? 'cue' : 'break';
          id = source.target;
        }
      }
      if (w.e.view.view.layers.effects)
        for (const c of w.plan.cues) {
          if (w.frame && !w.replay.run.moments.some((m) => m.cue === c.id && m.frame >= w.frame - 65)) continue;
          const q = this.point(c);
          if (!q) continue;
          const d = dist(project(q), p);
          if (d < best) {
            this.marker = c;
            id = c.target;
            best = d;
          }
        }
      if (!this.marker && !this.trace && w.frame > 0 && w.tool === 'Inspect') {
        let shortest = 35;
        for (const m of w.replay.run.moments) {
          if (m.frame < w.frame - 85) continue;
          const d = dist(project(m), p);
          if (d <= shortest) {
            id = m.target;
            shortest = d;
            this.marker = w.plan.cues.find((c) => c.id === m.cue);
            this.trace = m.kind;
          }
        }
      }
    }
    this.last = p;
    this.hover = id;
    if (paint && id) this.stroke.add(id);
  }

  finish(p: Point, project: Project) {
    const w = this.w,
      id = this.hover,
      cue = this.marker,
      trace = this.trace;
    const aim = this.dragAim,
      ids = [...this.stroke];
    this.clear();
    if (w.playing || w.busy) w.pause(false);
    if (aim) {
      w.setAim(aim);
      return;
    }
    if (
      cue &&
      w.tool === 'Erase' &&
      (w.erase === 'all' || w.erase === 'effects') &&
      effects.some((k) => k === cue.action)
    ) {
      w.edit((d) => {
        d.cues = d.cues.filter((c) => c.id !== cue.id);
      });
      return;
    }
    if (cue && w.tool !== 'Erase') {
      w.openCue(cue);
      return;
    }
    if (!id && !ids.length) {
      w.selected = '';
      w.pane = '';
      w.e.refresh();
      return;
    }
    w.selected = id || ids[0];
    w.cueId = '';
    w.pane = w.tool;
    if (w.tool === 'Fracture' && w.replay.lot.bay.asset.vehicle?.garage) paintZones(w, ids);
    else if (w.tool === 'Fracture') w.patch({ seam: w.seam }, ids);
    else if (w.tool === 'Debris') w.patch({ debris: w.swatch }, ids);
    else if (w.tool === 'Effects' && id) {
      const q = w.position(id)!;
      const origin = project(q),
        scale = w.e.view.camera.zoom;
      const v = screenToWorld((p.x - origin.x) / scale, (p.y - origin.y) / scale, 0);
      const offset = (n: number) => Math.round(Math.max(-128, Math.min(128, n)) * 100) / 100;
      w.addCue(w.effect, undefined, false, [offset(v.x), offset(v.y), 0]);
    } else if (w.tool === 'Erase') w.eraseTargets(ids);
    else {
      if (trace === 'break') w.pane = 'Debris';
      w.e.refresh();
    }
  }

  draw(ctx: CanvasRenderingContext2D, project: Project, rim: Rim) {
    const w = this.w;
    if (!w.replay || w.testing || w.baseline) return;
    const t = w.replay;
    ctx.save();
    if ((!w.parked && w.frame === 0) || w.tool === 'Impact') {
      const a = approach(t.lot, this.dragAim ?? w.aim);
      const q = project(a.end),
        p = project({ ...a, z: 0.1 });
      stroke(ctx, p, q, '#ffca61');
      dot(ctx, p, '#ffca61', 7);
    }
    if (!w.playing && !w.recording) {
      const outline = (id: string, color: string, alpha = 0.1) => {
        const n = w.parts.get(id)?.[0];
        if (!n) return;
        const item = w.index.get(n.group);
        const b = t.lot.bay.building;
        const p = t.lot.bay.prop;
        if (n.floor > w.e.view.view.maxFloor) return;
        if (item && !visible(w.e.view.view, item)) return;
        if (n.cell && id === n.id && id !== n.group && b) {
          const q = cellWorldBox(b, n.cell);
          rim(box(q.x, q.y, q.w, q.d, n.floor * FLOOR_Z, FLOOR_Z), color, alpha);
        } else if (n.part !== undefined && id !== whole) {
          const q = partPose(t.lot.bay.vehicle!, n.part);
          const polys = box(-q.length / 2, -q.width / 2, q.length, q.width, q.z, q.height);
          const c = Math.cos(q.heading),
            s = Math.sin(q.heading);
          rim(
            polys.map((poly) => poly.map(({ x, y, z }) => ({ x: q.x + x * c - y * s, y: q.y + x * s + y * c, z }))),
            color,
            alpha,
          );
        } else if (p) rim(box(p.x, p.y, p.w, p.d, 0, t.lot.bay.asset.prop!.footprint.h), color, alpha);
        else if (item && id === n.group) rim(item.faces, color, alpha);
        else {
          const q = w.position(id);
          if (q) dot(ctx, project(q), color, 7);
        }
      };
      if (w.frame === 0 || w.tool === 'Erase') {
        ctx.setLineDash([5, 4]);
        for (const r of w.plan.rules) {
          const color =
            r.seam === 'hinge' ? '#65e2ff' : r.seam === 'weld' ? '#92ebb8' : r.seam === 'weak' ? '#ffac42' : '#d1abff';
          outline(r.target, color, 0.045);
          if (r.seam === 'hinge') {
            const q = w.position(r.target),
              dir = vector(r.direction ?? 'south');
            if (q) stroke(ctx, project(q), project({ x: q.x + dir.x * 0.75, y: q.y + dir.y * 0.75, z: q.z }), color);
          }
        }
        ctx.setLineDash([]);
      }
      const body = t.lot.bay.asset.vehicle;
      if (w.tool === 'Fracture' && body?.garage) {
        const a = body.garage;
        for (let i = 0; i < body.parts.length; i++) {
          const part = body.parts[i],
            zone = a.zones[i],
            kind = a.design.sectors[zone].softness;
          const color =
            kind === 'tin-can' ? '#ff7060' : kind === 'standard' && a.armor[zone] === 1 ? '#f5ba62' : '#66e2a2';
          const id = 'part:' + part.id;
          outline(id, color, 0.14);
          if (part.parent && (id === w.selected || id === this.hover)) {
            const from = w.position(id),
              to = w.position('part:' + part.parent);
            if (from && to) stroke(ctx, project(from), project(to), '#ffefb1');
          }
        }
      }
      if (w.selected && w.frame === 0) outline(w.selected, '#ffcf60');
      for (const key of this.stroke) outline(key, w.tool === 'Erase' ? '#ff8676' : '#74eabd');
      if (this.hover) outline(this.hover, w.tool === 'Erase' ? '#fc877a' : '#fffdee', 0.05);
      if (w.tool === 'Effects' && this.last) dot(ctx, this.last, this.hover ? '#82ffd3' : '#ff7676', 7);
      if (w.e.view.view.layers.effects)
        for (const c of w.plan.cues) {
          const q = this.point(c),
            target = w.parts.get(c.target)?.[0];
          if (!q || !target || target.floor > w.e.view.view.maxFloor) continue;
          if (w.frame && !t.run.moments.some((m) => m.cue === c.id && m.frame >= w.frame - 65)) continue;
          dot(ctx, project(q), c.id === w.cueId ? '#ffd26d' : '#7ae4ec', c.id === w.cueId ? 7 : 5);
        }
    }
    ctx.restore();
  }
}
