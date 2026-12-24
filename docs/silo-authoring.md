# Grain elevator and silo assemblies

The grain elevator combines an ordinary six-level headhouse with two cylindrical bins. A headhouse can serve one to six bins. Each `silos` definition declares a unique ID, base rectangle origin (`gx`, `gy`), odd diameter of 3–9 cells, height, minimum surviving supports and a headhouse feed-pipe mount. Bins occupy ground-base sections with empty layouts. Keep upper rooms outside the bin footprint. Their ordinary low roof panels are omitted.

Use the optional `contents` field for a dedicated material. Choose a key from the [bulk table](../src/sim/stores.ts), such as `redLentil`, `woodPellet` or `salt`. The ID identifies the shell. Bins with different IDs can hold the same product. An omitted field selects the local rotation. The [regional packages](../src/world/bulkSites.ts) show how to set up a row and share the headhouse. See [loose materials and silo inventories](architecture.md#loose-materials-and-silo-inventories) for the volume model.

Each cylinder has eight shell-support sectors around its circumference. Damage uses normal structural cell HP, with metal shell material and arc-bounded ground collision boxes. Rendered shell openings follow failed sectors. With a minimum of five supports, the fourth loss initiates a controlled drop. Remaining base sectors fail with the assembly. An ordinary tip sheds sixteen metal panels. A loaded seam can split early and peel into twelve sections or six paired panels on compact bins. The sheets ride the material that pours out underneath them.

Bins own separate collapse state, so one can fail without damaging the other or its headhouse. Feed pipes disappear if their headhouse mount fails or the receiving bin starts falling. The building cannot count as fully down until all bins are gone.

The roof layer controls conical lids, walls controls cylindrical shells, and details controls feed pipes. Maximum-floor views clip the shells by elevation. Capture manifests include each silo's phase/progress, and the runner explicitly rejects a silo surviving full damage.

Collision uses eight sector bounds. Authored heights and diameters determine capacity.
