# Permit Denied prompts

## Town research

Use [Local humor and demolition objectives](town-research.md) to find local jokes, demolition targets, places worth protecting, and details to hide around town. The full file is the prompt. Supply just the town and its state, province, or territory.

### With Gemini Deep Research

1. Copy the entire prompt into Gemini. Replace `[CITY NAME]` and `[STATE OR PROVINCE]` at the top of the pasted copy. Gemini fills in the search examples.
2. Save the report in Google Docs. Download a Word document (`.docx`) and check that the source links came through.
3. Keep completed reports in a separate **Town Research** folder. A name like `US-IL-Galena-YYYY-MM-DD.docx` lets you distinguish towns and research dates.

### With a repository agent

Give a web-enabled agent a request like this one.

> Run `docs/prompts/town-research.md` for Galena, Illinois. Return the complete research report with direct source links. Leave the reusable template unchanged.

### Turn a report into game objectives

Attach the report to a repository agent or give it the file path. This request works with either research workflow.

> Read the town report and check its strongest claims against the linked sources. Find the matching atlas destination and inspect its map, buildings, and available contracts. Recommend five hometown objectives. For each, explain the local joke, name the target and anything to spare, write the contract copy, and give a measurable win condition. Identify what the current game supports and what would require a new asset or mechanic. Flag weak evidence and keep the sources with each recommendation.

Keep the master template in `docs/prompts/` in the game repository. When you revise it, refresh any copies you use for pasting.

## Start a city brainstorm

Use `/author-city Houston, Texas` in Claude Code or select `$author-city` in Codex from this checkout. Attach your report or provide its path. Without a report the skill opens the [current template](town-research.md) for copying. With both inputs it pitches a map and local objectives for review. Ask it to build once you like the direction.
