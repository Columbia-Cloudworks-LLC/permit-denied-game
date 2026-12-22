# Divine Retribution

**Permit Denied · Gameplay guide**

Run `npm run dev` and open [Philadelphia in Sandbox](http://localhost:5173/?destination=gn-4560349&mode=sandbox&weather=clear&season=summer). The summer map has all three kinds of worship site. Destroy a synagogue to meet Yahweh’s frog. A church brings Jesus’s beam of light and a mosque brings Allah’s carpet. Keep driving for the warning and watch the lane ahead. Sandbox makes each new point eligible in the same visit and discards the temporary balance when you leave.

When a third distinct speaker strikes in one run, **Divine Intervention** replaces that turn. Drive the frog on the carpet into the blue beam within six seconds to save it and cool your engine. If you miss, steer around the slime. Each speaker spends one point for their own turn.

In **Time Challenge**, each demolition saves one point as soon as the structure settles. A point has a 20% chance to become eligible immediately and a 16% chance for each of the next five objective wins. Pause to see who remembers you. Leaving, retrying and losing restore any points used on the attempt. A win clears the activated points, advances older deadlines once and leaves new points their full five subsequent cities. A final cluster gets a shared wobble and individually counted little miracles. A sharp turn shakes them loose.

| Speaker | Punishment | Counterplay |
| --- | --- | --- |
| Jesus | The Rapture | Beat the lift, switch targets or dodge the beam when there’s no building to save. |
| Jesus | Turn the Other Cheek | Reverse into the halo. |
| Jesus | Water into Wine | Avoid the purple spray and the skid lane. |
| Jesus | Mandatory Tithe | Catch the moving plate to reclaim the 10% it’s collected. |
| Jesus | Guardian Angel | Hit a second building, then return to the first while the angel’s busy. |
| Yahweh | The Petty Plague | Dodge the frog or try to surf the resulting slime. |
| Yahweh | Pillar of Salt | Drive forward to crack the salt off your tracks. |
| Yahweh | 40 Years in the Desert | Ignore the mirages and follow the gold marker. |
| Yahweh | Day of Rest | Coast through the stars for a cooling bonus. |
| Yahweh | The Guilt Trip | Answer the phone with your blade before more demolitions weigh you down. |
| Allah | Carpet Eviction | Clip the gold fringe for a steerable boost. |
| Allah | Three Wishes | Choose speed without brakes, heavy armor or a load of cash that slows you down. |
| Allah | Zero Interest | Push the copper into a wall to reclaim fresh combo earnings. |
| Allah | Five Alarms | Face each arrow and ease off the throttle to cool down. |
| Allah | Endless Crescent | Strike moonlit walls for double damage. Only the moon’s timer can extend. |

The original city travels with the point. Captions, world cues and driving hints work muted. Speech uses locally installed English voices on supported browsers after a user gesture. Synthesized cues play even where a speaking voice is unavailable.

## Animation and world placement

The town draws each encounter alongside its buildings and traffic. The frog watches the vehicle, pushes off with its hind legs and compresses on landing. Its offspring make short, staggered hops. The carpet unrolls, curls along the edges and sags beneath the tracks. During Divine Intervention, the steering input that lines up the frog fixes the handoff point. You can back away while the frog finishes its flight. If you miss, the carpet slips out and the frog tumbles into the slime.

For a visual check, drive alongside a low storefront and watch the Rapture lift the walls, roof and foundation together. The pipes and empty lot should appear under the building. The guardian should pass in front of a nearby shop window and behind a closer building. Check the carpet on a clear street, first with the blade centered and then with one track on the fringe. In the overview and with reduced motion, the cues for steering and collision remain visible.

## Code and verification

- `src/game/retribution.ts` validates the career data and classifies buildings. `src/game/divineRun.ts` resolves the seeded schedule, Intervention and victory accounting.
- `src/sim/retribution.ts` handles movement, impacts and rewards on fixed ticks. The raised property keeps its collision footprint. The carpet uses the normal vehicle sweep. Financial penalties affect the unbanked cut while required salvage tracks the full award.
- `src/game/divineDialogue.ts` and `src/render/divine.ts` supply the lines, sound and captions. The gameplay and presentation modules load with the playable town through `responseKit.ts`.
- In `src/render/`, `divineModel.ts` projects and lights solid geometry using the vehicle painter and the town's sun. `divineCreatures.ts` builds the frog, wings, halo, salt crystals and cloth. `divineProps.ts` builds the street props. `divineDraw.ts` poses them from the simulation clock and submits their geometry and shadows to the renderer.
- Run `npm test -- src/game/divineRun.test.ts src/sim/retribution.test.ts src/render/divineDraw.test.ts` for rules, interactions and rendering. Run `node scripts/verify-divine-retribution.mjs` for the cross-city browser check. Its isolated page injects demolition and checklist completion, then exercises normal game settlement and replay paths.

---

## Original design proposal

The following notes preserve the initial tuning estimates, sample dialogue and playtest ideas. The guide above describes the shipped rules.

You flatten a church in Austin. The cash lands as usual. Then a voice comes out of the sky.

**Jesus**

“How dare you knock down my church in Austin, Texas? I LIVE there, you fool!”

Three cities later, a choir sings. A beam of light lifts the building you were about to hit.

**Jesus**

“Ever tried renting in Austin on a carpenter’s salary?”

## Who did you upset?

Destroy a church and **Jesus** comes after you. Destroy a synagogue and it’s **Yahweh**. Destroy a mosque and it’s **Allah**. Each remembers the place you wrecked and keeps his own retribution points. Any of them can follow you into a city with no place of worship.

The joke works best when the building meant something to him. Maybe he built the pews. Maybe he loved the woodwork. Maybe you just drove forty tons of machinery across his favorite rug. Let him get indignant, then let him give away something funny about himself.

## What they say

Use one short line when the building falls. Save the next one for the punishment. The last line is optional and depends on what the driver actually does.

### Jesus · Church

A carpenter who believes in forgiveness and knows exactly what it costs to replace a window.

| Moment | Dialogue |
| --- | --- |
| A church falls | “I died for your sins. That wasn’t a dare.” |
| Another church falls | “Oh, come on. I JUST turned the other cheek.” |
| A church with stained glass falls | “You have three days to put that back. I managed.” |
| The Rapture starts | “Remember my church in {city}? I’m saving this one.” |
| The driver tries to ascend | “The laundromat gets in. You know what you did.” |
| The driver escapes | “I forgive you. I’m still a little sore about the pews.” |
| The driver bails out after the Rapture | “I can come back too, you know.” |
| The required Painted Church falls in Kalapana | “The local authorities made you do it? Yeah, I’ve had trouble with them too.” |

### Yahweh · Synagogue

He can create a universe, admire a beautiful ceiling and still take a spectacularly personal interest in your driving.

| Moment | Dialogue |
| --- | --- |
| A synagogue falls | “I made the world in six days. Even I couldn’t do that woodwork.” |
| A second synagogue falls | “Fine. Eleven commandments. I thought this one was obvious.” |
| The Petty Plague starts | “For my synagogue in {city}, one frog. I’m working on restraint.” |
| The driver hits it and twelve more appear | “Oh, good. A plague. I was doing so well.” |
| The driver goes around | “I parted a sea once. You went around a frog. We both have our gifts.” |
| The driver reverses during Pillar of Salt | “I know. I should’ve put a sign up the first time.” |
| The driver bails out after the plague | “I once waited forty years. Take your time.” |

### Allah · Mosque

He speaks softly, notices every detail and is trying very hard to live up to his reputation for patience.

| Moment | Dialogue |
| --- | --- |
| A mosque falls | “You drove a bulldozer into my mosque in {city}? People take their SHOES off in there!” |
| A second mosque falls | “I have ninety-nine names. Today I’m struggling with ‘The Patient.’” |
| A favorite mosque falls | “I’m everywhere. That was my favorite spot.” |
| The Carpet Eviction starts | “Remember that rug in {city}? It remembers you.” |
| The carpet curls around the tracks | “I’m the Most Merciful. The carpet isn’t.” |
| The rug strains to lift the dozer | “I gave it the gift of flight. It wanted to see the world. Now it’s towing you.” |
| The driver surfs the fringe | “Oh, that was beautiful. I’m still furious.” |
| The driver bails out after the carpet arrives | “I’m everywhere. Where exactly are you going?” |

### All three · Divine Intervention

As the third distinct voice gets its turn in one attempt, the first two join in. A frog rides a carpet straight toward a beam of light.

**Jesus** — “I forgive you.”

**Yahweh** — “Should I call off the frog?”

**Allah** — “Bit late. He’s airborne.”

Give the player a chance to steer the carpet into the beam and watch the frog ascend to a tiny choir. If they pull it off, Jesus adds **“At least I saved somebody.”** End the encounter there. This replaces the third ordinary punishment once per attempt. The first two each used one point, the third uses one more from whoever was due, and every other point stays put.

### Make the callback land

- Show the speaker’s name above the subtitle. Give the driver the warning through the world as well. A croak, a choir or a rustle of tassels should be enough to recognize what’s coming.
- Use the original city even when the driver is now three states away. Use the full place and region in the caption, and the short city name in speech. Without an origin name, use “my church,” “my synagogue” or “my mosque.” Austin is a dialogue example. Only pick lines that match the actual building and situation in play.
- Let a long line breathe over the driving. Leave a beat between the setup and the punchline. Save the frog line about a plague for the instant it splits. Use “The building gets in” if the beam picked something other than a laundromat.
- Rotate lines separately for each speaker. Remember the last few choices across cities. Keep paired jokes together by saving a small dialogue ID with the point, including the Austin rent joke. Choose the punchline from what happened. A driver who dodged the rug should never hear about being towed.
- With several demolitions in a row, show each point but pick one spoken reaction. Never play three lines over one another. Give each voice a turn in Divine Intervention. Keep captions readable on a phone and clear of the clock, touch controls and gold objective marker.
- If the player bails out, let one of the speakers who struck get the last word over the transition. Keep the exit instant. Only trigger these replies after an actual punishment.

## What the driver learns

- **You keep the cash.** Each place of worship pays normally. The first settled demolition adds one point for the corresponding speaker. A steeple, a roof and fifty falling cells still make one building. Two buildings in a chain reaction give two points.
- **One punishment uses one point.** A point counts as used for this attempt when the hazard goes live. Dodging counts. A warning, an invalid spawn or a canceled effect leaves the point untouched.
- **Only a win makes it permanent.** Complete the required objectives. Subtract the points used on that run and keep the rest. Quitting, losing, restarting, changing cities or closing the tab keeps every point, including new ones. A new demolition never extends an older deadline.

While driving, show a brief **JESUS +1**, **YAHWEH +1** or **ALLAH +1** alongside the cash. Under **Divine Retribution** on pause, show the three names and their remaining points. Keep the timing secret. On the results screen, show **2 POINTS CLEARED · 3 REMAIN** or **YOU LEFT · ALL 5 POINTS REMAIN**.

## The first three encounters

| Who | What happens | What the driver can do |
| --- | --- | --- |
| Yahweh · The Petty Plague | A frog the size of a pickup squats ahead. Direct contact splits it into 12 smaller frogs. A second hit leaves slippery tracks for a few seconds. | Steer around it, or deliberately slide past a roadblock. Use a few short-lived traction patches and animated frogs. Cap the split at two generations. |
| Jesus · The Rapture | A choir warms up for two seconds. A blue beam lifts a nearby optional property just above blade height for six seconds. Drive under it and Jesus sends the dozer back down with a bounce. | Beat the beam to the target or line up the next hit under its shadow. Return the building intact to its original footprint once clear. Reserve the footprint throughout. If a safe lift is unavailable, let Jesus try lifting the dozer and change his mind. |
| Allah · The Carpet Eviction | A rug unrolls across the lane. A center hit makes the tassels strain under the tracks and dumps the dozer on a safe stretch of the same street. | Miss the rug or clip its fringe for a short, steerable boost. Precheck the landing and the path. With no safe landing, use a short rolling shove on the current road. |

The first prototype can show the Rapture with an unoccupied parked vehicle or a purpose-built prop while building collision and return are tested. A beam must never remove an objective, reduce attainable salvage, close a road permanently or create a second building payout. A real building lift needs matching collision rules and an occupied-footprint test.

## When they strike

I recommend treating the rest of the originating run as a bonus opportunity, then allowing five completed cities after it. Give each point an independent, saved roll when the building goes down. These numbers are starting values for playtesting.

| Earliest appearance | This attempt | Next city | Second | Third | Fourth | Fifth |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Chance per new point | 20% | 16% | 16% | 16% | 16% | 16% |

With one demolition the chance of at least one same-map assignment is 20%. Three give 48.8%. Six give 73.8%. Those are scheduling odds, before allowing for a quick finish. More points make another incident more likely without turning one frog into a lethal hit.

1. **Add the point immediately.** Identify the speaker from the actual building ID. Save the origin, timing roll, dialogue ID and five-city allowance at once. Track new points separately from the ones the driver already had. Give a short grace period before a same-map punishment.
2. **Run on driving time.** Pick a random activation 8–16 seconds after an eligible point becomes available. Fit a two-second warning inside that interval. Leave 18–24 seconds between normal starts, with a maximum ten-second effect and no overlapping control penalties. Pause the schedule with the fixed-step game. Defer an unsafe spawn during an airlift, cutscene or imminent major attack. Activate a safe variant if a location is unsuitable.
3. **Choose fairly.** Pick the earliest deadline first. For ties, pick uniformly among due points, so three points for Jesus and one for Allah give Jesus three chances in four. Avoid repeating the same gag for the same speaker once alternatives exist. Re-evaluate after every incident. A warning alone never uses a point.
4. **Carry a short run.** If a regular incident cannot start before a win, keep it ready for the next city. Leave its original deadline intact. A fresh point always gets up to five subsequent wins. If its originating attempt was abandoned, the next attempt is the first of those five. Repeated losses there still count as zero wins.
5. **Make the fifth city count.** Give the first point on its last city the opening encounter. Signal it as control returns and activate at a random 2–4 seconds of play or the first damaging action, whichever comes first. If several must strike together, each extra point produces a little miracle. Yahweh sends a tiny frog to cling to the blade. Jesus gives a tread a halo and lifts it an inch. Allah rolls a miniature rug around a sprocket. Together they make the dozer wobble and slow briefly, capped at 10% in total. A sharp turn shakes them loose. Group the visuals and sounds at high counts. Count each activated effect separately.

On the final live simulation step, check for any remaining points on their fifth city. Trigger a little miracle for each one before the game records the win. Never erase a point merely because it got old, hold a finished map open or launch a hazard on a results screen.

### A bailout after the joke

| Action | Jesus | Yahweh | Allah | Result |
| --- | ---: | ---: | ---: | --- |
| One of each falls in Philadelphia | 1 | 1 | 1 | The saved total is three. |
| The frog appears and the driver dodges it | 1 | 1 | 1 | Yahweh has used one point for this attempt. |
| The driver bails out | 1 | 1 | 1 | No deduction. No completed city. |
| The frog returns in Cleveland and the driver wins | 1 | 0 | 1 | Yahweh loses one point. Cleveland is the first of five subsequent wins for the others. |
| The driver wins again without an incident | 1 | 0 | 1 | Each remaining point has three cities left. |

The table shows saved balances. In play, a used point is unavailable for a second draw on that attempt. A new point for Jesus earned in Cleveland would still have its own full five cities after that win.

### How much room the jokes need

I simulated the proposed schedule with one-minute cities, evenly spaced demolitions, and no delays for unsafe roads or police attacks. These are timing estimates from the design model. Actual vehicle handling and difficulty still need playtesting.

| Pattern | Full encounters | Little miracles |
| --- | ---: | ---: |
| Six demolitions once, then five wins with no new points | 95.0% | 5.0% |
| Three demolitions every city | 97.4% | 2.6% |
| Six demolitions every city | 51.0% | 49.0% |

The first row covers 4,000 six-city sequences. The others each measure 2,400 wins after 100 warm-up cities. With a normal interruption about every 21 seconds, a one-minute run can carry roughly three full jokes. For a second playtest, let the driver shake a frog loose onto a pursuing cruiser. Yahweh mutters **“Wrong guy. Sorry, officer.”**

## Which runs count

These are proposed defaults for the places where the brief leaves a choice.

| Situation | Proposed rule |
| --- | --- |
| A live, eligible Time Challenge | Gain points and trigger punishments. Winning the required checklist counts once, including a genuine repeat victory. Optional objectives, individual landmark hits and partial payouts cannot clear a point. |
| A mandatory place of worship | Apply the same one-point rule and warn in the briefing. Kalapana requires the Painted Church. Give Jesus the special line about local authorities. |
| Post-win Overtime | New player-caused demolitions add points for future cities. The contract is closed, so no more deductions or city credit here. A timed contract named Overtime still plays under the ordinary win rule. |
| Sandbox | Let players try the jokes with a separate, temporary pool. Entering or leaving Sandbox never touches the career balance. Sandbox has no objective win to settle it. |
| Home Yard, test maps, demos, playback, automatic victory damage and airlift | No live career changes. A recording reproduces the on-screen hazards from its own starting state. |
| Full career erase | Clear the points with the rest of the profile. Ordinary campaigns, retries, changes of state and visits to the shop preserve them. |

## Implementation on the new branch

The paths below name existing integration points at `4d6feff` and proposed new modules. This is a design for review.

### 1. Identify the building once

Add a small `retributionFor(archetypeId)` helper in `src/game/retribution.ts`. Map `church-*` to `jesus`, `synagogue-*` to `yahweh` and `mosque-*` to `allah`. Include `painted-church`, `cecilia-twin-spire-cathedral`, `josaphat-dome-basilica` and `st-louis-cathedral` in the church list. Leave `mission-hall` out pending an explicit content decision. A style, a city name or a decorative temple front is insufficient. Keep catalogs in the lazy atlas chunk.

Use the same helper in `src/game/objectives.ts` when choosing a fictional permit office. That selector already excludes church IDs. Some mosques and synagogues are shop-shaped and could otherwise acquire a municipal name and a forced demolition task. Keep deliberately authored targets intact.

Use the first transition to `claim.down` in `ArcadeRun.measure` in `src/game/arcade.ts`. That is the game's settled structure score at 77% of cells gone. Queue the building identity for the game to drain, including after `flushDamage()` on the winning or losing step. Reuse the existing changed set. Do not add extra points on a cash popup, the later full-collapse bonus, retirement, or the separate 90% landmark calculation. Flush pending damage before replacing a run. Keep cinematic damage out of the queue.

### 2. Save each point and deduct it only on victory

Extend `PlayerCareerProfile`, `emptyProfile` and `normalizeProfile` in `src/game/career.ts`. Use the existing career record, with an empty default for older saves. A compact group of points has `speaker`, `originId`, `jokeId`, `wait`, `left` and `count`. Combine identical groups. Validate integer bounds and known speakers and dialogue IDs. Keep a saved random seed and demolition counter. Preserve the existing in-memory fallback if browser storage is unavailable.

- At dispatch, snapshot inherited groups and eligibility. Inherited `wait <= 1` is due on this attempt. A fresh group is due only if `wait === 0`. Set `left = 5` for each fresh group. Use temporary attempt counters to distinguish new and old entries even when the saved values match.
- Save additions through `CareerStore.update` as soon as the demolition is recognized. A live event increments only its group's temporary count of used points. Failing or leaving discards those temporary counters. A saved roll survives a reload. A missed immediate punishment remains due.
- In `Game.judgeCampaign`, use the existing successful `evaluateCampaignStep` outcome, the live run eligibility check and the once-only win settlement. A county win must be eligible for `markCleared`, whether first or repeat. Retain the normal win check for eligible legacy Challenge links without a county. The current objective checklist already handles Austin, Chicago and specialty contracts. A career payout alone is insufficient because bailouts and losses also pay.
- On a win, subtract only the points used in play. For inherited survivors set `wait = max(1, wait - 1)` and decrement `left` once. An inherited point with `left === 1` before that update must have triggered during live play. For fresh survivors keep `left = 5` and normalize `wait` to at least one. Merge groups after this calculation. Apply the career debit and the wallet award in one profile write, guarded by the run's settlement flag.

### 3. Run the encounters and dialogue

Keep scheduling and accounting pure in `src/game/retribution.ts`. In a new `src/sim/retribution.ts`, advance warnings, spatial tests and effects once per 60 Hz `Game.step`, outside the collision substeps. Feed traction into the existing weather grip calculation with a safe lower bound. Use the existing road and contact tests for placement. Let Pixi and synth read the resulting cues through the lazy `responseKit.ts`. Each cue needs a visible shape and an audible warning. Respect reduced effects and keep the joke playable muted.

Select dialogue from a separate deterministic sequence so adding a joke cannot move the next punishment. Use a dedicated seeded `Rng` from `src/game/rng.ts`. Keep schedule rolls independent of city generation, traffic, police and rendering. Capture the starting groups, demolition counter and seed in the optional recording setup in `src/debug/playthrough.ts`. Replay in memory. Old recordings with no such state retain their original behavior.

## More punishments and punchlines

Rotate the driving challenge as well as the dialogue. Each voice gets four more tricks. Keep financial jokes away from the banked wallet, required salvage and objective score. The game tracks arcade scoring and monetary combos separately.

| Who | Punishment | Driving challenge | Sample line |
| --- | --- | --- | --- |
| Jesus | Turn the Other Cheek | One haloed facade bounces the blade. Turn around and use the rear. Prototype rear impacts first. | “Oh. You meant THOSE cheeks.” |
| Jesus | Water into Wine | A hydrant sprays a short skid lane. | “One wedding. I do it at ONE wedding.” |
| Jesus | Mandatory Tithe | Chase a collection plate to recover some fresh bonus cash. | “Ten percent. I’m saving up for a roof. Again.” |
| Jesus | Guardian Angel | A winged guardian cushions the next building. Lure him to a second impact. | “I assigned him to you. He asked for a transfer.” |
| Yahweh | Pillar of Salt | A long reverse crusts the tracks. Driving forward cracks the shell. Keep reverse usable. | “You looked back. I’m afraid I’ve set a precedent.” |
| Yahweh | 40 Years in the Desert | Ignore spectacularly bad directions. Keep the real objective marker visible. | “In forty years, turn left.” |
| Yahweh | Day of Rest | Coast through a marked stretch to avoid a brief slowdown. | “I took one day off. Look what you did.” |
| Yahweh | The Guilt Trip | Each new demolition slows acceleration a little until the driver hits a phone booth. | “I’m everywhere. You could still call.” |
| Allah | Three Wishes | A jinn offers speed, armor or cash. Each has a literal drawback. Pick a lane. | “I made him promise to stop doing this. You should’ve heard how he worded it.” |
| Allah | Zero Interest | Push copper into a building to release a held combo bonus. | “You want me to take an interest in your driving? Are you sure?” |
| Allah | Five Alarms | Pivot to match a compass cue for a cooling burst. | “I gave you free will. You used it to hit snooze.” |
| Allah | Endless Crescent | Follow a silver spotlight that weakens facades. Extend only its own countdown. | “I put the moon up there myself. Apparently we need a second opinion.” |

## Build and test in this order

1. **Points first.** Test classification, independent timing rolls, old saves and repeated reloads. Simulate staggered demolitions, five fast wins, simultaneous deadlines and repeated losses after activation. For each speaker, the total earned must equal the total outstanding plus the total cleared on wins.
2. **One complete joke.** Build the frog, subtitle, pause balances and playback path. In Philadelphia (`gn-4560349`), verify a settled demolition adds one point, splitting a frog uses only one, and a bailout restores it. Dodge the frog in the next city and win. Check that Yahweh remembers Philadelphia and the player hears the right punchline. Repeat with another demolition on the winning step.
3. **Three distinct voices.** Add the beam and carpet. Test on dense lots, dead ends, water, bridges and roadblocks with stock equipment and touch controls. Cleveland (`gn-5150529`) and Houston (`gn-4699066`) have all three building types in their summer layouts. Check Kalapana (`gn-5847768`) for the mandatory warning. Test post-win Overtime separately.
4. **Divine Intervention.** Trigger three distinct speakers in a single attempt. Check that three points have been used, any fourth point survives and quitting restores all three. Test an ordinary retry, a repeat win, a recording, a sibling destination and an Austin or Chicago checklist. Muting audio should leave the whole joke readable.

For the gameplay change, run the repository’s unit tests, type check and production build, then play the situations above. Compare stock completion rates, time lost per event and how often little miracles are needed. Check that the driver has time to read each line and still make the turn.
