import type { Graphics } from 'pixi.js';
import { heightAt } from '../world/elevation';
import { depthKey, worldToScreen } from '../world/iso';
import type { Town } from '../world/town';
import type { DecorPiece } from './cityDecor';
import { drawIsoBox, drawOrientedIsoBox, drawWorldPoly } from './drawIso';
import { drawSpotter } from './effectsDraw';
import { DetailPen } from './facadeDetails';

// Beyond the tape, one last driveway is the navigation app's "faster route".
// Keep this commuter out of the physical lanes and the traffic graph.
function shortcut(g: Graphics, town: Town, clock: number) {
  const edge = heightAt(town.terrain, 0, 70);
  const road = (x: number, y: number) => ({ x, y, z: edge + 0.32 * (76 - y) });
  const strip = (x: number, w: number, color: number) =>
    drawWorldPoly(g, [road(x, 61), road(x + w, 61), road(x + w, 76), road(x, 76)], color);
  strip(-5.5, 4, 0xb3a692);
  strip(-5.25, 3.5, 0x605d60);
  const t = clock % 12;
  // Decelerate to a stall, hang, then roll back downhill.
  const climb = t < 6 ? 1 - (1 - t / 6) ** 2 : t < 7 ? 1 : 1 - Math.min(1, ((t - 7) / 3) ** 2);
  const { x, y, z } = road(-3.5, 74 - 11 * climb);
  const box = (v: number, len: number, w: number, h: number, d: number, c: number) =>
    drawOrientedIsoBox(g, x, y + v, -Math.PI / 2, len, w, z - v * 0.32 + h, d, c, c, c, 1, false, 0.32);
  box(0, 2.8, 1.32, 0, 0.29, 0x282735);
  box(0, 3, 1.32, 0.29, 0.48, 0xeaa72f);
  box(0.08, 1.7, 1.21, 0.77, 0.47, 0x375267);
  box(0.08, 1.49, 1.2, 1.24, 0.08, 0xffdc79);
  box(1.48, 0.1, 1.2, 0.44, 0.15, t > 6 && t < 10 ? 0xff2525 : 0xb33216);
  const arrow = worldToScreen(x, y, z + 2.6 + 0.15 * Math.sin(clock * 5));
  g.poly([arrow.x + 12, arrow.y - 8, arrow.x + 3, arrow.y + 8, arrow.x - 1, arrow.y + 1, arrow.x - 10, arrow.y - 2])
    .fill(0x2cc9ff)
    .stroke({ color: 0xffffff, width: 1.4 });
}

function memorial(g: Graphics, t: Town, x: number, y: number) {
  const z = heightAt(t.terrain, x, y);
  const box = (u: number, v: number, h: number, w: number, d: number, a: number, c: number) =>
    drawIsoBox(g, x + u, y + v, w, d, z + h, a, c, c, 0x574332);
  box(-1.5, -0.67, 0, 3, 1.34, 0.82, 0x675c52);
  const pen = new DetailPen(g, (u, v, out = 0) => ({ x: x - 1.5 + u, y: y + 0.67 + out, z: z + v }), 1, 3);
  pen.label('P 22', 0.19, 0.48, 0xffdf85, 0.04);
  const bronze = 0x99623d;
  for (const u of [-0.74, 0.44]) for (const v of [-0.26, 0.1]) box(u, v, 0.82, 0.21, 0.18, 0.75, bronze);
  box(-0.86, -0.3, 1.47, 1.65, 0.6, 0.52, bronze);
  box(0.52, -0.24, 1.86, 0.56, 0.5, 0.51, 0xb17948);
  box(0.98, -0.17, 1.9, 0.3, 0.34, 0.22, bronze);
  for (const v of [-0.22, 0.13]) box(0.58, v, 2.36, 0.15, 0.12, 0.15, bronze);
  box(-1.43, -0.05, 1.63, 0.61, 0.12, 0.13, bronze);
  box(-1.49, -0.05, 1.09, 0.14, 0.12, 0.58, bronze);
}

export function losAngelesLife(town: Town) {
  const decks = town.placeDecor!;
  const market = town.buildings.find((b) => b.archetypeId === 'la-market')!;
  const stop = town.props.find((p) => p.laFixture === 'shade');
  const tree =
    stop && town.props.find((p) => p.assetId === 'mature-tree' && Math.hypot(p.x - stop.x, p.y - stop.y) < 7);
  town.placeDecor = (t, player, clock) => {
    const pieces: DecorPiece[] = [];
    const scene = (
      key: string,
      x: number,
      y: number,
      size: number,
      height: number,
      run: (g: Graphics) => void,
      animated = true,
    ) => {
      const cmd = {
        key: 'basin:' + key,
        version: animated ? Math.floor(clock * 15) : t.seed,
        depth: depthKey(x, y, height),
        run,
      };
      pieces.push({ x: x - size, y: y - size, w: 2 * size, d: 2 * size, h: height, cmd });
    };
    const near = (x: number, y: number) => Math.hypot(x - player.x, y - player.y);
    if (near(0, 69) < 42) scene('shortcut', -3.5, 69, 8, 35, (g) => shortcut(g, t, clock));
    if (near(108, 60) < 46) scene('lion', 108, 60, 2, 30, (g) => memorial(g, t, 108, 60), false);
    // Keep the news orbit over the canyon, separate from the pursuing spotter.
    if (near(47, 78) < 52) {
      const a = clock * 0.38,
        x = 47 + Math.cos(a) * 10,
        y = 78 + Math.sin(a) * 6;
      scene('air', x, y, 4, 34, (g) => drawSpotter(g, { x, y, z: 27, heading: a + Math.PI / 2, rotor: clock * 22 }));
    }
    if (stop && tree && !stop.broken && !tree.broken && near(stop.x, stop.y) < 37 && near(stop.x, stop.y) > 7) {
      scene(
        'queue',
        tree.x,
        tree.y + 1,
        5,
        14,
        (g) => {
          // One seat under the approved panel. Everyone else gets a tree.
          for (let i = 0; i < 10; i++) {
            const x = i ? tree.x + 0.48 * ((i - 1) % 3) - 0.46 : stop.x + 0.3;
            const y = i ? tree.y + 0.46 * Math.floor((i - 1) / 3) + 0.48 : stop.y + 0.4;
            const z = heightAt(t.terrain, x, y);
            const shirt = [0xe47c3b, 0x649cad, 0xe7ddbc, 0x894971][i % 4];
            drawIsoBox(g, x, y, 0.22, 0.18, z, 0.46, 0x343a47, 0x283140, 0x41465b);
            drawIsoBox(g, x - 0.04, y, 0.31, 0.21, z + 0.46, 0.48, shirt, shirt, shirt);
            drawIsoBox(g, x + 0.01, y, 0.2, 0.19, z + 0.94, 0.23, 0x392d35, 0xbf8359, 0xd3a278);
          }
        },
        false,
      );
    }
    // The organic market's winter promotion runs in every season.
    if (
      !market.retired &&
      !market.fullyDown &&
      market.cells.every((c) => c.hp === c.maxHp) &&
      near(31, 132) < 38 &&
      clock % 20 < 10
    )
      scene('snow', 31, 132, 7, 16, (g) => {
        for (let i = 0; i < 72; i++) {
          const h = (i * 0.618 + clock * 0.27) % 1;
          const p = worldToScreen(
            25 + ((i * 7.2) % 11) + Math.sin(i + clock) * 0.32,
            131 + (i % 4),
            market.elev + 5 * (1 - h),
          );
          g.circle(p.x, p.y, 1 + (i % 3) * 0.32).fill({ color: 0xfffffc, alpha: 0.85 });
        }
      });
    return pieces.length ? [...decks(t, player, clock), ...pieces] : decks(t, player, clock);
  };
}
