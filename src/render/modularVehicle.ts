import { farms } from "./farms/registry";
import { vehiclePanel, type FaceGraphics } from './solidFace';
import { cityArt } from './cityArt';
import { daylight, illuminate, sideLight } from "./lighting";
import { ISO_W, ISO_Z } from '../game/constants';
import { PanelPainter, type Projection } from './vehiclePanels';
import type { Graphics } from 'pixi.js';
import { vehicleDefinition } from '../vehicle/definitions';
import { partPose, detachedRoot, customVehicle } from '../vehicle/runtime';
import type { VehicleState } from '../vehicle/types';
import { depthKey, worldBoundsToScreen, worldToScreen, type ScreenAabb } from '../world/iso';
import { cross, facingPlane, orderVehicleFaces, type VehicleFace, type Vertex } from './vehiclePainter';
function vehicleAssemblies(v: VehicleState): (number | undefined)[] {
    const roots: (number | undefined)[] = [undefined];
    for (let i = 0; i < v.parts.length; i++) if (v.parts[i]!.detached) roots.push(i);
    return roots;
}
interface RenderGroup { roots: (number | undefined)[]; bounds: ScreenAabb; depth: number }
type PoseStamp = Pick<VehicleState, 'revision' | 'x' | 'y' | 'heading' | 'elev' | 'pitch' | 'roll' | 'steer' | 'scale'>;
const groupCache = new WeakMap<VehicleState, PoseStamp & { groups: RenderGroup[] }>();
/** Nearby detached pieces must share painter order with their wreck. Once their
 * screen bounds separate, they can be culled and sorted independently in the town. */
export function vehicleRenderGroups(v: VehicleState): RenderGroup[] {
    // Check scalar pose before formatting any keys, even for parked cars
    // whose body and every detached piece are outside the shadow margin.
    const cached = groupCache.get(v);
    if (cached && cached.revision === v.revision && cached.x === v.x && cached.y === v.y &&
        cached.heading === v.heading && cached.elev === v.elev && cached.pitch === v.pitch &&
        cached.roll === v.roll && cached.steer === v.steer && cached.scale === v.scale) return cached.groups;
    const roots = vehicleAssemblies(v);
    const groups: RenderGroup[] = roots.map(root => {
        const bounds = {minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity};
        const pose = partPose(v,root??0);
        v.parts.forEach((_,i)=>{
            if (roots.length > 1 && detachedRoot(v, i) !== root) return;
            const p = i === (root ?? 0) ? pose : partPose(v, i), r = (p.length+p.width)/2+Math.abs(p.shearX)+Math.abs(p.shearY);
            const tilt=Math.abs(p.pitch)*p.length/2+Math.abs(p.roll)*p.width/2;
            const b=worldBoundsToScreen(p.x-r,p.y-r,r*2,r*2,Math.max(0,p.z-tilt),p.z+p.height+tilt);
            bounds.minX=Math.min(bounds.minX,b.minX);bounds.minY=Math.min(bounds.minY,b.minY);
            bounds.maxX=Math.max(bounds.maxX,b.maxX);bounds.maxY=Math.max(bounds.maxY,b.maxY);
        });
        return {roots:[root],bounds,depth:depthKey(pose.x,pose.y,pose.z+pose.height/2)};
    });
    for(let changed=true;changed;) {
        changed=false;
        outer:for(let i=0;i<groups.length;i++)for(let j=i+1;j<groups.length;j++) {
            const a=groups[i]!,b=groups[j]!,x=a.bounds,y=b.bounds;
            if(x.minX>y.maxX||x.maxX<y.minX||x.minY>y.maxY||x.maxY<y.minY)continue;
            a.roots.push(...b.roots);x.minX=Math.min(x.minX,y.minX);x.minY=Math.min(x.minY,y.minY);
            x.maxX=Math.max(x.maxX,y.maxX);x.maxY=Math.max(x.maxY,y.maxY);
            groups.splice(j,1);changed=true;break outer;
        }
    }
    const { revision, x, y, heading, elev, pitch, roll, steer, scale } = v;
    groupCache.set(v, { revision, x, y, heading, elev, pitch, roll, steer, scale, groups });
    return groups;
}
interface VehiclePaint {
    model: VehicleState;
    version: string;
    offsetX: number;
    offsetY: number;
}
const roadPoses = new WeakMap<VehicleState, VehiclePaint>();
// Only a private, synchronously consumed road cache can donate its storage.
// Retained Graphics paths and shared opening poses have independent lifetimes.
interface RoadPanels {
    /** Minimum height before culling, including the far tyre surfaces. */
    clearance: number;
    sun?: string;
    panels: Projection[];
    retained?: boolean;
}
const projectedRoad = new WeakMap<VehicleState, RoadPanels>();
// Only after the mesh verifies owner, pose, offset and light. The next
// translation can reuse the projected doubles instead of rebuilding a BSP.
export function adoptRoadPanels(v: VehicleState, model: VehicleState) {
    const pose = roadPoses.get(v), panels = projectedRoad.get(model);
    if (pose && panels?.sun) {
        panels.retained = true;
        projectedRoad.set(pose.model, panels);
    }
}
const ROAD_ZOOM = 1.35;
const PROJECT = Math.SQRT2 * ISO_W * ROAD_ZOOM;

/** A moving driver's revision ticks even while it waits. For intact, rigid road
 * traffic, keep the same full BSP and reuse it in local coordinates. The
 * pose is independent of the camera throughout this zoom range. Limit rounding
 * of heading, steering and attitude to subpixel changes. A sloped receiver
 * still gets both shadows in world coordinates. Center, painter depth, deck
 * height and every physical input stay exact. */
export function vehiclePaint(v: VehicleState, zoom: number, player?: { x: number; y: number }): VehiclePaint {
    const d = vehicleDefinition(v.definitionId);
    // The civilian trim package still differs when a driveway or traffic agent overrides the paint.
    const paint = v.residential?.paint ?? v.traffic?.paint ?? d.paints[v.variant];
    // Keep full detail inside the interaction radius, including the moment before a hit.
    if (v.custom || !v.traffic || zoom > ROAD_ZOOM || (player && (v.x - player.x) ** 2 + (v.y - player.y) ** 2 < 25) ||
        v.debugParts || v.residential || v.status !== 'operational' ||
        (d.family !== 'passenger' && d.family !== 'truck') || (!v.grade && (v.roll || v.pitch)) || v.compact.target ||
        v.parts.some(p => p.detached || p.damage || p.bendX || p.bendY || p.crush)) {
        return { model: v, offsetX: 0, offsetY: 0,
            version: [v.definitionId, v.variant, paint, v.revision, v.x, v.y, v.heading, v.elev, v.pitch, v.roll, v.steer, v.scale, v.odo, v.debugParts].join(':') };
    }

    // Integer divisions of a right angle keep cardinal headings exact. At
    // half a step the corner travels <= .27px, plus <= .16px for steering.
    const divisions = Math.ceil(Math.PI / 4 * PROJECT * v.scale * (d.length + d.width) / 2 / .27);
    const bin = Math.round(v.heading * divisions / (Math.PI / 2));
    const wheel = Math.round(v.steer * v.scale * 60);
    // Translate along z independently of the slope. Keep a positive reference
    // elevation for undercarriage vertices, which clamp at the world floor.
    // Share only the ordinary distant road pose. Never round a damaged part.
    let pose = roadPoses.get(v);
    let pitch = 0, roll = 0, base = v.elev;
    if (v.grade) {
        const steps = Math.ceil((d.length + d.width) * v.scale * ROAD_ZOOM * ISO_Z / (4 * .18));
        pitch = Math.round(v.pitch * steps) / steps;
        roll = Math.round(v.roll * steps) / steps;
        if (base > 1.6) base = 2;
        else if (pose && pose.model.elev !== base) {
            // Translating a rigid assembly along Z does not change its
            // BSP. Both poses must clear the world-floor clamp. Reject
            // even an invisible tyre that would change the silhouette.
            const old = pose.model, art = projectedRoad.get(old);
            if (art?.sun && art.clearance > 0 && art.clearance + (base - old.elev) > 1e-6 &&
                old.grade && old.definitionId === v.definitionId && old.scale === v.scale &&
                old.heading === bin * (Math.PI / 2) / divisions && old.steer === wheel / (v.scale * 60) &&
                old.pitch === pitch && old.roll === roll) base = old.elev;
        }
    }
    const at = worldToScreen(v.x, v.y, v.elev - base);
    const version = v.grade
        ? ['slope', v.definitionId, v.variant, paint, bin, wheel, base, v.scale, pitch, roll].join(':')
        : ['lane', v.definitionId, v.variant, paint, bin, wheel, base, v.scale].join(':');
    if (pose?.version !== version) {
        const model = { ...v, x: 0, y: 0, elev: base, pitch, roll, heading: bin * (Math.PI / 2) / divisions, steer: wheel / (v.scale * 60) };
        const old = pose && projectedRoad.get(pose.model);
        let panels: Projection[] = [];
        if (old?.sun && !old.retained && !panelPainter.busy) {
            panels = old.panels;
            old.panels = [];
            old.sun = undefined; // a caller can still repaint the previous model
        }
        projectedRoad.set(model, { panels, clearance: Infinity });
        roadPoses.set(v, pose = { model, version, offsetX: 0, offsetY: 0 });
    }
    pose.offsetX = at.x;
    pose.offsetY = at.y;
    return pose;
}

const shade = (c: number, m: number) => ((Math.min(255, ((c >> 16) & 255) * m) | 0) << 16) | ((Math.min(255, ((c >> 8) & 255) * m) | 0) << 8) | (Math.min(255, (c & 255) * m) | 0);
const vertex = (x: number, y: number, z: number): Vertex => ({ x, y, z });
type VehicleDef = ReturnType<typeof vehicleDefinition>;
type PartDef = VehicleDef['parts'][number];
const PART_COLORS: Record<string, number> = { glass: 0x588695, dark: 0x292e2b, beacon: 0xd2352b, siren: 0x2f63d8 };
const frontNormal = vertex(1, 0, 0), topNormal = vertex(0, 0, 1);
/** Faces of one part in its posed, deformed frame: a along its length, b across, z up. */
export class PartSkin {
    readonly sculpt?: ReturnType<typeof customVehicle.profile>;
    readonly faces: VehicleFace[] = [];
    readonly color: number;
    readonly snow: boolean;
    private readonly cos: number;
    private readonly sin: number;
    private readonly road?: RoadPanels;
    constructor(readonly d: VehicleDef, readonly p: PartDef, readonly s: VehicleState['parts'][number], readonly q: ReturnType<typeof partPose>, v: VehicleState, readonly painter?: PanelPainter) {
        if (v.custom) {
            const a = vehicleDefinition(v.definitionId).garage;
            if (a) this.sculpt = customVehicle.profile(a.design);
        }
        this.cos = Math.cos(q.heading);
        this.sin = Math.sin(q.heading);
        this.road = projectedRoad.get(v);
        // Parent-mounted surfaces can clamp before their corners do.
        if (this.road && q.z < this.road.clearance) this.road.clearance = q.z;
        const car = v.residential;
        // A mismatched primer hood or roof marks a project car. A hard knock sheds the snow.
        const primer = car?.project && (p.id === 'hood' || p.id === 'roof');
        this.color = p.color === 'paint' ? (primer ? 0x815347 : car?.paint ?? v.traffic?.paint ?? d.paints[v.variant]!) : PART_COLORS[p.color] ?? 0x778079;
        this.snow = !!car?.snow && !v.revision && (p.id === 'roof' || p.id === 'hood' || p.id === 'bed-floor');
    }
    transform({ x: a, y: b, z }: Vertex): Vertex {
        // Decoration follows the same deformed surface as its panel.
        const q = this.q, t = z / q.height, x = a + q.shearX * t, y = b + q.shearY * t;
        if (this.s.detached && this.p.shape === 'wheel') {
            // As the tire runs out of speed it wobbles and falls onto its side.
            const speed = Math.hypot(this.s.vx,this.s.vy,this.s.vz);
            const fall = 1 - Math.min(1,speed / 2.35);
            const tilt = fall * Math.PI/2 + .17*Math.sin(6*this.s.heading)*(1-fall);
            const c = Math.cos(tilt), s = Math.sin(tilt), r = q.height*.5;
            const across = c*b - s*(z-r);
            return { x:q.x+this.cos*x-this.sin*across,
                y:q.y+this.sin*x+this.cos*across,
                z:q.z+Math.abs(c)*r+Math.abs(s)*q.width*.5+s*b+c*(z-r) };
        }
        const height = Math.max(0, q.z + z + q.pitch * x + q.roll * y);
        if (this.road && height < this.road.clearance) this.road.clearance = height;
        return { x: q.x + this.cos * x - this.sin * y,
            y: q.y + this.sin * x + this.cos * y, z: height };
    }
    poly(points: Vertex[], tint: number, modelPoints?: [number,number,number][]): void {
        // Ordinary bodywork can write straight into the BSP. Loose tyres
        // retain their wobble transform and are submitted by worldPoly.
        if (this.painter && !(this.s.detached && this.p.shape === 'wheel')) {
            const p = this.painter.startPanel(), q = this.q;
            let k = 0;
            for (let i=0; i<points.length; i++) {
                const a = points[i]!, t = a.z / q.height;
                const x = a.x + q.shearX * t, y = a.y + q.shearY * t;
                const height = Math.max(0, q.z + a.z + q.pitch*x + q.roll*y);
                if (this.road && height < this.road.clearance) this.road.clearance = height;
                p[k++] = q.x + this.cos*x - this.sin*y;
                p[k++] = q.y + this.sin*x + this.cos*y;
                p[k++] = height;
            }
            return this.painter.endPanel(k, tint);
        }
        const start = this.faces.length;
        const world = new Array<Vertex>(points.length);
        for (let i = 0; i < points.length; i++) world[i] = this.transform(points[i]!);
        this.worldPoly(world, tint);
        if (this.d.modelId && this.faces.length > start) {
            // Shared farm machinery still builds in the damage part's local space.
            const { d, p, q } = this;
            if (!modelPoints && p.id === 'hopper' && p.role === 'equipment') {
                modelPoints = points.map(({x,y,z}) => [
                    2 * (p.x + x*p.length/q.length)/d.length, 2 * (p.y + y*p.width/q.width)/d.width,
                    (p.z + z*p.height/q.height)/d.height,
                ]);
                // The raised grain bank sits above the steel extension.
                if (modelPoints.every(([, , z]) => z > (p.z+1.171*p.height)/d.height)) return;
            }
            if (modelPoints) this.faces[start].modelPoints = modelPoints;
        }
    }
    worldPoly(world: Vertex[], tint: number): void {
        if (this.painter) return this.painter.world(world, tint);
        const plane = facingPlane(world);
        if (plane) this.faces.push({ points: world, color: tint, part: this.p.id, plane });
    }
    /** A sloped part's top falls 40% from back to front. */
    private topHeight(a: number): number {
        return this.q.height * (this.p.shape === 'slope' ? 1 - .4 * (a / this.q.length + .5) : 1);
    }
    skin(a: number, b: number, t: number): Vertex {
        return vertex(a, b, this.topHeight(a) * t);
    }
    /** A thin band from a to b lying in the plane with this normal. */
    strip(a: Vertex, b: Vertex, normal: Vertex, tint: number, width = .025): void {
        const side = cross(vertex(b.x - a.x, b.y - a.y, b.z - a.z), normal);
        const length = Math.hypot(side.x, side.y, side.z);
        if (length < 1e-7)
            return;
        const k = width / (length * 2), offset = (p: Vertex, s: number) => vertex(p.x + side.x * k * s, p.y + side.y * k * s, p.z + side.z * k * s);
        this.poly([offset(a, 1), offset(b, 1), offset(b, -1), offset(a, -1)], tint);
    }
}
export function partFaces(v: VehicleState, i: number, hubcaps: boolean, pose = partPose(v,i), painter?: PanelPainter): VehicleFace[] {
    const d = vehicleDefinition(v.definitionId), p = d.parts[i]!, s = v.parts[i]!;
    if (p.role === 'glass' && s.damage > .7)
        return [];
    if (d.garage && p.id.startsWith('mount-')) {
        const mount = new PartSkin(d, p, s, pose, v);
        customVehicle.mount(mount, i, v);
        return mount.faces;
    }
    const body = d.garage?.model ?? (d.modelId ? { ...d, id: d.modelId } : d);
    const part = new PartSkin(body, p, s, pose, v, painter);
    if (d.garage?.special) {
        customVehicle.special(part, d.garage.design);
        return part.faces;
    }
    if (cityArt?.drawCivilianPart(part, v, hubcaps) || cityArt?.drawFleetPart(part, v, hubcaps)) return part.faces;
    if (p.shape === 'wheel' || p.shape === 'track') {
        drawRunningGear(part, hubcaps ? undefined : v.odo);
        farms?.machine(part);
        return part.faces;
    }
    drawPartBox(part);
    if (p.role === 'cab' || p.id.startsWith('side-'))
        drawCabWindows(part);
    if (p.id === 'hood' || p.role === 'engine')
        drawGrille(part);
    if (p.role === 'frame')
        for (const side of [-1, 1])
            part.strip(part.skin(-part.q.length * .47, side * part.q.width * .36, 1.003), part.skin(part.q.length * .47, side * part.q.width * .36, 1.003), topNormal, 0x303934, .035);
    if (p.id === 'bucket-lip')
        drawFrontRibs(part, .36, .18, .92, 0xb5b8a1, .03);
    if (s.damage > .12 && p.role !== 'glass')
        drawDents(part);
    if (p.role === 'glass')
        drawGlassMullions(part);
    farms?.machine(part);
    return part.faces;
}
function ringAngles(divisions: number) {
    return Array.from({ length: divisions * 2 }, (_, k) => {
        const angle = k * Math.PI / divisions;
        return { cos: Math.cos(angle), sin: Math.sin(angle) };
    });
}
const tread = ringAngles(8), hub = ringAngles(6);
/** A wheel or track: tread ring, side walls, hubs with a turning spoke mark, and track shoes. */
function drawRunningGear(part: PartSkin, odo?: number): void {
    const { q, color } = part;
    const track = part.p.shape === 'track', radius = q.height / 2;
    const point = (cos: number, sin: number, b: number) =>
        vertex(track ? cos * radius + Math.sign(cos) * (q.length - q.height) / 2 : cos * q.length / 2, b, radius + sin * radius);
    // Each rim vertex belongs to two tread facets and a sidewall. Pose it once.
    const ring = (b: number) => tread.map(({cos,sin}) => part.transform(point(cos,sin,b)));
    const left = ring(-q.width / 2), right = ring(q.width / 2);
    for (let k = 0; k < 16; k++) {
        const next = (k + 1) % 16;
        part.worldPoly([left[k]!, right[k]!, right[next]!, left[next]!], part.s.detached && !track ? (k%2 ? 0x373a37 : 0x252927) : shade(color, k % 2 ? .8 : 1));
    }
    part.worldPoly(left, shade(color, .85));
    part.worldPoly(right.reverse(), shade(color, .7));
    for (const side of [-1, 1])
        drawHubs(part, side, track, radius, odo);
    if (!track || odo === undefined)
        return;
    const rim = (angle: number, b: number) => point(Math.cos(angle), Math.sin(angle), b);
    const phase = (odo / Math.max(.1, q.length)) % 1;
    for (let k = 0; k < 24; k++) {
        const angle = (k + phase) * Math.PI / 12;
        part.poly([rim(angle - .022, -q.width * .5), rim(angle - .022, q.width * .5), rim(angle + .022, q.width * .5), rim(angle + .022, -q.width * .5)], 0x62695e);
    }
}
function drawHubs(part: PartSkin, side: number, track: boolean, radius: number, odo?: number): void {
    const q = part.q;
    const normal = vertex(0, side, 0), b = side * (q.width / 2 + .002);
    const disc = (a: number, z: number, r: number, tint: number) => {
        const points = hub.map(({cos,sin}) => vertex(a + cos * r, b, z + sin * r));
        part.poly(side < 0 ? points : points.reverse(), tint);
    };
    for (const a of track ? [-q.length * .3, 0, q.length * .3] : [0]) {
        if (part.s.detached && !track) {
            disc(a, radius, radius*.67, 0x54554c);
            disc(a, radius, radius*.54, 0xc6bfa6);
            disc(a, radius, radius*.29, 0x424742);
        } else disc(a, radius, radius * (track ? .37 : .43), 0x747d70);
        // County-scale traffic has a plain hubcap. Close-ups use the rotating spoke.
        if (odo === undefined) continue;
        const angle = odo / Math.max(.1, radius);
        part.strip(vertex(a, b + side * .002, radius), vertex(a + Math.cos(angle) * radius * .34, b + side * .002, radius + Math.sin(angle) * radius * .34), normal, 0xb5b8a1, .035);
    }
}
const GLASS_SURFACE_SIDE: Record<string, number> = { left: 0, front: 1, right: 2, top: -1 };
/** Top and four sides; mounted glazing exposes only its outward face, a detached pane has thickness. */
function drawPartBox(part: PartSkin): void {
    const { p, q, s, color } = part;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const bottom = corners.map(([a, b]) => part.skin(a! * q.length / 2, b! * q.width / 2, 0));
    const top = corners.map(([a, b]) => part.skin(a! * q.length / 2, b! * q.width / 2, 1));
    const mounted = p.role === 'glass' && p.surface && !s.detached;
    if (p.id==='hood' && s.damage>.25) {
        // A lifted hood catches a bright crease even after the cab has flattened.
        const crease=part.skin(q.length*.17,-q.width*.08,1);
        crease.z+=Math.min(.31,s.damage*.29);
        for(let k=0;k<4;k++) part.poly([top[k],top[(k+1)%4],crease],
          illuminate(shade(color,[1.08,.81,1.29,.91][k]),.54));
    } else if (!mounted)
        part.poly(top, illuminate(part.snow ? 0xdce9ef : shade(color, 1.12), .65));
    for (let k = 0; k < 4; k++) {
        if (mounted && k !== GLASS_SURFACE_SIDE[p.surface!])
            continue;
        const angle = q.heading + (k - 1) * Math.PI / 2;
        const light = sideLight(Math.cos(angle), Math.sin(angle));
        part.poly([bottom[k]!, bottom[(k + 1) % 4]!, top[(k + 1) % 4]!, top[k]!], illuminate(shade(color, .82), light));
    }
}
/** Side windows, a door seam and a handle, unless separate side or window parts carry them. */
function drawCabWindows(part: PartSkin): void {
    const { d, p } = part;
    const enclosed = d.parts.some(p => p.id === 'side-1');
    const sidePanel = p.id.startsWith('side-');
    if (p.role === 'cab' && enclosed)
        return;
    if (sidePanel && d.parts.some(p => p.id === 'windows-1'))
        return;
    for (const side of [-1, 1])
        if (!sidePanel || Math.sign(p.y) === side)
            drawCabSide(part, side, enclosed);
}
/** An enclosed cab's window sits forward, behind a door seam; an open cab's spans the side. */
function drawCabSide(part: PartSkin, side: number, enclosed: boolean): void {
    const { q, s, color } = part;
    const a0 = enclosed ? q.length * .3 : -q.length * .37, a1 = enclosed ? q.length * .46 : q.length * .36;
    const b = side * (q.width / 2 + .003), normal = vertex(0, side, 0);
    if (s.damage < .7) {
        const points = [part.skin(a0, b, .38), part.skin(a1, b, .38), part.skin(a1, b, .86), part.skin(a0, b, .86)];
        part.poly(side < 0 ? points : points.reverse(), 0x46727d);
    }
    const seam = enclosed ? q.length * .28 : 0;
    part.strip(part.skin(seam, b + side * .002, .04), part.skin(seam, b + side * .002, .95), normal, shade(color, .5));
    part.strip(part.skin(a0, b + side * .004, .3), part.skin(a0 + (a1 - a0) * .23, b + side * .004, .3), normal, 0xd4d2b4, .035);
}
/** Five vertical ribs across the front face. */
function drawFrontRibs(part: PartSkin, span: number, step: number, top: number, tint: number, width: number): void {
    const q = part.q, a = q.length / 2 + .002;
    for (let k = 0; k < 5; k++)
        part.strip(part.skin(a, -q.width * span + k * q.width * step, .12), part.skin(a, -q.width * span + k * q.width * step, top), frontNormal, tint, width);
}
/** Grille ribs on an engine or hood; a hood adds headlamps. */
function drawGrille(part: PartSkin): void {
    const q = part.q, a = q.length / 2 + .002;
    drawFrontRibs(part, .34, .17, .82, 0x283a32, .025);
    if (part.p.id !== 'hood')
        return;
    for (const side of [-1, 1]) {
        const points = Array.from({ length: 12 }, (_, k) => { const angle = k * Math.PI / 6; return part.skin(a + .002, side * q.width * .33 + Math.cos(angle) * q.height * .16, .45 + Math.sin(angle) * .2); });
        part.poly(points, 0xe4d8a0);
    }
}
function drawDents(part: PartSkin): void {
    const { q, color } = part;
    part.strip(part.skin(-q.length * .3, 0, 1.003), part.skin(q.length * .12, q.width * .18, 1.003), topNormal, shade(color, .5), .022);
    part.strip(part.skin(q.length * .12, q.width * .18, 1.003), part.skin(q.length * .32, -q.width * .1, 1.003), topNormal, shade(color, .55), .015);
}
/** A windscreen gets one center post; side glazing is split into six panes. */
function drawGlassMullions(part: PartSkin): void {
    const { p, q } = part;
    if (p.surface === 'front') {
        const a = q.length / 2 + .002;
        part.strip(part.skin(a, 0, .02), part.skin(a, 0, .98), frontNormal, 0x283936, .025);
        return;
    }
    if (p.surface !== 'left' && p.surface !== 'right')
        return;
    const side = p.surface === 'left' ? -1 : 1, b = side * (q.width / 2 + .002);
    for (let n = 1; n < 6; n++)
        part.strip(part.skin(q.length * (n / 6 - .5), b, .01), part.skin(q.length * (n / 6 - .5), b, .99), vertex(0, side, 0), 0x283936, .04);
}
function collectFaces(v: VehicleState, root: number | undefined | readonly (number | undefined)[], hubcaps: boolean) {
    const roots = Array.isArray(root) ? root : [root];
    const faces: VehicleFace[] = [];
    for (let i = 0; i < v.parts.length; i++) {
        if (roots.includes(detachedRoot(v, i))) faces.push(...partFaces(v, i, hubcaps));
    }
    return faces;
}

export function vehicleFaces(v: VehicleState, root?: number | readonly (number | undefined)[], hubcaps = false): VehicleFace[] {
    return orderVehicleFaces(collectFaces(v,root,hubcaps));
}
const panelPainter = new PanelPainter();
export function drawVehicleAssembly(g: Graphics, v: VehicleState, root: number | undefined | readonly (number | undefined)[], hubcaps = false): void {
    if (v.custom && customVehicle.paint && typeof document !== 'undefined') return customVehicle.paint(g, v, root);
    // Even a pure translation requires fresh instance positions. Keep the
    // original projected doubles and BSP order until lighting or pose changes.
    const road = hubcaps && !v.debugParts && Array.isArray(root) && root.length === 1 && root[0] === undefined
        ? projectedRoad.get(v) : undefined;
    const synchronous = !!(g as FaceGraphics).overviewFaces;
    if (road) {
        if (!synchronous) road.retained = true;
        if (road.sun === daylight().key) {
            for (const panel of road.panels) vehiclePanel(g, panel.points, panel.color);
            return;
        }
        if (road.retained) road.panels = [];
        road.sun = undefined;
    }
    const paint = panelPainter.busy ? new PanelPainter() : panelPainter;
    paint.begin();
    try {
        const roots = Array.isArray(root) ? root : [root];
        for (let i = 0; i < v.parts.length; i++) {
            if (!roots.includes(detachedRoot(v, i))) continue;
            // Some artists use a separate parent frame for an inset.
            const other = partFaces(v, i, hubcaps, partPose(v,i), paint);
            for (const face of other) paint.world(face.points, face.color);
        }
        paint.draw((points, color) => vehiclePanel(g, points, color), road?.panels, synchronous);
    } finally {
        paint.busy = false;
    }
    if (road) road.sun = daylight().key;
    if (v.debugParts) {
        const d = vehicleDefinition(v.definitionId);
        v.parts.forEach((s, i) => {
            if (!(Array.isArray(root) ? root : [root]).includes(detachedRoot(v, i)))
                return;
            const q = partPose(v, i), a = worldToScreen(q.x, q.y, q.z + q.height);
            g.circle(a.x, a.y, 3).fill(s.damage > .5 ? 0xed6654 : 0x99dd77);
            const parent = d.parts[i]!.parent;
            if (parent) {
                const pose = partPose(v, d.parts.findIndex(p => p.id === parent)), b = worldToScreen(pose.x, pose.y, pose.z + pose.height);
                g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: s.detached ? 0xff7755 : 0x9ddd77, width: 1 });
            }
        });
    }
}
