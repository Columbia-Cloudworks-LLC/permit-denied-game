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
