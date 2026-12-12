# Terrain changes at the Congress Avenue Bridge

## Two events triggered the hitch

A pier failure used to invalidate two different caches, about 0.9 seconds apart in simulation time.

1. **Release.** `stepRoadBridges` breaks the matching pier head and releases both adjacent spans. `cutRoadMesh` replaces the road mesh with clipped polygons and advances `featureRevision`. The previous ground cache key included both the mesh length and that revision. Either change cleared one large Graphics object containing all covers, fields, roads, drives and entrances. Pixi had to tessellate the whole replacement.
2. **Landing.** `landSpan` stamps water into the surface grid under the dropped deck. The previous `stampRevision` key discarded the whole landscape, including its generated mesh, pixel buffer, texture, skirt, shoreline details and three animated glint layers. The same stamp also regenerated forest garnish and cleared every cached shadow. The expensive part of ground preparation was a new map-sized procedural raster, followed by submission of its texture and geometry. The live landscape uses one base texture even though terrain coverage is reported in 16 by 16 cell units.

The simulation still owns both transitions. Traffic sees a non-up span at release and the clipped road mesh is published immediately. The falling slab remains visible while the original deck carries the dozer. At landing the simulation stamps water, sinks vehicles and handles rescue before the next draw. Drawing never gates collision, navigation or elapsed simulation time.

## Local rendering

- `GroundDetails` separates road ribbons that can be cut from the intervening fixed geometry using the same polygon test as the simulation. The fixed quads keep their identity when a span is clipped. They delimit runs of authoritative replacement polygons, preserving shoulder, asphalt and stripe order. Only changed runs replay. Several releases between frames are safe. A cut still walks the road list and constructs the replacement array.
- `SurfaceGrid.bridgeRevision` counts only the ordinary surface stamps from bridge landings. Subtracting it from the general revision retains the original texture, skirt, trees and shadow cache. No water is painted early. The existing shadow pass drops a broken pier from both its direct and contact lists on the next draw.
- `liveTerrain.ts` reserves separate detail graphics for the floodable crossing and its shoreline. The first landing adds a small opaque mesh above the original texture and below those graphics. Later landings update its existing texture source. Adjacent flood regions share one patch so that an older edge can never cover a newer one.
- The water depth field saturates at six cells. A seventh cell covers warped bilinear sampling. The renderer grows the footprint by this amount, then samples a second halo around that rectangle. It uses the full map's pixels per cell, world coordinates, irrigation, parcel colours, season and decoration density. The depth sweeps read the second halo. Only one extra texel per edge is rasterized and uploaded for linear filtering. Glints use their original animation phases. Neither a blank placeholder nor an asynchronous bake appears between simulation and display.
- World invalidation destroys the owned road and field graphics. Replacing the terrain releases both base and patch textures, geometry and detail contexts. Each connected bridge region owns at most one live patch.

## Other invalidation paths

| Event | Work on the next draw |
| --- | --- |
| Crop flattened or a rut deepened | Repaint that field from its churn revision. A deeper pass through a paid cell still changes the picture. |
| Monorail or city prop damage, set-piece flood | Existing dynamic pieces, effects and shadows follow visual state. These effects do not stamp the surface grid. |
| Traversal over a wash or mesa | Movement samples the landform. The fixed wash, mesa shadow and slices stay cached. |
| Building demolition | Site revision updates the footprint layer. Pile, mark and debris passes remain independent. |
| Replacement road mesh | Validate identities of fixed runs. Replan the detail layers if an edit changed those runs. |
| Whole grid replacement, unrelated surface stamp, climate, season, daylight or explicit renderer reset | Rebuild the affected global caches. An editor changing geometry in place should invalidate the renderer. |

## Reading the measurements

Counters reset on each `WorldRenderer.draw`. `groundRebuilds` counts complete terrain and cover passes. A localized change can do real work with that counter at zero.

- `terrainChunksRebuilt` counts logical 16 by 16 cell chunks intersecting regenerated visible terrain. The crossing uses a single patch mesh even when several logical chunks intersect it.
- `terrainUploadBytes` counts the RGBA payload prepared for a new or updated texture, including guard samples. GPU timing and driver overhead require separate measurement.
- `roadQuadsRebuilt` counts the replacement quads replayed into Graphics. Removed quads disappear when their run clears.
- `fieldsRebuilt` counts the field graphics repainted.

`src/render/liveTerrain.test.ts` composites the submitted texture bytes using actual mesh bounds and UVs, then compares every channel to a fresh full raster. It exercises intact, falling, landed, repeated and reset states, including shared span boundaries, shadow retirement, unrelated road retention, demolition, crop damage and fallback edits. `src/world/austin.test.ts` covers the authored crossing and simulation rules.
