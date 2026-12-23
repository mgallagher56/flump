# What the mutation score leaves out (23 December 2026)

The owner was asked: "Leave drawings, example data and Storybook-only pages out of the mutation score?" He chose "Leave them out".

`fable-decider` (an independent Fable decider, not the owner) checked each file the same day and ruled:

- **Left out of `packages/ui`:** `PageTemplates.tsx` (no app imports the templates), `Illustration.documents.ts`, `Illustration.documentShapes.tsx`, `Illustration.scenes.tsx` and `FlumpLogo.art.ts`. The drawing files do run in the apps, but a fault in them changes artwork only. Their unit tests, stories and visual checks stay.
- **Left out of `packages/finance-engine`:** `src/imports/fixtures.ts` (in its own PR). Only tests and stories import it. It goes back into the score if app code ever does.
- **Refused:** `PageTemplates.pageBody.tsx`. App pages use `PageBody` and `PageSkeleton`, so it stays in, and the config names the template file, not its folder.
- **Floors.** `finance-engine` stays at 92. The `ui` floor was to be set again from a full run with this list, so that leaving files out adds no slack: the coordinator signed 89 the same day, from 90.89%.
