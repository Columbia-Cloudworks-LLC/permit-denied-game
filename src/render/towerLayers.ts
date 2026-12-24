import type { Building } from '../structure/types';
import type { WallSpan } from './buildingSurfaces';
import type { BuildingVisit, Cmd, CullBox } from './WorldRenderer';
import { cutawayFade, pieceHidesDozer, wallCanFade } from './occlusion';

interface Layer {
  key: string;
  tick: number;
  commands: Cmd[];
  boxes: CullBox[];
  walls: WallSpan[];
}

// A normal near pass computes the exact set of walls and furnishings.
// Keep it only when every span is visible, whole and opaque. The small
// cutaway tests still run at the current position, even on a cache hit.
export class TowerLayers {
  private entries = new Map<Building, Layer>();
  private tick = -1;

  // A stationary camera can bypass draw() for many frames through the
  // complete near-building cache. Its opaque layers are still current.
  keep(tick: number, building: Building) {
    const hit = this.entries.get(building);
    if (hit && hit.tick === tick - 1) hit.tick = tick;
  }

  draw(tick: number, key: string, visit: BuildingVisit, walls: WallSpan[], cmds: Cmd[],
       visible: (box: CullBox) => boolean, build: (v: BuildingVisit) => void) {
    const { b, frame } = visit;
    // Don't retain every interior visited on a long drive. Only adjacent
    // frames can share the result of a fade query.
    if (this.tick !== tick) {
      this.tick = tick;
      for (const [id, layer] of this.entries) if (layer.tick < tick - 1) this.entries.delete(id);
    }
    const hit = this.entries.get(b);
    if (hit && hit.tick === tick - 1 && hit.key === key && hit.walls === walls && this.matches(hit, visit, visible)) {
      hit.tick = tick;
      frame.visible += hit.commands.length;
      cmds.push(...hit.commands);
      return;
    }
    this.entries.delete(b);
    const start = cmds.length;
    const boxes: CullBox[] = [];
    let opaque = true;
    const observe: BuildingVisit = {
      ...visit,
      fadeBox: (k, x, y, w, d, z0, z1) => {
        const a = visit.fadeBox(k, x, y, w, d, z0, z1);
        if (a !== 1) opaque = false;
        if (opaque) boxes.push({x,y,w,d,z0,z1});
        return a;
      },
    };
    build(observe);
    if (!opaque || !visit.fades.settled || cmds.length - start < walls.length) return;
    // Never cache a culled or split wall. The live painter emits one
    // keyed wall per intact span, before any interior commands.
    const commands = cmds.slice(start);
    let count = 0;
    for (const c of commands) {
      if (!c.key || c.activity || c.movingShade || (c.paintAlpha ?? 1) !== 1 || c.mobile) return;
      if (c.key.includes(':wall:')) {
        if (!c.cull || !c.fixedPose) return;
        count++;
      }
    }
    if (count !== walls.length) return;
    for (let i=0; i<count; i++) {
      const c = commands[i]!, w = walls[i]!;
      const name = `building:${b.id}:wall:${w.dir}:${w.floor}:${w.gx0}:${w.gy0}:${w.gx1}:${w.gy1}`;
      if (!c.cull || (c.key !== name && c.key !== name + ':t') || wallCanFade(b, w, frame.dozer)) return;
    }
    // Stamping and grade projection happen later on these same commands.
    // Store their results once under this exact paint/geometry key.
    for (const c of commands) c.layerPiece = true;
    this.entries.set(b, { key, tick, commands, walls, boxes });
  }

  private matches(hit: Layer, { b, frame }: BuildingVisit, visible: (box: CullBox) => boolean) {
    const player = frame.dozer;
    let hidden = frame.occluded;
    for (let i=0; i<hit.walls.length + hit.boxes.length; i++) {
      let box: CullBox;
      if (i < hit.walls.length) {
        box = hit.commands[i]!.cull!;
        if (!visible(box) || wallCanFade(b, hit.walls[i]!, player)) return false;
      } else box = hit.boxes[i-hit.walls.length]!;
      const { x,y,w,d,z0,z1 } = box;
      if (cutawayFade(player,b,x,y,w,d,z0,z1) !== 1) return false;
      if (!hidden && pieceHidesDozer(player,x,y,w,d,z0,z1)) hidden = true;
    }
    // Commit occlusion only after all queries agree. An unsuccessful
    // probe must not touch the live fade state or the visible count.
    frame.occluded = hidden;
    return true;
  }
}
