// @vitest-environment happy-dom
import { GraphicsContextRenderData, Pool } from "pixi.js";
import { expect, it } from "vitest";
import { trimIdleDrawings } from "./graphicsCapacity";

const options = { maxTextures: 8 };

it("keeps ordinary drawings in stack order and leaves checked-out batches alone", () => {
  const pool = new Pool(GraphicsContextRenderData);
  const active = pool.get(options);
  active.batcher.ensureAttributeBuffer(50000);
  const first = pool.get(options), second = pool.get(options);
  first.batcher.ensureAttributeBuffer(8192);
  second.batcher.ensureIndexBuffer(8000);
  pool.return(first);
  pool.return(second);
  trimIdleDrawings(8, pool);
  expect(pool.totalUsed).toBe(1);
  expect(pool.get(options)).toBe(second);
  expect(pool.get(options)).toBe(first);
  expect(active.batcher.attributeBuffer.size).toBeGreaterThanOrEqual(200000);
  for (const item of [first, second, active]) pool.return(item);
  pool.clear();
});

it("retires oversized free vertex and index allocations without losing pool slots", () => {
  const pool = new Pool(GraphicsContextRenderData);
  for (let i = 0; i < 12; i++) {
    const item = pool.get(options);
    const { geometry } = item.batcher;
    const buffers = [...geometry.buffers];
    let notifications = 0;
    geometry.on("unload", () => {
      expect(buffers.every(b => !b.destroyed)).toBe(true);
      notifications++;
    });
    if (i % 2) item.batcher.ensureIndexBuffer(60000);
    else item.batcher.ensureAttributeBuffer(20000);
    pool.return(item);
    trimIdleDrawings(8, pool);
    expect(notifications).toBe(1);
    expect(buffers.every(b => b.destroyed)).toBe(true);
    expect(pool.totalFree).toBe(1);
    expect(pool.totalSize).toBe(1);
  }
  pool.clear();
});
