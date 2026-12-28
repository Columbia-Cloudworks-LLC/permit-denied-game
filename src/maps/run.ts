import { SIM_DT, CELL } from '../game/constants';
import { careerLoadout, emptyProfile } from '../game/career';
import { sweepSubsteps } from '../game/fixedStep';
import { Input } from '../game/input';
import * as kit from '../game/attachmentKit';
import { ParticlePool } from '../fx/particles';
import { stepWorld, invalidateWorldCollision, prepareWorld } from '../sim/worldSim';
import { dozerSpeed, stepDozer } from '../vehicle/dozer';
import { groundState } from '../world/groundCondition';
import { roadSurfaceAt } from '../world/roads';
import type { WorldEvent } from '../structure/types';
import { sharedCareer } from '../game/career';
import { playerPaint } from '../vehicle/playerPaint';
import { compileMap } from './compile';
import type { MapFile } from './document';
import type { Catalog } from './layout';

/** An independent run. No profile, settlement, unlock or county save is attached. */
export function makeRun(source: MapFile, catalog: Catalog) {
  const doc = structuredClone(source);
  const scene = compileMap(doc, catalog, true);
  const {livery,outfit}=sharedCareer().loadout(), paint=playerPaint(livery);
  if (paint) scene.dozer.look={livery,paint,outfit,wear:0};
  const { town, dozer, buildings } = scene;
  const input = new Input(),
    particles = new ParticlePool();
  particles.ownerAt = town.debrisOwnerAt;
  particles.reseed(town.seed);
  invalidateWorldCollision();
  prepareWorld(town);
  const tier = doc.rules.tier;
  const profile = emptyProfile(),
    level = (tier - 1) * 3;
  Object.assign(profile.coreUpgrades, { drivetrain: level, ballast: level, hydraulics: level });
  const loadout = careerLoadout(profile);
  loadout.blade = { id: 'explosive_blade', tier };
  loadout.aux = { id: 'jato_thrusters', tier };
  dozer.bladeWidthMul = loadout.bladeWidthMul;
  dozer.resistanceCut = loadout.resistanceCut;
  const rig = kit.createRig(loadout),
    triggered = new Set<string>();
  const pins = Object.entries(doc.pins),
    targets = pins.filter(([, p]) => p.kind === 'demolish').length;
  const slip = groundState(town.season, town.weather.condition, town.climate).slip;
  const status = { cash: 0, ticks: 0, targets, done: 0, notice: '', until: 0, result: '' };
  const note = (text: string) => {
    status.notice = text;
    status.until = status.ticks + 210;
  };
  const objectives = () => {
    for (const [id, p] of pins) {
      if (triggered.has(id)) continue;
      const b = buildings.get(p.target ?? '');
      if (p.kind === 'note' && Math.hypot(dozer.x - p.x, dozer.y - p.y) < 8) note(p.text ?? '');
      else if (b && p.kind === 'protect' && b.cells.some((c) => c.hp < c.maxHp || c.state !== 'intact')) {
        const fine = p.amount ?? 250;
        status.cash -= fine;
        note((p.text || 'Protected property damaged') + '  −$' + fine);
      } else if (
        b &&
        p.kind === 'demolish' &&
        b.cells.filter((c) => c.state === 'gone').length * 100 >= (p.threshold ?? 90) * b.cells.length
      ) {
        status.done++;
        status.cash += p.amount ?? 0;
        note((p.text || b.name + ' cleared') + (p.amount ? '  +$' + p.amount : ''));
      } else continue;
      triggered.add(id);
    }
    if (doc.rules.mode === 'challenge') {
      if ((targets || doc.rules.cash) && status.cash >= doc.rules.cash && status.done === targets)
        status.result = 'Contract complete';
      else if (status.ticks * SIM_DT >= doc.rules.seconds) status.result = 'County clock';
    }
  };
  function step() {
    if (status.result) return;
    if (input.consume('q')) kit.pressBladeAbility(rig, dozer.bladeDown);
    if (input.consume('Shift')) kit.pressAuxAbility(rig);
    const boost = rig.aux && rig.aux.burn > 0 ? { speed: kit.JATO_TIERS[tier].speed, turn: kit.JATO_TURN } : undefined;
    const drive = {
      ...input.axis(),
      blade: input.blade(),
      topSpeed: loadout.topSpeed,
      accel: loadout.accel,
      turnMul: loadout.turnMul,
      boost,
      grip: slip && !roadSurfaceAt(town.network, dozer.x, dozer.y).on ? 1 - slip : 1,
    };
    const events: WorldEvent[] = [];
    const parts = sweepSubsteps(Math.max(dozerSpeed(dozer), boost?.speed ?? 0) + drive.accel * SIM_DT, SIM_DT, CELL);
    for (let i = 0; i < parts; i++) {
      stepDozer(dozer, drive, SIM_DT / parts);
      const out = stepWorld(town, dozer, particles, SIM_DT / parts, { hitMul: boost ? kit.JATO_HIT_MUL : 1 });
      status.cash += out.cash;
      events.push(...out.events);
    }
    status.cash += kit.stepAttachmentEffects(town, dozer, particles, events, rig, SIM_DT);
    kit.stepRig(rig, SIM_DT, {
      cellsDestroyed: events.filter((e) => e.kind === 'breach' || e.kind === 'collapse').length,
      vehiclesWrecked: events.filter((e) => e.kind === 'crush').length,
    });
    rig.cues.length = 0;
    input.flush();
    status.ticks++;
    if (status.ticks > status.until) status.notice = '';
    objectives();
  }
  return { doc, scene, particles, step, status, input, rig, triggered };
}
