import type { IsolateLot } from '../debug/isolateLot';
import { buildingBonus } from '../structure/building';
import { facadeTrimPlan } from '../structure/facadeTrim';
import { MATERIALS, type Material } from '../structure/materials';
import { monumentFall, monumentSweep } from '../structure/monument';
import { ROOFTOP_KINDS, rooftopKit } from '../structure/rooftop';
import { cellPresent, type Building } from '../structure/types';
import { bayBuildings } from '../world/yardCatalog';
import type { Subject } from './package';

/** A titled table of facts the game derives from a definition. Read-only: these are not authored. */
export interface InspectSection {
  title: string;
  note?: string;
  rows: [label: string, value: string][];
}

const yes = (value: boolean): string => value ? 'yes' : 'no';
const tally = (items: readonly string[]): string => {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1);
  return [...counts].map(([name, n]) => n > 1 ? `${name} ×${n}` : name).join(', ') || 'none';
};
const material = (id: Material): string => {
  const m = MATERIALS[id];
  return `${id} · hp ${m.hp} · density ${m.density} · crush ${m.crushability} · span ${m.beamSpan}`;
};

function structure(b: Building, authoredCore: boolean): InspectSection {
  const ground = b.cells.filter(cell => cell.floor === 0);
  const core = b.coreCollapse;
  return {
    title: 'Structure', rows: [
      ['cells', `${b.cells.filter(cellPresent).length} standing of ${b.cells.length} · ${b.w}×${b.d}×${b.floors} at ${b.cellSize}`],
      ['ground supports', `${ground.filter(cell => cell.isSupport).length} of ${ground.length} ground cells`],
      ['slabs / rooms / fixtures', `${b.floorTiles.length} tiles · ${b.layout.rooms.length} rooms · ${b.fixtures.length} fixtures`],
      ['collapse model', core ? `${authoredCore ? 'authored' : 'automatic'} core · ${core.definition.supports.length} supports · fails under ${Math.round(core.definition.capacityThreshold * 100)}%` : 'per-cell support'],
      ['collapse timing', core ? `warning ${core.definition.warningDuration}s · fall ${core.definition.duration}s` : `fall ${b.construction.fallDuration}s · delay ${b.construction.failureDelay}s`],
      ['building bonus', `$${buildingBonus(b)}`],
    ],
  };
}

function materials(b: Building): InspectSection {
  const c = b.construction;
  return {
    title: 'Material palette', note: `Construction preset “${c.id}” · ${c.walls} walls. Values come from materials.ts.`,
    rows: (['structure', 'skin', 'floor', 'roof'] as const).map(part => [part, material(c[part])]),
  };
}

function roof(b: Building): InspectSection {
  const kit = rooftopKit(b);
  return {
    title: 'Roof & rooftop equipment', note: 'Equipment is generated from occupancy and seed; it is not authored per package.',
    rows: [
      ['roof', `${b.roof}${b.roof === 'flat' ? '' : ` · ridge along ${b.roofAxis}`} · ${b.roofs.length} sections${b.roofForm ? ` · regional form ${b.roofForm.id}` : ''}`],
      ['equipment kit', kit ?? 'none'],
      ['fixtures', tally(b.rooftop.map(fixture => fixture.kind))],
      ['dead load', `${b.rooftop.reduce((n, fixture) => n + ROOFTOP_KINDS[fixture.kind].mass, 0).toFixed(1)} mass · ${b.rooftop.filter(fixture => fixture.heavy).length} heavy units`],
    ],
  };
}

function trim(b: Building): InspectSection {
  const plan = facadeTrimPlan(b);
  return {
    title: 'Facade trim', note: 'Derived from theme, construction, roof, features and traits. Authored facade details always win.',
    rows: [
      ['faces', `street ${plan.street} · service ${plan.service}`],
      ['masonry', `belt ${yes(plan.belt)} · cornice ${plan.cornice} · plinth ${plan.plinth} · corners ${plan.corners}`],
      ['openings', `lintels ${plan.lintels} · sills ${yes(plan.sills)} · shutters ${yes(plan.shutters)} · transom ${yes(plan.transom)}`],
      ['awning', b.features.awning ? plan.awning : 'none'],
      ['mounted gear', tally([...plan.items.values()].flat())],
      ['authored details', tally(b.facadeDetails.map(detail => detail.kind))],
    ],
  };
}

function special(b: Building): InspectSection | undefined {
  const rows: InspectSection['rows'] = [];
  if (b.monument) {
    const def = b.monument.definition;
    rows.push(['monument', `${def.figure} · ${monumentFall(def)} · ${def.height} tall · sweeps ${monumentSweep(def).toFixed(1)} from the plinth`]);
    rows.push(['plinth', `${b.monument.columns.length} wall cells · goes under ${Math.round(def.minimumSupport * 100)}% of any storey · pays $${def.bonus}`]);
  }
  if (b.elevatedTank) rows.push(['elevated tank', `radius ${b.elevatedTank.definition.radius} · needs ${b.elevatedTank.definition.minimumLegs} of 4 legs`]);
  for (const silo of b.silos ?? []) rows.push([`silo ${silo.definition.id}`, `⌀${silo.definition.diameter} cells · ${silo.definition.height} tall · needs ${silo.definition.minimumSupports} of 8 supports`]);
  if (b.canopy) rows.push(['canopy', 'open roof on columns']);
  if (b.openDecks) rows.push(['open decks', 'slabs on continuous columns']);
  return rows.length ? { title: 'Monument & special structure', rows } : undefined;
}

/** Everything the game derives from the subject on this lot, for the inspector's read-only tab. */
export function inspectSubject(subject: Subject, lot: IsolateLot): InspectSection[] {
  if (subject.kind==='prop')return [{title:'Prop',rows:[['base',subject.source.base]]}];
  if (subject.kind === 'vehicle') {
    const d = subject.definition;
    return [
      {
        title: 'Assembly', note: 'Parts are built from the body plan; attachments follow from body, steering and the lightbar flag.',
        rows: [
          ['parts', `${d.parts.length} of at most 16 · ${d.crushable ? 'crushes under the dozer' : 'breaks apart'}`],
          ['drive', `${d.drive.steering} · speed ${d.drive.speed} · accel ${d.drive.accel} · turn ${d.drive.turn} · wheelbase ${d.drive.wheelbase.toFixed(2)}`],
          ['paints', d.paints.map(paint => `#${paint.toString(16).padStart(6, '0')}`).join(' / ')],
        ],
      },
      {
        title: 'Parts',
        rows: d.parts.map(part => [part.id, `${part.role} on ${part.parent ?? '—'} · ${part.shape} ${part.length.toFixed(2)}×${part.width.toFixed(2)}×${part.height.toFixed(2)} · ${part.color} · mass ${part.mass.toFixed(2)}`]),
      },
    ];
  }
  const b = bayBuildings(lot.bay)[0];
  if (!b) return [];
  return [structure(b, !!subject.definition.coreCollapse), materials(b), roof(b), trim(b), special(b)].filter((section): section is InspectSection => !!section);
}
