# Permit Denied

Follow CLAUDE.md for repository conventions and checks. For /author-city or $author-city, use .agents/skills/author-city/SKILL.md.

## Before every production PR

Before opening a PR targeting main, review the available task conversation, test failures and user corrections for problems encountered at least twice. Group by underlying cause. Repeated polling of one failure counts once.

For each recurring problem, put the smallest reusable prevention in the relevant test, script or instruction. For city-specific lessons update .agents/skills/author-city/SKILL.md. Check existing guidance first, avoid duplicates, verify the change and summarize the lesson in the PR. Keep private conversation content and local paths out of the repository. If nothing recurred, skip edits. Revisit this review if CI exposes another recurrence before merge.
