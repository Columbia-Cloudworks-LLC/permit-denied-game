# [City, state or province] • City plan

Copy this sheet into the city’s working folder. Keep the original report IDs and mark any new ones assigned during planning. The agent fills it from the supplied report, geographic sources and playtests. Add rows as needed. Keep an unknown marked as unknown.

**The local test**

A resident starts at [ordinary place], follows [recognizable route], sees [terrain or neighborhood cue] and finds [site] without a marker.

**Game identity**

[Destination ID, plan ID, region, district, seed, era, starting revision and existing features to keep]

**Premise**

[Why the operator’s bid was rejected] → [the double standard] → [what the operator will do about it]

## Report and evidence

| ID | Report page or section and local wording | Verified fact, sentiment, lore or fiction | Direct source, date and confidence | Use or reason to set aside |
|---|---|---|---|---|
| E01 | | | | |

## Source map and game plan

[Reference GeoJSON] · [North-up map] · [Game plan at matching extent] · [Street references]

Record the boundary and why each edge is there. Include the frame of reference, horizontal scale, north orientation, elevation datum and vertical scale. Record the source edition, coverage, licence, credits, processing steps, missing data and any synthetic connectors. Preserve the original coordinates separately from game coordinates.

| Site | Report ID and purpose | Address or area, lon/lat and accuracy | Bank, street side, entrance and neighboring sites | Proposed and final x/y, footprint and adjustment |
|---|---|---|---|---|
| S01 | | | | |

For the optional local comparison in `city-fit.html`, use a GeoJSON FeatureCollection in longitude, latitude order. Supply a top-level `bbox` in west, south, east, north order and `planSize` in game units. Give each Point a unique `id`, `name` and `role` in its properties. Add `plan` with the matching game position when known. Use the same reference point at both ends, such as the entrance. Optional `elevationM` and `planZ` are heights above their respective datums. Missing game positions remain unplaced. Example with invented coordinates and heights follows.

```json
{
  "type": "FeatureCollection",
  "name": "Example",
  "bbox": [-80.04, 39.98, -79.96, 40.04],
  "planSize": [204, 202],
  "features": [
    {"type":"Feature","geometry":{"type":"Point","coordinates":[-80.01,40.02]},"properties":{"id":"S01","name":"Upper street","role":"Required","plan":[80,65],"elevationM":234,"planZ":4}},
    {"type":"Feature","geometry":{"type":"Point","coordinates":[-80.00,40.00]},"properties":{"id":"S02","name":"Lower market","role":"Protect","plan":[98,135],"elevationM":211,"planZ":1}}
  ]
}
```

The comparison reads Point features. Keep lines and polygons in the same file for the geographic review. The distance between two pins is a straight line. Use the actual road profile for grade tests.

## Geography inventory

Give each important feature its own row. Use *playable, simplified, background, omitted, unresolved* or *absent*. Record the evidence for its location, how it changes the drive and a check for the final build.

| Layer | Named features and source | Treatment and reason | Evidence in game |
|---|---|---|---|
| Water | Shore, tributaries, drainage, floodplain, channels, islands, marshes | | |
| Terrain | Ridges, crests, saddles, terraces, valleys, bluffs, low points | | |
| Open land | Parks, woods, fields, beaches, squares, setbacks | | |
| Routes | Arterials, local grids, bends, trails, rail, service roads, exits | | |
| Crossings | Bridges, tunnels, decks, piers, banks, levees, retaining walls | | |
| Districts | Boundaries, ordinary streets, building families, transit and vegetation | | |
| Horizon | Skyline, viewpoints, terrain and route continuations beyond the edge | | |

## Route sections

Duplicate for the low-to-high drive and for the cross-town or cross-barrier section. List stations in driving order. Measure cumulative horizontal distance along the route. Mark each height as measured, estimated or invented. Separate water, deck and ground heights at shared coordinates.

| Station / surface | Source distance and elevation (m) | Game distance and intended z | Final sampled z and peak grade | Adjustment and drive result |
|---|---|---|---|---|
| Start | | | | |
| Landing or junction | | | | |
| Crest or destination | | | | |

## Contracts and routes

Explain why the shortlist works as one drive or several. Give each contract or optional activity its own row. Keep chance encounters separate from required tasks.

| Mode and contract | Route ID, start and escape | Required objective IDs | Bonuses, protected sites and detours | Closing view or local payoff |
|---|---|---|---|---|
| | R01 | O01 | | |

**Street life.** [Ordinary block, walking route, painted crossing, door or meeting place, busy and quiet periods, traffic entry and exit]

**Optional local detail.** [Source, setting, region and season, eligibility, sightings or Sandbox activity, sound source and equivalent visual cue]

## Playable checklist

Repeat for each project or bonus. Include the source of every claim and the building or prop the player actually touches.

| Decision | Record |
|---|---|
| Contract and objective ID → evidence, route, site and asset IDs | |
| Existing example in code, new asset or new mechanic | |
| Operator line, short marker and count | |
| Recognizable silhouette, material and custom parts | |
| Approach, precision clearance, fall zone and escape | |
| Player action, visible change, progress count and last unfinished part | |
| Completion condition, settling, early or simultaneous work, credit for indirect effects | |
| If applicable, operating parts, load, affected surface, residue and reset | |
| Place to spare and exact damage tolerance | |
| Bonus, timing, dispatch and local reaction | |
| Success and failure tests | |

**Between objectives**

[District → distinctive ordinary block → visible detail → sign or one-time location line]

## Proof and unresolved issues

Record each run or capture separately. Mark live play, staged setup or proposed check. Use the original filename and note any missing settings.

| File or run | Build, mode and contract | Layout seed, map seed, season, weather and traffic | Camera, zoom, event and frame or time |
|---|---|---|---|
| | | | |

| Check | Result, build and evidence |
|---|---|
| Reference overlay, named relationships, fitted heights and approximations | |
| Public approaches, collisions, water margins, reverse and alternate routes | |
| Stock clear and worst supported conditions, base timer, bonus time and remaining margin | |
| Precision task, out-of-order clear, damaged neighbor, one-time payout and receipt | |
| Upgraded drive, restart, Sandbox, weather visibility and touch | |
| Walking and traffic routes, blocked path, groups or encounters if applicable | |
| First change, settled state, neighboring site, changed load or weather and reset | |
| Muted cues, watched and skipped finish, reduced motion, saved progress and repeat rewards | |
| Unlabeled streets, skyline, playable border, collapse and overview performance | |
| Tests, build size, atlas image, unchanged nearby towns and seed | |
| Remaining uncertainties, omissions, failed checks and untested devices | |
