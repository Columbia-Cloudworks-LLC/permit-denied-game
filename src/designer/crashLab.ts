import type { Garage, Joint, Zone } from '../garage/design';
import { zones, softness, bolts, defaultJoint } from '../garage/design';
import { sector } from '../garage/assembly';
import { design } from './garageTools';
import { btn, el, field, group, menu, row, toggled } from './ui';
import { pretty } from './parts';
import { makeCue, type WreckDesk } from './wreck';
import { type Cue, type Plan, type Aim, effects } from '../wreck/plan';
import type { VehicleState } from '../vehicle/types';

export const crashTests: Record<string, Partial<Aim>> = {
  'Head-on ram': { side: 'east', blade: false, speed: 'ram' },
  'T-bone': { side: 'south', blade: true, speed: 'ram' },
  'Rear-end shunt': { side: 'west', blade: false, speed: 'ram' },
  'Full crush': { side: 'east', blade: true, speed: 'boost' },
};
const recipes: Record<string, [string, Cue['action'], Cue['burst']?]> = {
  'Engine block': ['engine', 'smoke', 'steam'],
  'Fuel tank': ['rear-deck', 'spill'],
  'EV battery': ['cab', 'sparks', 'arc'],
  'Glass canopy': ['glass', 'dust', 'glass'],
  'Oil slick': ['engine', 'spill'],
  'Volatile cargo': ['cargo', 'blast'],
  'Metal sparks': ['bumper-front', 'sparks'],
  'Engine fire': ['engine', 'smoke', 'flame'],
};
export function stampHazard(plan: Plan, name: string, target: string) {
  const [, action, burst] = recipes[name];
  const first = makeCue(plan, target, action);
  first.burst = burst;
  first.when = 'hit';
  if (name === 'Glass canopy') first.minDamage = 0.35;
  if (name === 'Engine block') {
    const leak = makeCue(plan, target, 'spill', 9, first.id);
    makeCue(plan, target, 'smoke', 19, leak.id).burst = 'flame';
  }
  if (name === 'Fuel tank') makeCue(plan, target, 'blast', 19, first.id).punch = 5;
  if (name === 'Volatile cargo') first.delay = 4;
  return first;
}
export const fxCount = (p: Plan) => p.cues.filter((c) => effects.some((x) => x === c.action)).length;
const raw = (key: string) => key.replace(/^part:/, '');
export function tune(w: WreckDesk, edit: (g: Garage) => void) {
  w.pause(false);
  w.e.edit((s) => edit(design(s)));
}
export function paintZones(w: WreckDesk, ids: string[]) {
  const keys = new Set(ids.map((k) => sector(raw(k))));
  tune(w, (g) => {
    for (const key of keys) g.sectors[key].softness = w.softness;
  });
}
function dial(title: string, n: number, change: (v: number) => void) {
  const input = el('input');
  input.type = 'range';
  input.min = '0';
  input.max = '100';
  input.value = String(Math.round(n * 100));
  input.setAttribute('aria-label', title);
  const out = el('output', '', input.value + '%');
  input.oninput = () => (out.textContent = input.value + '%');
  input.onchange = () => change(input.valueAsNumber / 100);
  return row('wr-slider', row('wr-line', el('span', '', title), out), input);
}
export const stats = (v: VehicleState) => {
  const worst = Math.round(Math.max(...(v.custom?.crush ?? [v.compact.amount])) * 100);
  return worst + '% crush · ' + v.parts.filter((p) => p.detached).length + ' off · ' + v.status;
};
export function crashInspector(w: WreckDesk, p: HTMLElement) {
  const a = w.replay.lot.bay.asset.vehicle?.garage;
  if (!a) return;
  const g = a.design,
    key = raw(w.chosen),
    part = w.replay.lot.bay.asset.vehicle!.parts.find((x) => x.id === key);
  if (w.pane === 'Impact') {
    const tests = group('Derby crash lab', el('small', '', 'All four runs use the current turntable heading.'));
    for (const [name, preset] of Object.entries(crashTests))
      tests.append(
        btn(name, () => {
          w.setAim({ ...preset, offset: 0 });
          w.play();
        }),
      );
    tests.prepend(
      toggled(
        btn('Follow vehicle', () => {
          w.trackVehicle = !w.trackVehicle;
          w.seek(w.frame);
          w.e.refresh();
        }),
        w.trackVehicle,
      ),
    );
    p.append(tests);
  }
  if (w.pane === 'Review' || w.pane === 'Inspect' || w.pane === 'Impact') {
    const info = el('small', 'vg-results', stats(w.replay.lot.bay.vehicle!));
    p.append(
      group(
        'Same-input comparison',
        info,
        btn(w.reference ? 'Clear reference' : 'Pin this build', () => w.toggleReference()),
        btn(w.baseline ? 'View current' : 'Compare at this frame', () => w.compare()),
      ),
    );
  }
  if ((w.pane === 'Fracture' || w.pane === 'Inspect') && !w.baseline) {
    const zone: Zone = sector(key),
      z = g.sectors[zone];
    const select = (v: Zone) => {
      const i = a.zones.findIndex((s, i) => s === v && w.replay.lot.bay.asset.vehicle!.parts[i].role !== 'wheel');
      if (i >= 0) {
        w.selected = 'part:' + w.replay.lot.bay.asset.vehicle!.parts[i].id;
        w.e.refresh();
      }
    };
    const config = group(
      'Crumple zones',
      field(
        'Sector',
        menu('Sector', zones, zone, select, [
          'Front nose',
          'Engine bay',
          'Cabin',
          'Left flank',
          'Right flank',
          'Rear / bed',
        ]),
      ),
      field(
        'Softness',
        menu('Softness', softness, part ? z.softness : w.softness, (soft) => {
          w.softness = soft;
          if (part) tune(w, (g) => (g.sectors[zone].softness = soft));
        }),
      ),
      el(
        'small',
        '',
        a.armor[zone] > 1
          ? 'Armor fitted · ' + a.armor[zone].toFixed(2) + '× resistance'
          : 'Paint across parts to set softness.',
      ),
    );
    if (part)
      config.append(
        dial('Max crush', z.maxCrush, (n) => tune(w, (g) => (g.sectors[zone].maxCrush = n))),
        dial('Crease', z.crease, (n) => tune(w, (g) => (g.sectors[zone].crease = n))),
      );
    p.append(config);
    if (part && part.role !== 'frame' && part.role !== 'engine' && part.role !== 'cab') {
      const j = g.joints[key] ?? { ...defaultJoint(), bolts: part.role === 'wheel' ? 'tight' : 'standard' };
      const change = (patch: Partial<Joint>) => {
        w.pause(false);
        w.e.edit((s) => {
          design(s).joints[key] = { ...j, ...patch };
          if (!patch.debris) return;
          const plan = (s.destruction ??= { cues: [], rules: [] }) as Plan;
          const target = 'part:' + key;
          let rule = plan.rules.find((r) => r.target === target);
          if (!rule) {
            rule = { target };
            plan.rules.push(rule);
          }
          rule.debris = patch.debris === 'glass' ? 'glass' : 'metal';
          rule.size = patch.debris === 'plastic' ? 0.5 : patch.debris === 'steel' ? 1.45 : 1;
          rule.stay = patch.debris === 'steel' ? 'heavy' : patch.debris === 'plastic' ? 'light' : 'normal';
        });
      };
      const joints = group(
        'Detach · ' + pretty(key),
        field(
          'Pop off',
          menu('Pop off', bolts, j.bolts, (bolts) => change({ bolts })),
        ),
        field(
          'Style',
          menu('Style', ['fly', 'hinge'] as const, j.style, (style) => change({ style }), [
            'Fly clean off',
            'Hinge and flap',
          ]),
        ),
        field(
          'Debris',
          menu('Debris', ['metal', 'glass', 'steel', 'plastic'] as const, j.debris, (debris) =>
            change({ debris }),
          ),
        ),
      );
      if (part.role === 'wheel')
        joints.append(
          toggled(
            btn('Disable if axle loses both', () => change({ pairLoss: !j.pairLoss })),
            j.pairLoss,
          ),
        );
      p.append(joints);
    }
  }
  if (w.pane === 'Effects' && !w.cue) {
    const groupFX = group(
      'Mechanical hazards · ' + fxCount(w.plan) + '/8',
      el('small', '', 'Use the selected part or stamp the suggested bay.'),
    );
    for (const [name, [id]] of Object.entries(recipes)) {
      groupFX.append(
        btn(name, () => {
          const target = part
            ? w.chosen
            : w.parts.has('part:' + id)
              ? 'part:' + id
              : w.parts.has('part:cargo')
                ? 'part:cargo'
                : w.chosen;
          const plan = structuredClone(w.plan);
          stampHazard(plan, name, target);
          if (fxCount(plan) > 8) return w.e.toast('Eight FX stamps per vehicle · remove one first');
          w.selected = target;
          w.edit((p) => {
            w.cueId = stampHazard(p, name, target).id;
          });
        }),
      );
    }
    p.append(groupFX);
  }
}
