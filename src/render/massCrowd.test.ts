import { Graphics } from 'pixi.js';
import { it, expect } from 'vitest';
import { SIM_DT } from '../game/constants';
import { hashSeed } from '../game/rng';
import { Pedestrians } from '../sim/pedestrians';
import { createDozer } from '../vehicle/dozer';
import { createTraffic, obstacles } from '../vehicle/traffic';
import { createTown } from '../world/town';
import type { FaceGraphics } from './solidFace';
import { submitPedestrians } from './pedestrians';

it('draws every visible rally member and shambler at all zoom levels without changing the simulation', () => {
  const town = createTown({ seed: hashSeed('US-DE#5'), populate: (t) => t });
  town.season = 'autumn';
  const config = { city: false, maximumOccupancy: true, civilians: 6 };
  town.traffic = createTraffic(town, config, true);
  const life = new Pedestrians(town, config);
  const traffic = obstacles(town, createDozer(town.spawnX, town.spawnY, town.spawnHeading), town.traffic!);
  for (let i = 0; i < 120; i++) life.step(town, traffic, SIM_DT);
  const m = life.crowd!;
  expect(m.infected).toBeGreaterThan(0);
  const x = m.x.slice(),
    states = m.condition.slice();
  const count = m.count + life.encounter!.members.length;
  let commands = 0,
    faces = 0;
  const face = (...values: unknown[]) => {
    if (!values.flat().every((v) => typeof v === 'boolean' || Number.isFinite(v)))
      throw Error('Invalid geometry');
    faces++;
  };
  const g = {
    overviewFaces: { ellipse: face, quad: face, segment: face, polygon: face },
  } as unknown as FaceGraphics;
  const fallback = new Graphics();
  for (const zoom of [0.7, 1.1, 2.5]) {
    submitPedestrians(
      life,
      zoom,
      () => false,
      () => {
        throw Error('Submitted a culled walker');
      },
    );
    submitPedestrians(
      life,
      zoom,
      () => true,
      (cmd) => {
        commands++;
        if (!Number.isFinite(cmd.depth + cmd.offsetX! + cmd.offsetY!)) throw Error('Invalid depth or offset');
        cmd.run(g);
        if (commands % 200 === 1 || commands === count) cmd.run(fallback);
      },
    );
  }
  expect(fallback.getLocalBounds().height).toBeGreaterThan(10);
  fallback.destroy();
  expect(commands).toBe(count * 3);
  expect(faces).toBeGreaterThan(commands * 3);
  expect(m.x).toEqual(x);
  expect(m.condition).toEqual(states);
});
