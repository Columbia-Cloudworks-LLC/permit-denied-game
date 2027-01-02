import type { DebugBinderState } from "./binderState";
import type { DebugView } from "./view";
import type { CampaignLevelId } from "../game/campaign";
import type { DistrictId, PlayMode, SessionKind } from "../game/session";
import type { TestMapRequest } from "../world/testMapRequest";
import type { TerrainFeature } from "../world/terrainFeatures";
import type { Playthrough } from "./playthrough";
import type { PlaythroughStatus } from "../game/playthroughRun";

export const DEBUG_BRIDGE_VERSION = 1 as const;

export interface GameSnapshot {
  cash: number;
  timeLeft: number;
  elapsed: number;
  mode: PlayMode;
  session: SessionKind;
  district: DistrictId;
  seed: number;
  dozer: { x: number; y: number; heading: number };
  rubble: number;
  marks: number;
  roadCar: { x: number; y: number } | null;
  buildings: { name: string; states: Record<string, number>; monument?: string }[];
}

export interface DozerPose {
  x: number;
  y: number;
  heading: number;
  bladeDown: boolean;
  vx: number;
  motionStartX?: number;
  motionStartY?: number;
}

export interface CameraSnapshot {
  x: number;
  y: number;
  zoom: number;
}

export interface TownLotSnapshot {
  id: string;
  identity: string;
  x: number;
  y: number;
  w: number;
  d: number;
}

export interface TownGroundSnapshot {
  cover: string;
  x: number;
  y: number;
  w: number;
  d: number;
}

export interface TownPropSnapshot {
  assetId: string;
  x: number;
  y: number;
  w: number;
  d: number;
  broken: boolean;
}

export interface TownFeatureSnapshot {
  kind: string;
  x?: number;
  y?: number;
  w?: number;
  d?: number;
  heading?: number;
  crop?: string;
  state?: string;
  cx?: number;
  cy?: number;
  coreR?: number;
  canopyR?: number;
  path?: { x: number; y: number }[];
  halfWidth?: number;
  poly?: { x: number; y: number }[];
}

export interface TownDebugSnapshot {
  groundCondition: string;
  biomeId: string;
  /** Climate zone, the season the map is painted in, and whether ponds are ice. */
  climateId?: string;
  season?: string;
  look?: string;
  frozen?: boolean;
  weather?: string;
  /** The climate hazard the sky is, when it is one. */
  hazard?: string;
  spawn: { x: number; y: number };
  /** Home Yard trigger zones; absent on every other map. */
  home?: import("../world/town").HomeYardLayout;
  lots: TownLotSnapshot[];
  ground: TownGroundSnapshot[];
  features: TownFeatureSnapshot[];
  props: TownPropSnapshot[];
  rubble: number;
  yardIssues: number;
  bays: number;
  vehicles: { autonomous: boolean; status?: string; damage: number }[];
  following: boolean;
}

export interface BinderInspectSnapshot {
  destinationId?: string;
  mode: PlayMode;
  seed: number;
  request: TestMapRequest | undefined;
  binder: DebugBinderState;
  debug: DebugView;
  dozer: { x: number; y: number };
  spawn: { x: number; y: number };
  elapsed: number;
  bays: number;
  vehicles: number;
  following: boolean;
  status?: string;
  damage: number;
  rubble: number;
  job: boolean;
  yardIssues: number;
}

export interface YardInspectSnapshot {
  followRoadCamera: boolean;
  loads: number;
  autonomousCount: number;
  vehicles: { definitionId: string; autonomous: boolean; status: string; damaged: boolean }[];
}

export interface VehiclePerfReport {
  vehicles: number;
  simP95Ms: number;
  renderSubmitP95Ms: number;
  stats: Record<string, number>;
  renderStats: Record<string, number>;
}

export interface TrafficSnapshot {
  exits: { x: number; y: number }[];
  vehicles: { id: number; definitionId: string; role: string; mode: string; status: string; x: number; y: number; heading: number; speed: number; hits: number }[];
}

export interface DebugBridge {
  readonly version: typeof DEBUG_BRIDGE_VERSION;
  ready(): boolean;
  snapshot(): GameSnapshot;
  inspect(): BinderInspectSnapshot;
  townSnapshot(): TownDebugSnapshot;
  dozerSnapshot(): DozerPose;
  cameraSnapshot(): CameraSnapshot;
  yardInspect(): YardInspectSnapshot;
  urbanSnapshot(): Record<string, unknown> | undefined;
  obstructionAt(x: number, y: number, radius?: number): { blocked: boolean; height: number; resistance: number };
  terrainAtScreen?(x: number, y: number): {
    x: number; y: number; z: number; surface?: string; road: string | null;
    normal: { x: number; y: number; z: number; slope: number };
  } | undefined;
  lookAtWorld(x: number, y: number, heading?: number, zoom?: number): void;
  frameDozer(zoom?: number): void;
  lookAtTown(mode?: "overview" | "street" | "open"): void;
  step(dt: number): void;
  reset(kind?: "same" | "new"): void;
  setDozerPose(pose: Partial<DozerPose>): void;
  spawnRoadVehicle(): void;
  /** The county's authority response: HQ, response level, waves and the relief clock; null off campaign maps. */
  authoritySnapshot(): {
    tier: string; hq: { id: string; x: number; y: number } | null; hqProgress: number; level: string;
    waves: number; waveT: number; roadblocksLeft: number; spotterUp: boolean; relief: string; reliefT: number;
    lines: { target: string; bearing: number; slots: number; held: number }[];
  } | null;
  /** Sandbox: queue one police cruiser at a map edge. */
  spawnPolice(): void;
  trafficSnapshot(): TrafficSnapshot;
  jumpCampaignLevel(id: CampaignLevelId): void;
  analyticsStep(seconds: number, mode: string, district: string): void;
  finish(death: string, won: boolean): void;
  inputAxis(): { throttle: number; steer: number };
  runVehiclePerfHarness(): Promise<VehiclePerfReport>;
  /** Restart the current site and capture its fixed steps. */
  startRecording(): void;
  /** Finish the capture; the payload is also kept as the last playthrough. */
  stopRecording(): Playthrough | null;
  lastPlaythrough(): Playthrough | null;
  /** Replay a payload (object or JSON text), or the last playthrough when omitted. Throws on a malformed payload. */
  replayPlaythrough(input?: Playthrough | string): void;
  playthroughStatus(): PlaythroughStatus;
  playthroughControl(command: "play" | "pause" | "restart" | "exit"): void;
}

export function serializeTownFeature(feature: TerrainFeature): TownFeatureSnapshot {
  switch (feature.kind) {
    case "field":
      return {
        kind: feature.kind,
        x: feature.x,
        y: feature.y,
        w: feature.w,
        d: feature.d,
        heading: feature.heading,
        crop: feature.crop,
        state: feature.state,
      };
    case "forest":
      return {
        kind: feature.kind,
        cx: feature.cx,
        cy: feature.cy,
        coreR: feature.coreR,
        canopyR: feature.canopyR,
      };
    case "river":
    case "wash":
      return { kind: feature.kind, path: feature.path, halfWidth: feature.halfWidth };
    case "mesa":
      return { kind: feature.kind, x: feature.x, y: feature.y, w: feature.cols, d: feature.rows };
    case "pond":
    case "lake":
      return { kind: feature.kind, poly: feature.poly };
    default: {
      const exhaustive: never = feature;
      throw new Error(`unhandled terrain feature ${(exhaustive as { kind: string }).kind}`);
    }
  }
}

export type DebugHost = Omit<DebugBridge, "version">;

const DEBUG_QUERY_KEYS = [
  "debug",
  "yard",
  "testAsset",
  "tower",
  "demo",
  "job",
  "ranch",
  "perf",
  "nhood",
] as const;

/** Session flags that survive a URL rewrite. Scenario keys (yard, testAsset, tower, demo, job, ranch, variant) stay off so setSession/setDistrict live-clears are not restored on reload. */
const CARRIED_QUERY_KEYS = ["noHud", "daylight", "debug", "controls", "perf", "nhood", "geo", "preserveEffects"] as const;

/** Keep debug/capture query flags when the session URL is rewritten. */
export function carryDebugQuery(previous: URLSearchParams, next: URLSearchParams): void {
  for (const key of CARRIED_QUERY_KEYS) {
    if (previous.has(key) && !next.has(key)) next.set(key, previous.get(key)!);
  }
}

export function shouldInstallDebugBridge(search: string, isDev: boolean): boolean {
  if (isDev) return true;
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  return DEBUG_QUERY_KEYS.some((key) => params.has(key));
}

export function createDebugBridge(host: DebugHost): DebugBridge {
  return Object.freeze({ version: DEBUG_BRIDGE_VERSION, ...host });
}

export function exposeDebugBridge(bridge: DebugBridge): void {
  Object.defineProperty(window, "__pd", {
    configurable: true,
    enumerable: false,
    writable: false,
    value: bridge,
  });
}

declare global {
  interface Window {
    __pd?: DebugBridge;
  }
}
