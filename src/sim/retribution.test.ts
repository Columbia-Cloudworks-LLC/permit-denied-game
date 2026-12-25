import { expect, it } from 'vitest';
import { createDozer } from '../vehicle/dozer';
import type { Building } from '../structure/types';
import type { Town } from '../world/town';
import { ArcadeRun } from '../game/arcade';
import { acts, type Act } from '../game/divineRun';
import { speakers } from '../game/retribution';
import { Retribution } from './retribution';

function wall(x = 10, id = 'house') {
  return {
    x,
    y: -2,
    w: 4,
    d: 4,
    cellSize: 1,
    floors: 1,
    archetypeId: id,
    roofs: [],
    floorTiles: [],
    cells: Array.from({ length: 16 }, () => ({ state: 'intact', floor: 0 })),
  } as unknown as Building;
}
function scene(buildings: Building[] = [], required: Building[] = []) {
  const town = {
    buildings,
    props: [],
    network: {},
    seed: 1,
    minX: -50,
    minY: -50,
    maxX: 50,
    maxY: 50,
    spawnX: 0,
    spawnY: 0,
  } as unknown as Town;
  const d = createDozer(0, 0, 0);
  const r = new Retribution(undefined, town, 'Austin, TX', false, required);
  const start = (act: Act) => {
    const speaker = speakers.find((s) => acts[s].some((a) => a === act)) ?? 'Allah';
    r.begin(
      {
        act,
        point: { speaker, wait: 1, left: 2, count: 1, joke: 0, origin: 'Austin, TX' },
        extras: { Jesus: 0, Yahweh: 0, Allah: 0 },
      },
      d,
    );
    return r.active!;
  };
  const tick = (throttle = 0) => {
    const drive = {
      throttle,
      steer: 0,
      blade: true,
      topSpeed: 9,
      turnMul: 1,
      grip: 1,
      boost: undefined as { speed: number; turn: number } | undefined,
    };
    r.step(d, drive, 1 / 60, false, false);
    return drive;
  };
  const advance = (ticks: number, throttle = 0) => {
    for (let i = 0; i < ticks; i++) tick(throttle);
  };
  return { r, d, town, start, tick, advance };
}

it('one award per settled worship site, even in a chain or a repeated flush', () => {
  const church = wall(10, 'church-colonial'),
    mosque = wall(16, 'mosque-large'),
    shop = wall(22);
  const { town, r } = scene([church, mosque, shop]);
  const arcade = new ArcadeRun(town);
  arcade.onDown = (b) => r.down(b);
  for (const b of town.buildings) {
    b.cells.slice(0, 12).forEach((c) => (c.state = 'gone'));
    arcade.changed.add(b);
  }
  arcade.flushDamage();
  expect(r.run.hasPoints).toBe(false);
  church.cells[13].state = 'falling';
  for (const b of town.buildings) {
    b.cells[12].state = 'gone';
    arcade.changed.add(b);
  }
  arcade.flushDamage();
  expect(r.run.counts()).toEqual({ Jesus: 0, Yahweh: 0, Allah: 1 });
  for (const b of town.buildings) {
    b.cells.forEach((c) => (c.state = 'gone'));
    arcade.changed.add(b);
  }
  arcade.flushDamage();
  expect(arcade.structures).toBe(3);
  expect(r.run.counts()).toEqual({ Jesus: 1, Yahweh: 0, Allah: 1 });
  expect(r.summary()).toContain('Jesus +1 · Allah +1');
});

it('keeps the Painted Church punchline when the last demolition completes Kalapana', () => {
  const church = wall(4, 'painted-church');
  const { r } = scene([church], [church]);
  r.down(church);
  r.win();
  expect(r.summary()).toContain('local authorities');
  expect(r.run.snapshot().groups).toMatchObject([{ speaker: 'Jesus', left: 5 }]);
});

it('does not lift or repel a required property and returns an untouched optional one', () => {
  const required = wall(4, 'painted-church'),
    optional = wall(11);
  const { d, r, start, advance } = scene([required, optional], [required]);
  expect(r.notice?.speaker).toBe('Jesus');
  expect(start('rapture').target).toBe(optional);
  advance(130);
  expect(r.lift(optional)).toBeGreaterThan(3);
  expect(r.contact(required, d, 4, 0, false)).toBe(1);
  expect(r.contact(optional, d, 11, 0, false)).toBe(0);
  expect(d.vx).toBeLessThan(0);
  advance(500);
  expect(r.lift(optional)).toBe(0);
  expect(optional.cells.every((c) => c.state === 'intact')).toBe(true);
});

it('blocks only the front of a haloed wall and lets the angel be distracted', () => {
  const a = wall(),
    b = wall(17);
  const { d, r, start } = scene([a, b]);
  start('cheek');
  expect(r.contact(a, d, 10, 0, false)).toBe(0);
  expect(r.contact(a, d, 10, 0, true)).toBeGreaterThan(1);
  start('angel');
  expect(r.contact(a, d, 10, 0, false)).toBeLessThan(1);
  expect(r.contact(b, d, 17, 0, false)).toBe(1);
  expect(r.contact(a, d, 10, 0, false)).toBe(1);
});

it('turns a spray or mirage into a skid, with the true objective intact', () => {
  const { start, d, tick } = scene();
  for (const act of ['wine', 'desert'] as const) {
    const e = start(act);
    Object.assign(d, e.spot);
    expect(tick().grip).toBeLessThan(1);
  }
});

it('holds only new proceeds, returning each plate and copper reward once', () => {
  const b = wall();
  const { d, r, start, tick } = scene([b]);
  const plate = start('tithe');
  expect(r.salvage(100, 30)).toEqual(90);
  Object.assign(d, plate.spot);
  tick();
  expect(r.refund).toEqual(10);
  expect(r.salvage(100, 30)).toEqual(100);
  start('interest');
  expect(r.salvage(100, 30)).toBe(70);
  r.contact(b, d, r.active!.spot.x, 0, false);
  r.contact(b, d, r.active!.spot.x, 0, false);
  expect(r.refund).toBe(40);
});

it('a collision splits the frog only twice and dodging does not spawn more frogs', () => {
  const { start, d, advance, tick } = scene();
  const e = start('frog');
  advance(26);
  Object.assign(d, e.spot);
  expect(tick().grip).toBeLessThan(1);
  expect(e.frogs.filter((f) => f.size > 0)).toHaveLength(12);
  expect(e.hint).toContain('slime');
  advance(60);
  expect(e.frogs.length).toBeLessThanOrEqual(37);
  const dodge = start('frog');
  d.y += 12;
  advance(195);
  expect(dodge.stage).toBe(2);
  expect(dodge.frogs).toHaveLength(1);
});

it('forward throttle breaks salt, coasting earns rest, and a call ends the guilt trip', () => {
  const { r, d, start, advance, tick } = scene();
  start('salt');
  advance(60, -1);
  expect(tick(-1).topSpeed).toBeLessThan(9);
  advance(45, 1);
  expect(tick(1).topSpeed).toBe(9);
  const rest = start('rest');
  Object.assign(d, rest.spot);
  d.heat = 50;
  expect(tick(1).topSpeed).toBeLessThan(9);
  tick();
  expect(d.heat).toBe(38);
  const guilt = start('guilt');
  const prior = tick().topSpeed;
  r.down(wall());
  expect(tick().topSpeed).toBeLessThan(prior);
  Object.assign(d, guilt.spot);
  expect(tick().topSpeed).toBe(9);
});

it('carpet center checks open road, blocked flight shoves, fringe boosts', () => {
  for (const [obstacle, side, stage] of [
    [false, 0, 1],
    [true, 0, 3],
    [false, 1.4, 2],
  ] as const) {
    const { start, d, tick, advance, r, town } = scene();
    const e = start('carpet');
    Object.assign(d, e.spot);
    d.y += side;
    if (obstacle) town.buildings.push(wall(d.x + 2));
    expect(tick().boost).toBeDefined();
    expect(e.stage).toBe(stage);
    advance(12);
    expect(r.rise > 0).toBe(stage === 1);
  }
});

it('three lanes give three different wishes, each with a drawback', () => {
  for (const pick of [0, 1, 2]) {
    const { d, r, start, tick } = scene();
    const e = start('wishes');
    d.x = e.spots[pick].x - 1.55;
    d.y = e.spots[pick].y;
    const input = tick();
    expect(e.wish).toBe(pick + 1);
    if (!pick) expect(input.boost?.speed).toBeGreaterThan(9);
    else expect(input.topSpeed).toBeLessThan(9);
    expect(r.armored).toBe(pick === 1);
    expect(r.salvage(100, 0)).toEqual(pick === 2 ? 125 : 100);
  }
});

it('allows all five compass cues and extends only the moving moonlight', () => {
  const { start, d, tick, advance, r } = scene();
  const alarm = start('alarms');
  d.heat = 70;
  for (let i = 0; i < 590; i++) {
    d.heading = alarm.angle;
    tick();
  }
  expect(alarm.stage).toBe(5);
  expect(d.heat).toBe(20);
  const moon = start('crescent');
  advance(430);
  expect(moon.length).toBe(10);
  expect(r.contact(wall(), d, moon.spot.x, moon.spot.y, false)).toBe(2);
  expect(r.contact(wall(), d, 30, 30, false)).toBe(1);
});

it('Intervention gives each voice a turn and only ascends on success', () => {
  for (const save of [false, true]) {
    const { start, r, d, advance } = scene();
    const e = start('intervention');
    expect(r.line?.speaker).toBe('Jesus');
    advance(125);
    expect(r.line?.speaker).toBe('Yahweh');
    if (save) Object.assign(d, e.spot);
    advance(125);
    expect(r.line?.speaker).toBe('Allah');
    advance(120);
    expect(e.stage).toBe(save ? 3 : 4);
    if (save) expect(r.line?.text).toContain('saved somebody');
    advance(240);
    expect(r.active).toBeUndefined();
  }
});
