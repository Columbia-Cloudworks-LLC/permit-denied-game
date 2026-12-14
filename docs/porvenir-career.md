# Villa Porvenir • works register

## How the town grows

Open the paper in the yard for the current edition and previous volumes. The board gives hints about the next public works project. The museum shows one regional plate per state, province or territory where a district was cleared. Select a plate to inspect its completed stops and their Atlas photos. Offline, missing photos use the same illustrative district prints as the atlas.

Growth is evaluated after settlement on arrival. The register uses the highest qualifying stage and keeps that high-water mark. Neither the amount in the wallet nor visits to the yard count toward development. An upgrade means a purchased core level or attachment tier. Equipping another part cannot change the total. Atlas siblings count independently toward completed stops and collectively as one district. Only recognized places and regions count.

| Stage | Criteria | Follow in La Voz |
| --- | --- | --- |
| 1 | Fresh career | Rafa orders hoses and Los Recibos bring chalk |
| 2 | First district, first upgrade or $3,000 lifetime | New bays and a sponsored scoreboard |
| 3 | Three districts plus $12,000 lifetime, three upgrades or four completed stops. Ten upgrades or any range expansion also qualifies. | Marisol opens the window |
| 4 | Nine districts across two regions, or seven with a capitol and at least seven upgrades or $35,000 lifetime. Three districts and 30 upgrades or a tier-three range also qualify together. | An engineer studies the grille on a bronze bulldozer |
| 5 | Two capitols and fourteen districts across two regions, or eighteen districts across three regions with $90,000 lifetime, twenty upgrades or a capitol | Mayor Vera acquires permanent premises |

The economy in [career.ts](../src/game/career.ts) uses approximately $5,000 for a standard county before bonuses and scales the first regular shop purchase to $2,000. A $4.5M simulated first payout alone still gives stage two. Both a two-region completionist and a traveler who avoids capitols have routes to stage five. These thresholds are initial design choices, pending pacing feedback from complete human careers.

## Storage and receipt safety

[porvenirProgress.ts](../src/game/porvenirProgress.ts) reads the existing normalized career, county progress and record book. No new settlement step, payout or additional collectible grant occurs. Atlas artwork queries a read-only stage. A visit stores one presentation snapshot with the yard. Read-only previews skip the town ledger, and the lab’s isolated profile supplies the museum inventory.

The additive browser entry `permit-denied.porvenir.v1` stores version 1, maximum stage, visit counter, named delivery receipts and locally discovered secrets. No historic save needs editing. First arrival batches previous receipts, putting the newest named Illinois trophy ahead of other freight. Skipping, re-entering, or reloading cannot change ownership. A failed write may replay a presentation on the next page load. Unknown versions, invalid records and failed reads remain untouched. Valid history from other tabs merges by union and maximum before saving. Simultaneous localStorage operations are not a cross-tab transaction. Erase Everything clears a recognized ledger through the existing rewards reset. The ledger cannot repair missing career or completion data.

The equipment yard shows limited replicas. The museum reads the full collection on demand, loading a single selected photograph. Bound volumes are derived from stage rather than duplicating newspaper text in storage. The four community events rotate by arrival and require no real-world timer. `card:bleachers` is a one-time board discovery. Additional board notices can check the current stage or earned items, then record their own stable discovery IDs.

## Future • The Unincorporated Atlas

Keep secret fictional destinations in a separate optional registry. Check each entry’s required board discoveries and career conditions before exposing it to search or links. Leave every locked entry out of ordinary results and keep all of them out of geographic completion counts. The current release adds no fictional destinations to the campaign.

Reserve the sister-city clipping for a future story about Twin Peaks, Washington. Nobody remembers authorizing the agreement, apparently signed twenty-five years ago. The mayor already purchased a ceremonial ribbon. Keep the idea of Springfield’s inconsistent Oregon location for another installment.

## Checks

Run `npx vitest run --project unit src/game/porvenir.test.ts src/game/rewards.test.ts` for milestone, historic profile, income, sibling, merged-storage, receipt, reset and presentation checks. Inspect the five volumes in the lab, choose a completed region in Museum, flip the postcard on Board and use Escape to return to the yard.
