import type { Hud } from "../render/hud";
import type { PermitSound } from "../render/permitIntro";
import type { DebugToggle } from "../debug/view";
import type { CampaignLevelId } from "./campaign";
import type { CountyDeployment, DistrictId, SessionKind } from "./session";

/** HUD callbacks owned by session setup, not by the HUD template. */
export interface HudSessionBindings {
  onMute: () => void;
  onClick: () => void;
  onUnlockSound: () => Promise<void>;
  onResubmit: () => number | null;
  onTitleSound: (kind: PermitSound, index: number) => void;
  onMenu: () => void;
  onTitle: () => void;
  onStart: (deploy: CountyDeployment) => void | Promise<void>;
  onCloud: (effects: CountyDeployment["effects"]) => Promise<void>;
  onHomeYard: () => void;
  onClearProgress: () => void | Promise<void>;
  onNextLevel: () => void;
  onRetryLevel: () => void;
  onRaid?: () => void;
  onTestYard: () => void;
  onResetTest: () => void;
  onResume: () => void;
  onRestart: () => void;
  onNewSeed: () => void;
  onSession: (kind: SessionKind) => void;
  onDistrict: (id: DistrictId) => void;
  onCampaignLevel: (id: CampaignLevelId) => void;
  onJob: () => void;
  onDebugOpen: () => void;
  onDebugToggle: (key: DebugToggle, value: boolean) => void;
  onDebugFloor: (floor: number) => void;
  onDebugReset: () => void;
  onDebugStep: () => void;
}

export function bindHudSession(hud: Hud, bindings: HudSessionBindings): void {
  hud.onMute = bindings.onMute;
  hud.onClick = bindings.onClick;
  hud.onUnlockSound = bindings.onUnlockSound;
  hud.onResubmit = bindings.onResubmit;
  hud.onTitleSound = bindings.onTitleSound;
  hud.onMenu = bindings.onMenu;
  hud.onTitle = bindings.onTitle;
  hud.onStart = bindings.onStart;
  hud.onCloud = bindings.onCloud;
  hud.onHomeYard = bindings.onHomeYard;
  hud.onClearProgress = bindings.onClearProgress;
  hud.onNextLevel = bindings.onNextLevel;
  hud.onRetryLevel = bindings.onRetryLevel;
  hud.onRaid = bindings.onRaid;
  hud.onTestYard = bindings.onTestYard;
  hud.onResetTest = bindings.onResetTest;
  hud.onResume = bindings.onResume;
  hud.onRestart = bindings.onRestart;
  hud.onNewSeed = bindings.onNewSeed;
  hud.onSession = bindings.onSession;
  hud.onDistrict = bindings.onDistrict;
  hud.onCampaignLevel = bindings.onCampaignLevel;
  hud.onJob = bindings.onJob;
  hud.onDebugOpen = bindings.onDebugOpen;
  hud.onDebugToggle = bindings.onDebugToggle;
  hud.onDebugFloor = bindings.onDebugFloor;
  hud.onDebugReset = bindings.onDebugReset;
  hud.onDebugStep = bindings.onDebugStep;
}
