import type { LotIdentity } from "../structure/types";
import { bedHeight, WATER_LEVEL } from "./geography";
import { heightAt, terrainNormal } from "./elevation";
import { pointOnRoad } from "./roads";
import { cellIndex, lotCostAt, surfaceAt, traversalAt, type SurfaceGrid } from "./terrain";
import { movementBlocked } from "./terrainFeatures";

/** Cell membership is half-open. Unlike the clamped contact sampler, a point
 * outside the survey never acquires the elevation or rights of an edge lot.
 * This is a land screen, not a permit or a swept-body reachability proof. */
export function geographyAt(grid: SurfaceGrid, x: number, y: number, frozen = false, use: LotIdentity = "residence") {
  const geo = grid.geography;
  if (!geo || !Number.isFinite(x) || !Number.isFinite(y)) return;
  const i = cellIndex(grid, Math.floor(x - grid.ox), Math.floor(y - grid.oy));
  if (i < 0) return;
  const f = geo.relief;
  const surface = surfaceAt(grid, x, y), water = surface === "water";
  const elevation = heightAt(f, x, y), slope = terrainNormal(f, x, y).slope;
  const depth = water ? WATER_LEVEL - bedHeight(f, i) : 0;
  const shorelineDistance = geo.shore[i] ? geo.shore[i] - .5 : Infinity;
  const next = geo.downstream[i];
  const infrastructure = !!geo.roads && pointOnRoad(geo.roads, x, y, 0);
  const traversal = traversalAt(grid, x, y);
  const wetland = !water && shorelineDistance <= 1.5 && elevation < .25;
  const floodplain = !water && shorelineDistance <= 5 && elevation < .75;
  const restriction = water ? "water" : infrastructure ? "road" : surface === "developed" ? "occupied"
    : traversal !== "open" ? traversal : wetland ? "wetland" : floodplain ? "floodplain"
    : !Number.isFinite(lotCostAt(grid, x, y, use)) ? surface : slope > .32 ? "steep" : undefined;
  return {
    surface, elevation, slope, water, waterLevel: water ? WATER_LEVEL : undefined,
    depth, shorelineDistance, wetland, floodplain, infrastructure,
    downstream: next < 0 ? undefined : {
      x: grid.ox + next % grid.cols + .5, y: grid.oy + Math.floor(next / grid.cols) + .5,
    },
    use, status: infrastructure || surface === "developed" ? "reserved" : restriction ? "restricted" : "provisional",
    traversal, traversable: !movementBlocked(traversal, frozen), restriction, suitable: !restriction,
  };
}
