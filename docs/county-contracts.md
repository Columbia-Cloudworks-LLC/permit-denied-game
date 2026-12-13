# The County Strikes Back

Open the atlas, select **Time Challenge**, dispatch to an unlocked destination and choose a contract before starting. The star is a suggestion. Every eligible win clears one district. Six districts open the capital. Completing another town in a cleared district is optional and pays the repeat rate. Springfield defaults to the finale on map dispatch. Standard remains available there even after a finale win.

## Driving

Use W/S and A/D or the touch stick. Hold Space or Power Blade while cutting through supports. A gold pin follows the next marked property. The small points gauge counts new structural losses. Its bar runs out in seven simulation seconds, with extra time for collapse and linked damage. Pausing stops it. Arcade points have no exchange rate. Salvage remains a separate equipment multiplier.

| Order | How to clear |
| --- | --- |
| Standard Contract | Meet the posted dollar goal and settle the landmark at 90% loss. |
| Wrecking Run | Hit successive damage milestones before the bar empties. One property alone cannot finish it. |
| Chain Reaction | Drop a tower into a different receiving frontage. Chicago also requires 4,000 points. |
| Clean Sweep | Follow the moving pin through the block. A settled loss of 77% counts. |
| Overtime | Start at 65 seconds. Each nonfinal demolition buys 15 seconds, up to the job's limit. |
| The Big One | Drop the major property. Marshall and Clay City have specific physical objectives. |
| Springfield | Demolish four departments. Falling walkways can take out adjoining bays. |

Specialties cap escrow at twice the local Standard target and the time award at a quarter of escrow. Weather, first-capital bounty, relief and repeat rules still apply. The cash wheels show gross job cash. The escrow meter shows covered salvage. Failure pays the existing reduced rate. Standard and Sandbox retain their respective settlement rules.

## Illinois

Fictional specialty events use temporary leases on generated lots. Standard photos and seeds are unchanged. Choose **The Big One** at Clay City to spill and push grain, or Marshall to drop Gladys and wait until she stops moving. Choose **Clean Sweep** at Watseka for the fair and Belleville for the dead mall. In Chicago choose **Chain Reaction**. Each of the first three different Illinois districts won on a specialty adds ten seconds to Springfield. The finale can also be played with no credit. An existing Illinois clear still grants access.

Marshall and Watseka discoveries deliver a miniature cow and a ribbon. A successful Springfield finale delivers the golden filing cabinet. The yard displays are permanent. The district card's Record book groups local, regional and career marks by job, season and weather. Collecting everything is optional. Saved invitations appear in atlas favorites.

## Development

Run `npm run dev` and open [the local lab](http://localhost:5173/?lab=1&mode=challenge&destination=gn-4235980&contract=big&progress=fresh). Open the lower-right tab for the equipment profile, attachment slots, district state, combo window and order. Unsupported orders fall back to Standard. Each reload creates a new in-memory save. The trophy preview seeds display data. Lab links require the development server. Do not use them as test shortcuts on a deployed site.

- Use the live status, attribution, seed and Copy diagnostic controls to log a run. The development-only `countyLab.sample(true)` also lists lots. `countyLab.step(n)` advances up to 1,200 ordinary fixed ticks with held controls. The normal ticker remains active, so use recorded playthroughs for exact input replay.
- For a thirty-minute stock session, try Clay City, then Marshall and Galena. At ten minutes, inspect the shop and buy an affordable upgrade. At twenty minutes try a new district and log the longest streak.
- For a mid-career session, try Watseka and Belleville, then use the remaining time to beat the first score. Compare actual banked cash and elapsed time on both receipts.
- For a maxed session, start in Chicago, try the other metropolitan stops and return to Springfield. Compare distinct chain counts. Check the delivery in the Home Yard before reloading.
- Run `node scripts/verify-destination-layouts.mjs --jsonl` for the complete geometry audit, or pass selected destination IDs. This checks generated targets and paths. Driver completion is a separate test.
