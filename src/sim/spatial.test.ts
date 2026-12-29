import { describe, expect, it } from "vitest";
import { SpatialHash } from "./spatial";

describe("SpatialHash", () => {
  it("replaces one owner across negative and positive cells without reordering shared neighbours", () => {
    const hash = new SpatialHash<number>(4);
    for (const n of [1, 2, 3]) hash.insert(-4, -3, 9, 8, n);
    hash.remove(-4, -3, 9, 8, 2);
    hash.insert(0, 0, 8, 4, 2, other => other > 2);
    expect(hash.query(-3, -2, 1, 1, [])).toEqual([1, 3]);
    expect(hash.query(1, 1, 4, 4, [])).toEqual([1, 2, 3]);
    expect(hash.query(8, 0, 1, 1, [])).toEqual([2]);
    hash.remove(0, 0, 8, 4, 2);
    expect(hash.query(8, 0, 1, 1, [])).toEqual([]);
  });

  it("checks the whole assembly including exact cell edges and emptied buckets", () => {
    const hash = new SpatialHash<number>(4);
    hash.insert(4, -8, 1, 1, 9);
    expect(hash.hasCells(-4, -12, 3.99, 0)).toBe(false);
    expect(hash.hasCells(-4, -12, 4, -8)).toBe(true);
    hash.remove(4, -8, 1, 1, 9);
    expect(hash.hasCells(-4, -12, 4, -8)).toBe(false);
    hash.insert(0, 0, 1, 1, 10);
    expect(hash.hasCells(-4, -12, 4, 4)).toBe(true);
    hash.clear();
    expect(hash.hasCells(-4, -12, 4, 4)).toBe(false);
  });

  it("rejects disjoint footprints in occupied buckets and keeps boundary contacts", () => {
    const hash = new SpatialHash<{ x: number; end: number }>(4);
    const curb = { x: -3, end: -2 };
    const wall = { x: 3, end: 5 };
    hash.insert(curb.x, 0, 1, 1, curb);
    hash.insert(wall.x, 0, 2, 1, wall);
    const hits = (end: number) => hash.hasCells(-1, 0, end, 1, b => b.end >= -1 && b.x <= end);
    expect(hits(2.99)).toBe(false);
    expect(hits(3)).toBe(true);
    hash.remove(wall.x, 0, 2, 1, wall);
    expect(hits(4)).toBe(false);
  });

  it("does not collide distant cells onto the same key", () => {
    const hash = new SpatialHash<string>(1);
    hash.insert(0, 600, 0.2, 0.2, "far");
    hash.insert(1, -424, 0.2, 0.2, "near");
    const far: string[] = [];
    const near: string[] = [];
    hash.query(0, 600, 0.2, 0.2, far);
    hash.query(1, -424, 0.2, 0.2, near);
    expect(far).toEqual(["far"]);
    expect(near).toEqual(["near"]);
  });
});
