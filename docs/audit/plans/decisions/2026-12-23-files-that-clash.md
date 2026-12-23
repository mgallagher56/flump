# Files that made open pull requests clash (23 December 2026)

The coordinator told the owner that open pull requests "keep restarting each other's 40-minute checks". The reason given was that "each one edits the same generated lists, the route count line and the end of DECISIONS.md". It recommended one fix that takes those out of every pull request. The owner: "yes".

What follows was worked out from that by an agent, and the guard changes were signed by `fable-decider`.

- **Generated views of the two maps** are no longer committed. `bun run value-map` and `bun run functionality-map` write them when someone wants to read them. The maps themselves are checked as before.
- **The route count** is gone from `manifest.test.ts`. `openapi.test.ts` already compares every route with `openapi.json`.
- **A decision is a file** in this folder, and `DECISIONS.md` is closed.
- **Wide tables** are no longer padded in five documents, so a longer cell changes only its own row. They are the data map, the record of processing, the legal pages review, the style guide and the rule table.
- **The data map and the record of processing** get no more dated "Updated" lines at the top. A change is described where it applies, and stays unreviewed until the status line says otherwise.
- **Lists that grew at the end** now have a place for each entry. The engine's exports and the rollout areas are in alphabetical order. The shared copy package needs no entry per file.
- **The profile fields an AI connection may not change** are listed by name in their test, not counted.
