import { describe, it, expect } from 'vitest';
import { vehicleRenderGroups } from '../render/modularVehicle';
import { ParticlePool } from '../fx/particles';
import { blank, readMap, writeMap } from '../maps/document';
import { catalogFor, stamp, turned } from '../maps/layout';
import { compileMap } from '../maps/compile';
import type { BlockKind } from '../structure/blockPlan';
import { cashFor } from '../structure/cellCash';
import {
  categories,
  changeBlocks,
  Commands,
  editSource,
  newAsset,
  readAsset,
  newProp,
  props,
  stock,
  readSubject,
  source,
  stockCopy,
  writeAsset,
} from './documents';
import { painted, pieces, primitive, turn } from './parts';
import { createSubjectLot, createSmash, stepSmash } from './smash';
import { authoringSnippet } from './exporter';

const make = (kind: BlockKind, x: number, y: number, floor = 0) =>
  primitive(kind, x, y, floor, 'part-' + kind, 'table', 'rtu');
const lot = newAsset('Building', 'workshop-test');
const room = make('room', 1, 1);
const roof = { ...make('roof', 1, 1), w: 3, d: 3 };
const chair = make('prop', 2, 2);
const motor = { ...make('unit', 1, 1), weight: 'crushing' as const };
const demo = changeBlocks(lot, [room, chair, roof, motor]);

describe('Asset workshop', () => {
  for (const kind of categories)
    it('round trips ' + kind + ' through the renderer, export and shared map catalog', () => {
      const d = newAsset(kind, 'new-' + kind.toLowerCase());
      const raw = writeAsset(d),
        copy = readAsset(raw);
      expect(writeAsset(copy)).toBe(raw);
      const subject = readSubject(copy);
      expect(createSubjectLot(subject).bay.asset.id).toBe(d.kind + ':' + d.id);
      expect(catalogFor({ [d.kind + ':' + d.id]: copy }).has(d.kind + ':' + d.id)).toBe(true);
      expect(authoringSnippet(copy)).toContain('writeFile');
    });
  it('renders a new vehicle and a replacement body under the same draft ID', () => {
    const pickup = newAsset('Vehicle', 'custom-pickup');
    for (const draft of [pickup, editSource(pickup, (s) => (s.body = 'van'))]) {
      const v = createSubjectLot(readSubject(draft)).bay.vehicle!;
      expect(vehicleRenderGroups(v).length).toBeGreaterThan(0);
    }
  });
  it('accepts a blank ground plane and gives each composite part one stable identity', () => {
    expect(pieces(createSubjectLot(readSubject(lot)).bay.building!)).toEqual([]);
    const b = createSubjectLot(readSubject(demo)).bay.building!;
    expect(b.cells).toHaveLength(8);
    expect(b.floorTiles).toHaveLength(9);
    expect(b.roofs.filter((r) => r.block)).toHaveLength(9);
    expect(b.rooftop.at(-1)).toMatchObject({ heavy: true, mass: 10 });
    expect(b.fixtures.at(-1)?.kind).toBe('table');
    const all = pieces(b);
    expect(all.map((o) => o.p.id).sort()).toEqual([room.id, chair.id, roof.id, motor.id].sort());
    expect(all.filter((p) => p.unsupported)).toHaveLength(0);
  });
  it('finds an orphaned span and updates support after a bearing pillar is added or disabled', () => {
    const wall = make('wall', 3, 2, 1),
      post = make('pillar', 3, 2);
    const warning = (bearing?: boolean) => {
      const d = changeBlocks(lot, bearing === undefined ? [wall] : [wall, { ...post, bearing }]);
      const b = createSubjectLot(readSubject(d)).bay.building!;
      return !!pieces(b).find((o) => o.p.id === wall.id)?.unsupported;
    };
    expect(warning()).toBe(true);
    expect(warning(true)).toBe(false);
    expect(warning(false)).toBe(true);
  });
  it('can remix each built-in package under its own draft ID', () => {
    const failures: string[] = [];
    for (const { id } of stock)
      try {
        readSubject(stockCopy(id, 'new-' + id));
      } catch (error) {
        failures.push(id + ' ' + error);
      }
    for (const { id } of props)
      try {
        readSubject(newProp(id, 'new-prop'));
      } catch (error) {
        failures.push(id + ' ' + error);
      }
    expect(failures).toEqual([]);
  });
  it('coalesces a drag, cancels a partial gesture and clears redo only on a new commit', () => {
    const history = new Commands({ draft: lot, selected: '' });
    for (let cash = 3; cash <= 80; cash++)
      history.preview({ draft: changeBlocks(lot, [{ ...room, cash }]), selected: room.id });
    history.commit();
    expect(history.past).toHaveLength(1);
    history.undo();
    expect(history.now.draft).toEqual(lot);
    history.redo();
    expect(source(history.now.draft).blockPlan!.blocks[0].cash).toBe(80);
    history.undo();
    history.preview({ draft: demo, selected: motor.id });
    history.cancel();
    expect(history.future).toHaveLength(1);
    history.preview({ draft: demo, selected: room.id });
    history.commit();
    expect(history.future).toHaveLength(0);
  });
  it('retains extensions in the envelope, package and a painted part without passing them to the game', () => {
    const data = JSON.parse(writeAsset(demo));
    data.extra = { fork: 42 };
    const file = data.files['main.building.json'];
    file.extension = 'my extension';
    const original = file.blockPlan.blocks.find((p: { id: string }) => p.id === room.id);
    original.hint = 'inert';
    const read = readAsset(JSON.stringify(data));
    const p = pieces(createSubjectLot(readSubject(read)).bay.building!).find((o) => o.p.id === room.id)!.p;
    expect(p).not.toHaveProperty('hint');
    const saved = JSON.parse(writeAsset(changeBlocks(read, [painted(p, 'brick', 0)])));
    expect(saved.extra).toEqual(data.extra);
    expect(saved.files['main.building.json'].extension).toBe(file.extension);
    expect(saved.files['main.building.json'].blockPlan.blocks).toContainEqual(
      expect.objectContaining({ id: room.id, material: 'brick', hint: 'inert' }),
    );
  });
  it('rejects malformed dimensions, duplicate occupancy and non-package filenames', () => {
    expect(() => readSubject(changeBlocks(lot, [{ ...room, x: -1 }]))).toThrow();
    expect(() => readSubject(changeBlocks(lot, [room, make('pillar', 1, 1)]))).toThrow();
    expect(() => readSubject(editSource(lot, (s) => (s.w = 0)))).toThrow();
    expect(() => readAsset(writeAsset(lot).replace('main.building.json', '../other.building.json'))).toThrow();
    expect(() => readAsset(writeAsset(lot).replace('"schemaVersion": 1', '"schemaVersion": 2'))).toThrow();
  });
  it('paints, removes and restores a generated wall without changing the original building', () => {
    const base = stockCopy('porch-house', 'my-porch');
    const b = createSubjectLot(readSubject(base)).bay.building!;
    const p = pieces(b).find((o) => o.p.kind === 'wall')!.p;
    const after = changeBlocks(base, [{ ...painted(p, 'brick', 0), cash: 91 }]);
    const edited = createSubjectLot(readSubject(after)).bay.building!;
    const cell = edited.grid[p.floor][p.x][p.y];
    expect(cell.material).toBe('brick');
    expect(cashFor(cell, 'breach')).toBe(91);
    expect(createSubjectLot(readSubject(changeBlocks(after, [], [p.id]))).bay.building!.cells).toHaveLength(
      b.cells.length - 1,
    );
    expect(source(base).blockPlan!.blocks).toHaveLength(0);
  });
  it('steps the isolated physics, awards salvage and resets from pristine data', () => {
    const wall = { ...make('wall', 0, 3), w: 8 };
    const draft = changeBlocks(lot, [wall]);
    const subject = readSubject(draft),
      before = JSON.stringify(subject);
    const run = createSmash(subject),
      fx = new ParticlePool();
    for (let i = 0; i < 240; i++) stepSmash(run, { throttle: 1, steer: 0, blade: true }, fx);
    expect(run.ticks).toBe(240);
    expect(run.cash).toBeGreaterThan(0);
    expect(JSON.stringify(subject)).toBe(before);
    expect(createSmash(subject).lot.bay.building!.cells.every((c) => c.state === 'intact')).toBe(true);
    expect(turn(wall)).toMatchObject({ w: 1, d: 8, turn: 1 });
  });
  it('keeps a remixed house aligned with the original map stamp', () => {
    const d = stockCopy('porch-house', 'remixed-porch');
    const catalog = catalogFor({ 'building:remixed-porch': d });
    for (let turn = 0; turn < 4; turn++) {
      const at = { x: 14.55, y: 22.35 };
      const original = stamp(catalog.get('building:porch-house')!, at, turn);
      const copy = stamp(catalog.get('building:remixed-porch')!, at, turn);
      expect(copy).toEqual({ ...original, assetId: 'building:remixed-porch' });
    }
  });
  it('stamps at the authored pivot and rotates around it without drifting', () => {
    const d = editSource(demo, (s) => (s.blockPlan!.origin = { x: 2, y: 1 }));
    const key = 'building:' + d.id;
    const asset = catalogFor({ [key]: d }).get(key)!;
    const point = { x: 28, y: 25 },
      start = stamp(asset, point);
    let pose = start;
    for (let i = 1; i <= 4; i++) {
      pose = turned(pose, asset);
      expect(pose).toEqual(stamp(asset, point, i % 4));
    }
    expect(pose).toEqual(start);
  });
  it('drops unsupported roof panels and pays for heavy equipment only once', () => {
    const subject = readSubject(changeBlocks(lot, [roof, motor]));
    const session = createSmash(subject),
      fx = new ParticlePool(),
      b = session.lot.bay.building!;
    const idle = { throttle: 0, steer: 0, blade: false };
    for (let i = 0; i < 150; i++) stepSmash(session, idle, fx);
    expect(b.roofs.every((r) => r.state === 'gone')).toBe(true);
    expect(b.rooftop[0].state).toBe('gone');
    expect(session.cash).toBeGreaterThanOrEqual(9 * roof.cash + motor.cash);
    const last = session.cash;
    for (let i = 0; i < 10; i++) stepSmash(session, idle, fx);
    expect(session.cash).toBe(last);
  });
  it('keeps rotated authored roofs and equipment in an embedded playable map', () => {
    const map = blank(32),
      key = 'building:' + demo.id;
    map.assets = { [key]: demo };
    const entry = catalogFor(map.assets).get(key)!;
    map.objects.example = { assetId: key, x: 14, y: 10, w: entry.d, d: entry.w, turn: 1 };
    const play = compileMap(readMap(writeMap(map)));
    const b = play.town.buildings[0];
    expect([b.w, b.d]).toEqual([6, 8]);
    expect(b.roofs.filter((r) => r.block)).toHaveLength(9);
    expect(b.rooftop.at(-1)?.axis).toBe('y');
  });
});
