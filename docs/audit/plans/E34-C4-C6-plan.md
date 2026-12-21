# E34 C4 and C6: per-item sharing, the Me / Household switch, and retirement for two

Decisions: accepted on 2026-12-20. The owner chose "Build it behind household switch" (build C4 then C6, all behind `HOUSEHOLD_ENABLED`, off until the charity review, the signed household DPIA and the approved help line wording; `HOUSEHOLD_LAUNCH_CONDITIONS_MET` stays false). This is also E33 S9's web half; the phone half (C7) waits for this.

**Rules that bind every line below:** G1 to G10 in [E34-shared-finances-research.md](E34-shared-finances-research.md) section 3, and the DPIA's settled points in [dpia-household.md](../../legal/dpia-household.md): joining shares nothing, joint items included (H7); sharing is per item and only its owner can share it; the other member never learns that an unshared item exists (no counts, placeholders or totals that reveal it); no activity feed; leaving is at once, alone, with no message; members are equal. Pensions are never joint. Tax is worked out per person.

## Who writes what

Owner rules (AGENTS.md section 6 and its 17 December exception): migrations, privacy and visibility, and money and retirement maths stay on Opus, so the backend, contract and engine parts run in opencode with `-m anthropic/claude-opus-5-5`. Plain UI, stories and docs go to Antigravity (Gemini 4 Neon), with opencode on Sonnet as the fallback. All review stays in Claude (a fresh Opus subagent). The retirement figures and the household copy are signed by an independent Fable decider.

## PR 1: C4 per-item sharing and the Me / Household switch

Backend and contract (Claude):
- Migration `AddHouseholdSharedAccounts`: a link table `household_shared_accounts (household_id uuid, account_id uuid, user_id varchar, PRIMARY KEY (household_id, account_id))`, FK to `households` ON DELETE CASCADE and to `accounts` ON DELETE CASCADE. Additive; no figure changes. A link table rather than an `accounts.shared_with_household` column (the DPIA's wording) because sharing then belongs to one household: closing the household (leaving or erasure, which delete it) removes every share by cascade, so a later household starts with nothing shared (G8, H7) without touching the other person's rows.
- One visibility function in `modules/household/household-visibility.ts`: `householdVisibleAccounts(manager, viewerId)` returns the accounts in the viewer's household's share table whose `user_id` is still a member, in one statement that rechecks membership. No query anywhere filters by household alone (backend law).
- `POST /household/shared-accounts` `{ accountId, shared }`: owner only (404 for anyone else's id, the same answer as a missing id); the insert checks `accounts.user_id = caller` in the same statement.
- `GET /household/view`: household accounts (my own shared ones and the other member's shared ones, each with `addedBy: you | other`, name, type, whole balance, my share where joint) and their monthly balance series, for Dashboard, Accounts and History. Nothing about unshared items. Household net worth uses the C2 engine function `buildHouseholdPicture` (a joint account both people added is counted once only through an explicit link; without one, the screen keeps C3's plain line that it may appear twice).
- Leaving and erasure need no change: both delete the household, and the cascade removes the shares. Export lists the person's own shared account ids; the user-data registry and value map gain the table.
- Gate: every new route sits behind `HouseholdGateMiddleware`; the switch off means 404 like today.

Web (Antigravity, to this plan):
- "What I share" (Settings, household tab) lists the person's own accounts with a share switch each, off by default; pensions included (shown side by side, never merged).
- A "Me / Household" switch on Dashboard, Accounts and History, shown only to a household member with the switch on. Me is today's page unchanged. Household shows only `GET /household/view`. There is no view of the other person alone.
- Stories, tests, functionality map and `docs/pages_and_features.md` updated in the same PR.

## PR 2: C6 retirement for two

Backend, engine and contract (Claude):
- Migration `AddHouseholdRetirement`: `household_members.shares_retirement_estimate boolean NOT NULL DEFAULT false` (gone with the member row on leaving), `households.retirement_target_yearly_gbp numeric(12,2) NULL` (either member sets or clears it; equal members, no history by person).
- `POST /household/retirement-sharing` `{ shares }` and `POST /household/retirement-target` `{ yearlyGbp | null }`. The target is a POST, not a PUT: every PUT must take `If-Match` or join the shrink-only `UNCONDITIONAL_UPDATE_ROUTES` list (a guard change), and an ETag would need a third, version column. It is one figure sent whole, like the sharing switches.
- `GET /household/retirement`: for each member who shares, the backend runs `computeRetirementPlan` on that member's own saved rows and returns figures only: from age, yearly income after tax for the lower, middle and higher cases, State Pension per year. No inputs, accounts or budget lines. Members who do not share are left out with no placeholder; the response never says whether the other person has a plan.
- Engine: `combineHouseholdRetirement(members, target)` in `packages/finance-engine/src/household-retirement.ts`, pure: adds the members' after-tax incomes per case (tax already worked out per person), keeps State Pension per person, and compares the total with the household target. Where the two members retire at different ages the combined figure is shown from the later age only, and the page says so. Vectors signed by a Fable decider.

Web (Antigravity):
- The Me / Household switch on Retirement. Household shows each shared estimate side by side (named "You" and the other member's first name), the total per case, the household target with a form to set it, and one line that State Pension and tax are per person. Illustration wording as on the Me view; no "needs" language.
- "What I share" gains "Share my retirement estimate", off by default.
- Stories, tests, functionality map, pages and features catalogue.

Docs (Claude): a C6 addendum to the household DPIA draft (retirement estimate and household target), unsigned; legal-pages-review question for the solicitor if any.

## Child Benefit charge for two

Decided on 2026-12-21 by Claude under the owner's delegation for that evening (the owner asked for decisions to be made in their absence). Behind `HOUSEHOLD_ENABLED` like the rest of C6.

- Minimal reveal. Migration `AddHouseholdIncomeComparison`: `household_members.shares_income_comparison boolean NOT NULL DEFAULT false`, gone with the member row. `POST /household/income-comparison-sharing { shares }` answers `{ sharesIncomeComparison }`; `HouseholdMembershipDto.sharesIncomeComparison` defaults to false.
- `GET /household/child-benefit-charge` answers `{ higherIncome: "you" | "other" | "equal" | null, taxYear }`. `householdIncomeComparisonSources` reads membership and both switches in one statement and allows the read only when both are on. Null, in one body whatever the reason, when either switch is off or either member has no usable saved salary. Never an amount, a percentage or an income.
- Each income is the member's adjusted net income from their own saved profile (`incomeScenarioFromFacts`, then the take-home core), never Budget. One engine function compares them: `compareHouseholdAdjustedNetIncome` in `packages/finance-engine/src/household-income-comparison.ts`. `coupleHicbcLiableIsViewer` in `uk-hicbc.ts` turns the answer and who claims into whether the charge is the viewer's; a test checks it agrees with `calculateCoupleHicbc` on every `hicbcCouple` vector.
- Children and the claimant stay in the session only (DECISIONS E25 D4), never sent or stored, and nothing reaches MCP or AI tools.
- Web: "What I share" gains "Compare my income for the Child Benefit charge", off by default, with a hint that says plainly the other member could narrow the income down. The pay rise what-if (`MarginalRateExplorer`) takes the answer as an optional prop, `householdHigherIncome`, and with Child Benefit on shows one line and, on equal incomes, a session-only "I claim it" switch. The host is the pay rise tool page `/tools/uk-pay-rise-take-home-calculator`, which signed-in nav reaches through Calculators (21 December 2026). Its loader reads the session without redirecting and, signed in only, asks `GET /household` then `GET /household/child-benefit-charge` (`loadHouseholdHigherIncome`, fail closed to null). Signed out it asks nothing, and null leaves the loader data as signed out. Every response there is already `no-store` (`applyCachePolicy`).
- Proposed 2026/27 vectors for a Fable decider, all with partner A as the viewer, worked by hand in `household-income-comparison.test.ts`: tie with A claiming (A owes 716, one child); tie with B claiming (A owes 0); A 70,000 and B 70,001 with A claiming (A owes 0); A 59,000 and B 45,000 (0, both under 60,000); A 75,000 with 10% salary sacrifice (67,500) against B 70,000 with A claiming (B is higher, so A owes 0; comparing gross pay would wrongly charge A 530); A in Scotland, 80,000 with a 5% net pay pension, against B 75,000 with B claiming (A owes 1,905, two children). They are not in `uk-whatif.vectors.ts` yet: added unsigned, they would raise the unsigned ratchet (`scripts/tax-signoff-baseline.json` is empty) and turn the 2026/27 Child Benefit checks back to unverified. They go in once signed.
- Signed 2026-12-21, fable-decider: the liability rule, the six cases above (716, 0, 0, 0, 0, 1,905) and the agreement with the `hicbcCouple` vectors, re-derived by hand. GOV.UK and legislation.gov.uk could not be fetched in that session, so the decider worked from the statute and the readings recorded on 25 November 2026. The cases take saved salaries, not adjusted net income, so they need a new vector kind and runner before they can join `uk-whatif.vectors.ts`; until then they live in `household-income-comparison.test.ts`. The decider's wording fix is in: the partners line now follows s.681G (married or civil partners not separated, or living together as a couple), and the "you" line says "any" charge, since it can be nil.
- Open owner question: whether a 30-day damper on the comparison is wanted (for example, the answer changes at most once in 30 days), against the search by halves described in DPIA addendum 12B.

## Not in scope

C5 shared budget, Breathing room and check-in. Turning the switch on stays the owner's alone.

## Phone (C7)

Built on 21 December 2026, behind the same switch: the phone Retirement screen gains the Me / Household switch (`OptionList` segmented), shown only online to a household member (`GET /household` fails closed, and is not asked when the rollout flags leave out "household"). Household mirrors web's view in `HouseholdRetirement`, with the person's own "Share my retirement estimate" switch in the view itself, since the phone has no Settings household tab. The household reads are online only and stay out of the sealed offline cache, so the other member's figures never sit on the phone.
