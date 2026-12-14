import type { Graphics } from 'pixi.js';
import { Rng } from '../../game/rng';
import { aabbOverlap } from '../../game/math';
import { createVehicle } from '../../vehicle/runtime';
import { vehicleDefinition } from '../../vehicle/definitions';
import { Grade, heightAt, seatOnTerrain, updateBounds } from '../elevation';
import { dressCanopy } from '../residentialTrees';
import { aabbOverlapsRoad, widthFor } from '../roads';
import type { Prop } from '../../structure/types';
import { paintStreetSurface } from '../../render/streetSurface';
import { harborGround, harborShadows } from '../../render/harborDecks';
import { boulevardGround } from '../../render/boulevards';
import { DetailPen } from '../../render/facadeDetails';
import { drawGroundPoly, drawIsoBox, drawWorldPoly } from '../../render/drawIso';
import { SURFACE_ID, forEachSurfaceCell } from '../terrain';
import type { Town } from '../town';
import { courts } from './central/courts';
import { sidewalkProp } from './sidewalkProp';

const crossings = [88, 115, 140, 168, 198];
const bridgeEdge = (y: number) =>
  widthFor(y === 198 ? 'highway' : y === 140 ? 'arterial' : y === 88 ? 'residential' : 'commercial') / 2 + 0.175;

// The concrete channel slopes down to the water. The five paved, dry
// crossings continue at bank height. Weld their lips before fitting the
// viaduct, so traffic, tracks, shadows and the final mesh agree.
export function levelRiverCrossings(town: Town) {
  const field = town.network.grade!;
  for (const y of crossings) {
    const edge = Math.round(bridgeEdge(y));
    for (let v = y - edge; v <= y + edge; v++) {
      const west = heightAt(field, 157, v),
        east = heightAt(field, 175, v);
      for (let x = 158; x < 175; x++) {
        const i = (v - field.oy) * field.cols + x - field.ox;
        field.height[i] = west + ((east - west) * (x - 157)) / 18;
        field.grade[i] = Grade.Road;
      }
    }
  }
  updateBounds(field, 166, 143, 62);
  const near = (p: { x: number; y: number }) =>
    p.x >= 157 && p.x <= 175 && crossings.some((y) => Math.abs(y - p.y) < 5);
  for (const road of town.network.segments)
    if (!road.layer) for (const p of road.points) if (near(p)) p.elev = heightAt(field, p.x, p.y);
  for (const node of town.network.nodes) if (near(node)) node.elev = heightAt(field, node.x, node.y);
  for (const v of town.vehicles) if (!v.layer && near(v)) seatOnTerrain(field, v);
  for (const p of town.props) {
    const center = { x: p.x + p.w / 2, y: p.y + p.d / 2 };
    if (near(center)) p.elev = heightAt(field, center.x, center.y);
  }
}

// Sloped panels stop at the five road decks. The channel itself is plan
// water, so the traffic graph and dozer both need a real crossing.
function river(g: Graphics) {
  let start = 0;
  for (const end of [...crossings, 226]) {
    const gap = end === 226 ? 0 : bridgeEdge(end);
    for (const x of [159, 169]) {
      const d = end - gap - start;
      drawGroundPoly(g, x, start, 4, d, x === 159 ? 0xbfb8a9 : 0x99958b);
      drawGroundPoly(g, x === 159 ? x : x + 3.5, start, 0.5, d, 0xe6dcc3);
      drawGroundPoly(g, x === 159 ? x + 3.62 : x, start, 0.38, d, 0x706f64);
      for (let v = start; v < end - gap; v += 3.15) {
        drawGroundPoly(g, x, v, 4, 0.064, 0x605c59, 0.65);
        if (v + 1.1 < end - gap) drawGroundPoly(g, x + 1.3, v + 0.24, 0.6, 0.46, 0x494c49, 0.7);
      }
    }
    start = end + gap;
  }
}

function riverRails(g: Graphics) {
  for (const end of crossings)
    for (const side of [-1, 1]) {
      const y = end + side * bridgeEdge(end);
      drawGroundPoly(g, 159, y - 0.17, 14, 0.34, 0x706d64);
      const wall = (x: number, z: number) => ({ x, y: y + 0.13, z });
      if (side > 0) {
        drawWorldPoly(g, [wall(159, 0), wall(173, 0), wall(173, -0.46), wall(159, -0.46)], 0x635e56);
        drawWorldPoly(g, [wall(159, 0), wall(173, 0), wall(173, -0.15), wall(159, -0.15)], 0xaea498);
      }
      drawWorldPoly(g, [wall(159, 0), wall(173, 0), wall(173, 0.42), wall(159, 0.42)], 0x897f71);
      drawGroundPoly(g, 159, y - 0.13, 14, 0.26, 0xeee6cf, 1, 0.42);
      for (let i = 0; i < 14; i++) drawGroundPoly(g, 159 + i, y - 0.13, 0.035, 0.26, 0x978b7e, 1, 0.42);
      for (let i = 0; i <= 14; i += 3.5)
        drawIsoBox(g, 158.83 + i, y - 0.18, 0.34, 0.36, 0, 0.56, 0xf3e8d1, 0x827c70, 0xbdb4a3);
    }
}

function billboard(g: Graphics, p: Prop) {
  const x = p.x + p.pose.leanX * 0.27,
    y = p.y + p.d / 2 + p.pose.leanY * 0.27;
  const pen = new DetailPen(g, (u, v, out = 0) => ({ x: x + u, y: y + out, z: p.elev + v }), 1, p.w);
  for (const u of [0.24, p.w - 0.36]) pen.box(u, 0, 0, 0.12, 0.13, 2.05, 0x879298);
  const green = p.y > 170;
  pen.rect(0, 1.63, p.w, 1.04, 0xf4e5bd);
  pen.rect(0.05, 1.68, p.w - 0.1, 0.94, green ? 0x116553 : 0x8c2641, 0.065);
  pen.label(green ? (x < 44 ? 'WEST' : 'EAST') : 'SHOW', 1.84, 0.68, 0xffffda, 0.09);
}

function banner(g: Graphics, p: Prop) {
  const x = p.x + p.w / 2 + p.pose.leanX * 0.24,
    y = p.y + p.d / 2 + p.pose.leanY * 0.24;
  drawIsoBox(g, x - 0.06, y - 0.06, 0.12, 0.12, p.elev, 2.61, 0x42423c, 0x27282b, 0x353941, 1);
  drawIsoBox(
    g,
    x - 0.12,
    y - 0.12,
    0.24,
    0.24,
    p.elev + 2.54,
    0.31,
    0x525558,
    0xc7a362,
    p.dark ? 0x414147 : 0xffedb4,
    1,
  );
  const pen = new DetailPen(g, (u, v, out = 0) => ({ x: x + u, y: y + out, z: p.elev + v }), 1, 0.85);
  pen.rect(0, 2.32, 0.9, 0.06, 0x323435);
  pen.rect(0.07, 0.85, 0.76, 1.47, x % 10 < 5 ? 0xae3049 : 0x174861);
  pen.rect(0.07, 0.86, 0.76, 0.1, 0xf1ab46);
  pen.label('LA', 1.28, 0.65, 0xffda8c, 0.1);
}

function boulevardProps(town: Town) {
  const plant = (x: number, y: number, asset = 'sabal-palm') => sidewalkProp(town, asset, x, y);
  for (const side of [-1, 1]) {
    for (let x = 7; x < 156; x += 7.5) {
      plant(x, 115 + side * 4.1);
      const light = x % 15 < 7.5 && plant(x + 2.3, 115 + side * 3.6, 'light');
      if (light) light.drawSiteProp = banner;
      plant(x, 140 + side * 4.65);
    }
    for (let y = 83; y < 195; y += 7.8) {
      plant(77 + side * 3.35, y);
      plant(136 + side * 3.24, y, 'mature-tree');
    }
    for (let x = 6; x < 224; x += 7.8) {
      if ((x > 19 && x < 75) || (x > 158 && x < 174)) continue;
      plant(x, 198 + side * 5.9, x % 3 < 1.5 ? 'mature-tree' : 'sabal-palm');
    }
    for (let y = 7; y < 224; y += 9.8) {
      if (crossings.some((v) => Math.abs(y - v) < 5)) continue;
      plant(166 + side * 8.1, y, y % 3 < 1.5 ? 'sabal-palm' : 'mature-tree');
    }
  }
  // Dense windbreaks outside the ramps, short trees in the return.
  const groves = [
    [23, 175],
    [26, 177],
    [28, 183],
    [23, 187],
    [28, 190],
    [32, 186],
    [34, 174],
    [38, 178],
    [37, 191],
    [23, 212],
    [25, 216],
    [29, 221],
    [27, 210],
    [31, 214],
    [33, 218],
    [36, 219],
    [21, 221],
    [36, 206],
    [51, 191],
    [58, 178],
    [59, 174],
    [67, 176],
    [70, 180],
    [70, 186],
    [59, 206],
    [62, 209],
    [57, 212],
    [55, 209],
    [70, 217],
    [50, 220],
    [62, 221],
    [65, 222],
  ];
  for (const [i, [x, y]] of groves.entries()) {
    plant(x, y, i % 3 ? 'mature-tree' : 'sabal-palm');
  }
  for (const [x, y] of [
    [21, 192],
    [65, 185],
    [95, 193],
    [19, 110],
    [60, 110],
    [101, 120],
    [128, 110],
    [176.5, 135.6],
  ]) {
    const sign = plant(x, y, 'billboard');
    if (sign) sign.drawSiteProp = billboard;
  }
  for (const y of [68, 81, 94, 108, 133, 147, 162, 175, 189, 205])
    for (let x = 175; x < 184; x += 2.48) plant(x, y, 'chain-link-gate');
}

// Give the painted bays their actual stock vehicles. Keep the driveway and
// the exit apron free. These sleep until pushed, like a household car.
function parkCourts(town: Town, rows: [number, number, number, number][]) {
  const rng = new Rng(110);
  for (const [left, top] of rows) {
    for (let i = 0; i < 4; i++) {
      if (!rng.chance(0.57)) continue;
      const id = rng.chance(0.56) ? 'hatchback' : 'car';
      const def = vehicleDefinition(id);
      const x = left + (i + 0.5) * 1.47,
        y = top + 0.45 + def.length / 2;
      const w = def.width + 0.13,
        d = def.length + 0.13,
        a = x - w / 2,
        b = y - d / 2;
      const touches = (px: number, py: number, pw: number, pd: number) => aabbOverlap(a, b, w, d, px, py, pw, pd);
      if (
        Math.hypot(x - town.spawnX, y - town.spawnY) < 5 ||
        aabbOverlapsRoad(town.network, a, b, w, d) ||
        town.buildings.some((p) => touches(p.x, p.y, p.w * p.cellSize, p.d * p.cellSize)) ||
        town.props.some((p) => touches(p.x, p.y, p.w, p.d)) ||
        town.vehicles.some((v) => Math.hypot(v.x - x, v.y - y) < 2.4)
      )
        continue;
      const paint = rng.pick([0xc2cec9, 0xa03b36, 0x657e94, 0x383f45, 0xcdad79, 0xe6e3d8]);
      const car = createVehicle(id, x, y, rng.chance(0.35) ? Math.PI / 2 : -Math.PI / 2, rng.int(0, 1), {
        paint,
        project: false,
        snow: town.look === 'winter',
      });
      car.elev = heightAt(town.terrain, x, y);
      town.vehicles.push(car);
    }
  }
}

// Planted forecourts alternate with the service alleys. Respect actual
// frontages after the ordinary city generator has picked its buildings.
function gardens(town: Town, rows: [number, number, number, number][]) {
  const beds: [number, number][] = [];
  for (let x = 5; x < 155; x += 7.5)
    for (let y = 94; y < 224; y += 8) {
      if (
        (x > 17 && x < 75 && y > 171) ||
        aabbOverlapsRoad(town.network, x, y, 6, 5) ||
        rows.some(([u, v, w, d]) => aabbOverlap(x, y, 6, 5, u, v, w, d)) ||
        town.buildings.some((b) => aabbOverlap(x, y, 6, 5, b.x, b.y, b.w * b.cellSize, b.d * b.cellSize))
      )
        continue;
      beds.push([x, y]);
      if ((x + y) % 3 < 2) sidewalkProp(town, 'mature-tree', x + 1.6, y + 1.5);
      else sidewalkProp(town, 'sabal-palm', x + 4.5, y + 3.3);
    }
  return (g: Graphics) => {
    for (const [x, y] of beds) {
      drawGroundPoly(g, x, y, 6, 5, 0xd7cdb9);
      drawGroundPoly(g, x + 0.17, y + 0.17, 5.66, 4.66, (x + y) % 3 < 1.5 ? 0x78914f : 0x627e4b);
      drawGroundPoly(g, x + 2.6, y, 0.74, 5, 0xd9ccb2);
      drawGroundPoly(g, x, y + 2.2, 3.3, 0.6, 0xd9ccb2);
    }
  };
}

export function basinStreets(town: Town) {
  const urban = (x: number, y: number) => (y >= 88 || x >= 174) && !(x > 24 && x < 64 && y > 178 && y < 218);
  // Don't grow dry hillside scrub through the service courts.
  const grid = town.surface!;
  forEachSurfaceCell(grid, (i, x, y, id) => {
    if (urban(x, y) && id !== SURFACE_ID.water) grid.surface[i] = SURFACE_ID.developed;
  });
  grid.stampRevision++;
  town.props = town.props.filter((p) => {
    // The roadside scatter predates the engineered decks. Keep signs on
    // the approaches and scrub clear of the full curve, including its curb.
    if (p.x > 18 && p.x < 73 && p.y > 170 && p.y < 224) return false;
    if (p.assetId === 'billboard' && p.x < 174 && p.x + p.w > 158) return false;
    if (!['oak-shrub', 'palmetto-scrub', 'yucca-scrub', 'sandstone-rock'].includes(p.assetId)) return true;
    return !urban(p.x, p.y) && !aabbOverlapsRoad(town.network, p.x, p.y, p.w, p.d);
  });
  const start = town.props.length;
  const blocks: [number, number, number, number][] = [];
  const streets = [0, 16, 44, 77, 106, 136, 160, 172, 185, 214, 228];
  for (let i = 1; i < streets.length; i++) {
    const x = streets[i - 1],
      w = streets[i] - x;
    if (x === 160) continue;
    const roads = x >= 172 ? [0, 60, ...crossings, 226] : [...crossings, 226];
    for (let j = 1; j < roads.length; j++) {
      const y = roads[j - 1];
      if (x === 185 && y === 0) continue;
      if (y >= 168 && (x === 16 || x === 44)) continue;
      blocks.push([x + 2, y + 2, w - 4, roads[j] - y - 4]);
    }
  }
  const rows = courts(
    town,
    blocks,
    (g) => {
      drawBeds(g);
      boulevardGround(g);
      river(g);
      harborGround(g);
    },
    0x57565a,
  );
  town.streetPaint = (g, t) => {
    paintStreetSurface(g, t.network);
    riverRails(g);
  };
  town.deckShadows = harborShadows;
  boulevardProps(town);
  for (const x of [188, 211]) for (let y = 3; y < 56; y += 7.7) sidewalkProp(town, 'mature-tree', x, y);
  const drawBeds = gardens(town, rows);
  parkCourts(town, rows);
  for (const p of town.props.slice(start)) {
    if (p.assetId !== 'mature-tree' && p.assetId !== 'sabal-palm') continue;
    dressCanopy(
      p,
      town,
      { seed: 405, age: 'mature', community: 'historic', maintenance: 'ordinary', interest: 'gardener' },
      false,
    );
    if (p.crown?.form === 'palm') {
      p.crown.height *= 1.36;
      p.drawSiteProp = undefined;
    }
  }
}
