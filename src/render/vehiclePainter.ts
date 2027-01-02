import { ISO_H, ISO_Z } from '../game/constants';
export interface Vertex {
    x: number;
    y: number;
    z: number;
}
export interface VehicleFace {
    points: Vertex[];
    color: number;
    part: string;
    modelPoints?: [number,number,number][];
    surface?: { panel: import('../garage/design').Panel; matrix: import('pixi.js').Matrix };
    /** Only valid on original, unsplit panels while assembling the BSP. */
    plane?: Plane;
}
interface Plane {
    normal: Vertex;
    offset: number;
    first: number;
}
interface Node {
    plane: Plane;
    faces: VehicleFace[];
    front?: Node;
    back?: Node;
}
const EPSILON = 1e-6;
const dot = (a: Vertex, b: Vertex) => a.x * b.x + a.y * b.y + a.z * b.z;
const sub = (a: Vertex, b: Vertex): Vertex => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const cross = (a: Vertex, b: Vertex): Vertex => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
// The null direction of worldToScreen: moving toward the viewer leaves a pixel fixed.
const VIEW: Vertex = { x: 1, y: 1, z: 2 * ISO_H / ISO_Z };
export function planeOf(points: Vertex[]): Plane | undefined {
    const a = points[0]!;
    for (let i = 1; i < points.length - 1; i++) {
        const normal = cross(sub(points[i]!, a), sub(points[i + 1]!, a));
        const length = Math.hypot(normal.x, normal.y, normal.z);
        if (length < EPSILON)
            continue;
        normal.x /= length;
        normal.y /= length;
        normal.z /= length;
        return { normal, offset: dot(normal, a), first: i === 1 ? length : 0 };
    }
    return undefined;
}
export function facingPlane(points: Vertex[]) {
    const plane = planeOf(points);
    return plane && dot(plane.normal, VIEW) > EPSILON ? plane : undefined;
}
export function faceVisible(points: Vertex[]): boolean {
    return !!facingPlane(points);
}
/** Insert a face into a BSP node: coplanar faces join it, a face spanning its plane is split in two. */
function insert(node: Node | undefined, face: VehicleFace): Node | undefined {
    // Only a straddling face needs recursion. For an ordinary panel, walk
    // straight to its leaf without rewriting every parent on the way back.
    const head = node;
    while (node) {
        const { normal, offset } = node.plane;
        let front = false, back = false;
        const points = face.points;
        for (let i = 0; i < points.length; i++) {
            const p = points[i]!;
            const d = normal.x * p.x + normal.y * p.y + normal.z * p.z - offset;
            if (d > EPSILON) front = true;
            else if (d < -EPSILON) back = true;
            if (front && back) break;
        }
        if (front && back) {
            // Clipping may change the first valid triangle of a nonplanar tyre.
            const halves = splitFace(points, node.plane);
            node.front = insert(node.front, { ...face, points: halves.front, plane: undefined });
            node.back = insert(node.back, { ...face, points: halves.back, plane: undefined });
        } else if (front) {
            if (node.front) { node = node.front; continue; }
            node.front = leaf(face);
        } else if (back) {
            if (node.back) { node = node.back; continue; }
            node.back = leaf(face);
        } else node.faces.push(face);
        return head;
    }
    return leaf(face);
}
function leaf(face: VehicleFace): Node | undefined {
    const plane = face.plane ?? planeOf(face.points);
    return plane ? { plane, faces: [face] } : undefined;
}
/** Points on each side of a plane, with each edge crossing added to both. */
function splitFace(points: Vertex[], plane: Plane): { front: Vertex[]; back: Vertex[] } {
    const front: Vertex[] = [], back: Vertex[] = [];
    let da = dot(plane.normal, points[0]!) - plane.offset;
    for (let i = 0; i < points.length; i++) {
        const a = points[i]!, b = points[(i + 1) % points.length]!;
        const db = dot(plane.normal, b) - plane.offset;
        if (da >= -EPSILON)
            front.push(a);
        if (da <= EPSILON)
            back.push(a);
        if ((da > EPSILON && db < -EPSILON) || (da < -EPSILON && db > EPSILON)) {
            const t = da / (da - db), p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
            front.push(p);
            back.push(p);
        }
        da = db;
    }
    return { front, back };
}
/** For long rigid models the artist can separate neighbouring components
 * with a few axial cuts. This keeps the planes of a tiny engine fitting
 * from fragmenting the fuselage on the opposite side of the aircraft. */
function seedPartitions(cuts: number[][], axis = 0): Node | undefined {
    const layer = cuts[axis];
    if (!layer) return;
    const normal = { x: +(axis === 0), y: +(axis === 1), z: +(axis === 2) };
    const split = (lo: number, hi: number): Node | undefined => {
        if (lo === hi) return seedPartitions(cuts, axis+1);
        const mid = (lo+hi) >> 1;
        const plane = { normal, offset: layer[mid], first: 0 };
        return { plane, faces: [], front: split(mid+1, hi), back: split(lo, mid) };
    };
    return split(0, layer.length);
}

/** Order a small cached assembly by surfaces, not whole parts. Splitting intersecting
 * faces lets a cab hide the far wheel while the near wheel covers the cab's base.
 * Coplanar trim retains insertion order. This has no effect on physics. */
export function buildVehicleBSP(faces: VehicleFace[], cuts: number[][] = []) {
    let tree = seedPartitions(cuts);
    // Large body planes partition first. Starting with tire facets would slice the
    // entire cab into tiny fragments along every tread and create raster seams.
    const area = (face: VehicleFace) => {
        let sum = face.plane?.first ?? 0;
        const a = face.points[0]!;
        for (let i = sum ? 2 : 1; i < face.points.length - 1; i++) {
            const n = cross(sub(face.points[i]!, a), sub(face.points[i + 1]!, a));
            sum += Math.hypot(n.x, n.y, n.z);
        }
        return sum;
    };
    const planes = faces.map(face => ({ face, area: area(face) })).sort((a, b) => b.area - a.area);
    for (const { face } of planes)
        tree = insert(tree, face);
    // Rigid assemblies can keep the partitions in object space and
    // rotate the viewing ray instead of re-cutting geometry per frame.
    return (view: Vertex, emit: (face: VehicleFace) => void) => {
        const visit = (node: Node | undefined): void => {
            if (!node) return;
            const front = dot(node.plane.normal, view) > 0;
            visit(front ? node.back : node.front);
            for (const face of node.faces) emit(face);
            visit(front ? node.front : node.back);
        };
        visit(tree);
    };
}

export function orderVehicleFaces(faces: VehicleFace[]): VehicleFace[] {
    const result: VehicleFace[] = [];
    buildVehicleBSP(faces)(VIEW, face => result.push(face));
    return result;
}
