import { FLOOR_Z } from '../../game/constants';
import {
  TILE,
  centre,
  indexAt,
  intersects,
  tilePoint,
  type Point,
  type Piece,
  type Box,
  type Pin,
} from '../../maps/document';
import { brush, eraseObject, lots, paint, place, placement, stamp, stroke, tileBox } from '../../maps/layout';
import { pick, Pictures } from './pictures';
import type { Editor } from './editor';
import { anchor, plan, selection, whole } from './neighborhood';

const colors = {
  grass: '#8cc76a',
  dirt: '#b58457',
  sand: '#f0d18e',
  asphalt: '#656b72',
  concrete: '#dfd5b8',
  wash: '#c5946c',
  water: '#4cb6de',
};
const green = '#64f3a1',
  red = '#ff634d',
  amber = '#ffbf42';
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const path = (ctx: CanvasRenderingContext2D, points: Point[], color: string, width = 1, opacity = 0.28) => {
  ctx.beginPath();
  for (const p of points) ctx.lineTo(p.x, p.y);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.globalAlpha = opacity;
  ctx.fill();
  ctx.globalAlpha = 1;
  if (width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
};
const pinStyle = {
  spawn: ['▶', '#ffd263'],
  demolish: ['◎', '#f36c46'],
  protect: ['◆', '#78d7b6'],
  note: ['≡', '#c5dcf7'],
  hazard: ['!', '#fb9d68'],
};
type Gesture = {
  start: Point;
  world: Point;
  last: Point;
  hit: string;
  pan: boolean;
  drag: boolean;
  lower: boolean;
  flatten: boolean;
  multi: boolean;
};
const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v));

export function bindCanvas(e: Editor, pictures: Pictures) {
  const v = e.view,
    c = v.overlay,
    ctx = v.pen;
  const pointers = new Map<number, Point>();
  let gesture: Gesture | undefined,
    pointer: Point | undefined,
    hover = '',
    space = false,
    alt = false,
    catalogDrag = false,
    edge = 0;
  let pinch: { mid: Point; gap: number } | undefined, rotating: Point | undefined;
  let marks = new Set<string>(),
    erased = new Set<string>(),
    pieces: Piece[] = [];
  let pulse: { start: number; p: Point } | undefined;
  const enabled = () => c.isConnected && !e.playing && !e.inLibrary;
  const within = (p: Point) => p.x >= 0 && p.y >= 0 && p.x < e.doc.size * TILE && p.y < e.doc.size * TILE;
  function badgePoint(p: Pin) {
    const b = e.scene.buildings.get(p.target ?? '');
    const pos = v.screen(
      p,
      b ? b.elev + Math.min(v.renderer.debug.maxFloor + 1, b.floors) * FLOOR_Z + 1 : v.altitude(p),
    );
    return { x: pos.x, y: pos.y - 18 };
  }
  function hitAt(p: Point) {
    if (e.tool === 'Select' || e.tool === 'Erase') {
      for (const [id, pin] of Object.entries(e.doc.pins).reverse()) if (dist(p, badgePoint(pin)) <= 15) return id;
    }
    return pick(e, p);
  }
  function tile(o: Box, color: string, width = 1, alpha = 0.27, z?: number) {
    const { x, y, w, d } = o;
    const pts = [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + d },
      { x, y: y + d },
    ].map((p) => v.screen(p, z));
    path(ctx, pts, color, width, alpha);
    return pts;
  }
  function caption(at: Point, text: string, color = '#fff7dc') {
    ctx.save();
    ctx.font = '600 12px system-ui';
    const w = ctx.measureText(text).width + 20;
    const x = Math.max(6, Math.min(c.width - w - 6, at.x + 14)),
      y = Math.min(c.height - 38, Math.max(8, at.y - 37));
    ctx.fillStyle = '#142321f2';
    ctx.beginPath();
    ctx.roundRect(x, y, w, 27, 7);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.fillText(text, x + 10, y + 18);
    ctx.restore();
  }
  function disc(p: Point, text: string, color: string, turn = 0) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = '#11221f';
    ctx.strokeStyle = '#11221f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, 11.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(turn);
    ctx.fillStyle = '#10201f';
    ctx.font = 'bold 16px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }
  function rim(id: string, color: string, dash = false) {
    const o = e.layout.objects[id];
    if (!o) return;
    const a = e.catalog.get(o.assetId),
      b = e.scene.buildings.get(id);
    const z = b?.elev ?? v.altitude(centre(o));
    const h = b ? Math.min(b.floors, v.renderer.debug.maxFloor + 1) * FLOOR_Z : (a?.prop?.footprint.h ?? 1.6);
    const bottom = tile(o, color, 1.5, 0.09, z);
    const top = bottom.map((p) => ({ x: p.x, y: p.y - h * 14 * v.camera.zoom }));
    ctx.save();
    if (dash) ctx.setLineDash([5, 4]);
    path(ctx, [top[0], top[1], bottom[1], bottom[2], bottom[3], top[3]], color, 2, color === red ? 0.26 : 0.045);
    ctx.restore();
  }
  function cursorPiece(at: Point) {
    const moved = e.tool === 'Select' && gesture?.drag ? e.layout.objects[gesture.hit] : undefined;
    const asset = e.catalog.get(moved?.assetId ?? e.asset);
    if (!asset) return;
    let point = at;
    if (moved && gesture) {
      const mid = centre(moved);
      point = { x: mid.x + at.x - gesture.world.x, y: mid.y + at.y - gesture.world.y };
    }
    return { ...moved, ...stamp(asset, point, moved?.turn ?? e.turn, alt || !e.snap) };
  }
  function ghost(o: Piece, except = '') {
    const test = placement(e.layout, o, except);
    const blocked =
      test.blocked || (pieces.some((p) => (p.x !== o.x || p.y !== o.y) && intersects(p, o)) ? 'Already stamped' : '');
    const color = blocked ? red : test.flatten ? amber : green;
    const p = v.screen(o),
      a = e.catalog.get(o.assetId);
    if (a) {
      const art = pictures.get(a, o.turn),
        s = v.camera.zoom;
      if (art) {
        ctx.globalAlpha = 0.73;
        const shift = a.vehicle ? v.screen(centre(o)) : p;
        ctx.drawImage(art.image, shift.x + art.x * s, shift.y + art.y * s, art.w * s, art.h * s);
        ctx.globalAlpha = 1;
      }
    }
    tile(o, color, 2, 0.32);
    if (pointer && (blocked || test.flatten)) caption(pointer, blocked || 'Levels this lot', color);
  }
  function previewBlock(at: Point) {
    const b = e.block!;
    const rect = anchor(b, at);
    const check = plan(e.doc, e.layout, e.local, b, rect);
    const color = check.blocked ? red : check.replaces ? amber : green;
    tile(rect, color, 2.5, 0.3);
    for (const [k, t] of Object.entries(b.tiles)) {
      const cell = tileBox(k);
      tile(
        { ...cell, x: cell.x + rect.x, y: cell.y + rect.y },
        t.road ? '#34474a' : t.rail ? '#a8a4a0' : colors[t.cover ?? 'grass'],
        0,
        0.76,
      );
    }
    const pieces = Object.values(b.objects).sort((a, b) => a.x + a.y - b.x - b.y);
    for (const o of pieces) {
      const q = { ...o, x: o.x + rect.x, y: o.y + rect.y };
      tile(q, color, 1, 0.48);
      const asset = e.catalog.get(o.assetId);
      if (asset && pieces.length <= 40) {
        const art = pictures.get(asset, o.turn);
        if (art) {
          const p = v.screen(asset.vehicle ? centre(q) : q);
          const s = v.camera.zoom;
          ctx.globalAlpha = 0.81;
          ctx.drawImage(art.image, p.x + art.x * s, p.y + art.y * s, art.w * s, art.h * s);
          ctx.globalAlpha = 1;
        }
      }
    }
    for (const pin of Object.values(b.pins))
      disc(v.screen({ x: rect.x + pin.x, y: rect.y + pin.y }), ...(pinStyle[pin.kind] as [string, string]));
    const label =
      check.blocked ?? (check.replaces ? 'Replaces terrain · ' + b.name : b.name + ' · ' + b.cols + '×' + b.rows);
    caption(v.screen({ x: rect.x, y: rect.y }), label, color);
  }
  function zoneAt(at: Point) {
    if (!gesture) return [];
    const a = tileBox(indexAt(gesture.world)),
      b = tileBox(indexAt(at));
    const rect = {
      x: Math.min(a.x, b.x),
      y: Math.min(a.y, b.y),
      w: Math.abs(b.x - a.x) + TILE,
      d: Math.abs(b.y - a.y) + TILE,
    };
    return lots(
      e.layout,
      rect,
      e.zone,
      Math.floor(gesture.world.x) * 2048 + Math.floor(gesture.world.y),
      e.doc.rules.biome,
    );
  }
  function eligible(id: string) {
    const o = e.layout.objects[id];
    if (e.doc.pins[id]) return e.filter === 'All' && e.doc.pins[id].kind !== 'spawn';
    return (
      o &&
      (e.filter === 'All' ||
        (e.filter === 'Buildings' && e.scene.buildings.has(id)) ||
        (e.filter === 'Props' && !e.scene.buildings.has(id)))
    );
  }
  function routePoint(at: Point) {
    const p = tilePoint(indexAt(at));
    if (e.layout.tiles[indexAt(p)]?.[e.route]) return p;
    const near = [
      [-TILE, 0],
      [TILE, 0],
      [0, TILE],
      [0, -TILE],
    ].map(([x, y]) => ({ x: p.x + x, y: p.y + y }));
    return near.find((q) => e.layout.tiles[indexAt(q)]?.[e.route] && dist(q, at) < 1.4) ?? p;
  }
  function shape(at: Point) {
    if (e.tool === 'Routes') return stroke(routePoint(gesture?.world ?? at), routePoint(at), true);
    return brush(e.layout, at, e.size, e.shape);
  }
  v.decorate = () => {
    rotating = undefined;
    const at = pointer && v.ground(pointer),
      n = e.doc.size * TILE;
    ctx.save();
    ctx.lineJoin = 'round';
    if (
      e.grid ||
      e.tool === 'Capture' ||
      (at && (e.tool === 'Terrain' || e.tool === 'Height' || e.tool === 'Routes'))
    ) {
      ctx.strokeStyle = '#ffffe543';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      for (let i = 0; i <= n; i += TILE)
        for (const axis of [true, false])
          for (let j = 0; j <= n; j += TILE) {
            const p = v.screen(axis ? { x: i, y: j } : { x: j, y: i });
            if (j) ctx.lineTo(p.x, p.y);
            else ctx.moveTo(p.x, p.y);
          }
      ctx.stroke();
    }
    const edgePoints = tile({ x: 0, y: 0, w: n, d: n }, '#fff2c4', 1.4, 0);
    ctx.beginPath();
    ctx.rect(0, 0, c.width, c.height);
    ctx.moveTo(edgePoints[0].x, edgePoints[0].y);
    for (const p of edgePoints.slice(1)) ctx.lineTo(p.x, p.y);
    ctx.closePath();
    ctx.fillStyle = '#0b222280';
    ctx.fill('evenodd');
    if (e.reach) for (const p of e.diagnostic.reachable) tile(tileBox(indexAt(p)), green, 0, 0.29);
    if (e.paths)
      for (const seg of e.scene.town.network.segments) {
        path(
          ctx,
          seg.points.map((p) => v.screen(p)),
          amber,
          2,
          0,
        );
      }
    if (e.piece) {
      rim(e.selected, amber);
      const pos = v.screen({ x: e.piece.x + e.piece.w, y: e.piece.y });
      rotating = { x: pos.x + 18, y: pos.y };
      disc(rotating, '↻', amber);
    }
    for (const [id, p] of Object.entries(e.doc.pins)) {
      const pos = badgePoint(p);
      const [text, color] = pinStyle[p.kind];
      ctx.strokeStyle = '#1a2723';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      ctx.lineTo(pos.x, pos.y + 17);
      ctx.stroke();
      if (id === e.selected) {
        ctx.strokeStyle = 'white';
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 16, 0, Math.PI * 2);
        ctx.stroke();
      }
      const q = ((p.turn ?? 0) * Math.PI) / 2;
      disc(
        pos,
        text,
        erased.has(id) ? red : color,
        p.kind === 'spawn' ? Math.atan2(0.5 * (Math.sin(q) + Math.cos(q)), Math.cos(q) - Math.sin(q)) : 0,
      );
    }
    for (const id of erased) rim(id, red);
    for (const k of marks)
      tile(tileBox(k), e.tool === 'Erase' ? red : e.tool === 'Height' ? amber : colors[e.surface], 0, 0.68);
    for (const o of pieces) tile(o, green, 1, 0.65);
    if (e.tool === 'Capture' && !pinch && !gesture?.pan) {
      const rect = at && gesture ? selection(gesture.world, at, e.doc.size) : e.selection;
      if (rect) {
        tile(rect, green, 2, 0.22);
        let count = 0;
        for (const [id, o] of Object.entries(e.layout.objects))
          if (whole(rect, o)) {
            count++;
            rim(id, green);
          }
        caption(pointer ?? v.screen(rect), rect.w / TILE + ' × ' + rect.d / TILE + '  ·  ' + count + ' objects');
      } else if (at && within(at)) tile(tileBox(indexAt(at)), green);
    }
    if (e.tool === 'Stamp' && e.aim && e.block && !pinch && !gesture?.pan) previewBlock(e.aim);
    if (gesture?.pan || pinch || !at || !pointer) {
      ctx.restore();
      return;
    }
    const obj = e.layout.objects[hover];
    if (e.tool === 'Select' && gesture?.drag && gesture.hit) {
      const moved = cursorPiece(at);
      if (e.layout.objects[gesture.hit] && moved) ghost(moved, gesture.hit);
      else if (e.doc.pins[gesture.hit]) disc(pointer, pinStyle[e.doc.pins[gesture.hit].kind][0], amber);
    } else if (e.tool === 'Select' && hover) {
      if (hover !== e.selected) rim(hover, 'white');
      if (hover !== e.selected)
        caption(pointer, e.label(hover) + (obj ? '   $' + (e.scene.values.get(hover) ?? 0) : ''));
    } else if (e.tool === 'Assets' && e.drawer !== 'catalog') {
      const next = cursorPiece(at);
      if (next) ghost(next);
    } else if (e.tool === 'Pins') {
      const blocked = ['demolish', 'protect'].includes(e.pin) && !e.scene.buildings.has(hover);
      if (obj) rim(hover, blocked ? red : green, true);
      disc(pointer, pinStyle[e.pin][0], blocked ? red : pinStyle[e.pin][1]);
    } else if (e.tool === 'Erase') {
      if (eligible(hover)) rim(hover, red);
      else if (within(at)) tile(tileBox(indexAt(at)), red, 1.5, 0.38);
    } else if (e.tool === 'Zone' && gesture) {
      const rect = zoneAt(at);
      path(
        ctx,
        [gesture.world, { x: at.x, y: gesture.world.y }, at, { x: gesture.world.x, y: at.y }].map((p) => v.screen(p)),
        green,
        1.5,
        0.1,
      );
      for (const o of rect) tile(o, green, 1.5, 0.4);
      caption(pointer, rect.length + ' objects');
    } else if (within(at) && ['Terrain', 'Height', 'Routes'].includes(e.tool)) {
      const color = e.tool === 'Terrain' ? colors[e.surface] : amber;
      for (const k of shape(at)) tile(tileBox(k), color, 1, 0.45);
      if (e.tool === 'Height') {
        const mode = gesture ? (gesture.flatten ? 'Flatten' : gesture.lower ? 'Lower' : 'Raise') : e.sculpt;
        disc(pointer, mode === 'Raise' ? '↑' : mode === 'Lower' ? '↓' : '=', amber);
      }
    }
    if (pulse) {
      const t = (performance.now() - pulse.start) / 310;
      if (t >= 1) pulse = undefined;
      else {
        const p = v.screen(pulse.p);
        ctx.globalAlpha = 1 - t;
        ctx.fillStyle = '#f3d69b';
        for (let i = 0; i < 13; i++) {
          ctx.beginPath();
          ctx.arc(
            p.x + Math.cos(i * 2.4) * t * 55,
            p.y + Math.sin(i * 2.4) * t * 24 - 8 * t,
            4 * (1 - t),
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
        requestAnimationFrame(() => {
          if (enabled()) v.redrawOverlay();
        });
      }
    }
    ctx.restore();
  };
  function update(at: Point) {
    const g = gesture;
    if (!g || !pointer) return;
    if (e.tool === 'Stamp') e.aim = at;
    if (e.tool === 'Terrain' || e.tool === 'Height') {
      if (e.shape === 'fill' && marks.has(indexAt(at))) return;
      const cells = e.shape === 'fill' ? [indexAt(at)] : stroke(g.last, at);
      for (const k of cells) for (const id of shape(tilePoint(k))) marks.add(id);
    } else if (e.tool === 'Erase') {
      if (eligible(hover)) erased.add(hover);
      if (e.filter === 'Roads' || e.filter === 'All')
        for (const k of stroke(g.last, at)) if (e.layout.tiles[k]?.road || e.layout.tiles[k]?.rail) marks.add(k);
    } else if (e.tool === 'Assets' && g.multi) {
      const o = cursorPiece(at);
      if (o && !placement(e.layout, o).blocked && !pieces.some((p) => intersects(p, o))) pieces.push(o);
    }
    g.last = at;
  }
  function finish(g: Gesture, at: Point, touch = false) {
    if (g.pan) return;
    if (e.tool === 'Capture') {
      if (!within(g.world) && !within(at)) {
        e.message('Start your selection on the map.');
        return;
      }
      e.keepSelection(selection(g.world, at, e.doc.size));
      return;
    }
    if (e.tool === 'Stamp') {
      e.aim = at;
      if (!touch) e.stampAt();
      return;
    }
    if (e.tool === 'Select') {
      const o = e.layout.objects[g.hit],
        p = e.doc.pins[g.hit];
      if (g.drag && o) {
        const next = cursorPiece(at);
        if (next)
          e.change('move', (d) => {
            const msg = place(d, e.layout, g.hit, next);
            if (msg) e.message(msg);
          });
      } else if (g.drag && p && within(at)) {
        const onto = pointer ? pick(e, pointer) : '';
        e.change('move pin', (d) => {
          const pin = d.pins[g.hit];
          if (pin.target) {
            if (e.scene.buildings.has(onto)) Object.assign(pin, centre(e.layout.objects[onto]), { target: onto });
            else e.message('Drop on a building.');
          } else Object.assign(pin, tilePoint(indexAt(at)));
        });
      }
      e.select(g.hit);
    } else if (e.tool === 'Assets') {
      const one = cursorPiece(at);
      if (!one) return;
      const batch = g.multi ? pieces : [one];
      let id = '';
      const ok = e.change('place', (d) => {
        for (const o of batch) {
          id = e.id('item');
          const reason = place(d, e.layout, id, o);
          if (reason) e.message(reason);
        }
      });
      if (ok) {
        pulse = { start: performance.now(), p: centre(one) };
        if (!g.multi) e.select(id);
      }
    } else if (e.tool === 'Pins' && within(at)) {
      const p = tilePoint(indexAt(at));
      if (
        e.pin === 'hazard' &&
        !e.layout.tiles[indexAt(p)]?.road &&
        Math.min(p.x, p.y, e.doc.size * TILE - p.x, e.doc.size * TILE - p.y) > TILE
      ) {
        e.message('Drop on a road or town edge.');
        return;
      }
      e.pinAt(p, hover);
    } else if (e.tool === 'Erase') {
      e.change('erase', (d) => {
        for (const id of erased)
          if (d.pins[id]) delete d.pins[id];
          else eraseObject(d, id);
        for (const k of marks) paint(d, k, { rail: false, road: false });
      });
    } else if (e.tool === 'Routes') {
      const keys = shape(at).filter((k) => within(tilePoint(k)));
      const affected = Object.entries(e.layout.objects).filter(([, o]) =>
        keys.some((k) => {
          const p = tilePoint(k);
          return p.x + 1.5 > o.x && p.x - 1.5 < o.x + o.w && p.y + 1.5 > o.y && p.y - 1.5 < o.y + o.d;
        }),
      );
      if (affected.some(([id]) => e.scene.buildings.has(id))) {
        e.message('Move the building in the way first.');
        return;
      }
      e.change('draw ' + e.route, (d) => {
        for (const [id, o] of affected) {
          if (e.route === 'road' && e.catalog.get(o.assetId)?.vehicle) continue;
          eraseObject(d, id);
        }
        for (const k of keys) paint(d, k, { [e.route]: true });
      });
    } else if (e.tool === 'Zone') {
      const batch = zoneAt(at);
      if (!batch.length) e.message('Drag a larger area on clear land.');
      else
        e.change('fill zone', (d) => {
          for (const o of batch) place(d, e.layout, e.id('item'), o);
        });
    } else {
      const start = e.layout.tiles[indexAt(g.world)]?.height ?? 0;
      e.change(e.tool === 'Height' ? 'sculpt' : 'paint', (d) => {
        for (const k of marks) {
          const h = e.layout.tiles[k]?.height ?? 0;
          paint(
            d,
            k,
            e.tool === 'Terrain'
              ? { cover: e.surface }
              : { height: g.flatten ? start : Math.max(-6, Math.min(12, h + (g.lower ? -1 : 1))) },
          );
        }
      });
    }
  }
  function local(ev: MouseEvent) {
    const rect = c.getBoundingClientRect();
    return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  }
  function clear() {
    gesture = undefined;
    catalogDrag = false;
    marks = new Set();
    erased = new Set();
    pieces = [];
    cancelAnimationFrame(edge);
  }
  function cancel() {
    clear();
    pointer = undefined;
    hover = '';
    pointers.clear();
    pinch = undefined;
    space = false;
    alt = false;
    if (enabled()) v.redrawOverlay();
  }
  function pan(dx: number, dy: number) {
    v.camera.x -= dx / v.camera.zoom;
    v.camera.y -= dy / v.camera.zoom;
  }
  function edgePan() {
    if (!enabled() || !pointer || (!catalogDrag && (!gesture || gesture.pan))) return;
    const speed = (x: number, n: number) =>
      x < 32 ? clamp((32 - x) / 4, 9) : x > n - 32 ? -clamp((x - n + 32) / 4, 9) : 0;
    const dx = speed(pointer.x, c.width),
      dy = speed(pointer.y, c.height);
    if ((dx || dy) && (catalogDrag || gesture?.drag)) {
      pan(dx, dy);
      update(v.ground(pointer));
      v.draw();
    }
    edge = requestAnimationFrame(edgePan);
  }
  const two = () => {
    const [a, b] = [...pointers.values()];
    return { mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, gap: Math.max(1, dist(a, b)) };
  };
  c.oncontextmenu = (ev) => ev.preventDefault();
  c.onpointerdown = (ev) => {
    if (!enabled()) return;
    ev.preventDefault();
    c.focus();
    v.cancelTween();
    const p = local(ev);
    pointers.set(ev.pointerId, p);
    c.setPointerCapture(ev.pointerId);
    if (pointers.size >= 2) {
      clear();
      pinch = two();
      pointer = undefined;
      v.redrawOverlay();
      return;
    }
    if (e.drawer === 'catalog') {
      e.select();
      return;
    }
    if (rotating && dist(p, rotating) < 17) {
      e.rotate();
      return;
    }
    alt = ev.altKey;
    pointer = p;
    hover = hitAt(p);
    const at = v.ground(p);
    gesture = {
      start: p,
      last: at,
      world: at,
      hit: hover,
      pan: space || ev.button === 1 || (ev.button === 2 && e.tool !== 'Height'),
      drag: false,
      lower: e.sculpt === 'Lower' || ev.button === 2,
      flatten: e.sculpt === 'Flatten' || ev.shiftKey,
      multi: e.lock || ev.shiftKey,
    };
    if (!gesture.pan) {
      update(at);
      edgePan();
    }
    v.redrawOverlay();
  };
  c.onpointermove = (ev) => {
    if (!enabled()) return;
    const p = local(ev),
      prev = pointers.get(ev.pointerId);
    if (prev) pointers.set(ev.pointerId, p);
    if (pinch) {
      if (pointers.size >= 2) {
        const next = two();
        pan(next.mid.x - pinch.mid.x, next.mid.y - pinch.mid.y);
        v.zoomAt(next.mid, next.gap / pinch.gap);
        pinch = next;
      }
      return;
    }
    if (gesture?.pan && prev) {
      pan(p.x - prev.x, p.y - prev.y);
      v.draw();
      return;
    }
    pointer = p;
    alt = ev.altKey;
    hover = hitAt(p);
    if (e.tool === 'Stamp') e.aim = v.ground(p);
    if (gesture) {
      gesture.drag ||= dist(p, gesture.start) > 5;
      update(v.ground(p));
    }
    v.redrawOverlay();
  };
  c.onpointerup = (ev) => {
    pointers.delete(ev.pointerId);
    if (pinch) {
      if (!pointers.size) pinch = undefined;
      return;
    }
    if (!enabled() || !gesture) return;
    pointer = local(ev);
    hover = hitAt(pointer);
    const at = v.ground(pointer);
    if (!gesture.pan) update(at);
    finish(gesture, at, ev.pointerType === 'touch');
    clear();
    if (ev.pointerType === 'touch') {
      pointer = undefined;
      hover = '';
    }
    v.redrawOverlay();
  };
  c.onpointercancel = cancel;
  c.onpointerleave = () => {
    if (!gesture) {
      pointer = undefined;
      hover = '';
      v.redrawOverlay();
    }
  };
  c.onwheel = (ev) => {
    if (enabled()) {
      ev.preventDefault();
      v.zoomAt(local(ev), Math.exp(-ev.deltaY * 0.0016));
    }
  };
  c.ondragover = (ev) => {
    if (!enabled() || !ev.dataTransfer?.types.includes('application/x-pd-asset')) return;
    ev.preventDefault();
    pointer = local(ev);
    if (!catalogDrag) {
      catalogDrag = true;
      edgePan();
    }
    v.redrawOverlay();
  };
  c.ondragleave = () => {
    if (catalogDrag) cancel();
  };
  window.addEventListener('dragend', () => {
    if (catalogDrag) cancel();
  });
  c.ondrop = (ev) => {
    ev.preventDefault();
    const id = ev.dataTransfer?.getData('application/x-pd-asset');
    if (!enabled() || !id || !e.catalog.has(id)) return;
    clear();
    e.choose(id);
    pointer = local(ev);
    const at = v.ground(pointer);
    finish(
      {
        start: pointer,
        world: at,
        last: at,
        hit: '',
        pan: false,
        drag: false,
        lower: false,
        flatten: false,
        multi: false,
      },
      at,
    );
    pointer = undefined;
    v.redrawOverlay();
  };
  window.addEventListener('blur', cancel);
  window.addEventListener('keydown', (ev) => {
    if (!enabled()) return;
    const target = ev.target instanceof Element ? ev.target : undefined;
    const field = target?.closest<HTMLElement>('input,textarea,select');
    if (field && ev.key !== 'Escape' && !((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's')) return;
    const k = ev.key.toLowerCase(),
      mod = ev.ctrlKey || ev.metaKey;
    if (mod && k === 's') {
      ev.preventDefault();
      field?.blur();
      cancel();
      if (!ev.repeat) e.saveMap(ev.shiftKey);
      return;
    }
    if (!mod && k === 'enter' && e.tool === 'Stamp' && ev.target === c) {
      ev.preventDefault();
      e.stampAt();
      return;
    }
    if (k === 'escape') {
      ev.preventDefault();
      field?.blur();
      cancel();
      e.select();
      c.focus();
      return;
    }
    if (mod && (k === 'z' || k === 'y')) {
      ev.preventDefault();
      cancel();
      e.undo(k === 'y' || ev.shiftKey);
      return;
    }
    if (mod) return;
    if (k === ' ') {
      if (target?.closest('button,a,summary')) return;
      ev.preventDefault();
      space = true;
    }
    if (k === 'alt') alt = true;
    if (k === 'r' && !ev.repeat) e.rotate();
    if (k === 'g') v.fit();
    if (k === 'delete' || k === 'backspace') e.remove();
    if (k === 'i' && pointer) {
      const o = e.layout.objects[hover];
      if (o) e.choose(o.assetId);
      else {
        e.surface = e.layout.tiles[indexAt(v.ground(pointer))]?.cover ?? 'grass';
        e.mode('Terrain');
      }
    }
  });
  window.addEventListener('keyup', (ev) => {
    if (ev.key === ' ') space = false;
    if (ev.key === 'Alt') alt = false;
  });
  return cancel;
}
