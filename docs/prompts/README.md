# Permit Denied research prompts and Codex handoffs

For a whole town, start with [Town Research](town-research.md). For one building, site, vehicle or detail, choose from the [six asset prompts](#asset-research-with-gemini-deep-research). Each prompt can be pasted on its own. Use the Codex handoffs to plan, build or verify the result.

Already have a report? Keep it. Use this follow-up in the research tool if a decision needs more evidence.

> Supplement the attached report only for the named sites and unresolved questions. Preserve the original IDs and citations. Add dated sources beside new observations, flag conflicts and describe what you could actually verify. Label fictional proposals and leave engine support and test results to the developer.

## Town research

Use [City geography, architecture, local humor and objectives](town-research.md) to research one city. Supply just the town and its state, province or territory. The report links local jokes and objectives to a site register, street and water maps, elevation profiles and architectural references. Save the full report with its source links and any accompanying GeoJSON.

### With Gemini Deep Research

1. Copy the entire prompt into Gemini. Replace `[CITY NAME]` and `[STATE OR PROVINCE]` at the top of the pasted copy. Gemini fills in the search examples.
2. Save the report in Google Docs. Download a Word document (`.docx`) and check that the source links came through.
3. Keep completed reports in a separate **Town Research** folder. A name like `US-IL-Galena-YYYY-MM-DD.docx` lets you distinguish towns and research dates.

### With a repository agent

Give a web-enabled agent a request like this one.

> Run `docs/prompts/town-research.md` for Galena, Illinois. Return the complete research report with direct source links. Leave the reusable template unchanged.

### Brainstorm objectives without building the map

Attach the report to Codex or give its file path. For the guided workflow, select `$author-city` in Codex or use `/author-city Houston, Texas` in Claude Code with your own city. Without a report the workflow opens the [town prompt](town-research.md). With a city and report it pitches a map and objectives first. You can also paste this request.

> Treat the report as evidence. Check the strongest claims and find the exact atlas destination, existing contracts and progress rules. Pitch up to five local ideas with the site, route and source IDs. Give the rejected contractor a first-person checklist line, keep the official denial and dispatch distinct, and show the action, visible progress, actual finish and what to spare. Recommend one connected drive or separate contracts, plus optional detours or ambient details. Show an ordinary street in use, a signature interaction and a recognizable closing view. Keep chance encounters and Sandbox activities optional. Cite existing game support or flag a new asset or mechanic. Return a plan only.

### Build a city from a finished report

Attach the report and use the request below. Add “Plan only” for a design review first. The [build prompt](build-city.md) and [city planning sheet](city-brief.md) work in either folder. If working outside the project, attach them too.

> Use `docs/prompts/build-city.md` in the repository or `Prompts/build-city.md` in the project for the attached city report. Start from the actual layout and elevations. Implement the agreed direction or choose the best-supported route structure if none was specified. Build the city and its local objectives, then verify each contract from its own start with the stock machine. Return the filled planning sheet, evidence and remaining gaps. Leave publishing for a separate request.

The local project also has `city-building-guide.md` with worked examples and `city-fit.html` for comparing planning GeoJSON against the game layout. They are optional.

## Asset research with Gemini Deep Research

Start with **Asset Family** for a new subject. Pick a specialist prompt when you already know what you need. Run **Independent Audit** once there are game captures. The examples follow one roadside motel project. Each prompt works on its own.

| Decision | Prompt | What to bring back |
| --- | --- | --- |
| Which versions are worth building? | [Asset Family](asset-family-research.md) | Recognition cues, variants, working parts and optional vehicle details |
| How should the building fit together? | [Architectural Anatomy & Construction](architectural-anatomy.md) | Massing, floor plans, attachments and partial damage |
| How does the lot work? | [Complete Property & Site](property-site-research.md) | Pedestrian and vehicle routes, site layouts and working equipment |
| What makes this place recognizable? | [Regional Visual Identity](regional-visual-identity.md) | Matched streets, daily life, seasonal cues and exceptions |
| Which small details matter? | [Environmental Detail & Prop Discovery](environmental-props.md) | Ranked props, use, clearance and visible changes |
| Does the result look right? | [Independent Asset Authenticity Audit](asset-authenticity-audit.md) | Frame-specific findings and repeatable visual checks |

### Run any asset prompt

1. Open the linked Markdown file and copy its entire contents into Gemini Deep Research. Replace the bracketed fields in the pasted copy. Delete unused optional lines. Keep the reusable file unchanged.
2. Add the inputs described below. Review the research plan for the requested location, era, evidence and comparison views, then run it. When building on an earlier report, attach it and identify which example or variant to follow.
3. Save the result in Google Docs and download a Word file (`.docx`). Check that source links open, diagrams align and tables are readable. If links are missing, ask Gemini to append the direct URLs keyed to source IDs before exporting.
4. Keep reports and original captures together outside the repository, for example `Asset Research/Route-66-Motel/2026-06-15-family.docx`. Give each run a distinct name. Preserve original filenames, including clips and numbered frames.
5. In a Codex chat with the game checkout open, attach the report or give its accessible file path. Include related reports and captures if used. Paste the matching handoff below. These request implementation and verification in the game. For portable editor work, specify the desired file and use the editor instructions below in place of atlas integration. For a design review first, replace the build request with “Return a prioritized design and test plan only. Leave the checkout unchanged.”

### 1. Asset Family

**In Gemini**, enter “independent roadside motels” and “US Route 66, 1945–1970.” Leave the local anchor blank for a broad comparison. For one asset, supply its name and location. For a vehicle, use the same prompt with the type, era and role, such as a 1970s motel shuttle. Skip the fleet questions for other subjects.

**Send Codex the family report**

> Verify the strongest sources and compare the variants with the current catalog. Build the recommended prototype and the supported variants that differ meaningfully in shape, layout or play. Reuse existing parts. Integrate them into appropriate towns and the Asset Test Yard where supported. Show how each differs from its nearest existing asset at play scale. Separate the visible outline from the physical footprint. Verify the operating state, placement, first damage, settled result and restoration. Identify deferred variants and why.

**For vehicles, add this to the family handoff**

> Check the shared model and existing fleet before adding a body. Distinguish model identity, mounted equipment, livery and the role of the placed vehicle. Verify the parked view, route and turning clearance for a moving role, and its fallback without an exit. Compare front and side hits in Vehicle Editor and Wreck where supported. Reopen an exported copy, verify mounts and markings, repeat the impact and check that the original model is unchanged.

### 2. Architectural Anatomy & Construction

**In Gemini**, name the motel selected in the family report, its location and the year you want represented. Attach that report if available. Focus on roof connections, room bays and exterior walkways.

**Send Codex the anatomy report and target asset name or ID**

> Check the reference dimensions and resolve conflicts before modeling. Build or refine the specified asset using the existing construction system. Document scale compromises. Verify the footprint, aligned openings, roof joins, floor visibility and attached details. Map the report’s part IDs to their actual hosts. Use the destruction inspector where supported to compare intact, cutaway, first hit, partial loss, settled and reset views. Inspect the first frame where the surface changes. Verify that attached details and shadows follow the correct host and that a surviving wing keeps its own finish. Check the roofline at play zoom and in a wide shot.

### 3. Complete Property & Site

**In Gemini**, enter “U-shaped motor court on a two-lane highway.” Supply the building footprint if known. Ask for both a tight roadside parcel and a full site with a pool.

**Send Codex the site report and any building specifications**

> Map the bill of materials to existing assets and build the missing pieces for a reusable site. Integrate it through the current town generator. Verify road alignment, access, clearances, undersized lots and neighboring boundaries across multiple seeds. Trace a walking route through the available crossings and doors separately from a vehicle turn and exit. Check a blocked path and, for busy sites, try groups or Maximum Occupancy in Sandbox. On a working site, identify the functional source and receiving surface, then drive through the proposed interaction under normal and changed load or weather conditions. Track what moved, what earned credit and what remained unaffected. Check the neighbor after settling and reset. Return overhead and play-scale captures and label any staged setup.

### 4. Regional Visual Identity

**In Gemini**, compare “eastern New Mexico” with “the Texas Panhandle” using “older roadside motel strips today.” Match street type, season and development age. Ask for examples near the boundary.

**Send Codex the regional report and intended atlas area**

> Check the evidence against existing regional rules. Implement the best-supported cues at the narrowest appropriate geographic scope. Preserve variation. Compare matched scenes across multiple seeds in the focus area, transition zone and an unaffected region. Compare a second season or a quiet street where relevant. Verify deterministic placement and unintended spillover. Check the actual region, mode, space and season rules for proposed wildlife, patrols or Local Legends. Keep optional Sandbox jobs separate from random sightings and required contracts. Record both map and layout seeds for encounters. Return matched captures with and without place labels.

### 5. Environmental Detail & Prop Discovery

**In Gemini**, use “motor court walkways, office entrance and pool edge.” Give the same region and period. Include an existing prop list if available so Gemini can highlight gaps.

**Send Codex the prop report and intended host sites**

> Reconcile the shortlist with the prop and fixture catalogs. Build the useful missing pieces and integrate the proposed groups where they fit. Verify scale, attachment, overlap, movement clearance and visibility at play zoom. Check that a group leaves doors, crossings and turns usable. Distinguish scenery, attached fixtures, movable objects and functional containers. In the Test Yard or a representative scene, exercise the change, inspect residue, verify neighboring props and reset. Give any sound cue a visible counterpart. Check a dense scene for performance regressions and show the results.

### 6. Independent Asset Authenticity Audit

**In Gemini**, give the intended subject and attach actual game captures. Include a normal play view, a close view and a wider site view when available. Include cutaways or a baseline when relevant. For motion or damage, provide a short clip or matched frames with the capture manifest. For an independent first impression, withhold the earlier report until Gemini has recorded its observations, then supply it for comparison.

**To get the captures first, ask Codex**

> Capture the target asset in a representative town and in isolation where supported. For a changing scene include before contact, first visible change, settled and reset views. Supply a short clip if timing or sound matters. Give me original files and a manifest mapping each filename to asset or site ID, build, mode, contract, layout seed, map seed, season, weather, camera, zoom, state and frame or time as applicable. Distinguish live play from a staged setup and mark unavailable views.

**Send Codex the audit, original images, manifest and any prior report**

> Reproduce each high-impact finding and verify its reference. Fix confirmed problems while preserving successful details. Add regression coverage where practical. Replay the same inputs where available, align by event or frame and recapture matching views. Inspect a neighboring asset. Verify collision, timing, sound and scoring independently when relevant. Flag anything the supplied captures cannot establish. Return a table keyed to finding IDs with before-and-after evidence, test results and unresolved items. Explain any rejected recommendation.

## Codex handoffs for editors and verification

### Build a portable editor example

> Deliver the requested editor file. Map evidence IDs to named parts or placements. In Asset or Vehicle Editor, save, reopen, export and reimport a copy. For authored Wreck behavior, compare the same input with and without cues, inspect each trigger once and reset. Keep test recordings separate from the export. In Map Editor use Test Smash to check spawn, access, objectives and neighbors. Embed custom assets for portability and reopen the map in a clean test profile. Check that the custom run leaves campaign progress and the wallet alone. Report unsupported features and the exported file path.

### Verify a build and prepare for release

Append this to any implementation handoff when you want a complete release assessment.

> Follow repository guidance. Treat reports as evidence. For each must-have cue, cite a matching example or explain the new content or mechanic, implementation decision and observable check. Drive each changed contract from spawn with stock equipment. Check progress, actual completion, protection, one-time rewards and retry. Where relevant, check muted play and reduced motion. Compare receipts with the finale watched and skipped from equivalent saves. Verify that post-win effects cannot change the payout. Run relevant automated tests, the production build and representative playtests. Check performance and bundle impact where applicable. Report commands, results, screenshot paths, remaining gaps and anything untested. Separate Gemini’s proposed checks from tests actually run. Prepare a release summary and identify any blockers. Leave publishing for a separate request.

## Keeping the copies in sync

Use the project’s expanded [Town Research](town-research.md) as the master for city research. Carry its edits into the repository copy opened by the authoring workflow. Maintain the same seven research files, this guide, [Build City](build-city.md) and the [planning sheet](city-brief.md) in the repository’s `docs/prompts/` and the project’s `Prompts/` folder. Update `Gemini - Asset Family Research.md` alongside `asset-family-research.md` when it changes. Compare the shared files after editing, resolve any differences and verify the copies match before the next research run. Keep completed reports and capture galleries outside the repository.
