# Commercial density test pad

Use the development runner to measure the marginal cost of one population at a time. Each page starts in the idle `minimal` Sandbox scene. The fixture replaces the entire town with a fresh 136 × 136 game world. It has dry, level ground, a matching pile field, an unobstructed player reserve and a fixed camera. The ordinary simulation, broad phase, contact solver, renderer and HUD run during the sample. The pad has no buildings, traffic network or background fleet. Its results alone cannot establish a safe whole-city population.

## Reproduce a comparison

Start the Vite development server on port 5173. With the project's Playwright browser installed, run the following in another shell from the repository root. The queue runs sequentially. Use `--edge` on a host with the Edge channel installed for a hardware-browser trial. Keep the browser, canvas, zoom, seed, warm-up and sampling duration fixed within a comparison.

```sh
RUNS='[
  {"id":"minimal","name":"empty","zoom":0.56,"seed":714,"capacity":{"kind":"parked","count":0}},
  {"id":"minimal","name":"sleep","zoom":0.56,"seed":714,"capacity":{"kind":"parked","count":100}},
  {"id":"minimal","name":"wake","zoom":0.56,"seed":714,"capacity":{"kind":"parked","count":100,"wake":20,"delay":2}},
  {"id":"minimal","name":"contact","zoom":0.56,"seed":714,"capacity":{"kind":"parked","count":100,"wake":20,"delay":2,"impact":true}}
]' OUT=artifacts/capacity node scripts/perf/compare-driving.mjs
```

For a custom runner, call `await page.evaluate(capacity, scene)` after `setup` and before installing optional profiler controls or calling `sample`. Save its return value as the workload. The browser function imports the same development modules as the game. It requires a development URL. Give each measured population its own page. The top-level legacy `parked`, `props` and `trees` settings select other workloads. Use the nested `capacity` object shown above.

| Capacity kind | Suggested counts | Contents |
| --- | --- | --- |
| `parked` | 0, 25, 50, 100, 200 | Full-scale sedans and hatchbacks in 200 painted 2.1 × 3.2 stalls facing five 4.8-wide through-aisles. Stall paint stays in the empty baseline. |
| `props` | 0, 250, 500, 1,000 | Intact catalog bollards, trash cans, planters, recycling bins, condensers and lights. |
| `fences` | 0, 100, 250, 500 | Production `fenceRun` produces ten connected sections per parcel, alternating chain and privacy fencing with corner turns and gate leaves. Use multiples of ten. |
| `trees` | 0, 25, 50, 100 | Physical mature-tree stems on grass with seeded residential crowns. |

Each larger count retains the preceding sites. The fixture rejects invalid counts, bodies outside the pad, intersecting assembly bounds, vehicles crossing stall paint, gaps in fence runs and overlapping tree crowns. The clearance check uses the union of each vehicle's actual collision-part bounds and the world-space boxes of the props. Neighboring panels have narrow intentional seams.

## Read the evidence

- Use a count of zero for each kind. At zoom 0.56 the 1600 × 900 canvas fits all four maximum populations. The initial `visibleCenters` counts projected body centers. Compare with a second matched pair at zoom 1.1 to measure changes in visible density and level of detail. Detailed tree crowns engage at zoom 0.93.
- The one-shot `wake` trigger uses simulation seconds after warm-up. The selected cars coast toward the open aisle at an initial 3.5 world units per second. The separate `impact` case requires an even number of cars. It starts opposing pairs at 12 units per second and lets real contacts occur after approach. Inspect the event frames and sampled active counts, contacts and damage. A whole-run mean can obscure this short transition.
- `workload.padMs` includes empty-world creation and site planning. `populationMs` covers object placement and assembly creation. Their sum is `generationMs`. The separate `validationMs` covers the offline clearance and visibility checks. None includes module loading, first paint or GPU upload. The elapsed times can be coarse for small populations.
- Compare `frames` for simulation, draw preparation and submission. Report GPU timing only when the timer extension supplies valid samples. Verify simulated time, dropped time and the actual population. `workload.heapBefore` and `heapGenerated` bracket construction. `beforeHeap` and `finalHeap` bracket the sampled driver including warm-up. Browser heap counters are optional and affected by garbage collection. They do not measure GPU memory.
- For a shadow sensitivity check, compare identical populations with and without the runner's top-level `noShadows` control. Report it as a diagnostic. Use the authored traffic and ambient scenarios separately for moving vehicles and animation. This pad has no lane graph or occupied homes.
