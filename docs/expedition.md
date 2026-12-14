# The Great North American Expedition • Wave 01

These are six existing stops. Each plan is attached by GeoNames ID, so a district link still lands at the original place. The short routes below use the regular Sandbox start, with north toward the top of the street plan. See the linked field notes for the sources, era, geometry, omissions and two candidates for reuse per stop.

| Site | District | Approach | Standard objective |
| --- | --- | --- | --- |
| [Duluth](expedition-duluth.md) · gn-5024719 | US-MN 3 | Straight down to the lift span | DeWitt-Seitz Marketplace |
| [St. John's](expedition-stJohns.md) · gn-6324733 | CA-NL 7 | Quay to painted terraces to the Narrows | Government House |
| [Pittsburgh](expedition-pittsburgh.md) · gn-5206379 | US-PA 4 | Fort Pitt to the Point, return up Grandview | One PPG Place |
| [Bisbee](expedition-bisbee.md) · gn-5284905 | US-AZ 4 | Mine overlook to the upper circuit | Copper Queen Hotel |
| [Vancouver](expedition-vancouver.md) · gn-6173331 | CA-BC 7 | Gastown west to the station and north to the sails | Waterfront Station |
| [New Orleans](expedition-newOrleans.md) · gn-4335045 | US-LA 1 | Follow the river, turn along Jackson Square | The Cabildo |

## Adding another place

Use the exact sitePlans registration in destinations.ts. The original district seed stays attached to the primary destination. Additional stops use their own seeds. Keep the district target and time from campaign.ts. Number seven is an unlock and threat tier. Victoria keeps the provincial capital marker and original district link. No extra map points, progression or save keys are needed.

Keep land, roads, pads, structural cells and collision data available when the overworld loads. Keep drawing code separate. Register an optional drawing module in cityPlans/siteArt.ts, then call dressSite after fitting the ground. The lab, Sandbox, Challenge and replay paths load the selected details before building the scene. In-region level jumps are synchronous, so original district drawings for that region are prepared on entry as well. Workbox caches these JS chunks with the installed game. A failed detail import leaves the playable structure intact with standard finishes.

Use shortBlocks for compact lots and its narrow option for single-bay commercial blocks and terraces. tightLots shortens the three setbacks. If rerolls lose the Command HQ because no parcel can expand far enough, reserve its northwest corner with commandPost. The ordinary level still supplies the HQ, which takes its usual slot and receives no signature bonus. Keep pins clear of busy junctions and test several seeds. Use placeDecor only for camera-sorted scenery. A physical obstacle needs a body or structural cells.

## Reproducing coverage and reuse studies

- Run `node scripts/expedition-coverage.mjs` for JSON with all regions, authored and generated IDs and totals by administrative type. It reads the actual registrations. This branch has 21 authored and 979 generated stops. The 15 covered regions include 13 states, two provinces and no territories. Hawaiʻi contributes seven sites and one region. There are 48 regions left.
- Run `node scripts/verify-destination-layouts.mjs --seasonal --jsonl` to check the full catalog, photo paths, access, objective value, offers, recommendations and targets. Compare summer signatures and job arrays by ID with the same command on the base. A route to a property is separate from a completed drive.
- Run `node scripts/expedition-fixtures.mjs` for three matched development-only comparisons. Each transfers a facade treatment to an existing generated street, with no registration or landmark added. See [photography](photography.md) for the six real game prints.
- Run `npx vitest run --project unit src/game/expedition.test.ts` for district compatibility, dispatch, saved identities, art, terrain and campaign checks.

[Future fictional concepts](expedition-fiction.md) are outside regional coverage.
