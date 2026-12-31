# Update the Permit Denied wiki

Edit the game data or the Markdown in this folder in the same pull request as your change. GitHub publishes [the public wiki](https://github.com/Columbia-Cloudworks-LLC/permit-denied-game/wiki) after the change reaches `main`.

## Choose the source

| What changed | What to edit |
| --- | --- |
| A destination, name, plan or release date | Update the [atlas](../destinations.md) and [city history](../../src/world/cityHistory.ts). The directory reads the same records as **About → City Index**. |
| A job, reward, exception or control | Update the [design guide](./The-Permit-Denied-Design-Bible.md) and the relevant technical guide. |
| A local joke, interaction or callback | Add the trigger, outcome and source to [the joke guide](./The-Big-List-of-Jokes.md). Include the alternate result if a player can change it. |
| A building, prop, site, vehicle or damage profile | Change its game definition. Update [asset design](./The-Asset-Design-Bible.md) or [destruction](./The-Destruction-Design-Bible.md) when the design or test procedure changes. |
| Navigation or contribution instructions | Edit [Home](./Home.md), [the sidebar](./_Sidebar.md) or this file. |

Use the [plain language principles in ISO 24495-1:2023](../../AGENTS.md#maintain-the-public-wiki). Lead with the action. Use descriptive headings, short paragraphs and numbered steps. Define technical terms and give exact thresholds and exceptions. Preserve quoted game text.

### Credit a joke

1. Link the mission, line or mechanic. Explain what the player does and why the outcome is funny.
2. Link a public source beside the specific detail it supports. Name the author or organization when known. Credit a contributor by name only when they have chosen public attribution.
3. Label an inspiration **documented** when the project records the connection. Use **background** for a plausible reference. Name any change to the date, location, scale or premise. If you can verify only the game, use **game only**. Never guess an author.
4. Keep private reports, chat transcripts, local paths, unreleased ideas and personal details out of the public repository and wiki.

[The script reader](../../scripts/wiki-dialogue.mjs) finds fixed dialogue in city missions and the first argument of Public Works radio calls (`this.say` and `this.report`). It skips computed strings and cannot infer the origin of a joke. If a new mission uses a different structure, add a reader test or describe the interaction by hand. The generator also reads the regional brands, legend jobs, Divine Retribution dialogue and La Voz issues.

## Preview and check a change

1. Run `npm ci` after checkout or when the lockfile changes.
2. Run `npm run wiki:check`. Fix missing links, duplicate identifiers, mismatched plan history or extraction failures before you open the pull request.
3. Run `npm run wiki:build`. Review the affected Markdown in `artifacts/wiki/`. This folder stays out of Git. The generator replaces fields such as `{{cityCount}}` and rewrites relative links for the separate wiki repository.
4. Review local facts and sources yourself. The checks validate repository paths and page anchors. They do not verify external claims or detect every outdated sentence.
5. Open the pull request. The existing Linux and Windows script checks validate the wiki. After merge, check [Publish wiki](https://github.com/Columbia-Cloudworks-LLC/permit-denied-game/actions/workflows/wiki.yml) and open the affected live pages.

## Recover a failed publication

- If a run fails before it pushes, correct the source on `main`. To retry without a source change, choose **Actions → Publish wiki → Run workflow** on **main**.
- The publisher writes only the five guides, Home and the sidebar. It skips a commit if all seven files match. It never removes unrelated wiki pages or force-pushes.
- If someone edits a managed page in the wiki, the publisher stops. Read the page history first. Move any changes you want to keep into the source through a pull request. Restore the last generated revision in the wiki history, then run the workflow on `main`. A page’s first line records a checksum of its generated body so the publisher can detect edits.
- If two releases overlap, the latest `main` commit takes priority. Check the workflow for that commit. If publication still fails, inspect the wiki history for an intervening push before retrying.
