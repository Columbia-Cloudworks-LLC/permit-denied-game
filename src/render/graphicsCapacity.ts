import { BigPool, GraphicsContextRenderData } from "pixi.js";

/**
 * Pixi 8 returns non-batched Graphics drawings to a shared LIFO pool.
 * A large drawing can grow a different slot on every town change. Keep
 * ordinary capacity, but replace oversized *free* slots at that boundary.
 * Never clear the pool wholesale (other contexts still own checked-out slots).
 */
export function trimIdleDrawings(maxTextures: number, pool = BigPool.getPool(GraphicsContextRenderData)): void {
  const idle: GraphicsContextRenderData[] = [];
  try {
    while (pool.totalFree) {
      const item = pool.get({ maxTextures });
      idle.push(item);
      const batch = item.batcher;
      if (batch.attributeBuffer.size + batch.indexBuffer.byteLength <= 64 * 1024) continue;

      // Geometry.destroy drops its listeners before unloading. Notify the
      // renderer first so its registration and VAOs retire with the buffers.
      const replacement = new GraphicsContextRenderData();
      // Pool.clear can destroy a free slot without another checkout.
      replacement.init({ maxTextures });
      batch.geometry.unload();
      idle[idle.length - 1] = replacement;
      item.destroy();
    }
  } finally {
    // Reverse checkout order preserves the stack and its accounting.
    while (idle.length) pool.return(idle.pop()!);
  }
}
