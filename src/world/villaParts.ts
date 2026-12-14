import { createBuilding } from '../structure/building';
import { cellPresent, type Building } from '../structure/types';
import { archetypeById } from './archetypes';
import type { Town } from './town';
import { terrainHeightAt } from './roads';

export interface Frame {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  d: number;
  cs?: number;
  material?: 'timber'|'block'|'steel';
  /** Omitting the list builds a solid edge, e.g. the perimeter of a stone pedestal. */
  posts?: {x:number;y:number}[];
}

/**
 * Use the same load-bearing wall/column grid as the building packages. There is
 * no enclosed room, plant or roof sheeting on this kind of open structure.
 * Its authored painter reads actual cell damage and the sim owns the debris.
 */
export function shell(t: Town, spec: Frame) {
  const {w,d,x,y,id,label,posts,cs=1,material='steel'}=spec;
  const host=archetypeById(material==='timber'?'ranch':material==='block'?'pump-house':'steel-warehouse');
  const layout:Building['layout']={partitions:false,rooms:[{
    id:'pad',kind:'production',floor:0,x:0,y:0,w:1,d:1,finish:'concrete',contents:[],
  }]};
  const canopy=posts ? {...archetypeById('service-station-canopy'), w,d, layout,
    footprint:[Array(d).fill('#'.repeat(w))],
    canopy:{columns:posts},facadeDetails:[]} : undefined;
  const b=createBuilding({
    construction:host.construction,layout,openings:[],facadeDetails:[],
    features:{parapet:false,chimney:false,awning:false,porch:false,garage:false},
    kind:'industrial',name:label,x,y,w,d,cellSize:cs,floors:1,roof:'flat',windowStride:0,
    mask:[Array.from({length:w},()=>Array<boolean>(d).fill(true))],
  },canopy);
  b.ownShell=true;
  b.lotId=id;
  b.roofs=[]; b.rooftop=[]; b.decorBoxes=[];
  b.elev=terrainHeightAt(t.terrain,x+w*cs/2,y+d*cs/2);
  return b;
}

export function standing(b: Building) {
  return !b.retired && !b.fullyDown && b.cells.some(cellPresent);
}

export function solid(b: Building, x:number,y:number) {
  const cell=b.grid[0]?.[x]?.[y];
  return !!cell && cellPresent(cell);
}

/** A post at each end and intermediate uprights at most four metres apart. */
export function bays(w:number,d:number) {
  const n=Math.max(1,Math.ceil((w-1)/4));
  const xs=[...new Set(Array.from({length:n+1},(_,i)=>Math.round((w-1)*i/n)))];
  return xs.flatMap(x=>d===1?[{x,y:0}]:[{x,y:0},{x,y:d-1}]);
}
