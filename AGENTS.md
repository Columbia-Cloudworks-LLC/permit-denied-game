# Permit Denied

Follow CLAUDE.md for repository conventions and checks. For /author-city or $author-city, use .agents/skills/author-city/SKILL.md.

## Maintain the public wiki

Read the relevant [wiki source](docs/wiki/README.md) before changing a city, job, joke, asset, destruction rule or player workflow. Update the source in the same PR. Edit the templates in `docs/wiki/` or the underlying game data. Leave generated files in `artifacts/wiki/` out of Git.

- Follow ISO 24495-1:2023 plain language principles. Lead with the reader’s action. Use descriptive headings, short paragraphs, active voice and direct address. Define technical terms. Give exact steps, thresholds and exceptions. Keep quoted dialogue intact.
- For each new or revised joke, document the trigger and payoff. Link the game code and any verified public source. Distinguish documented inspiration, background, anecdote and fiction. Never infer authorship or publish private research.
- Check the generated city, mission and asset lists when changing catalogs. Explain physical jokes and conditional results by hand. If a new data shape changes extraction, update the generator and its tests.
- Run `npm run wiki:check` and `npm run wiki:build`. Review affected pages and mention the wiki impact in the PR. After merge, check the Publish wiki workflow and the [live wiki](https://github.com/Columbia-Cloudworks-LLC/permit-denied-game/wiki). Resolve any direct edits using the recovery guide before retrying.

## Before every production PR

Before opening a PR targeting main, review the available task conversation, test failures and user corrections for problems encountered at least twice. Group by underlying cause. Repeated polling of one failure counts once.

For each recurring problem, put the smallest reusable prevention in the relevant test, script or instruction. For city-specific lessons update .agents/skills/author-city/SKILL.md. Check existing guidance first, avoid duplicates, verify the change and summarize the lesson in the PR. Keep private conversation content and local paths out of the repository. If nothing recurred, skip edits. Revisit this review if CI exposes another recurrence before merge.

## Production versions from 1.1.0

Every release to main takes exactly one step from the latest production package version. Use the highest applicable milestone once per release. Check coverage across the full atlas, including secondary cities. A state or zone is complete only when every destination there has an authored plan. Confirm time zones by locality, including split states.

- **Major** for a newly completed time zone, e.g. 1.4.8 → 2.0.0.
- **Minor** for a newly completed state, province or territory, e.g. 1.1.4 → 1.2.0.
- **Patch** for a new or updated city and all other releases, e.g. 1.1.0 → 1.1.1.

Use npm version with --no-git-tag-version, verify both manifests with `node scripts/check-version.mjs origin/main`, and recheck the base before merging. If main advanced, reconcile the bump, city records and PR title before shipping. Keep the same version for fixes to an unmerged PR.

For every city change update src/world/cityHistory.ts by stable atlas ID. Preserve first playable and first authored versions. Change Updated only for city-specific content such as plans, contracts or landmarks. Global engine changes don't redate the atlas. The original atlas cohorts are closed. Record explicit introductions for future additions and verify About → City Index on desktop and mobile.
