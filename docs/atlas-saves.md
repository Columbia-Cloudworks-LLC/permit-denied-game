# Atlas saves and replay compatibility

## Links

`?mode=challenge&destination=gn-4883817&season=summer&weather=clear` opens Aurora, Illinois. A district link such as `?region=US-IL&county=6` selects its original stop. If the exact ID is unknown or contradicts supplied geography, the game removes the geographic identity and grants no district credit. A locked capitol Challenge link opens for exploration in Sandbox.

Sandbox New Layout keeps the place and changes the layout seed. Its URL records that seed. Challenge returns to the assigned seed and campaign level. A Retry keeps the stop and weather. Next Level advances by district. A link reconstructs a fresh session and does not store the vehicle position, damage or remaining time.

## Local progress

The same browser key `permit-denied.county-progress.v1` holds two sorted arrays, `cleared` for unique districts and `places` for completed destination IDs.

- An older district-only save grants each district's original destination. A recognized destination also grants its district if that district was missing.
- A district already represented by a destination never grants a second completion to the original stop. Older saves with both arrays retain their existing credits. Unrecognized strings stay in their respective arrays.
- Recovery happens in memory on read. A normal subsequent save writes both arrays together. Blocked reads are retried before writing. A quota failure leaves the last saved entry intact and keeps the current page's progress in memory.
- Visiting in Sandbox or Challenge can update recent stops and the journal. Only an eligible live Challenge win awards completion. Siblings earn separate completion marks, share one district credit toward the capitol and use the usual repeat payout after the first district clear. The wallet ledger and equipment retain their existing storage.
- Recordings carry exact stop identity in session rules and the campaign county. Old district-only recordings resolve to the original stop. Conflicting recordings are rejected before replacing the current run. Playback cannot deposit cash or earn a completion.

## Regression checks

Run `npx vitest run --project unit src/game/destinationSession.test.ts src/game/countyProgress.test.ts` for links and saved records. Run `node scripts/verify-destination-session.mjs` for a Playwright browser check of Aurora, Joliet and Clyde River. It pauses the game ticker and injects completion to exercise the actual settlement, retry, progression and save paths. It does not measure how long a player takes to finish a job.
