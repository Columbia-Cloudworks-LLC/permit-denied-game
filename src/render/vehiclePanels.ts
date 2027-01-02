import { ISO_H, ISO_W, ISO_Z } from '../game/constants';
import type { Vertex } from './vehiclePainter';

// Temporary geometry is consumed synchronously. Keep all coordinates and
// plane equations in double precision, including newly clipped tyre edges.
const EPSILON = 1e-6;
const viewZ = 2 * ISO_H / ISO_Z;

// A panel becomes a node only if it reaches an empty leaf. Coplanar
// panels append to the node in insertion order. Length counts live xyz
// scalars, so a shorter fragment never reads a stale vertex.
class Panel {
    readonly xyz: number[] = [];
    length = 0;
    color = 0;
    nx = 0;
    ny = 0;
    nz = 0;
    offset = 0;
    area = 0;
    front?: Panel;
    back?: Panel;
    last?: Panel;
    next?: Panel;

    // Initial faces are ranked by the same triangle fan area as the
    // retained painter. After a split, remeasure only the first valid
    // plane. A clipped tyre may no longer share its parent's plane.
    plane(original: boolean) {
        const p = this.xyz, n = this.length;
        const x = p[0], y = p[1], z = p[2];
        let sum = 0, found = false;
        for (let j = 3; j + 3 < n; j += 3) {
            const a = p[j]-x, b = p[j+1]-y, c = p[j+2]-z;
            const d = p[j+3]-x, e = p[j+4]-y, f = p[j+5]-z;
            const nx = b*f-c*e, ny = c*d-a*f, nz = a*e-b*d;
            const size = Math.hypot(nx, ny, nz);
            if (!found && size >= EPSILON) {
                found = true;
                this.nx = nx / size;
                this.ny = ny / size;
                this.nz = nz / size;
                if (original && this.nx + this.ny + this.nz * viewZ <= EPSILON) return false;
                this.offset = this.nx*x + this.ny*y + this.nz*z;
                if (!original) break;
            }
            sum += size;
        }
        if (!found) return false;
        this.area = sum;
        this.front = this.back = this.next = undefined;
        this.last = this;
        return true;
    }
}

type Emit = (xy: number[], color: number) => void;
export type Projection = {points: number[]; color: number};

/** Per-draw workspace for ordinary vehicle panels. Retained models use
 * buildVehicleBSP instead, with independent vertices and attached metadata. */
export class PanelPainter {
    readonly #storage: Panel[] = [];
    readonly #queue: Panel[] = [];
    #used = 0;
    #count = 0;
    readonly #paths: number[][] = [];
    #projected = 0;
    busy = false;

    begin() {
        this.#used = this.#count = 0;
        this.busy = true;
    }

    #reserve() {
        return this.#storage[this.#used++] ??= new Panel();
    }

    startPanel() {
        return this.#reserve().xyz;
    }

    endPanel(length: number, color: number) {
        const panel = this.#storage[this.#used-1];
        panel.length = length;
        panel.color = color;
        if (panel.plane(true)) this.#queue[this.#count++] = panel;
        else this.#used--;
    }

    world(points: Vertex[], color: number) {
        const p = this.startPanel();
        let k = 0;
        for (let i = 0; i < points.length; i++) {
            const v = points[i]!;
            p[k++] = v.x; p[k++] = v.y; p[k++] = v.z;
        }
        this.endPanel(k, color);
    }

    #insert(head: Panel | undefined, face: Panel, original: boolean): Panel | undefined {
        let node = head;
        const p = face.xyz, n = face.length;
        while (node) {
            const { nx, ny, nz, offset } = node;
            let sides = 0;
            for (let i = 0; i < n; i += 3) {
                const d = nx*p[i] + ny*p[i+1] + nz*p[i+2] - offset;
                if (d > EPSILON) sides |= 1;
                else if (d < -EPSILON) sides |= 2;
                if (sides === 3) break;
            }
            if (sides === 1) {
                if (node.front) { node = node.front; continue; }
                if (original || face.plane(false)) node.front = face;
            } else if (sides === 2) {
                if (node.back) { node = node.back; continue; }
                if (original || face.plane(false)) node.back = face;
            } else if (!sides) {
                face.next = undefined;
                node.last!.next = face;
                node.last = face;
            } else {
                const near = this.#reserve(), far = this.#reserve();
                const a = near.xyz, b = far.xyz;
                near.color = far.color = face.color;
                let u = 0, v = 0;
                let da = nx*p[0] + ny*p[1] + nz*p[2] - offset;
                for (let i = 0; i < n; i += 3) {
                    const j = i+3 === n ? 0 : i+3;
                    const x = p[i], y = p[i+1], z = p[i+2];
                    const db = nx*p[j] + ny*p[j+1] + nz*p[j+2] - offset;
                    if (da >= -EPSILON) { a[u++] = x; a[u++] = y; a[u++] = z; }
                    if (da <= EPSILON) { b[v++] = x; b[v++] = y; b[v++] = z; }
                    if ((da > EPSILON && db < -EPSILON) || (da < -EPSILON && db > EPSILON)) {
                        const t = da/(da-db);
                        a[u++] = b[v++] = x+(p[j]-x)*t;
                        a[u++] = b[v++] = y+(p[j+1]-y)*t;
                        a[u++] = b[v++] = z+(p[j+2]-z)*t;
                    }
                    da = db;
                }
                near.length = u;
                far.length = v;
                node.front = this.#insert(node.front, near, false);
                node.back = this.#insert(node.back, far, false);
            }
            return head;
        }
        return original || face.plane(false) ? face : undefined;
    }

    // Stable descending merges keep coplanar input order and avoid a new
    // sort work array and boxed floating-point comparator results per car.
    readonly #work: Panel[] = [];
    #ordered() {
        const n = this.#count;
        let from = this.#queue, to = this.#work;
        for (let width=1; width<n; width*=2) {
            for (let start=0; start<n; start+=2*width) {
                const mid = Math.min(n,start+width), end = Math.min(n,mid+width);
                let a = start, b = mid;
                for (let i=start; i<end; i++) {
                    to[i] = b === end || (a < mid && from[a].area >= from[b].area) ? from[a++] : from[b++];
                }
            }
            const old = from; from = to; to = old;
        }
        return from;
    }

    // Synchronous mesh sinks need only one path of each length. A road
    // model keeps its ordered projections. Graphics retains independent paths.
    draw(emit: Emit, cache?: Projection[], synchronous = false) {
        this.#projected = 0;
        const list = this.#ordered();
        let root: Panel | undefined;
        for (let i = 0; i < this.#count; i++) root = this.#insert(root, list[i]!, true);
        if (root) this.#visit(root, emit, cache, synchronous);
        if (cache && cache.length !== this.#projected) cache.length = this.#projected;
    }

    #visit(node: Panel, emit: Emit, cache: Projection[] | undefined, synchronous: boolean) {
        const front = node.nx + node.ny + node.nz * viewZ > 0;
        const first = front ? node.back : node.front, last = front ? node.front : node.back;
        if (first) this.#visit(first, emit, cache, synchronous);
        for (let f: Panel | undefined = node; f; f = f.next) {
            const n = f.length/3*2, p = f.xyz;
            let xy: number[];
            if (cache) {
                const row = cache[this.#projected++] ??= { points: new Array<number>(n), color: 0 };
                row.color = f.color;
                xy = row.points;
                if (xy.length !== n) xy.length = n;
            } else if (synchronous) xy = this.#paths[n] ??= new Array<number>(n);
            else xy = new Array<number>(n);
            for (let i=0, j=0; i<f.length; i+=3) {
                xy[j++] = (p[i]-p[i+1])*ISO_W;
                xy[j++] = (p[i]+p[i+1])*ISO_H - p[i+2]*ISO_Z;
            }
            emit(xy,f.color);
        }
        if (last) this.#visit(last, emit, cache, synchronous);
    }
}
