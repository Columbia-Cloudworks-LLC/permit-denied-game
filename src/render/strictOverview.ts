export { landChip } from './landedChips';
import type { ParticlePool } from '../fx/particles';
import type { Rubble } from '../structure/types';
import { reserveRubble } from '../sim/debris';
import { BodyDraw } from './WorldRenderer';
import { Graphics, type Renderer, type WebGLRenderer } from 'pixi.js';
import { SIM_DT } from '../game/constants';
import { coreDrop } from '../structure/coreCollapse';
import { defaultDebugView } from '../debug/view';
import { currentGround, onGround } from './groundProjection';
import { drawStructureShade, fallingColumns, openingCasts } from './buildingShade';
import { Contour } from './contour';
import type { Building } from '../structure/types';
import type { Town } from '../world/town';
import { daylight, setSunlight, sunlightFor, type Daylight } from './lighting';
import { OverviewMesh, type Art } from './overviewMesh';
import { drawCoreStorey } from './coreCollapseDraw';
import { hasStaticTrim } from './staticTrim';

// The falling painter uses the building at release. Only pristine, static
// upper storeys can use dispatch geometry. Ground damage, burial and fades
// still run through the live painter. One owner consumes each prepared set.
interface UpperStoreys {
  sun: string; snow: boolean;
  x: number; y: number; floors: number;
  walls: number; roofs: number; plant: number;
  trim: Building['facadeDetails'];
  wall: Building['placeWall']; roof: Building['placeRoof'];
  art: Map<string,Art>;
}
const preparedStoreys = new WeakMap<Building, UpperStoreys>();

function intactUpper(b: Building) {
  if (!b.coreCollapse || b.floors < 2 || b.powerOut || b.openDecks || b.silos?.length ||
      b.strippedCrown || b.directedPanels || b.crownMotion || b.blastCrown || b.roofImpact ||
      b.victoryReplay || b.wallFrame || !hasStaticTrim(b) || b.placeModel ||
      b.ownShell || b.fanClock !== undefined || b.authoredBlocks) return false;
  for (const c of b.cells) if (c.floor && (c.state !== 'intact' || c.hp !== c.maxHp || c.buckled ||
      c.damagedAtRelease || c.burning || c.sag || (c.cladding && c.cladding.hp !== c.cladding.maxHp))) return false;
  for (const r of b.roofs) if (r.state !== 'intact' || r.sag || r.freeDrop) return false;
  for (const f of b.rooftop) if (f.state !== 'mounted') return false;
  return true;
}

// A body and its command are reserved as a pair. A command that loses
// visibility and returns later gets the ordinary, fresh pose stamp.
const commands = new WeakMap<Rubble,BodyDraw>();
export function takeDraw(r: Rubble, wreckage: Town['wreckage']) {
  const draw = commands.get(r);
  if (!draw) return;
  commands.delete(r);
  draw.wreckage = wreckage;
  return draw;
}

export function prepareTown(town: Town, particles: ParticlePool, preset: Daylight, device: Renderer) {
  let groundCells = 0;
  for (const b of town.buildings) if (b.coreCollapse)
    for (const c of b.cells) if (!c.floor && c.state !== 'gone') groundCells++;
  particles.prepareBursts(groundCells);
  if (particles.burstReserve >= 16384) {
    const slots = reserveRubble(town,Math.min(6144,groundCells*5));
    for (const r of slots) commands.set(r,new BodyDraw(r,town.wreckage));
  }
  if (!device || !('gl' in device) || device.context?.webGLVersion !== 2) return;
  if (town.buildings.some(b=>b.coreCollapse)) {
    const previous = daylight();
    const packer = new OverviewMesh();
    try {
      setSunlight(sunlightFor(town.climate, town.weather, town.look, town.home?.daylight ?? preset));
      prepareStoreys(packer, device,town.buildings,town.groundCondition === 'snow',drawCoreStorey);
      if (particles.burstReserve >= 16384 && town.network?.grade) {
        onGround(town.network.grade, () => prepareCasts(town.buildings));
      }
    } catch (error) {
      console.warn('Unable to finish tower preparation',error);
    } finally {
      setSunlight(previous);
      packer.destroy();
    }
  }
}

// One opening pose per tower, owned only until the first falling draw. The
// fixed simulation step makes the release pose predictable. Cache projected
// outlines, never final pixels or the live caster bounds. A changed receiver,
// light, detail setting or column (including a skipped step) repaints normally.
type Columns = ReturnType<typeof fallingColumns>;
type Band = {points: number[]; color: number; alpha: number; order?: number[]};
function installCast(b: Building, columns: Columns, bands: Band[]) {
  const field = currentGround(), revision = field?.revision, sun = daylight();
  openingCasts.set(b, (g,detail,live) => {
    openingCasts.delete(b);
    const sink = (g as Graphics & {shadowFaces?: OverviewMesh}).shadowFaces;
    const now = daylight();
    if (!sink || detail || currentGround() !== field || revision !== field?.revision ||
        sun.key !== now.key || sun.direct !== now.direct || sun.shade !== now.shade ||
        sun.dx !== now.dx || sun.dy !== now.dy || live.length !== columns.length) return false;
    for (let i = 0; i < live.length; i++) {
      const p = columns[i], q = live[i];
      if (p.x !== q.x || p.y !== q.y || p.w !== q.w || p.d !== q.d ||
          p.lo !== q.lo || p.hi !== q.hi || p.exposure !== q.exposure) return false;
    }
    for (const band of bands) sink.polygon(band.points,band.color,band.alpha,band.order);
    return true;
  });
}

export function prepareCasts(buildings: readonly Building[]) {
  // Budget the retained numeric elements, including all triangle indices.
  // No scratch path is lent to cast(), so each recorded path owns its array.
  let remaining = 4 * 1024 * 1024 / 8;
  const view = defaultDebugView(), contour = new Contour();
  let bands: Band[] = [];
  const recorder = Object.assign(new Graphics(), {shadowFaces:{
    polygon(points: number[], color: number, alpha: number) {
      const order = points.length > 12 ? contour.indices(points).slice() : undefined;
      remaining -= points.length + (order?.length ?? 0);
      bands.push({points,color,alpha,order});
    },
  }});
  try {
    for (const b of buildings) {
      const core = b.coreCollapse;
      if (!core || core.phase !== 'standing' || b.openDecks || b.floors < 2) continue;
      const drop = coreDrop(b.floors,Math.min(1,SIM_DT/core.definition.duration));
      const pose: Building = {...b,coreCollapse:{...core,phase:'falling',drop}};
      const columns = fallingColumns(pose,view.maxFloor);
      bands = [];
      drawStructureShade(recorder,pose,view,false,columns);
      if (remaining < 0) break;
      if (bands.length) installCast(b,columns,bands);
    }
  } finally { recorder.destroy({context:true}); }
}

// Use a temporary mesh during town load. Retain neither a Graphics
// context nor a renderer in the prepared set. Bound idle storage across
// the whole town. Falling floors beyond the reservation paint normally.
export function prepareStoreys(mesh: OverviewMesh, renderer: WebGLRenderer, buildings: readonly Building[], snow: boolean,
  paint: (g: Graphics, b: Building, floor: number, burial: number, snow: boolean) => void) {
  let free = 24 * 1024 * 1024;
  for (const b of buildings) {
    if (!intactUpper(b)) continue;
    const art = new Map<string,Art>();
    for (let floor=1; floor<b.floors; floor++) {
      const key = 'core:'+b.id+':'+floor+':'+Number(snow);
      const a = mesh.packStorey(renderer,key,g=>paint(g,b,floor,0,snow));
      if (!a) return;
      if (!a.local) continue;
      free -= a.local.byteLength + a.data.byteLength;
      if (free < 0) return;
      a.seen = -1;
      art.set(key,a);
    }
    if (art.size) preparedStoreys.set(b,{art, snow, sun:daylight().key, x:b.x, y:b.y, floors:b.floors,
      wall:b.placeWall, roof:b.placeRoof, walls:b.cells.length, roofs:b.roofs.length,
      plant:b.rooftop.length, trim:b.facadeDetails});
  }
}

export function adoptStoreys(mesh: OverviewMesh, live: Building, shell: Building, snow: boolean) {
  const bank = preparedStoreys.get(live);
  if (!bank) return;
  preparedStoreys.delete(live);
  if (shell === live || bank.snow !== snow || bank.sun !== daylight().key ||
      bank.x !== shell.x || bank.y !== shell.y || bank.floors !== shell.floors ||
      bank.wall !== shell.placeWall || bank.roof !== shell.placeRoof ||
      bank.walls !== shell.cells.length || bank.roofs !== shell.roofs.length ||
      bank.plant !== shell.rooftop.length || bank.trim !== shell.facadeDetails || !intactUpper(shell)) return;
  mesh.installStoreys(bank.art);
}

const prepared = new WeakSet<OverviewMesh>();
export function primeBurst(mesh: OverviewMesh, capacity: number, device: Renderer) {
  if (capacity < 16384 || prepared.has(mesh) || !('gl' in device) || !device.texture ||
      !mesh.preparePackets(capacity,capacity,0,device)) return false;
  prepared.add(mesh);
  mesh.reserveFaces(capacity);
  return true;
}
