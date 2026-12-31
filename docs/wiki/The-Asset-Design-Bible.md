Search the catalogs below for an existing asset before you build one. Copy its stable ID into **Sandbox → Test Yard** to inspect it at game scale.

[Build or adapt an asset](#build-or-adapt-an-asset) · [Check a design](#check-a-design) · [Buildings](#buildings) · [Sites](#sites) · [Props](#props) · [Vehicles](#vehicles)

## Choose the right asset

| You need | Use | Check this first |
| --- | --- | --- |
| A house, shop or industrial building | A **building** with a footprint, rooms, roof and construction preset | Can you identify the entrance and main volume before you read the sign? |
| A group of buildings and equipment | A **site** that places the parts together | Can a vehicle enter, reach the service side and leave? |
| A street object or loose item | A **prop** with its own shape, material and damage behavior | Does it block the same space it appears to occupy? |
| An item that belongs in a room | A **fixture** linked to its host building | Does it react when its supporting floor disappears? |
| A named structure unique to one town | A [landmark](../city-plans.md#landmark-packages) in that town’s plan | Does its silhouette, position and role match the local reference? |
| A moving machine | A [vehicle](../vehicle-editor.md) with a body, contact shape and moving parts | Do the wheels or tracks touch the ground? Does a side hit behave differently from a front hit? |

## Build or adapt an asset

### Try a design in the editor

1. Open the [Asset Editor](https://permitdenied.app/designer/). Choose **Clone built-in asset** to adapt an existing design under a new ID. For an empty building, choose **Building**.
2. Set the lot size. The yellow dot shows where the Map Editor anchors the asset when you rotate it.
3. Use **Build → Room** to draw the footprint. Choose the material and sturdiness. Add furniture and a roof. Place one rooftop unit above a support.
4. Open **Supports**. Mint marks parts that carry weight. Select a red warning under **Checks** to locate an unsupported part. Move it or add a support.
5. Run **Test Smash**. Use **Freeze** and **Step frame** to inspect the first change. Choose **Reset** to repeat the test. Choose **Stop** to return to the design.
6. Save a named copy. Choose **File → Use in Map** to place it. Export the asset as a JSON data file for a portable backup. When you share a map with a new browser, select **Embed custom assets**.

Your browser stores drafts and saved designs locally. Saving in the editor does not add an entry to the public game catalog. See [saving and importing](../asset-editor.md#keep-and-share-work).

### Add a building to the game catalog

1. Copy a similar package under `src/world/data/buildings/`. Give a new design a unique ID and label. Retain the ID when you revise an existing asset so saved references still work.
2. Keep each layout file beside its building. Use either a layout and footprint or a set of sections. Copy the layout when creating a variant. Two building IDs cannot own the same layout file.
3. Choose a shared **construction preset**. It defines the materials and failure timing. If only one building needs a change, create a new preset. Editing a shared preset changes every building that uses it.
4. Remove the copied `generationOrder` from a new building. Start with zero zoning weights so you can test it in isolation. Add campaign levels explicitly when the building fits their lots.
5. Run `npm test` and `npm run build`. Search the ID in the Test Yard. Check both the intact and damaged views. Restore the bay and repeat the approach.

Use [building packages](../construction-authoring.md) for the file format. Check [facade attachments](../facade-detail-authoring.md), [floor openings](../floor-opening-authoring.md), [stairs](../stair-access-authoring.md), [canopies](../canopy-authoring.md) or [open decks](../open-deck-authoring.md) when the design uses them.

## Check a design

| View | What to verify | Example |
| --- | --- | --- |
| Approach | From the driving camera, identify the building’s use, street entrance and service side. | A loading dock faces the delivery route and leaves room to turn. |
| Street | Keep doorways and crossings accessible. Put activity where someone could use it. | Customers can reach the counter. A service truck can back out. |
| Roof | Trace each rooftop unit to a roof section and the parts that support it. | When a section falls, its equipment and shadow move with it. |
| Partial damage | Check that the player can distinguish a removed section from the structure they must protect. | At Five Flags in [Dubuque](../dubuque.md), a canopy spans the gap between separate buildings. The theater can survive the loss of the arena. |
| Vehicle overlap | Cross behind and in front of a tank. Repeat with the wreck. | The hull and turret stay together. The cab guide should let you locate the dozer through the overlap. |
| Aerial pass | Compare the approach, release and climb from the same camera position. | Check the wing surfaces, shadow and separation from traffic. For a helicopter, follow the cable down to the load. |
| Reset | Compare the same camera position before and after. | The asset regains its original shape, fixtures, support and collision. |

Test the default look and at least one regional or seasonal variation. In the [Test Yard](../asset-test-yard.md), use **As authored** for the baseline, then change the climate or season. **View whole example** frames large buildings. Use [the destruction guide](./The-Destruction-Design-Bible.md) to diagnose differences.

## Buildings

These {{buildingCount}} [building definitions](../../src/world/archetypes.ts) include generated variants. Each cell is a square in the building grid. Width and depth describe the outer bounds. Courtyards and openings can leave cells empty.

{{buildings}}

## Sites

These {{siteCount}} [site definitions](../../src/world/buildingSites.ts) count placed buildings and equipment separately. Repeated copies each count once.

{{sites}}

## Props

These {{propCount}} [prop definitions](../../src/world/catalog.ts) include objects that the game also uses as interior fixtures. Each row gives the number of variations. The Test Yard counts from zero, so a prop with three variations offers 0, 1 and 2.

{{props}}

## Vehicles

These {{vehicleCount}} [vehicle packages](../../src/vehicle/definitions.ts) identify the starting body for each model. The list excludes private editor copies. Check [vehicle behavior](../vehicle-system.md) and [vehicle tests](../vehicle-verification.md) before changing contact or motion.

{{vehicles}}
