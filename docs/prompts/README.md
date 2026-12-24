# Permit Denied prompts

## Asset research with Gemini Deep Research

Start with **Asset Family** for a new subject. Pick a specialist prompt when you already know what you need. Run **Independent Audit** once there are game screenshots. The examples follow one roadside motel project. Each prompt works on its own.

| Decision | Prompt | What to bring back |
| --- | --- | --- |
| Which versions are worth building? | [Asset Family](asset-family-research.md) | Recognition cues, variants and a first prototype |
| How should the building fit together? | [Architectural Anatomy & Construction](architectural-anatomy.md) | Massing, elevations, roof and floor diagrams |
| How does the lot work? | [Complete Property & Site](property-site-research.md) | Site layouts, clearances and component list |
| What makes this place recognizable? | [Regional Visual Identity](regional-visual-identity.md) | Matched comparisons and placement rules |
| Which small details matter? | [Environmental Detail & Prop Discovery](environmental-props.md) | Ranked prop cards and arrangements |
| Does the result look right? | [Independent Asset Authenticity Audit](asset-authenticity-audit.md) | Screenshot findings and retest criteria |

### Run any asset prompt

1. Open the linked Markdown file and copy its entire contents into Gemini Deep Research. Replace the bracketed fields in the pasted copy. Delete unused optional lines. Keep the master unchanged.
2. Add the inputs described below. Review the research plan for the requested location, era, evidence and comparison views, then run it. When building on an earlier report, attach it and identify which example or variant to follow.
3. Save the result in Google Docs and download a Word file (`.docx`). Check that source links open, diagrams align and tables are readable. If links are missing, ask Gemini to append the direct URLs keyed to source IDs before exporting.
4. Keep reports and original captures together outside the repository, for example `Asset Research/Route-66-Motel/2026-06-15-family.docx`. Give each run a distinct name. Keep audit screenshot filenames unchanged.
5. In a Codex chat with the game checkout open, attach the report or give its accessible file path. Include related reports and captures if used. Paste the matching handoff below. The handoffs request implementation and verification. For a design review first, replace the build request with “Return a prioritized design and test plan only. Leave the checkout unchanged.”

### 1. Asset Family

**In Gemini**, enter “independent roadside motels” and “US Route 66, 1945–1970.” Leave the local anchor blank for a broad comparison. For one asset, supply its name and location.

**Send Codex the family report**

> Verify the strongest sources and compare the variants with the current catalog. Build the recommended prototype and the supported variants that differ meaningfully in shape, layout or play. Reuse existing parts. Integrate them into appropriate towns and the Asset Test Yard where supported. Show how each differs from its nearest existing asset at play scale. Test placement, damage and restoration. Identify any variants deferred and why.

### 2. Architectural Anatomy & Construction

**In Gemini**, name the motel selected in the family report, its location and the year you want represented. Attach that report if available. Focus on roof connections, room bays and exterior walkways.

**Send Codex the anatomy report and target asset name or ID**

> Check the reference dimensions and resolve conflicts before modeling. Build or refine the specified asset using the existing construction system. Document scale compromises. Verify the footprint, aligned openings, roof joins, floor visibility and attached details. Capture intact, cutaway, damaged and restored states where supported. Compare the result with the report’s recognition cues.

### 3. Complete Property & Site

**In Gemini**, enter “U-shaped motor court on a two-lane highway.” Supply the building footprint if known. Ask for both a tight roadside parcel and a full site with a pool.

**Send Codex the site report and any building specifications**

> Map the bill of materials to existing assets and build the missing pieces for a reusable site. Integrate it through the current town generator. Verify road alignment, access, clearances, undersized lots and neighboring boundaries across multiple seeds. Play through the proposed route and check that damaging and restoring the site leaves neighbors intact. Return overhead and play-scale captures.

### 4. Regional Visual Identity

**In Gemini**, compare “eastern New Mexico” with “the Texas Panhandle” using “older roadside motel strips today.” Match street type, season and development age. Ask for examples near the boundary.

**Send Codex the regional report and intended atlas area**

> Check the evidence against existing regional rules. Implement the best-supported cues at the narrowest appropriate geographic scope. Preserve variation. Compare matched scenes across multiple seeds in the focus area, transition zone and an unaffected region. Test deterministic placement and unintended spillover. Return labeled captures and a second set without place labels for review.

### 5. Environmental Detail & Prop Discovery

**In Gemini**, use “motor court walkways, office entrance and pool edge.” Give the same region and period. Include an existing prop list if available so Gemini can highlight gaps.

**Send Codex the prop report and intended host sites**

> Reconcile the shortlist with the prop and fixture catalogs. Build the useful missing pieces and integrate the proposed groups where they fit. Verify scale, attachment, overlap, movement clearance and visibility at play zoom. Exercise interactive props through damage and reset in the Test Yard or a representative scene. Check a dense scene for performance regressions and show the results.

### 6. Independent Asset Authenticity Audit

**In Gemini**, give the intended subject and attach actual game captures. Include a normal play view, a close view and a wider site view when available. Add cutaway, damaged or baseline views for those comparisons. Label the build, seed, camera and state where known. For an independent first impression, withhold the earlier report until Gemini has recorded its observations, then supply it for comparison.

**To get the captures first, ask Codex**

> Capture the target asset in a representative town and in isolation where supported. Save original screenshots with a manifest mapping filenames to asset ID, build, seed, camera, zoom and state. Mark unavailable views. Give me the files to attach to Gemini.

**Send Codex the audit, original images, manifest and any prior report**

> Reproduce each high-impact finding and verify its reference. Fix confirmed problems while preserving successful details. Add regression coverage where practical. Recapture matching views and check a neighboring asset. Return a table keyed to finding IDs with before-and-after evidence, test results and unresolved items. Explain any rejected recommendation.

### Verify a build and prepare for release

Append this to any implementation handoff when you want a complete release assessment.

> Follow repository guidance. Trace each must-have cue to an implementation decision and an observable check. Run relevant automated tests, the production build and representative playtests. Check performance and bundle impact where applicable. Report commands, results, screenshot paths, remaining gaps and anything untested. Separate Gemini’s proposed checks from tests actually run. Prepare a release summary and identify any blockers. Leave publishing for a separate request.

## Town research

Use [Local humor and demolition objectives](town-research.md) to find local jokes, demolition targets, places worth protecting, and details to hide around town. The full file is the prompt. Supply just the town and its state, province, or territory.

### With Gemini Deep Research

1. Copy the entire prompt into Gemini. Replace `[CITY NAME]` and `[STATE OR PROVINCE]` at the top of the pasted copy. Gemini fills in the search examples.
2. Save the report in Google Docs. Download a Word document (`.docx`) and check that the source links came through.
3. Keep completed reports in a separate **Town Research** folder. A name like `US-IL-Galena-YYYY-MM-DD.docx` lets you distinguish towns and research dates.

### With a repository agent

Give a web-enabled agent a request like this one.

> Run `docs/prompts/town-research.md` for Galena, Illinois. Return the complete research report with direct source links. Leave the reusable template unchanged.

### Turn a report into game objectives

Attach the report to a repository agent or give it the file path. This request works with either research workflow.

> Read the town report and check its strongest claims against the linked sources. Find the matching atlas destination and inspect its map, buildings, and available contracts. Recommend five hometown objectives. For each, explain the local joke, name the target and anything to spare, write the contract copy, and give a measurable win condition. Identify what the current game supports and what would require a new asset or mechanic. Flag weak evidence and keep the sources with each recommendation.

Keep the master template in `docs/prompts/` in the game repository. When you revise it, refresh any copies you use for pasting.

## Start a city brainstorm

Use `/author-city Houston, Texas` in Claude Code or select `$author-city` in Codex from this checkout. Attach your report or provide its path. Without a report the skill opens the [current template](town-research.md) for copying. With both inputs it pitches a map and local objectives for review. Ask it to build once you like the direction.
