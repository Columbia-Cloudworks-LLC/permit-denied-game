# Victory sequences

A completed contract settles before the first frame. The campaign, wallet and recorded inputs are outside the cinematic simulation. `EncoreWorld` copies the participating structures, hazards, vehicles and rubble. Reserve the recovery roof before picking any other targets. Keep pre-aimed contacts when a target goes down early.

## Timing

The first 0.95 seconds hold the final hit. The envelope opens and the descending eye catches the top cap at 1.86 seconds. The plane shadow crosses at 2.13 and the bridle loads at 2.17. At the sound of the tow plane the walkers closest to the target scatter along the footpaths in staggered waves. Only their screen doubles move. Contact is at 3.56. The roof peels in strips before foundation failure. Victory Lap adds 3.55 seconds ahead of this schedule for the drive. The ordinary pullback finishes at 9.42 seconds and the receipt opens at 11.5. Jordan Valley uses a 5.5-second signal ending. Reduced motion holds a static shot for three seconds. Engine Cooked is a separate failure.

The roll finishes before the fast climb. The grounded vehicle stays on the contact plane until the sling loads. At 0.95 seconds the vehicle moves in front of scenery while its shadow stays in the ground pass. The balloon casts a soft shadow from its inflated shape, the local sun and the slope below. The contact patches fade with separation and the sun projects the rolling cab, blade, engine and tracks. Its rollers, grille, blade ribs and painted roof use the same geometry during rigging and flight. Once lifted, the curved blade, underside and four hardpoints use the same rigid transform. Roof sections spin around their own centres in the direction of the strike. Each section has its own seeded launch, lift, drift and three rotation rates, independent of the debris selection. The original slopes and thickness of the rim turn with the panel. The Palace exposes torn red cladding, brass edging and steel battens as it breaks up.

The camera interpolates visible world width and center together. Its starting point accounts for the space released by the instrument deck. Reserve space for the whole sweep. Stagger distant hits and constrain them from the end of the sequence so two impacts never compete for the last available frame. Avoid per-beat camera targets and screen shake. Keep the opening art selection throughout the shot, including distant windows, awnings and trees. On the open road check the striped awning above the center of the frame at 5.68–5.72 seconds.

## Authoring a rooftop

`src/fx/crownStrike.ts` holds the four default edge profiles and per-archetype edits. A city builder can specialize one placed building before the win.

```ts
building.roofStrikes = {
  north: { strips: 3, shear: .64, feature: 'duct' },
  south: { strips: 2, lift: 14, hold: .7, feature: 'marquee' },
};
```

The entry edge is the last intersected slab on the swept ray. The true tow heading drives the motion between cardinal directions. `shear` is the duration of the peel in seconds. `hold` controls the pause before the base breaks. `lift` is initial panel speed in world units per second. `twist` sets the roll sign on a centered strike. An off-center snag takes precedence. The local overrides win over an archetype, which wins over the default profile.

## Visual continuity

Match the visible shell to its original building when looking up static roof trim. Use the cinematic copy for damage, lights and remaining walls. A falling sign, duct or roof panel follows its own attachment. On the Velvet Palace the tiers break away with the panel strips. The entrance remains lit until its own supports go. On a tower the cutaway must expose the receding core without bringing back an intact rooftop. The copy owns its rubble and collapsed sites.

For a direction check, record from west, north, east and south. Repeat at 134° near a corner, on an open route and at a tall Chicago tower. At 60 fps check the first load at frame 130, the contact across frames 213–215, and the following peel. Add 213 frames in Victory Lap. Follow the four straps, ground contact, underside and blade through the roll. Distinguish a deliberate departure through the edge of the shot from a missing actor. The recording setup may reposition the driver before the test begins. A win in play always starts from the player’s own pose.

## What to inspect

| Sequence | Watch for |
|---|---|
| Fireworks | Twin comets flank the harness before the falling gold fan. Light scatters along the street axes. |
| Chain Reaction | A hot fragment crosses the street to each new contact. |
| Grand Finale | Embers rise through the last ground plume into paired bursts. |
| Money Talks | A safe door pivots and the box drops with its roof. Follow the moving roll and the short wake of loose bills. |
| Storm Front | Distinct roofs charge, arc and lose a lower seam in sequence. |
| Grid Down | Lamps go out along the curb, with local transformer flashes. |
| Victory Lap | The twin tracks return to the checkered start before pickup. |
| Aftermath | The E tears free of the MOTEL sign and hits the drum as the supports give way. |
| American Dream | Red, white and blue fans grow in successive rows. |
| Controlled Demolition | Lamps mark three pairs of charges. Column failure travels through the footprint. |
| Insurance Nightmare | Folded stationery follows the claim. A single red denial lands at the last site. |
| Wrong Address | An inspector gestures before the wrong number bounces onto the van. Its wheels stay on the road. |
| Act of God | The funnel has room above each roof and takes longer to cross wider gaps. The sign spins out of the same column and lands. |
| Sinkhole | Faceted soil, a broken rim and a leaning lamp remain after dust clears. Nearby parked cars can fall in. |
| Meteor Shower | Advance shadows, a diagonal burn and cooling fragments follow each other. |
| Gas Leak | A blue pilot flame follows the curb to the orange ignition at the wall. |
| Domino Effect | A wall tips on its foundation. Across a gap wider than its height, look for the flying coping. |
| The Big One | Water jets from the ruptured pipe and glints in the fault. |
| Hostile Takeover | Silver dozers turn off local roads and settle in the debris. |
| Final Notice | A shadow closes against the rubber pad. Loose letters fly off the sides of a centered seal. |
| Budget Cuts | The glint follows the cut. The folded corner and pendant lamp come away with each storey, including narrow lots. |
| Permit Denied | The brass stamp sends a square wave out and the sign tips onto its posts. The face stays legible behind the cloud of dust. |
| Full Clear | Fuses run around the actual foundation edges. A seven-comet fan and a rising trail lead to one last willow shell. |
| Mile Zero | A stray form skims the asphalt as both lenses reflect on the road. The creased paper settles on its own shadow. The beacon clock sets the dispatch caption. |

Run `npm test -- --run src/fx/recoveryFlight.test.ts src/fx/encore.test.ts` for camera continuity at three viewport sizes, every integer heading, cut order, settlement of the copy and protection of the original. Exercise the real HUD separately, including a skip, a completed contract, an early departure, a replay and a Sandbox revisit.
