Check the first visible change, the parts that stay up and the moment the job counts. A hit can start a collapse several frames before the game awards credit.

[Inspect a hit](#inspect-a-hit) · [Check completion](#check-completion) · [Trace a failure](#trace-a-failure) · [Prop profiles](#prop-profiles) · [Report a problem](#report-a-problem)

## Inspect a hit

For a quick check, open your design in the [Asset Editor](https://permitdenied.app/designer/). Choose **Test Smash** to drive or **Wreck** to set up a repeatable sequence. Use the [Wreck mode guide](../wreck-mode.md) to compare two takes.

For a precise test of a built-in building, use the development inspector. To check many sites at once, use [Maximum Chaos](../performance-lab.md#maximum-chaos). It compares 40 simultaneous tower releases, fire, reinforcements, and debris at the same simulation ticks. Check both the image and the effect counts before accepting a performance change. Use strict preservation to check every particle and piece of debris. Empty slots reserved while loading a town do not count as visible effects. Follow the debris through settlement. The GPU can reuse a face while a spark crosses in front of it, so upload counts alone cannot tell you whether a piece is missing.

1. Run `npm run dev` in the project folder. Open `/destruction/` on the local address that Vite prints. The public game excludes this inspector.
2. Search for the asset. Choose one ground-floor wall or column. Take an intact view with the camera at driving height.
3. Choose **Controlled hit** to isolate one part. Compare that hit with a hit on the next section. A section ends at a gap.
4. Choose **Stock dozer** and repeat the approach with the same side, offset and blade position. A wide blade can hit a neighbor or miss a recessed wall. Record which parts it actually touches.
5. Pause and use the arrow keys to move one simulation step at a time. Each step lasts 1/60 of a second. Use **Before** for the intact view and **Layers** to compare visible parts with collision.
6. Save the four views below. Reset the asset. Repeat the same approach to check that the damage and debris cleared.

| View | What to capture | What to compare |
| --- | --- | --- |
| Intact | The entire target and the nearest protected object | Shape, supports, open space and the route in |
| First change | The first frame where material chips, bends or moves | Point of contact, material and movement direction |
| Partial failure | One damaged section next to a surviving one | Roof edges, exposed rooms, attachments, shadows and clearance |
| Settled | The final wreck, remaining obstacles and job counter | What the driver can cross, what still blocks the blade and what earned credit |

A still image cannot show a delayed failure. Keep a replay or short clip if the order of events matters. The [inspection guide](../destruction-audit.md) explains how to save a frame and replay a hit.

## Check completion

**Start with the rule for the selected contract.** The standard building check counts original structural cells, the grid parts that carry walls and columns. Decorations, dust and the value of salvage do not count toward that percentage.

- Count the original cells across the targets passed to the check. Multiply by 0.90 and round up to a whole cell. The minimum is one. A target with 21 cells needs 19 gone.
- Wait until no structural cell or floor tile is falling and no roof section is sagging or falling. An empty target list never clears.
- In the shared city checklist, the game normally checks each building separately. A warning or a fall in the building’s main structure delays completion. A building the simulation has removed counts as complete.
- Check any extra requirements. The progress display can reach 100% while the structure settles. A standard cash-and-landmark job still requires the posted cash goal.

See [the standard calculation](../../src/game/campaignRun.ts) and [city project rules](../../src/game/cityProjects.ts). These exceptions change what you should measure.

| Example | What starts the action | What earns credit |
| --- | --- | --- |
| [CANDU High](../../src/game/uraniumCityMission.ts) | Damage the classroom, workshops and gyms. | Each required building must come all the way down. For the separate sign bonus, release the sign before classroom loss reaches 50%. |
| [Ottawa Locks](../../src/game/ottawaMission.ts) | Lower the blade and trip eight winches. | All eight gates must open. After the eighth winch, the counter shows open gates. |
| [Julien Bridge](../../src/game/dubuqueMission.ts) | Hit a yellow pier head. | Two spans must reach the down state. A falling span does not count yet. |
| [Green alley](../../src/game/dubuqueMission.ts) | Lift the six panels. | Each panel must finish its half-turn. |
| [Flatiron sheds](../../src/game/newYorkMission.ts) | Hit the three green sheds. | Check all 18 bays and wait for settlement. Damage to the Flatiron changes the response. |
| [Clean Sweep](../county-contracts.md) | Follow the marker through the block. | The specialty contract accepts a settled 77% loss. |

### Check a vehicle crossing

Drive behind a tank, then cross in front. The nearer hull should cover the farther one. A burned turret stays with its wreck until the vehicle leaves the street. Use the [traffic guide](../traffic.md) to check blade contact.

For a [Chinook lift](../../src/sim/jointSupport.ts), put an eligible vehicle within 16 metres of the dozer. A nearby wreck takes priority. Drive under the load. The cargo should keep its height and leave the road clear. At tick 137 it returns to street collisions before the impact. Repeat with the rocket booster active. Flight timing follows the [60 Hz simulation clock](../../src/sim/sortieClock.ts), even when one tick requires several collision checks.

### Protect the neighboring site

The shared city check treats a building as intact only while it remains in play and every structural cell retains full health. Even one damaged cell can cost the bonus. Some jobs check a different object, such as a sign or monorail support.

Compare two runs. In [Branson](../../src/game/bransonMission.ts), damage to the restroom wing costs the $5,000 bonus. In [Seattle’s Abandon Ship](../../src/game/seattleMission.ts), damage to Smith Tower fails the job. Check both immediate feedback and the final result.

## Trace a failure

| If you see this | Check first | How to isolate it |
| --- | --- | --- |
| A column still stands after a hit | Its outer covering and inner structure have separate health. | Hide dust. Compare the covering with the support beneath it. |
| A roof hangs over a gap | A roof bay is a section with its own supports. The floor below can cover a larger area. | Trace the bay’s supports. Compare a local loss with a wider failure. Look for sag before the fall. |
| A sign, machine or shadow floats | The attachment may still refer to a missing section. | Step through the frame when its wall or roof goes. Check the attachment and shadow together. |
| The blade hits empty air | Collision may survive after a visible piece disappears. | Compare the collision layer with the remaining wall, floor and settled rubble. Repeat with dust off. |
| A pile looks large but does not stop you | Some fragments only show the impact. Physical rubble affects movement. | Follow the same route with effects on and off. Compare the dozer’s position, speed and the collision layer. |
| Water or cargo moves before contact | A site places equipment. A simulation event must release its contents. | Start from an untouched layout. Check the container, its support, the ground slope and the receiving area. |

Read [building and roof behavior](../architecture.md), [water and cargo](../confluence.md), [silos](../silo-authoring.md), [elevated tanks](../elevated-tank-authoring.md) and [monuments](../monument-authoring.md) for the specific part you are testing.

## Prop profiles

A **profile** names the break behavior assigned to a prop. Find the ID in the [asset catalog](./The-Asset-Design-Bible.md#props). Use the examples below to compare objects with the same profile. Check [the prop definition](../../src/world/catalog.ts) for extra effects, such as a fuel fire or blackout, before predicting the result.

{{profiles}}

## Report a problem

Record the asset ID, variant, destination or test bay, seed, mode, weather and time of day. Include the approach side, offset, blade position and first frame that differs from the expected result.

Attach the four views or a replay to the report. Remove local file paths before sharing. For a change that affects many buildings, repeat the test in a busy town and use [the performance lab](../performance-lab.md) to compare frame costs at the same camera position.
