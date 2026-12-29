import { describe, expect, it } from "vitest";
import { CAMPAIGN_LEVELS } from "./campaign";
import { startCampaign } from "./campaignRun";
import { debugMapLabel, debugSessionFacts, debugSessionPanels } from "./debugSession";
import { parseSessionFromSearch } from "./session";
import { generationLevel, rulesForTestMap, showCampaignHud } from "./sessionTransition";

describe("mode transitions", () => {
  it("clears campaign objectives when entering the asset yard from any challenge level", () => {
    for (const level of CAMPAIGN_LEVELS) {
      const run = startCampaign(77);
      run.levelIndex = level.index - 1;
      const rules = rulesForTestMap(77, { kind: "yard" });
      expect(showCampaignHud(rules, run)).toBe(false);
      expect(generationLevel(rules, run)).toBeUndefined();
    }
    const sandbox = parseSessionFromSearch("?mode=sandbox&district=d30&seed=19");
    expect(showCampaignHud(sandbox, startCampaign(19))).toBe(false);
  });

  it("describes the active challenge level instead of a sandbox size or brick objective", () => {
    const view = {
      session: "challenge" as const,
      district: "d100" as const,
      levelId: "county" as const,
      levelIndex: 1,
      levelName: "County",
      seed: 77,
      buildingCount: 12,
      landmarkName: "County Sheriff's Office",
      dollarTarget: 4200,
      timeLimit: 180,
    };
    expect(debugMapLabel(view)).toBe("Time Challenge · 1/7 County");
    expect(debugSessionPanels(view)).toEqual({ levels: true, job: false });
    expect(debugSessionFacts(view)).toContain("12 buildings");
    expect(debugSessionFacts(view)).toContain("seed 77");
    expect(debugSessionFacts(view)).toContain("$4,200");
    expect(debugSessionFacts(view)).toContain("180s county clock");
    expect(debugSessionFacts(view)).not.toContain("No time limit");
    expect(debugMapLabel({ ...view, testMapName: "All Assets Sandbox" })).toBe("All Assets Sandbox");
    expect(debugSessionPanels({ ...view, testMapName: "All Assets Sandbox" })).toEqual({
      levels: false,
      job: false,
    });
  });

  // Check generation inputs here. campaignMaps exercises the resulting
  // geometry, lots, roads and headquarters on both operating systems.
  for (const level of CAMPAIGN_LEVELS) {
    it.each([19, 77])(`uses the same ${level.id} definition in both modes for seed %i`, seed => {
      const sandbox = parseSessionFromSearch(`?mode=sandbox&level=${level.id}&seed=${seed}`);
      const challenge = parseSessionFromSearch(`?mode=challenge&level=${level.id}&seed=${seed}`);
      const run = startCampaign(seed);
      run.levelIndex = level.index - 1;
      expect(sandbox.seed).toBe(seed);
      expect(challenge.seed).toBe(seed);
      expect(generationLevel(sandbox, null)).toBe(level);
      expect(generationLevel(challenge, run)).toBe(level);
      expect(showCampaignHud(sandbox, null)).toBe(false);
      expect(showCampaignHud(challenge, run)).toBe(true);
    });
  }
});
