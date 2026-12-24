> Closed on 23 December 2026. A new decision is a new file in [`decisions/`](./decisions/README.md). Correct an entry here in place.

# Owner decisions for epics E2, E4, E5, E7, E8, E11

Recorded 2026-11-11 from the owner's answers to the questions in SEQUENCE.md. Anything not listed below follows the recommendation in the epic's draft plan (`E<n>-plan-draft.md`) and SEQUENCE.md.

## Stated decisions

| Epic | Decision | Effect on the plans |
|---|---|---|
| E2 | All production data is test data, apart from the owner's own account, which they use for testing. | The cleanup of seeded rows (E2 D3/D4) can delete exact-fingerprint seeded rows and rows owned by the old mock identities `user_mock` and `dev_user_123` without a per-row review. Still take a backup first; the owner's own rows must not match a fingerprint. The "export before delete" option (D4-C) is not needed. |
| E4 | The owner signs off the tax test vectors. | The owner is the named reviewer. No tax fix merges before they have signed off its vectors. |
| E4 | Supported tax years start from 2020/21. | Supersedes the draft's option b (verify 2023/24 to 2026/27, label older years unverified). The resolver supports 2020/21 to 2026/27, and unknown years throw. All seven years' vectors need the owner's sign-off, which is more work than the draft assumed. |
| E7 | The owner signs off all marketing copy. | Removing a false claim and the new wording both merge on the owner's approval. Regulatory statements (FCA, GDPR) are still only added with the owner's explicit wording, never drafted as fact. |
| E7 | Pricing is not set. Design the pricing page fully with the price as a placeholder. | Supersedes the draft's "single 'Flump is free' card". Keep the plan structure (cards, features, call to action) with an obvious placeholder price (for example "£X per month") and no trial or Pro claims that nothing implements. |
| E7 | Use an obvious placeholder email address until the domain exists. | One placeholder (for example `security@example.invalid`) used for the security contact and the manual account-closure route, easy to grep and replace. Remove the fake enquiry form (E7 T2) as planned. |
| E7 | Placeholder company details in the footer. | Obvious placeholders for company name, number and address, not invented real details. |
| Mobile | The mobile app will be rebuilt from scratch, using the web app as the functional guide, covering everything the web app does. This is a separate, thorough plan for later. | New epic E12 (below). The mobile items in E2 (T16 mobile part), E4 (T16), E5 (T17) and E8 (D6) are dropped from those epics: do not fix the old app. |
| All others | Follow the recommended decisions. | See SEQUENCE.md "Decisions needed from you". |

## Still open

- **E2 D6:** is the "Poplar/Curo" rental ledger that was committed to git history (from commit a640c2be) real data of the owner's, and is the repository, or will it be, public? If it is real and the repo may become public, history needs rewriting (a human task with `git filter-repo`). If not, it is deleted from the current tree only. No code task is blocked by this.

## New epic: E12 Mobile rebuild (not planned yet)

Goal: replace `apps/mobile-companion` with a new app built from scratch, implementing every feature of the web app, using the web app's routes and flows as the specification. To be planned separately and thoroughly before any build starts: feature inventory from the web app (routes, loaders, actions, calculators), shared logic via `packages/finance-engine` (no re-implemented maths, which is the B-07 finding), real authentication (the old app has only mock auth), accessibility and design tokens from day one, testing, and release. Until then the old app stays as it is and works only against a backend running in dev mode.

## Updates, later the same day

- **E2 D6 resolved: no git history rewrite.** The owner decided the information is not important enough for the effort. The rental ledger ("Poplar"/"Curo" seed data) is removed from the current files only (E2 T16 and the seed removal tasks); history is left alone. The 8 current files that still contain it are listed in the planning notes; they are cleaned as part of E2.
- **E11 D7 resolved: no enforced checks.** The owner will not upgrade to GitHub Pro, so branch protection and required checks are not available on this private repo. The gates stay advisory on GitHub; Railway "Wait for CI" is the one enforced gate (deploys wait for checks). The E11 plan items that assume branch protection or code-owner review are dropped.
- **Done by the owner:** the `RELEASE_PLEASE_TOKEN` Actions secret exists; Railway "Wait for CI" is on for backend, web and marketing (`checkSuites: true`, verified read-only).

# Owner decisions, round 2 (2026-11-12): "make the recommended decisions for each"

The owner delegated every open decision in the E12, E15, E16, E17, E18, E19, E20 and E23 plans to the plans' own recommendations. A Sonnet agent extracted each recommendation verbatim and classified it. **AUTO** = adopted now (reversible product, design, engineering or process choice that costs no money). **HOLD** = not decided by default (money, legal entity or solicitor, contacting third parties, real personal data, irreversible production action, or the plan gives no single recommendation). Earlier decisions in this file still stand (production data is test data; tax years from 2020/21; pricing, email and company details are placeholders; no history rewrite; no GitHub Pro so no required checks; backup skipped, see below).

**Also decided this round:** the owner will NOT take a database backup before release PR 368 (managed backups need Railway Pro; data is test data). The runbook's free `pg_dump` remains an optional step. The cleanup preview counts must still be read before merging 368.

## ADOPTED (AUTO)

### E15 visual and UX
D1 hybrid: Calm ledger (A) as the base, B's compact density for simulators, tables and the accounts list (via D9-C), C's coach card as a component. D2 keep indigo, refine neutrals. D3-C adopt ui primitives and patterns everywhere (E15 absorbs E9 for screens it touches; needs one AGENTS.md law edit, flag it when made). D4-B Mortgage pilot plus the app shell in parallel (but see conflict 1). D6-A Lucide. D7-A Vitest browser-mode screenshots, PR-only, never blocking on main. D8-A follow system theme with override. D9-C contextual density. D10-A approve the new colour-token batch (finalise after D1). D11a-B expressive marketing layer on the same tokens. D11b-A delete the duplicate web public home and redirect signed-out `/` to marketing. D12-A standalone HTML mockups. D13-A en-GB only: remove `es`, dead keys and the detector. D14-B owner reviews the pilot, then a batch at each phase end. D16 "Not set" (with an action) is the only rendering for unknown values; zeros only for real zeros.

### E16 product review
D1-A UK tax and wealth planner on your own numbers, with an AI companion. D2-A plan-only budget, actuals from CSV import later. D3-B Self Assessment ledger becomes an opt-in module. D4-A bank PAT connect (Monzo, Starling, T212) stays behind "Advanced / beta"; OAuth and open banking flagged off. D5-B merge the Forecast route into Savings, Pension and the Tax hub with a redirect. D6-B cut non-UK scope and Irish tax. D7-B marketing owns home, pricing and tool landing pages. D8-A finish MCP as a preview after E1; hide the fake token card meanwhile. D9-A first-party server-side events plus cookieless page counts (allow-list schema, no amounts), shipping only after E19's notice exists. D10-B adopt the law-compliant dead components (`PayoffStrategyControls`, `SandboxTemplates`) and delete the rest. D11-B dashboard show or hide only, with a default layout by persona. D12-B remove account-history edit UI (history comes from the check-in). D13-A interactive decision pack (done). D15-B mobile scope left to E12. D17-A fix the account write bugs before further E16 execution (done in PR 387).
The pack's feature-level recommendations (keep, fix, merge, demote, cut, add for F01 to F45) are adopted EXCEPT that no cut or demotion is applied to a MOST VALUABLE row (F01, F02, F03, F04, F05, F07, F11, F31) until interviews (D14, HOLD) are done. Cuts and merges on NICE, BLOAT and NO VALUE rows may proceed: F09, F16, F17, F18, F19, F21, F22, F23, F24, F26, F27, F29, F30, F34, F37, F38, F43, F44, F45. F28 follows D16 below. Additions: F41 CSV import and F42 tax-year hub; F40 account deletion and export is built but legal wording is held.

### E17 agent and API surface
D1-A MCP is a preview until Phase 5 and the eval targets are met. D3-B low-risk writes behind `write:*` scopes with propose and confirm, audit and a 24-hour undo; no deletes (Phase 4, later; E19 DPIA, terms and "guidance not advice" copy must cover writes first). D4-B tax tools stay with `verification.status: "unverified"` and a notice in every response until vectors are signed off. D5-A default scopes `read:summary` and `simulate`, anonymised; expiry 7, 30, 90 (default) or 365 days; never "never". D6-A add the missing profile fields; tools return `missing[]` (interim: labelled assumptions). D7-A internal contract only; `/mcp` is the only third-party surface. D8-A `/v1` URI prefix with unversioned aliases deprecated for at least 6 months. D9-A zod in `@flump/api-contract`, OpenAPI generated from it, WorkOS AuthKit as the MCP authorisation server (re-check scope support before Phase 5). D11-A keep the offline context-pack export (anonymised by default). D13-A keep the `flump://` scheme.

### E18 operations
D2-A stay on Hobby, upgrade at public launch. D3-A one root release component; every service watches the root CHANGELOG. D4-A staging data is a restored production dump now, switching to synthetic before any friend is invited. D6-A boot-time migrations for PR 368, moving to the Railway pre-deploy command later. D7-A the combined release PR deploys all three services (the merge itself stays an owner action). D8-A Renovate only (the owner turns off Dependabot security updates in GitHub). D9-A daily and weekly backups plus a weekly encrypted offsite dump once the plan allows; PITR at public launch (a money item). D10-A Railway webhook to a Discord or Slack channel plus uptime alerts.

### E19 privacy and legal (engineering parts only)
D3-B bank connection on only for allowlisted owner accounts. D6-B inactive accounts deleted only on request during the beta. D7-A immediate hard delete. D8-A stop storing synced transactions. D9 no marketing analytics in the beta, cookieless counts at launch (after the PECR notice). D10-A no marketing email (replaced on 22 December 2026: opt-in news and offers by email, `email-and-mailing-list.md`). D11-A JSON export first. D12-A 18+ self-declaration (wording reviewed with the terms).

### E20 security
D1-C proxy now (same-origin `/api` proxy with a strict allow-list, stop returning the token from loaders), retire proxy entries into route actions over time. D2-A remove in-app password change; "Change password" emails a WorkOS reset link. D3-B absolute 14 days, idle 24 hours, step-up for sensitive actions. D4 keep `react-router-serve` and add middleware, headers and rate limiting now (Cloudflare is HOLD until the custom domain exists). D5-A in-memory rate limits while there is one replica. D6-A receipts stay in Postgres, validated, excluded from lists, served through a download route. D7-A E20 enforces MCP scopes now with today's names. D8-B HSTS preload after the domain has been stable 3 months. D9-B keep the presence cookie, fix the domain check with a shared helper, add `Secure`. D10-A free security tooling now (the paid pen test is HOLD). D11-A self-host fonts. D12-A optional TOTP through AuthKit. D13-A backend stays public with CORS removed.

### E23 core-journey correctness
D-1-B backend `GET /financial-picture` built from the engine is the single source of truth. D-2-A P0-1 to P0-5 plus the in-flight fixes ship before PR 368. D-3-B store `birth_year`. D-4-C region required in onboarding; existing users get labelled England/Wales/NI assumptions plus a call to action. D-5-B student loan excluded from the headline net worth and shown as a separate income-contingent line; never in debt payoff. D-6-A safe-to-spend = take-home − essentials − debt minimums − planned savings, per week. D-7-A annual tax record belongs to the tax year containing `date` (backfill `end_date`; run the backfill only after a backup is taken, or the owner accepts the risk as for PR 368). D-8-A profile percentages for the workplace scheme, per-pot amounts only for personal or SIPP pots. D-9-A E23 does the numeric transformer (E21 adopts it). D-10-A dev bypass on a local dev host for the E2E suite. D-11 fast-check for portfolio and history properties, hand-written for tax.

**E23 staging note (2026-11-13, not a reversal of D-1-B).** Until P1-7 lands, the single source is the engine's pure `buildFinancialPicture` (`packages/finance-engine/src/picture/`), fed by one shared row mapper (`financialPictureInputFromRows`). Web loaders call it once per request through `apps/web/app/utils/financialPicture.ts`; the Budget page runs the same builder on its live entries; the MCP context pack (and so its budget resource) builds it from the provider's rows plus the saved `profileFacts`. P1-7 (`GET /financial-picture`) then calls the same builder unchanged and P1-9 switches loaders to the endpoint. Decided with it (fable decider, adopted): safe to spend uses profile take-home only (D-6-A), debt commitment is the larger of account minimums and `debt`-category budget rows, planned savings are `savings`-category rows; months of cover is current and savings cash over the same commitments, headlines ignore any browser preference; the user-facing term is "Months of cover"; suggested budget rows carry no amounts.

### E12 mobile
D1-A, D3-A, D4-A (encrypted read-only cache 7 days, writes online only), D5-A, D6-A (behind the OFF flag), D8-A (no push in v1), D9-A (immediate deletion after typed confirmation), D10-A, D11-A, D12-C, D13-A, D14-A, D15-A, D16-A (native variant; flag the law edit), D17-A, D19-A (store builds ship with bank connection OFF), D20-A (privacy policy and web deletion route are release gates; policy text is held for the solicitor), D21-A (email and password plus magic link), D22-A (en-GB only), D23-A (extract `@flump/tokens`), D27 (reuse web's disclaimer, require email verification, MFA optional). Per E16, the E12 feature inventory is regenerated after E16's cuts before feature screens (M4 onwards) start; M0 to M3 may proceed.

## Conflicts between plans, resolved
1. **E15 pilot vs E16 vs E9:** run E15 phases 0 to 2 now (tokens, components). Start the Mortgage pilot only after E16's mortgage fix and merge tickets land; shell in parallel; dashboard last after the E16 widget set is settled. E9's page migration is superseded by E15 D3-C for kept screens (skip CUT rows); the colocation ratchet runs only on files E15 touches.
2. **Law edits:** the AGENTS.md law 1 wording, section 2 token additions and the E12 native variant are made as ONE deliberate change, flagged in its PR.
3. **Spanish/i18n:** en-GB only on web (remove `es` and the detector) and on mobile; E16's "dormant" is the weaker form of the same outcome.
4. **Bank connection and synced transactions:** one flag, off for everyone except owner-allowlisted accounts; stop storing synced transactions.
5. **MCP:** `birth_year` and required region (E23) win over E17's "age or date of birth"; E17's 13-month audit retention must appear in E19's retention schedule and be deleted with the account; E19's DPIA and terms must cover agent writes before E17 phase 4.
6. **Instrumentation:** build E16's events behind a flag; ship only after E19's notice.
7. **Region and staging order:** owner decides region, then staging is built in that region, then backups and drill, then any production migration.
8. **Staging data:** switch staging to synthetic data before any friend is invited.
9. **Error tracking:** one vendor and one DPA for E18, E12 and E20 (HOLD below).
10. **Deletion and export:** immediate hard delete everywhere; JSON export with it; mobile follows the web endpoint.
11. **Fonts:** self-host (family choice is HOLD).
12. **No required checks (no GitHub Pro):** visual regression and the E2E gate stay advisory; only Railway Wait-for-CI is enforced.
13. **Company details** stay placeholders until the entity decision (HOLD).

## HOLD (not decided; needs the owner, a solicitor or money)

**Owner alone:** E15 D5 typography (look at direction A: Inter plus Plus Jakarta, one variable family, or an editorial serif); E15 D15 confirm "I own the logo and am happy to recolour it"; E16 D14 run 3 to 5 interviews (P1 to P3) before any cut to a MOST VALUABLE row; E16 D16 confirm "stop storing synced transactions" (E19 D8-A already says so); E17 D2 confirm or register the npm `@flump` scope before publishing; E17 D10 set an LLM eval spend cap (a number); E18 D5 and E12 D7 approve one error-tracking vendor (Sentry EU suggested), create the org, accept the DPA; E18 D11 and E19 D4 choose the data region (EU West suggested) and run the migration after backups and staging; E19 D2 pick friends and a date once privacy notice, terms and deletion are live; E12 D25 store-compliance answers; E20 D4 Cloudflare once a custom domain exists; E20 owner tasks (confirm WorkOS redirect URI, decode a real token, rotate the D-12 secrets, review WorkOS session and MFA settings, check the Public Suffix List). E18 owner steps: create the alert channel and webhook; turn off Dependabot security updates.

**Solicitor:** E19 D5 (FCA Innovation Hub first, then one firm on a fixed fee: FCA view and privacy pack); E19 D1 trading entity (limited company if the App Store or public launch is within six months); E17 D12 13-month audit retention; E12 D26 controller identity, ICO registration, DPAs, export obligation; E12 D18 ask Apple App Review about organisation accounts before incorporating; privacy policy, terms, disclaimer, age-gate wording (E19 phase B/C); F40 deletion and export legal review.

**Money:** E18 D1 staging about $3 a month (staging itself is still recommended; the owner approves the spend and runs it); E19 D13 PI and cyber insurance before public launch; E12 D2 Apple about $99 a year and Google Play $25 once (after D18); E12 D24 cost table; E20 D10-B CREST pen test about £3k to £7.5k before public launch; Railway Pro and PITR at public launch; company registration fee.

# Owner decisions, round 3 (2026-11-12): HOLD items, Fable recommendations adopted

The owner asked for a Fable review of every remaining HOLD item and said "take the approach it recommended for all". Each line below is now the decision. Where an item needs the owner's money, account, legal contact or physical action, that action is listed as an owner step and is NOT done by an agent. Legal items are pragmatic sequencing, not legal advice. Prices are estimates; check before paying. Release PR 368 was merged on 2026-11-12.

1. **Typography (E15 D5):** two families, as in direction A: Inter for body and UI plus Plus Jakarta Sans for display and headings, both self-hosted. The owner overrode Fable's single-family recommendation (they like having two fonts). Tabular numerals still come from Inter for all financial figures. No serif.
2. **Logo (E15 D15):** assume the owner owns it and it may be recoloured within the existing indigo. Owner: confirm authorship or a written assignment; free UKIPO search for "Flump" (classes 9, 36, 42) before spending on brand (can wait until launch).
3. **Interviews (E16 D14):** proceed without them, because no MOST VALUABLE row is being cut (F01, F02, F04, F05, F31 fix; F03, F07 keep; F11 merge). Gate instead: the E15 dashboard widget set, E17 phase 3 onwards, and any later real cut. Run 3 interviews (P1, P2, P3) plus one P5 AI power user before E17 phase 3, on staging with the persona fixture, after the F01/F02 fixes land (about 4 owner hours).
4. **Synced bank transactions (E16 D16, E19 D8-A):** confirmed. Stop storing them and delete existing rows, before any friend is invited.
5. **npm scope (E17 D2):** reserve the `flump` npm organisation now with 2FA, publish nothing yet (remote-only first). If taken, use `@flumpapp` or stay remote-only.
6. **LLM eval cap (E17 D10):** GBP 15 a month hard cap, GBP 2 per run, manual `workflow_dispatch` only until public launch (then GBP 40 with nightly runs). Owner: dedicated API workspace and key with that limit, as an Actions secret. Wait until E17 T7.4.
7. **Error tracking (E18 D5, E12 D7):** Sentry SaaS, EU region, free tier, for backend, web and later mobile. Conditions: no session replay, `sendDefaultPii: false`, scrubber tests merged before the production DSN. Owner: create the org (EU), accept the DPA, set DSNs on staging first, add Sentry to the processor list. Fallback if the Bun SDK misbehaves: run the backend on node. Must be live before friends.
8. **Data region (E18 D11, E19 D4):** move to Railway EU West this month, while the database is small and test-only. Sequence: raise the Railway hard limit to $25; take a `pg_dump` offsite; build staging directly in EU West and restore into it (this is the restore drill); smoke-test; move production Postgres then the three services in a quiet window; re-test; keep the dump 30 days. Document WorkOS (US) transfers in the privacy notice.
9. **Friends (E19 D2):** invite 3 to 5 only after every precondition is ticked, no calendar date first (realistically 4 to 6 weeks): invite-only sign-up; bank connection owner-only; ICO fee paid; monitored support/privacy mailbox; beta privacy notice and terms (marked unreviewed); copy hotfix and projection disclaimer live; deletion and export (manual runbook is enough); breach runbook; offsite backup plus a passed restore drill; region move done; synthetic staging data; Sentry with scrubber live; 2025/26 and 2026/27 tax vectors signed off. Tell friends in writing it is a test.
10. **Store compliance (E12 D25):** adopt the positions in the E12 plan summary at M8: organisation accounts, Finance category, bank connection off in store builds, `ITSAppUsesNonExemptEncryption=false`, lowest age band with 18+ in terms, Apple labels (email, user ID, financial info, diagnostics; no tracking), Play Data safety equivalent, personal-finance-tool declaration, seeded reviewer account. Verify against the live console wording; Play rules are UNCONFIRMED.
11. **Domain and Cloudflare (E20 D4):** buy the domain now (about GBP 10 a year), DNS on Cloudflare free with Email Routing for support@, privacy@, security@. The proxy, WAF and rate limiting wait for the custom-domain cutover at launch (then WorkOS Production environment; HSTS preload after 3 stable months).
12. **E22 2027/28 figures:** do NOT ship them as verified. Ship E22's structure and keep the 2026/27 fallback banner. The Fable review flags that the planner's savings/property rates (24/44/49) and cash ISA limit (GBP 20,000) conflict with what it knows from Budget 2025 (22/42/47, GBP 12,000 under-65s); Budget 2026 is after its knowledge cut-off, so unresolved. Owner (about 1 hour): check about 15 figures against OOTLAR Annex A on GOV.UK plus one independent summary, then record E22 D9-A sign-off. Then load 2027/28 as provisional. The strict/fallback code fix must land before 6 April 2027. Re-check after the Scottish Budget, the employer thresholds page and Royal Assent.
13. **Tax vector sign-off (E4):** three passes plus one paid accountant hour (GBP 150 to 300) for judgement rulings (2022/23 NI blend, 2023/24 mid-year NI change, Gift Aid for Scottish taxpayers, Section 24 credit, Plan 5 removal). Pass 1 parameters against GOV.UK per year; pass 2 vectors cross-checked in two independent calculators; pass 3 the owner's own P60s as vectors. Sign 2024/25 to 2026/27 first (gates the friends beta), then 2020/21 to 2023/24.
14. **Mortgage-term column:** approved. Additive migration `term_months integer NULL` and `fixed_rate_end_date date NULL` on the mortgage account, no backfill. Take a dump first.
15. **Legal sequence:** restrict sign-up and keep bank connection owner-only now. Before friends: pay the ICO fee as an individual (about GBP 52) and publish an agent-drafted beta notice and terms marked unreviewed. This month: send the FCA Innovation Hub enquiry (bank connection as account information; where guidance becomes advice). Stay a sole trader for now; incorporate about 8 weeks before Apple enrolment, before charging, or before opening beyond friends. At launch: one fixed-fee solicitor engagement (privacy notice, terms, disclaimer, DPIA review); buy the separate FCA written opinion only if bank connection goes public. 13-month audit retention is adopted provisionally in the retention schedule and deleted with the account. This replaces the plan's "limited company within six months" lean.
16. **Money:** spend now (about GBP 15 a month plus about GBP 60 one-off): raise the Railway hard limit to $25 first, staging about $3 a month, domain, ICO fee, free offsite dump storage, accountant hour. At launch or on a trigger: PI and cyber insurance (first non-friend user or first payment), Apple $99 and Google $25 (after incorporation and mobile M8), Railway Pro and PITR (public launch or first real user data). Pen test: NOT bought by default; trigger only if bank connection goes public, charging starts, or about 500 users; until then E20 hardening, ZAP baseline in CI, the security-reviewer agent and security.txt. This replaces the plan's pen-test-before-launch lean.
17. **Post-deploy checklist for PR 368 (priority order):** backend healthy and `CORS_ALLOWED_ORIGINS` exactly the production web origin; `WORKOS_REDIRECT_URI` is `https://<web host>/callback` and registered in WorkOS; real sign-in, refresh, no CORS errors; logout lands on marketing (origin whitelisted); public sign-up closed; password-reset email to the owner's own address only (the endpoint accepts any body email, E20 Q5); marketing CSP console check; `pg_dump` and note the previous deployment ID (rollback images last about 72 hours); within the week decode a real token, rotate D-12 secrets, review WorkOS session and MFA settings.

## Owner action list (agents do not do these)

**This week:** run item 17; raise the Railway limit to $25 and take the first offsite dump; restrict sign-up; reserve the npm org; buy the domain and set Cloudflare DNS and email forwarding; confirm items 1, 2, 4 and 14 (recorded here as confirmed by delegation).
**This month:** staging and the EU West move; Sentry EU org and DPA; ICO fee; FCA Innovation Hub enquiry; sign 2024/25 to 2026/27 vectors and book the accountant hour; check the 2027/28 figures; publish the beta notice and terms; invite 3 to 5 friends and run the interviews.
**At launch or on trigger:** incorporate; solicitor pack; insurance; Apple and Google accounts; Railway Pro and PITR; Cloudflare proxy, custom domains and WorkOS Production; npm publish and nightly evals; pen test only on a trigger.

# Round 4 (2026-11-12): decisions made while planning E17, E18, E20, E24, E25 and E29

The owner delegated these to agents. Straightforward decisions (low stakes, reversible) went to an Opus planner. Complicated ones went to a Fable decider. Nobody asked the owner. Rounds 1 to 3 still stand. Legal points are pragmatic sequencing, not legal advice. The plans these belong to are `E17-next-phases-plan.md`, `E18-no-owner-plan.md`, `E20-next-phases-plan.md`, `E24-plan.md`, `E25-plan.md` and `E29-plan.md`. Each plan opens with a "Round 4 overrides" box listing what changed in it.

## Straightforward (Opus)

| ID | Decision | Effect on tickets |
|---|---|---|
| E24 D1 page counts | **A.** Marketing counts page views with allow-listed log lines and a rollup script. Cloudflare zone analytics becomes a free cross-check after the proxy cutover. | E24-T9 as planned. No Umami, no beacon. |
| E24 D3 web indexing | **A.** The web app stays noindex permanently. Marketing owns every public page (E16 D7-B). | No change to `apps/web/app/utils/indexing.server.ts`. One `.env.example` line in E24-T6. |
| E24 D4 replies from support@ | **A.** Gmail "send mail as" through a free SMTP relay for the beta. | Documented in E24-T7. The owner sets it up. |
| E17 OD1 E23 picture in MCP | **A.** E17-N10 adopts it. E23 P2-3 is closed by reference. | E17-N10 after E23 P1-4/P1-7. |
| E17 OD3 canonical MCP URL | **`/mcp`.** `/v1/mcp` stays as an alias. | Future Sunset headers (E21) exempt `/mcp`. |
| E17 OD4 read tools before the E23 picture | **Yes**, built on `PortfolioSnapshot` with `missing[]`. | E17-N9 can start now. N10 swaps in the picture later. |
| E17 OD5 transaction search | **A.** Dropped from the v2 catalogue until F41 CSV import exists. | E20-N17 keeps today's entry until E17-N15 removes it. |
| E18 OD-1 trace sampling | **A.** `tracesSampleRate: 0`. | `assertSafeOptions` enforces it. |
| E18 OD-2 user on Sentry events | **A.** Omit `user`. | `scrubEvent` deletes it. |
| E18 OD-3 EU West Postgres move | **A.** Create a new EU West database, restore the final dump into it, then repoint `DATABASE_URL`. The old service is the rollback. | The `region-move.md` runbook follows path A. |
| E20 OD1 non-GET without Origin or Sec-Fetch-Site | **Reject with 403.** | E20-N1 tests it. |
| E20 OD2 rate limiter | **`@nestjs/throttler` if its peer range includes Nest 12.4.1, otherwise an in-house fixed-window store.** | E20-N13 step 1 runs a spike and records the result in the PR. |
| E20 OD3 cookie rename | **Now:** `__Host-wos-session`. Everything is test data, so the forced re-login costs nothing. | E20-N19, serialised with E20-N2. |

## Ticket ownership between plans (Opus)

| Overlap | Owner |
|---|---|
| PAT lifecycle | **E20-N16** owns the validation rules: 90-day default, {7, 30, 90, 365} allowed, null and 0 rejected, name 1 to 64 characters, `anonymizeInstitutions:false` rejected, and the `McpConnectionCard` options. **E17-N16** owns the checksum format, `DELETE /mcp-tokens` and its manifest entry. Order: E17-N6, E20-N16, E17-N7, E17-N16, E17-N15. |
| gitleaks | **E18-N7** creates a new `.github/workflows/security-scan.yml` with the gitleaks job. It does not edit `ci-pipeline.yml`. **E20-N27** appends ZAP and Semgrep jobs to that file and depends on E18-N7. |
| `apps/web/app/entry.server.tsx` | **E20-N3** goes first: it removes Emotion, and line 84 becomes `safeErrorSummary`. **E18-N3** goes next: `reportServerError` and `handleError`. **E20-N11** (nonce and CSP) goes last. |
| MCP scopes and limiter | Order: **E20-N17** (`packages/mcp/src/auth/scopes.ts` with today's names), then **E17-N8** (the `define-tool` hook absorbs the facade), then **E17-N15** (v2 rename). Limiter keying (`http.ts:75,136`) belongs to **E17-N6**. The per-user aggregate across tokens has no ticket and is an optional add-on to E17-N6. |
| Receipt data in MCP | **E20-N15** sets `select:false` on `receiptData`. **E17-N7** keeps the explicit column select, which also drops `receiptFilename` and `receiptMimeType`. |
| `/mcp` cross-user tests | **E20-N23** covers isolation and revoked tokens. **E17-N23** covers audit rows, usage, expiry and 429. |
| Redaction helper | `@flump/observability` (E18-N1) is the canonical scrubber. E20 logging reuses it and adds no second helper. |

## Complicated (Fable)

1. **E24 D2 pricing: A, a free beta with no price.**
   - During the friends beta, E24-T4 keeps the paid card with its placeholder badge and a disabled CTA.
   - At launch, `PRICING.status: "not-set"` removes the paid card and the toggle. The `£X`/`£Y` strings must be absent from the launch bundle: the T1 guard checks the build output, so hiding them is not enough.
   - Revisit only when the owner wants to charge. The order then is: incorporate, entitlements (T11), billing, reviewed terms, insurance, then `status: "set"`.
2. **E24 D5 footer identity: two stages.**
   - **Friends beta:** a truthful operator line, "Flump is run by [owner's name], a sole trader. Private, invite-only beta.", plus the contact email. No company number and no registered office. The owner supplies the name, and agents never invent it.
   - **Public launch:** the limited company's name, number and registered office, filled in when the company is incorporated. The launch guard keeps blocking until then, with no allow-list.
   - A new small E24 ticket (or part of T2) adds `OPERATOR_NAME_PLACEHOLDER` and `LEGAL_ENTITY.kind`.
   - The owner decides whether a postal address appears during the beta. The recommendation is email only, which is an accepted low-stakes risk.
   - The solicitor confirms the wording at launch.
3. **E18 OD-4 morgan access log with OAuth `?code=`: A, accepted for the beta.**
   - E18 adds an "Access logs" section to `docs/security/logging-policy.md`. It states the rule that no secrets or personal data go in web query strings.
   - A guard test lists the allowed `searchParams.get` keys. The Sentry scrubber strips query strings.
   - At the custom-domain cutover, a custom `@react-router/express` server with an allow-listed access log replaces `react-router-serve`. That amends E20 D4 at that point.
   - This moves earlier if logs leave Railway, if a route starts taking tokens or personal data in a query string, or if web request ids are needed.
4. **E20 OD4 step-up mechanism:**
   - **Default:** (a) AuthKit forced re-login, with freshness checked server-side.
   - **Fallback:** (b) a Magic Auth email code.
   - **Never:** (c) password re-entry.
   - The N20 spike must answer seven questions in writing (see `E20-next-phases-plan.md`, Round 4 overrides). The first is the pass/fail test: can AuthKit force a credential prompt while its own session is live? If it cannot, use (b) with no further decision round.
   - Step-up does not gate the friends beta, because bank connect is owner-only and un-anonymising a PAT is rejected. It must land before self-serve account deletion (F40).
5. **E29 timing: split into E29a and E29b.**
   - **E29a (free):** copy rules, an advice-language guard, disclaimers, a draft MCP DPIA and a widened Innovation Hub enquiry. It gates the friends beta, E25 copy and E26.
   - **E29b (the lawyer's perimeter view):** it goes inside the launch fixed-fee solicitor engagement, so rounds 3 items 15 and 16 stand. It gates public launch and E26 for non-friends.
   - **Before friends,** in addition to round 3 item 9:
     - the E29a copy pass and guard;
     - the widened Hub enquiry, covering projections, salary-sacrifice and pension outputs, and LLM replies via MCP;
     - MCP and PAT creation off for friends (owner-allowlisted) until the DPIA draft exists;
     - the beta notice saying "guidance and calculations, not advice; unreviewed".
   - **Before E26 ships to friends:**
     - the DPIA signed by the owner;
     - tool descriptions worded as guidance;
     - the unverified notice in every response;
     - evals showing no personal product recommendations;
     - the Hub reply received, or 8 weeks passed with no adverse signal;
     - an audit log.
   - **A separate written FCA opinion only on a trigger:** bank connection goes public, an adverse Hub reply, the solicitor will not cover the perimeter within the fixed fee, E26 gains writes or names products, or charging starts.

## Owner actions added by round 4

- Supply the footer display name.
- Decide whether a postal address appears during the beta.
- Approve the E24 copy (T2 to T4).
- Send the widened Innovation Hub enquiry.
- Sign the MCP DPIA draft.
- Approve widening the launch solicitor's scope to include a perimeter view.
- Do the WorkOS dashboard check needed for the step-up spike.
- No new spend.

## Round 4 addendum: E25, E29 and overlaps between plans (Opus, straightforward)

| ID | Decision | Effect on tickets |
|---|---|---|
| E25 D1 verification scope | **(b) by feature within a year.** The features are `core`, `hicbc`, `whatIf` and `scheduled`. `core` is the existing `uk-tax.vectors.ts` catalogue. | Adding E25 vectors never un-signs a year the owner has already signed. |
| E25 D2 April 2029 salary-sacrifice NI cap | **(a) opt-in toggle, off by default**, always labelled "Illustration ... Not yet law; may change." | E25-T7 adds a test that the cap is never applied implicitly. In E25-T10 the toggle sits under "More details". |
| E25 D3 live TaxTrapCalculator | **(b) engine figures now, labelled "Unverified estimate".** New E25 surfaces stay gated. | E25-T11. |
| E25 D4 HICBC and pension-method inputs | **(a) held in the session or scenario only.** No profile columns. Changed in part on 22 December 2026: the number of children may be saved (see "Child Benefit on Income" at the end). | Revisit when E26 needs these inputs. |
| E25 D5 childcare £100k cliff | **(a) non-monetary marker** (Tax-Free Childcare and extended hours, per parent; sourced from gov.uk). | E25-T4 `kind: "nonMonetary"`, excluded from take-home and properties. E25-T11 deletes the false "All funded hours revoked". |
| E29 OD1 pension button | **A: "Model this contribution" pre-fills the form and never saves.** | E29-T4 test: `handleSyncContributions` is not called. |
| E29 OD2 lifecycle stages | **A: keep the enums for layout defaults only; drop all stage action text.** | E29-T5; E15 handoff for the dashboard hero. |
| E29 OD3 context-pack download | **A: counts as MCP and is gated.** | E29-T8 guards `mcp.controller.ts:80` as well as `:49`. |
| MCP environment variables | **`MCP_ENABLED`** stays the global kill switch (E20-N18). It defaults to true. When false, `/mcp`, PAT create and the context pack return 503 for everyone. **`MCP_OPEN_ACCESS`** (E29-T8, bank-connection pattern) plus **`MCP_ALLOWED_USER_IDS`**: when false or unset in production, only allowlisted users get access; everyone else gets 404 `feature_disabled`. Check order: kill switch, then auth, then allowlist. | E29-T8 lands first and creates `readMcpAccessConfig(env)` in `apps/backend/src/mcp-access.ts`; E20-N18 reuses it. E29 owner step 3 becomes: set `MCP_ALLOWED_USER_IDS=<owner id>` and leave `MCP_OPEN_ACCESS` unset. Do **not** set `MCP_ENABLED=false`. |
| `apps/web/app/copy-guard.test.ts` | **E29-T3 owns it.** | E25-T9 drops its guard edit. E25-T9 to T11 merge after E29-T3 and add no allow-list entries. |
| `packages/finance-engine/src/tax-year-verification.ts` | **E17-N5 owns the file.** Signature: `type TaxVerification = { status: "verified" \| "unverified"; detail: string }`; `getTaxYearVerification(year)` equals the `core` feature. E25-T8 appends `getTaxFeatureVerification(year, feature)`. Both are built on `yearVerification`, exported by E25-T8. | Whichever ticket lands first creates the file with exactly this signature. |
| `TaxTrapCalculator` directory | **E25-T11 owns all 5 files, including the copy.** It must meet E29 R2, R5, R6 and R8. | Remove it from E29-T3's E15-owned allow-list entries. E15 keeps `TaxTrapEscapeBanner` and the other `packages/ui` copy. |
| One-engine guard | E25-T15 folds into E23 P2-2 / E4 T17 if that ticket has landed, and otherwise creates `scripts/check-one-tax-engine.ts`, which P2-2 absorbs later. Either way: one `check:laws` entry, one baseline that only shrinks, and no new `ci-pipeline.yml` step. | E25-T15. |
| `financial-audit.tool.ts:113` | Order: E17-N1, then E17-N3, then E29-T5's one-line `observations` change, then E17-N11 deletes the tool. If the E29-T5 engine work is ready first, ship it with a `topRecommendations` alias that returns `[]`, and follow with the one-line change. | E29-T5 is not blocked by E17. |

# Owner decisions, round 5 (2026-11-12): visual direction update

1. **Direction C dark mode is the look the owner likes.** They really like the colours, illustrations and style of the dark mode in E15 Direction C "Warm guide": sand-tinted dark neutrals, deep teal-green primary, soft illustrations, big soft shapes, and coach-like plain-language headings ("What to do next", "Where you stand"). Its light mode is "so-so" and "could use a burst of colour".
2. **This overrides the indigo Direction A palette** (round 2 D1 hybrid and D2 "keep indigo, refine neutrals") and the round-3 assumption of recolouring the logo within indigo. What stays from D1: A's calm-ledger structure, B's compact density via D9-C, C's coach card. Fonts do not change: Inter plus Plus Jakarta Sans (round 3).
3. **Token migration is on hold** until the design-direction recommendation (Fable, read-only) arrives with a spec outline. Then: migrate the semantic tokens to the Direction C palette (WCAG AA both themes) and offer 2 to 3 more colourful light-mode variants for the owner to pick. Until then, E15 screen work keeps using the existing semantic tokens only and adds no new colour tokens.
4. Reference: `docs/design/e15/directions/c/index.html` (artifact: https://claude.ai/artifact/VjvVzjiPTWiAZz9nZHq5Gd, private to the owner).
5. **Fable design-direction recommendation, adopted as the decision (the owner can still override): hybrid.** Direction C's look on Direction A's structure and voice.
   - From C: teal-green primary, sand and warm-charcoal neutrals, soft large shapes, illustrations, plain-language headings.
   - Kept from A/B: KPI strip first, contextual density, stated assumptions, Inter plus Plus Jakarta Sans.
   - Not taken from C: the coach-first dashboard order, C's fonts, and any copy that tells users what to do with money.
   - Light mode: one deep-teal `surface.hero` block per page holding the headline figure, an apricot accent (`chart.debt` and the second illustration colour), illustrated empty states, everything else sand and white. Tinted KPI cards and a coloured header band are rejected.
   - Default theme stays "follow system"; use dark for marketing screenshots.
6. **Token notes** (re-run contrast with the mockup's real values; sand and charcoal hexes in the recommendation were stand-ins):
   - `primary.DEFAULT` light `#0F6B5E`, dark `#5CC4AE`. `primary.solid` stays deep teal in both themes (white on `#5CC4AE` is 2.11:1 and fails).
   - `status.positive` shifts to a yellower leaf green (it is otherwise indistinguishable from the new primary). Check `chart.wealth` against `chart.primary` at deltaE 15. `status.info` keeps indigo. `chart.band` moves to a teal alpha.
   - Addendum (PR 482): dark `primary.DEFAULT` is the mockup's real `#6fd0ba`; `chart.primary` dark is `#5cc4ae` (the mockup's dark `primary-solid`).
   - New token `surface.hero` (requires the AGENTS.md section 2 edit, included in this PR). Radii 16 to 24 px in comfortable contexts, 8 to 12 px compact.
7. **Illustrations:** inline decorative SVGs (`aria-hidden`), one per view, colours from semantic tokens, only in empty states, onboarding, error/404 and marketing; never inside KPIs, charts or tables; no outcome imagery. The logo recolour moves to the teal family, which supersedes round 3 item 2.
8. **Copy rules (E29):** keep "Where you stand" and "No pressure, you can change this any time". Rewrite "Your next best step" and "What to do next" as "Finish setting up" or "What your numbers show". Rewrite "Clear the Amex card first" as a factual comparison with a "Compare payoff orders" button. CoachCard is housekeeping-only. Coordinate with the advice guard (PR 474) and add no allow-list entries.
9. **PR order:** (1) docs: this round, tokens.md, the AGENTS.md `surface.hero` edit; (2) token palette swap plus a11y separation tests (`KNOWN_FAILURES` stays empty), landed before any visual baselines; (3) Storybook sign-off frame of C's dashboard, light and dark, at 1280 and 375, with real tokens and fonts (the owner's yes/no gate before screens migrate); (4) radii and elevation; (5) hero surface on the dashboard net-worth block and the mortgage outcome card; (6) illustrations, logo recolour, CoachCard copy. Dashboard and mortgage branches are not paused; they rebase onto (2).

10. **Sign-off gate passed (2026-11-12):** the owner said "yes" to the Direction C sign-off frame (PR 493), so screens may migrate to the round 5 tokens. PR 4 (radii and elevation, tokens only) follows; PRs 5 and 6 are unblocked once it merges.

# Owner decisions, round 6 (2026-11-13)

1. **Advice-boundary policy approved.** `docs/compliance/advice-boundary-policy.md` moves from "DRAFT v0.1, unreviewed" to approved by the owner on 2026-11-13 (v1.0). A later solicitor view (E29b) may still supersede it.
2. **Logo (closes E15 D15):** the owner created the Flump logo, and a UKIPO search is fine for use. Authorship is settled; the free UKIPO search stays a launch-time check, not a blocker.
3. **Environments:** the current Railway environment is the long-lived staging environment. A separate production environment will be created later. The existing Railway services are staging, `SENTRY_ENVIRONMENT=staging`, and the ZAP targets are the current web and marketing URLs (`docs/runbooks/staging.md` section 1).
4. **WorkOS:** the current staging AuthKit tenant is acceptable while there is no production site, so the tenant item in app review R-14 is **deferred until production**.
5. **Sentry:** error monitoring only. No logging, session replay, tracing or metrics. This matches `tracesSampleRate: 0` in the code and the forbidden-integration guard.
6. **Renovate:** PRs #335, #336 and #338 are closed for now.
7. **State Pension figures (agent follow-up, verified against GOV.UK on 2026-11-13).** The web forecaster used the 2024/25 full new State Pension (11,502). It now reads the sourced per-year registry in `packages/finance-engine` (`uk-rule-sources.ts`, `uk-tax-year.ts`). Full new State Pension per week: 2023/24 203.85, 2024/25 221.20, 2025/26 230.25, 2026/27 241.30 (12,547.60 a year), 2027/28 250.70 (13,036.40 a year). Old basic State Pension: 2026/27 184.90, 2027/28 192.10. All confirmed on the GOV.UK benefit and pension rates pages (the 2027/28 rate is announced, page published 2026-11-11, not yet in force) and the new State Pension page; 2020/21 to 2022/23 are **UNVERIFIED** in the registry. 35 qualifying years for the full amount and 10 as the minimum are verified. State Pension age 67 (66 phasing up for people born 6 April 1960 to 5 March 1961) is **UNVERIFIED**: GOV.UK states it only through a calculator.
8. **Public Suffix List (E20 owner task, A4).** The owner confirmed on 2026-11-13 that `up.railway.app` is on the Public Suffix List, so each `*.up.railway.app` host is its own registrable site. Other Railway apps are cross-site to Flump and cannot set or read its cookies, which closes the A4 same-site risk; a custom domain is not needed for this.
9. **WorkOS issuer pin (Q12 answered, E20-N24 done).** The owner decoded a real staging access token offline: `iss` is `https://api.workos.com/user_management/<WORKOS_CLIENT_ID>`, there is no `aud`, and the claims are iss, sub, sid, jti, auth_time, client_id, org_id, role, roles, permissions, exp and iat. The backend now accepts exactly that one issuer, derived from the client id (the bare host is dropped), asserts `client_id` equals the configured client id, and keeps `WORKOS_ISSUER` as an optional exact https override. No new required variable (avoids R4); boot still fails without a client id. No audience check; MCP PAT audience handling is unchanged.
10. **Two-tab session refresh passed on staging (E20-N2 follow-up).** On 2026-11-13 the owner ran the cross-request refresh check on staging: after the access token expired, two tabs reloaded together, a data navigation alongside an `/api` call, and a quick double reload all kept the user signed in. This closes the cross-request race that the #509 review left for staging.

# Owner decisions, round 7 (2026-11-13): custom web server

1. **Replace `react-router-serve` with a small custom `@react-router/express` server for `apps/web` now (Fable decision, approved by the project-audit session).** This supersedes E18 OD-4 A (accept the morgan access log for the beta) and reopens E20 D4-A (keep `react-router-serve`).
2. **Reasons.**
   - It is the cheapest moment: before friends are invited, with no traffic to migrate and a staging environment to soak on.
   - It is a near-verbatim port of `react-router-serve` 7.18.5 (same static mounts, caching and compression), so the new surface is small and reviewable. `@react-router/express` was already in the lockfile.
   - It closes three gaps at once: security headers on every response (the document CSRF 400, document-level catch 500s, `/__manifest` and static files had none), a query-free access log with a request id (morgan printed `/callback?code=...&state=...`), and `trust proxy` for the Railway hop.
3. **Conditions to revisit.** If the server needs more than headers, a log and static serving (for example custom routing, WebSockets or a build-tool change), reconsider whether it should live in the app or in an edge layer. If `react-router-serve` gains header and access-log hooks, a return is possible. A future nonce CSP (E20-N11) is applied in `entry.server.tsx` and wins over the server's default.
4. **Rollout.** Staging soak for 48 hours, then production. **Rollback:** redeploy the previous deployment, or revert the `CMD` in `apps/web/Dockerfile` and `start` in `apps/web/package.json` to `react-router-serve ./build/server/index.js`. `@react-router/serve` stays installed for one release.
5. Docs updated: `docs/security/headers-and-csp.md` (the "known gaps" paragraph is replaced by the server description) and `docs/security/logging-policy.md` (web access log is implemented).

# Round 8 (2026-11-13): E30 monthly snapshots (Fable recommendation, agent-decided)

1. **Evolve `account_details`; do not add a history table.** One history source. Columns `user_id`, `as_of_date`, `source` (`onboarding|manual|connected|backfill`) and `updated_at` are added, existing duplicates are collapsed (latest write wins), then `UNIQUE (account_id, year, month)`. The month key comes from `as_of_date` in Europe/London.
2. **Carry-forward is read-time only; deltas are current minus previous with identical wording up or down.** No streaks, no badges, no auto-recalibration of assumptions.
3. **Delivery in four PRs** (backend and engine, web, mailer and reminders, v2 views), per the owner's fewer-larger-PRs preference. Details and the five owner questions (email provider, beta reminders before the PECR view, priority against E25 to E28, property value and co-owner share in v1, CSV import of sheet history) are in [E30-monthly-snapshots-plan.md](E30-monthly-snapshots-plan.md) and remain **open**.
4. **Owner actions:** run the E18 backup drill before the PR1 migration reaches staging; choose the email provider; obtain the PECR opinion before reminders reach the beta.

# Round 9 (2026-11-13): E17 MCP re-plan approved

On 2026-11-13 the owner approved the fable re-plan of the MCP surface and its recommendations. The plan is [E17-mcp-replan-2026-11.md](E17-mcp-replan-2026-11.md).

1. **Only the user commits writes, in the Flump UI.** An MCP token can stage an import but never commit it; a commit needs a signed-in web session. This **amends E17 D3-B** (propose and confirm through MCP): the "confirm" step moves out of MCP into the Flump review page, with batch-level undo instead of a 24-hour per-change undo.
2. **Data-entry writes under E17 are gated by the DPIA and terms addendum, not by a written opinion.** The recorded FCA trigger ("E26 gains writes or names products") is read as covering E26, not E17 data entry. **Owner action:** confirm this reading with the launch solicitor in one line.
3. **The pruning list is approved:** delete `evaluate_student_loan_overpayment`, the three advisor prompts and four of the five resources; replace the two legacy tax tools with one `get_tax_year_position`; keep `simulate_debt_payoff` and `project_net_worth`; deprecate `compare_mortgage_overpay_vs_invest` (first to cut).
4. **Owner-only writes are allowed before the round 3 interviews**, rolled out through `MCP_ALLOWED_USER_IDS`.
5. **The in-app CSV import shares the staging pipeline:** one import primitive (stage, review, commit, revert) with two front ends.
6. **E26 is folded into E17** (EPICS.md). E17-N12 as three tools, N13 and N14 are cancelled or superseded (E17-next-phases-plan.md).

# Owner decisions, round 10 (2026-11-14): product rulings for web and mobile

The owner gave these rulings on 14 November 2026. They are numbered R1 to R6 in section 1.1 of [E12-mobile-rebuild-plan.md](E12-mobile-rebuild-plan.md) (revision 3, PR #700), which also says what each means for mobile. Web built them in design polish rounds 2 and 3. Where no source gives a ruling's exact terms, the item says "terms to confirm with the owner".

1. **Tagline (R6).** "Flump: finance without the fog"; on its own, "Finance without the fog".
   - Source: plan R6; built in #707 (`TAGLINE` and `SITE_TAGLINE` in `apps/marketing/src/utils/site.ts`).
   - Where it goes and how it is written: `COPY-GUIDE.md` section 2.1. It is fixed wording (section 7.3). On mobile it goes on the sign-in screen and is the store subtitle.
   - Supersedes: nothing; there was no tagline before.
2. **Bottom navigation bar on phones only (R4).** The bottom bar shows below 768px. The phone top bar keeps a menu button, which opens the same drawer as More, and the light and dark toggle.
   - Source: plan R4; built in #704 (`NAV_BREAKPOINT` 48rem, new `NAV_WIDE_BREAKPOINT` 64rem with a compact bar between the two, one-button `ThemeToggle variant="cycle"`) and #710.
   - #710 also carries two rulings passed on by the coordinator: with the bottom bar on screen, the phone drawer lists only what the bar does not; every bottom bar label is whole at 320px.
   - Supersedes: the 1024px navigation breakpoint and the "no second menu" reading of UX-GUIDELINES N2 (N2 and CROSS-PLATFORM now state the ruling). Still open (plan 10.3, slice S4): whether the header menu button and the More tab both stay on mobile, once the owner has seen them together on a phone.
3. **Bank sync is deferred until Flump has revenue (R2).** When it returns, it is balances only, through an aggregator, as a new plan.
   - Source: plan R2 and section 1.3. Web removed bank surfaces in #709 (accounts) and #712 (the onboarding bank step, and bank wording in settings). The backend refuses to boot with the bank flag on until the bank launch gate passes (`apps/backend/src/config/boot-guards.ts`).
   - Supersedes: **E12 D6 and D19** (round 2: bank connection on mobile behind the off flag, store builds with bank connection off). Both are parked, and the store compliance line about banks (round 3, item 10) falls away.
   - Earlier rounds kept an owner-only bank connection (round 2, E16 D4-A and E19 D3-B; round 3, items 9 and 15). Whether that owner-only path stays available, and what counts as "revenue": terms to confirm with the owner.
4. **Net worth is the user's choice (R1).** Two settings: whether net worth counts the home (home value and mortgage together, never one side alone) and whether it counts the student loan.
   - Source: plan R1; built in #697 (`net_worth_counts_property`, `net_worth_counts_student_loan` on the profile; `NetWorthBasis` in the engine; the switches in Settings, Profile).
   - Defaults as built: the home counts (true) and the student loan does not (false). Loans, including secured ones, always count. The sources record these as built, not as the owner's words: defaults are terms to confirm with the owner.
   - Supersedes: the fixed rules for the headline figure, round 2 E23 D-5-B (student loan left out) and E16 PR 3's home in net worth (#671). Each now holds only as the default of its choice.
5. **The monthly check-in walks through each account (R3).** One step per account (one card per account on phones), each with "Update" or "No change". "No change to the rest" ends the walk-through and keeps the remaining balances. It ends on a summary of what changed and net worth against last month. It is the mobile app's most important flow.
   - Source: plan R3; built in #709 and made faster in #727 (shortest homeowner path from 9 taps to 5). The owner chose "Calculated", not "Estimate", as the label for a computed balance (R2-5 hand-over).
   - "No change to the rest" is in the built flow and the hand-overs, not in the ruling's own words: its terms are to confirm with the owner.
   - Owner answer, 20 November 2026 (E38 S1): asked "may the check-in have a one-press button that keeps all the remaining balances as they are?", with the summary and "Change a balance" still correcting any figure afterwards, the owner replied "yes". It covers that one button on those terms. Built as "Keep all N balances as they are" / "Keep the other N balances as they are": it skips a row with a calculated figure, no saved balance or a typed figure, and says how many it kept.
   - Supersedes: the single check-in sheet listing every account (`CheckInSheet`, #640).
6. **Calculated balances.** Mortgages and loans default to a calculated balance, labelled "Calculated", which the user can override (R3). The figure comes from the engine (`calculateCheckInBalance`), and the server recomputes it and rejects one that differs.
   - When a figure is offered: only for a loan or mortgage with a saved rate and payment, and only when its saved balance equals the latest recorded month. Otherwise the check-in shows the normal Update or No change choice, and No change confirms the saved balance.
   - Source: plan R3; #709 built the figure as an owner-approved addition. The "only when the saved balance equals the latest recorded month" rule is coordinator ruling (b), built in #724: terms to confirm with the owner.
   - Supersedes: nothing earlier on record. A connected bank value could overwrite a calculated or confirmed row (`connected-write.ts`); that is decided when bank sync returns.
7. **Loading (R5).** Nothing for the first 200ms or so; once shown, loading stays at least 400ms or so; no generic full-page skeleton between screens that have already loaded; safe with reduced motion.
   - Source: plan R5; built in #704 (`useDelayedPending`, `PendingReveal`, `durations.pendingDelay`, `pendingMinimum`, `reveal`). Recorded in UX-GUIDELINES E2.
   - Supersedes: the page skeleton after 200ms shown on every navigation (#688).

# Owner decisions, round 10a (2026-11-18): the owner's testing list

The owner listed what they noticed while using the site (about 15 November 2026). A review rework on 17 November reversed several of these requests against `docs/ux/`; the owner did not agree to those reversals, and on 18 November asked for the open items to be built. These rulings outrank the UX guidelines (AGENTS.md section 10). Item numbers are the owner's list positions.

1. **Enter confirms an ordinary delete (item 27).** Owner's words: "When I try to delete an item, the modal appears then when I press enter it should delete the entry rather than cancel."
   - Built in `ConfirmDialog` (`packages/ui`) with a required `scope` that every caller states. `"single"` (one budget entry, tax record, debt, account or pot): focus starts on Confirm and Enter confirms once per opening, after a 400ms arming delay that also holds back Space, so a quick double press on the trigger cannot open and confirm. `"bulk"` (every record for a tax year, disconnecting a bank, undoing an import, revoking an AI token, deleting all data or the account): focus starts on Cancel and Enter confirms only when Confirm is focused; type-to-confirm dialogs also need the text to match. Either way a held or repeating key, or one still down from the press that opened the dialog, never fires; Escape and Cancel cancel; Enter on any other control in the dialog (a link, "Sign in again") keeps that control's own action.
   - Supersedes: UX-GUIDELINES D1 "Cancel is the safe default focus" for single-item deletes only (D1 now states the ruling). The narrowing to single items follows the coordinator's review, since the owner asked about deleting "an item".
2. **Delete buttons in a subtle danger style (item 25).** Owner's words: "delete debt should be a subtle danger colour, like other delete/destructive buttons, and there should be no info words under each field".
   - Built as `Button variant="dangerSubtle"` (danger text and border, no fill) on every delete, remove and disconnect control outside the confirmation; the confirmation keeps the solid danger button; menu items that delete use the danger tone. The edit debt dialog's notes moved behind info icons.
   - Supersedes: UX-GUIDELINES D3 "uses `danger` styling only inside the confirmation" (D3 now states the ruling).
3. **Essential switch on savings rows (item 28).** Owner's words: "In the budget section, savings items should have the essential toggle too, but default to off."
   - Built: savings rows have the switch, off by default. An essential savings row adds to Breathing room's monthly essentials (`commitments.essentialSavings`), so it lowers the months of cover; it does not change safe to spend (savings already come off there) or the essentials total.
   - Supersedes: the 17 November rework's "savings count as savings whatever the flag".
4. **"Finish editing" at the foot of the budget (item 29).** Owner's words: "When editing the budget, there should be a 'Finish editing' button at the bottom of the budget too".
   - Supersedes: the rework's "one edit action per place" reading. UX-GUIDELINES H13 now allows a long edit view to repeat its exit action at its foot.
5. **"Edit budget" on "Where your money goes" (item 30).** Owner's words: "The 'Edit budget' button should be on the 'Where your money goes' section".
   - Built on that section's heading row; the page-header copy was removed, so there is still one edit action (H13).
6. **No empty seeded budget rows; housing and take-home read from one stored value (items 33 and 7).** Owner's words: "In 'where your money goes' the isa/investments item is empty; in housing when I edit my rent/mortgage payment, it's not added to my budget" and "My salary and pension contribution doesn't seem to be synced across the site, e.g. it should already be in my budget".
   - Built: new budgets are not seeded with £0 rows, and a category with no amount is hidden from the read list (H9). The profile's salary and pension rates are the one stored source for take-home pay, and the housing details (saved rent, or the mortgage payment at the user's share) for housing. A budget line can be linked to one of them (`budget_entries.link_kind`, 'take_home' or 'housing'): its amount is never stored or read, it resolves at read time, and one that cannot resolve shows "Not set". Take-home fills in by itself only when no income line has an amount; otherwise "Use your take-home pay of £X" is offered. Housing links by category, never by name: with no housing line it is added, a single empty line is filled, and a typed line is kept with the link offered. "Type my own figure" unlinks a line. This is the first piece of the system audit's decision 1 option A (round 11), which slice 5 extends to savings and debt lines.
   - Supersedes: the rework's removal of the housing sync (which wrote into budget rows). Existing £0 seeded rows are left in place.
7. **Informational text behind info icons (item 23).** Owner's words: "Move any informational bits of text to an i icon with a tooltip to display the info".
   - Built with `InfoTip descriptionId`, named in the field's `aria-describedby`. Kept visible: validation errors, the fixed legal and projection notices and the "can go down as well as up" line. UX-GUIDELINES F14 states the rule.
8. **Breathing room in years from 12 months (coordinator item A).** Owner's words: "When the breathing room gets to 12, it should show 1 year, and then if it was 13 months, it should show 1 year 1 month."
   - Built in one formatter (`packages/finance-engine/src/breathing-room-wording.ts`) used by the web app, the marketing previews and AI text. Under a year: one decimal place ("About 1.5 months"). When that rounds to 12 or more, whole months rounded half up give "About 1 year", "About 1 year 1 month", "About 2 years 3 months"; "About" stays because the figure is still an estimate. Above 120 months it still reads "More than 10 years". STYLE-GUIDE 12.6 states the rule.
9. **Pension contributions as a percentage or in pounds (coordinator item B).** Owner's words: "there are also instances where it makes sense to show/ask the users and employers pension contribution as a percentage, e.g. 5% and other times as a value, e.g. £100. make the decision which is best to show in each scenario".
   - Built: each contribution stays stored once, as a percentage. Profile asks in "% of salary" with a switch to "£ a month" (converted to the stored percentage with the saved salary; off when no salary is saved). The rate is shown with the pounds beside it where the rate is the fact ("6% of salary, about £260 a month"); pounds a month among other monthly money. The PR lists every place and the form chosen.

# Owner decisions, round 11 (2026-11-19): system data audit

The fifteen decisions in [docs/audit/system-2026-11/PLAN.md](../system-2026-11/PLAN.md), "Owner decisions". Asked on 19 November 2026 whether they accept the recommended option on all fifteen, the owner answered: "everything else is accepted". Each is accepted with the plan's recommended option. The plan's status line now reads "Decisions: accepted on 19 November 2026".

| # | Decision | Accepted option |
|---|---|---|
| 1 | How budget lines relate to saved facts | A: linked lines for housing, savings and debt; the income line is linked only when the user asks |
| 2 | Take-home pay typed in onboarding | A: stored as net pay, salary left empty, figures that need pay before tax show "Not set" |
| 3 | Pension rates still at the 5% and 3% row defaults | A: columns empty by default, rows holding exactly the defaults set to "not set", before the friends beta, with a guard that stops it running later |
| 4 | Where buy-to-let details live | A: accounts only; profile values copied into accounts, then the profile fields dropped |
| 5 | Mortgage interest for the Self Assessment finance-cost credit | A: a "Calculated" figure from the linked mortgage for the user to confirm into a record, labelled as an estimate. **Needs the owner's tax vector sign-off, not yet given** |
| 6 | Share of a rental property used for tax | A: per property, from the property account's share |
| 7 | Scottish taxpayers in Self Assessment | A: a plain note now (slice 2), Scottish bands in the calculation later (slice 7). **Needs the owner's tax vector sign-off, not yet given** |
| 8 | What "today's balance" is | A: always the newest recorded figure |
| 9 | How a joint account reads on screen | A: totals show the share; a single account's own view shows the whole first with the share beside it; forms edit the whole and say so |
| 10 | How the picture reaches its callers (confirms or amends E23 D-1-B) | B: one shared server-side function that loads the rows itself; the endpoint when the mobile app needs it |
| 11 | Adopt the "One home per value" law and its CI check | A: both, in slice 1, with the arithmetic rule as a warning at first. This is the sign-off AGENTS.md section 15 asks for |
| 12 | Drop dead columns, endpoints and unused parts of tables | A: dropped in slice 9, a release after their last reader goes; `transactions` kept empty until the bank plan returns |
| 13 | Where "setup checklist dismissed" is stored | A: on the profile |
| 14 | Whether a property and its mortgage must have the same share | B: linked, the share copied across as a suggestion when one is first set, and allowed to differ |
| 15 | What the salary field means for a self-employed person | A: pay from an employer only; self-employed income comes from Self Assessment records. **Needs the owner's tax vector sign-off, not yet given** |

- Decisions 5, 7 and 15 change tax figures. The owner's acceptance of the option is not the tax vector sign-off (round 1, E4: "The owner signs off the tax test vectors"). That sign-off is still the owner's to give and has not been given, so no tax change from these decisions merges until it is.
- Supersedes: E23 D-1-B is amended by decision 10 (the endpoint waits for the mobile app). E34 slice C1's rule that a mortgage's share overwrites its property's is amended by decision 14.

# Owner decisions, round 12 (2026-11-19): E41 mutation testing and faster tests

The thirteen decisions in [E41-mutation-testing-and-test-speed-plan.md](https://github.com/mgallagher56/flump/blob/f0642cd/docs/audit/plans/E41-mutation-testing-and-test-speed-plan.md), section 12. Shown the plan summary and asked on 19 November 2026 whether they accept the recommended option on all thirteen, the owner answered: "Accept all 13".

| # | Decision | Accepted option |
|---|---|---|
| 1 | How far to go | C: all stages, with a stop-check after M4 using the measured cost of M2 to M4 |
| 2 | How equivalent and not-worth-killing survivors are recorded | B: a ledger in `docs/testing/mutation-triage.md` that the tool never reads; nothing is suppressed. This is the sign-off AGENTS.md section 15 asks for |
| 3 | Form of the ratchet | A: one score floor per package, floor(measured) - 1 |
| 4 | Is the pull request check ever blocking | B: advisory now; decide after four weeks of results whether it blocks for `packages/finance-engine` only |
| 5 | How often the full run happens | A: weekly per package, staggered at night, plus manual start |
| 6 | Hosted Stryker dashboard (outside service) | A: no; HTML reports as CI artifacts only |
| 7 | String faults | B: off in `apps/web` and `packages/ui` only; the number left out is reported |
| 8 | Tests that assert a tax figure | A: through the existing vector sign-off. **The sign-off itself is not given by this acceptance** |
| 9 | Speed target | B: two numbers set by the owner after the P0 baseline. Set on 19 November 2026 ("Yes, accept both"): required checks typical 3 min 30 s, worst 6 min; local web unit run 2 min on a quiet machine. Targets to report against, not CI gates |
| 10 | May a fix reduce test isolation | B: per package, with five clean shuffled runs as proof and coordinator sign-off; backend unit files and pure packages only |
| 11 | Backend database specs in mutation runs | A: left out at first; M4 reports what they alone cover |
| 12 | A new law | B: after M6 the coordinator adds a short AGENTS.md section |
| 13 | How CI gets its browser | A if Chromium starts without the system package step, otherwise B; never the container image without a new decision |

- No outside service is adopted. Decision 6 keeps reports inside CI.
- Decision 8 changes no tax figure by itself; any test that asserts one waits for the owner's tax vector sign-off (round 1, E4).

# Owner decisions, round 13 (2026-11-19): how a relief-at-source pension contribution is read

Two questions put to the owner on 19 November 2026 through the coordinator, after E41 M2 (PR 822) found that no decision said how the engine should read a relief-at-source contribution.

| # | Question | Owner's answer | What it means |
|---|---|---|---|
| 1 | "For a relief-at-source pension, should '5%' mean 5% including tax relief?" | "Yes, including relief" | A relief-at-source percentage is the total going into the pension. On £30,000 at 5%, £1,500 goes in: the member pays £1,200 from take-home and the scheme claims £300 of basic-rate relief. The gross £1,500 extends the basic rate band and lowers adjusted net income |
| 2 | "In the public calculators, should a relief-at-source £ amount mean what you pay from take-home?" | "Yes, what you pay" | A relief-at-source £ amount is what the member pays; relief is added on top (x 1.25). £1,200 paid is £1,500 in the pension. The calculators' label says so |

- The two readings differ on purpose, and each input says which it is: `UkPensionInput` in `packages/finance-engine/src/uk-take-home.ts`, and the calculator label "What you pay into your pension a year (tax relief is added on top)".
- No stored value changes: the app stores no relief-at-source method, so no saved answer is read differently. The 17 unsigned what-if vectors that use a £ amount are unchanged.

# Owner decision (2026-11-20): Retirement open to everyone the beta allows

Relayed by the coordinator on 20 November 2026, while PR #845 (invite links) was open. Owner's words: "Why is retirement not open to everyone? It should be. We're only using beta invites for testing currently, but it will be open to everyone as nothing is actually production ready 'public' yet."

- Supersedes E33 RD9 (friends beta). Retirement has no gate of its own: every caller the beta gate allows (open beta, admin, either env list, active invite member) can use the page, `/retirement-plan` and the MCP retirement tools.
- `RETIREMENT_ALLOWED_USER_IDS` is no longer read. An environment that still sets it boots and behaves the same (the env schema ignores unknown variables).
- Nothing the page says changes: wording, the MoneyHelper line and estimates marked as estimates stay. No figure changes.

# Owner decision (2026-11-20): E41 mutation testing becomes a local check

Relayed by the coordinator during E41 M4 (PR 847). Owner's words: "mutation testing takes a long time, so we shouldn't be running it in a pipeline. It should just be a local check we do irregularly, maybe once per month, to verify our tests are in a good state".

- The mutation workflow is removed: no weekly run, no manual start in CI, no pull request job. Mutation testing runs locally with `bun run mutation <package|all>`, about once a month or before a release, when someone chooses. Every Stryker config, the floors in `scripts/mutation-baseline.json` and the score check stay.
- Supersedes round 12 decisions 4 and 5, and decision 6 as far as CI artifacts go (reports stay local; still no hosted dashboard). This entry first said "E41 M5 is withdrawn"; that was a coordinator error, corrected in the next entry.
- Decision 11 stands for the local run: asked "Keep mutation testing on the fast unit tests only, as recommended?", the owner answered: "Keep unit only".
- A floor still only moves down with the owner's sign-off (AGENTS.md section 15). No reminder job and no staleness check.

# Owner decision (2026-11-20): E41 M5 reinstated as a local-only stage

The entry above recorded E41 M5 (web and UI logic) as withdrawn. That was a coordinator error: the owner's decision was only that mutation testing does not run in a pipeline. Asked whether to reinstate M5 as a local-only stage, the owner answered: "Yes, reinstate", then "Start it".

- M5 gives `apps/web` (utils, hooks, services, state, containers and `server/`, `unit` Vitest project only) and `packages/ui` (helpers and component logic) a Stryker config and a floor, run locally by `bun run mutation`. Nothing is added to CI.
- Round 12 decisions 2, 3, 7 and 11 apply unchanged: string faults are off in these two packages (decision 7, option B).

# Owner decision (2026-11-20): a Fable decider signs off tax figures

Given by the owner in session on 20 November 2026. Owner's words: "I confirm: I no longer sign off tax figures. A fable agent decides them and is recorded as the signer. Change the sign-off tool and docs to match." An earlier relay of the same rule read: "remove the requirement for me to sign off on tax and similar things. a fable agent can handle these decisions".

- Supersedes the owner sign-off part of round 3 item 13 only, and, for tax figures, round 1 E4 "The owner signs off the tax test vectors" and the owner sign-off notes on round 11 decisions 5, 7 and 15 and round 12 decision 8.
- The owner's words say nothing about the paid accountant hour in round 3 item 13. It is not changed by this decision and remains the owner's to decide before public launch.
- Every new figure table (tax vectors, rulings on UNVERIFIED vectors) goes to a Fable decider, not the owner. The decider is independent of the lane that built the figures: a separate agent that wrote none of them.
- An UNVERIFIED vector is still signed only with a written ruling. Rulings now come from the decider.
- `bun run tax:signoff apply --signer <name>` writes the signer's name to `signedOffBy` exactly as given, with a version 2 hash that also binds the signer, status, ruling and reason; a decider signs as `fable-decider`. Who may run it: the coordinator, applying a recorded decider decision, or the owner. It still refuses to run in CI. A lane agent never signs its own figures.
- The 37 signatures the owner made on 20 November 2026 (2027/28, `signedOffBy: "owner"`) stay as they are and still validate.
- What users and the AI read says the figures are checked against the published rates (or, for a provisional year, the announced rates). It never says a person or an accountant checked them. A year in `PROVISIONAL_UK_TAX_YEARS` still never reports verified (ruling B).

# Owner decision (2026-11-20): marketing bands alternate the canvas with a soft brand-teal tint

Given by the owner and relayed by the coordinator on 20 November 2026. On the E42 home page the owner said: "I don't like this orange/peach background color. And the brown background, the green background and the dark background with a hint of brown are not nice at all", then: "I still want colors to differentiate between sections, jsut not these colors". Offered three palettes, the owner chose "A": soft tints of the brand teal alternating with the plain background.

- Supersedes D16 (b) in `docs/design/e16-polish/PLAN.md` for marketing section bands: no sage or apricot bands, and no `surface.subtle` strip.
- Marketing bands alternate `surface.canvas` with `surface.tint.teal` (the `SectionBand` tones `canvas` and `teal`), in light and dark, on every marketing page that uses them (home, the feature pages, the AI connection page). A band that holds figures (a sample, a calculator, the pay rise tool) stays on the canvas, because a tint never goes around a chart. This is a marketing exception to "at most one tinted section per page", as D16 (b) was; the web app keeps that rule.
- No shared token changed. `surface.tint.teal` keeps its values (light #dcede6, dark #1d3932).

# Owner decision (2026-11-24): Midnight and Mint replaces Direction C

Given by the owner and relayed by the coordinator on 24 November 2026. The owner noticed the cream and deep teal-green look (E15 Direction C) closely resembles another company's site. No copying was found; the owner wants Flump to look distinct, and chose "Midnight" (dark) and "Mint" (light) from mock-ups in `docs/design/midnight-mint/`.

- Supersedes the E15 Direction C palette and the 2026-11-20 marketing band decision above: marketing bands now alternate `surface.card` with `surface.canvas`, with one solid mint `surface.hero` band and a `surface.contrast` closing band and footer.
- Light: no pure white, no pink, mint is a fill and never text, dark only on primary buttons, small markers and the footer. Detail and token meanings: `docs/ux/STYLE-GUIDE.md` section 14.

# Owner request (2026-11-21): rules for tests that catch faults and run fast

Owner's words: "Add rules to the repo to ensure when test are edited or added they actually test what they intend so they will pass a mutation test and are also performant."

- AGENTS.md section 17 and `docs/testing/writing-tests.md` hold the rules. The wording is the coordinator's.
- Coordinator's rule, not the owner's words: a change to logic in `packages/finance-engine`, or in `apps/backend` guards, interceptors, auth or `security/`, runs Stryker on the changed files before its PR. The whole-package run stays the occasional local check of the 2026-11-20 decision, and nothing is added to CI.
- Coordinator's limit, not the owner's words: a new or changed unit test file over 5 seconds on its own needs its reason in the PR description. Nothing enforces it in CI.

# Owner decisions (2026-11-21): E39, E35, E36, E37 and E28

Given by the owner in session on 21 November 2026, in answer to one list of every open decision in the five plans with each plan's recommendation. Owner's words, in full:

"When building the mortgage affordability and any new features/sections/pages, remember our rules around a single source of truth for the users values/figures to ensure one value is used everywhere to avoid errors. I'm sure this is already a rule and will be followed, but just to double check and make sure."

"MA2. Default income multiple should be ~4.5x. Do some research on this to make sure, but this is good generally guide. Maybe give a range between 4 and 4.5 to estimates being too wide of the mark."

"MA5. ~4.49-4.94% for a ~90% ltv. The lowest I can find is 4.24-4.44% for 60% and below LTV, so between those LTVs will be a sliding scale at every 10% ltv increment."

"MA7. Give an estimated stamp duty figure."

"D2. Allow adding VAT to invoices."

"Accept the other decisions"

- **E39 mortgage affordability:** MA1, MA3, MA4, MA6 and MA8 to MA12 as recommended. MA2: a range of 4 to 4.5 times income. MA5: default rates by loan to value, from the owner's figures. MA7: an estimated stamp duty figure. Detail, the worked rate table and the coordinator's readings are in section 10a of the plan.
- **E35 encouragement:** W1 to W9 as recommended.
- **E36 security hardening:** SD1 to SD8 as recommended.
- **E37 invoicing:** the plan is approved to build. D1 (a), D3 (a). D2: invoices can carry VAT (plan section 10).
- **E28 Making Tax Digital:** the recommendation is accepted. Whether to run the five interviews is not yet answered.
- **Single source of truth:** AGENTS.md section 16 already makes this a law with a CI check. The E39 and E37 plans now say how each keeps to it.

The coordinator's readings, not the owner's words (E39 section 10a and E37 section 10 list them under "The coordinator's readings"): rates for 70% and 80% loan to value are a straight line between the owner's two points, each band taking the rate of its upper end; over 90% has no default; the rate table carries its date and the page says when it is more than six months old; the VAT rate is typed and never suggested; every new line of wording. New wording still needs the owner's approval under E29a before the web slice merges.

# Owner decisions (2026-11-21, later the same day): stamp duty regimes; Exact

- **E39 MA7.** Asked "Is the stamp duty estimate meant to cover Scotland and Wales as well as England?", the owner answered: "Yes, all three". The estimate covers Stamp Duty Land Tax, Land and Buildings Transaction Tax and Land Transaction Tax. It was first recorded in the plan as the coordinator's reading.
- **Exact (from the Expo team).** The owner asked "Should we consider Expo Exact in the future to create apps for every device?" and then: "add it to the general repo docs as a reminder to check in on progress of the Exact project". Recorded in `docs/technology-watch.md`. It is a reminder to look again, not a decision to adopt it; the E12 framework decision (O1) is still open.

# Owner ruling (2026-11-21): one task per conversation means the working conversation

An agent in the Antigravity editor asked whether "one task per conversation" meant it should stop after each task. Owner's words: "One task per conversation means per subagent conversation, not the main orchestrator thread".

- AGENTS.md section 8 and `.agents/rules/working_rules.md` section 2 now say so: each task goes to a fresh session or subagent; the thread that coordinates them may carry on from task to task.

# Owner decisions (2026-11-21): E43 user-POV functionality map (FM1–FM5)

- **FM1 (Dynamic feature pages):** Map `apps/marketing/src/pages/FeaturePage` as one template page (`marketing/feature-detail.yaml`) with variant notes unless a feature page has unique interactive controls (such as `AiConnectionPage`).
- **FM2 (Route-coverage enforcement):** Allow an explicit `unmapped_allowlist` in `docs/system/functionality-map/index.yaml` during S0–S3 so `check:laws` stays green while slices land; S4 removes the allowlist and flips unmapped routes to a hard error.
- **FM3 (Non-UI and API routes):** Account for 100% of route files by listing non-UI/API/export/resource routes in `excluded_routes` in `index.yaml`, each with a one-line `reason`.
- **FM4 (Action IDs in tests and audits):** Playwright E2E tests and UX audits may reference Layer 4 action IDs in descriptions or comments without requiring `data-testid` renames on existing components.
- **FM5 (Single script in `check:laws`):** `scripts/check-functionality-map.ts` verifies both structural/cross-reference rules and generated-view freshness (`overview.md`, `actions-index.md`, `by-fact.md`) in one `check:laws` entry, paired with `bun run functionality-map` (`scripts/generate-functionality-map.ts`) as the generator.
- **Architecture:** Sharded page YAML (`docs/system/functionality-map/pages/{web|marketing}/<page-id>.yaml`), with a one-way cross-reference from the Functionality Map to `docs/system/value-map.yaml`.

> Superseded in part on 22 November 2026 (owner decision in chat): the map is cut to route level, because it is for AI agents only and hand-kept control labels go stale. Layer 3 and 4 entries (capabilities and actions) and `actions-index.md` are removed, so FM4 no longer applies and FM5 keeps only `overview.md` and `by-fact.md` fresh. The current format is in `docs/system/functionality-map/README.md`.
>
> FM5's check that the views are fresh: superseded by [Files that made open pull requests clash](./decisions/2026-12-23-files-that-clash.md) on 23 December 2026. The views are no longer committed.


# Owner decision (2026-11-22): storing invoicing client details

Invoicing (E37) stores details about the user's clients: the client name, email and address on invoices, and the client name on work log entries. Asked whether storing them is acceptable, the owner answered in chat: "storing client info is fine".

What was noted when the decision was recorded:

- **Third-party personal data.** These details belong to the user's clients, not to the user. Flump holds them for the user, so they are personal data about people who have no Flump account.
- **Stored like other columns.** `invoices.client_name`, `invoices.client_email`, `invoices.client_address` and `work_log_entries.client_name` are plain text columns with no column-level encryption, the same as the other columns in those tables.
- **Export and erasure.** `apps/backend/src/modules/privacy/user-data-registry.ts` lists all four columns in the `invoices` and `workLogEntries` exports, both tables have `deleteOnErasure: true`, and "reset all financial data" clears both (`financial-clear`).
- **Legal pages not yet updated.** The privacy notice and the record of processing did not yet mention client details. E19 legal pages are owner-only, so no agent edits them. Proposed wording for the owner to review is in `docs/compliance/drafts/invoicing-client-data-privacy-wording.md`, which is a draft and not published.

# Coordinator decisions in the Midnight and Mint change (2026-11-24, #901 and #913)

Recorded from the merged pull requests #901 and #913 and the code they changed. The owner's decision itself (Midnight and Mint replace Direction C) is the entry above. These are the details the pull requests settled. No owner words are quoted.

- **Accessibility level: AA.** Text clears 4.5:1 and control boundaries clear 3:1 on every surface in both themes, held by `packages/tokens/src/tokens.a11y.test.ts`. Light primary text also clears AAA (7:1) on the canvas and card. #913 ran axe over the signed-in routes in light and dark at 375 and 1280 px with 0 contrast violations.
- **Light card hairline is `#c8dcd5`.** The owner's first value `#d5e5e0` is 1.26:1 on the card, under the 1.3:1 card-edge rule, so the lightest value that passes is used. `#d5e5e0` stays as `border.subtle` for dividers. #901 flagged this for the owner to veto.
- **Light overlay is `#f6f7f7`** (dialogs, sheets, menus, popovers). Dark overlay is `#2a3039`.
- **Rose stays on small marks in light.** Rose remains the Budget and Pay colour (icon tile, card top edge, one chart series and its legend dot), never a background, band, button, link or text. The six section colours leave no free non-pink hue. A coordinator decision in #901 that the owner may veto.
- **Guard changes signed off by the coordinator on 2026-11-24:** the hero ">= 1.5 on canvas and card" row and the "hero deltaE >= 20" test now apply to light only; dark checks `border.hero` >= 1.5 (canvas, card, sunken) and `text.heroFigure` deltaE >= 20.
- **Token names and meanings that changed:** `surface.hero`, `primary.solid` and `primary.foreground`, the light `accent` (deep blue-teal), and `border.strong` (now a 3:1 control edge); new `text.onHero`, `text.heroFigure`, `border.hero`, `border.section` and `primary.emphasis`. Values are in `packages/tokens/src/index.ts` and `docs/ux/STYLE-GUIDE.md` section 2.2; where they differ, the code wins.
- **#913 fixes:** the closing band scene uses its dark colours on the charcoal band in light; the savings chart axis takes a shared `minTickGap`; Retirement joined the visual and accessibility routes with new baselines; five unused JPGs per app were deleted.

# Owner change (2026-11-24): the git-guard hook is removed

Committed by the owner in #909, and merged by the owner (the pull request says no agent should).

- Deletes `.claude/hooks/git-guard.sh` and its `PreToolUse` entry in `.claude/settings.json`. The hook blocked force pushes from any Claude session whose project sits on `main`, including pushes of feature branches from worktrees, which stalled every rebase in the merge queue.
- The other hooks (`protect-files.sh`, `token-guard.sh`, formatting) are unchanged. Nothing now stops an agent's force push or other git command, so the git rules in the lane briefs apply without a hook.
- Also enables the `pstack` plugin.

# Tax vectors: all signed (2026-11-24, #906 and #912)

Under the owner's rule of 2026-11-20, Fable deciders read GOV.UK and legislation.gov.uk on 24 November 2026 and signed as `fable-decider`: 140 vectors in #906 and the last 168 in #912 (five deciders, one per year, 2020/21 to 2024/25). All 308 are signed and the unsigned ratchet baseline is 0. 2020/21 to 2026/27 report verified; 2027/28 stays provisional. The decider found no wrong figure, except one engine fault fixed in #906: the engine charged Plan 5 student loan repayments in 2023/24 to 2025/26, but none are due before 2026/27 (SI 2009/470 reg 15(2BA)). Not verified by the deciders: Scottish rate resolutions (GOV.UK bands used) and Child Benefit rates from the statutory instruments.

Update (2026-11-25): both gaps closed. A Fable decider (`fable-decider`) read every Scottish rate resolution for 2020/21 to 2026/27 on parliament.scot (S5M-21090, S5M-24225, S6M-03019, S6M-07853, S6M-12252, S6M-16531, S6M-20844) and every Child Benefit uprating instrument on legislation.gov.uk (SI 2020/298, 2021/156, 2022/231, 2023/237, 2024/247, 2025/292, 2026/232). Every figure matches; none was wrong. The registry (`uk-rule-sources.ts`) now marks Child Benefit 2021/22 and Scottish income tax 2026/27 verified.

# E39 MA10 stays deferred (recorded 2026-11-25)

MA10 (an MCP tool for mortgage estimates) was accepted as recommended on 2026-11-21: option A, defer. It needs the frozen simulate list reopened, which touches the model provider and the DPIA. So E39 S3 has no PR. S1c (#905) merged on 2026-11-24 without it.

# Owner decisions given to the coordinator (2026-11-25)

Relayed by the coordinator on 25 November 2026. Only the words in quotation marks are the owner's.

- **No separate production environment.** The owner said: "we're not launching a prod enviornment". The Railway environment stays the only one (see "Railway production is staging" in round 6). E18's "staging first" item is ruled out, not waiting. This replaces the E18 owner action "create a production environment".
- **Mobile uses Expo for iOS and Android.** The owner said: "For mobile use Expo for both ios and android". The question of which data stays on the device was decided by a Fable decider on the same day ("where mobile data lives", below).
- **Legal pages are written and approved by Fable.** The owner said: "use fable to write and approve the legal pages". E19 is in progress.
- **Retirement S7 and S9 are the coordinator's to decide and approve.** S7 (inheritance tax on unused pensions, self-employed view) is in progress. S9 (mobile parity and the two-person view) is deferred until mobile and couples exist.
- **Making Tax Digital (E28).** A research and change plan is in progress.

# E34 shared finances for couples (2026-11-25)

Decided on 25 November 2026 by a Fable decider at the owner's delegation, and adopted by the coordinator.

- No invitation or shared view is built now, gated or not.
- C3 onward stays after launch, after the specialist charity review (CD7) and the household DPIA.
- Partner mode stays a one-person display switch. It never creates a link, an invitation, a prompt to add a partner, or a second person's income fields.
- C2 (combining two person pictures) may be built only as pure engine functions, at low priority.

**Later the same day.** Relayed by the coordinator; only the words in quotation marks are the owner's. The owner said: "we can continue with e34 and e35". Nothing else about E34 was decided: the gates on C3 above stand, and the help line wording (CD10), the household DPIA and any approach to a charity (CD7) are still the owner's to approve, sign or make.

Superseded in part by [two launch conditions are dropped](decisions/2026-12-23-household-launch-conditions.md): neither the charity review nor the help line wording is awaited any more.

**Later still, 25 November 2026.** Relayed by the coordinator; only the words in quotation marks are the owner's. Asked whether the household invitation should still wait for the charity review and the signed DPIA, the owner chose "Build it gated now". C3 is being built in another lane behind an off-by-default switch. The switch stays off until the charity review, the signed DPIA and the approved help line wording exist, and only the owner turns it on. This replaces the first bullet above ("no invitation or shared view is built now, gated or not").

# Owner decision (2026-11-25): E12 mobile framework is Expo (O1)

Given by the owner and relayed by the coordinator on 25 November 2026. Owner's words: "For mobile use Expo for both ios and android."

- Settles decision O1 in [`E12-mobile-rebuild-plan.md`](E12-mobile-rebuild-plan.md) as option A: Expo with React Native, for iOS and Android, built with EAS. Revision 4 of the plan is written around it.
- The coordinator's reading, not the owner's words: EAS starts on its free plan, and paying for builds stays an owner decision (plan section 11, OS3).
- Supersedes: the 21 November note that "the E12 framework decision (O1) is still open". Exact stays on the watch list in `docs/technology-watch.md` as a reminder, not a candidate for E12.

# Decision (2026-11-25): where mobile data lives (E12 O5), decided by a Fable decider at the owner's delegation

Delegated by the owner on 25 November 2026: "I'll take the fable recommended decision on the data on device issue." The question, raised by the owner on 15 November: could the mobile apps keep data on the device only, with an optional user-approved encrypted backup to iCloud or Google Drive, accepting no switching to the web, as a selling point?

Decided by an independent Fable `decider` subagent (read-only, briefed by the E12 lane with the options and the constraints read from the code). Signer: `fable-decider`. The owner did not review the reasoning; the owner accepted in advance whatever it recommended.

- **Options weighed.** (a) Server as today, the phone a client of `/v1`. (b) On the device only, with an optional encrypted backup. (c) End-to-end encrypted sync, the server holding only ciphertext. (d) Server now, built so (c) stays possible later.
- **Decision: (d), held narrow.** The server stays the one home for finance data and the phone is a `/v1` client with the encrypted read-only cache already on record (round 2, E12 D4-A). Four cheap rules keep an opt-in encrypted mode possible later. If those rules cost more than about 5 agent-days, they are dropped and the app ships as plain (a).
- **Reasons.** The monthly check-in done on web one month and the phone the next, and the web app staying the main product, need one copy of the data. Couples sharing (E34) needs a server that reads and enforces sharing and the economic abuse safeguards. The AI connection reads server data (`apps/backend/src/modules/agent/`). Bank sync, when it returns, arrives at a server. Erasure and export are built on the server (`apps/backend/src/modules/privacy/`). Under (b) a lost phone without a backup loses its history and iOS to Android has no path; under (c) a lost key loses everything. (b) and (c) each add a second storage model or rewrite the backend's role for one developer.
- **Rules now (the seams).** 1. No figure is computed only on the server: every figure comes from `@flump/finance-engine`; the server may check it, never be its only source. 2. Mobile screens reach data only through `@flump/api-client` and one query key factory. 3. Each stored value in `docs/system/value-map.yaml` gains a note of whether the server must read it (sharing, the AI connection, bank sync) or only stores it, filled in as slices touch values. 4. The phone's cache is encrypted with a device-only key in the secure store, left out of iCloud and Android backups, and cleared on sign-out. No end-to-end encryption code, key handling or schema change now.
- **What would change it.** Beta or paying users naming server storage as the reason not to use Flump (then scope an opt-in encrypted mode with fewer features); the owner dropping couples sharing, the AI connection and bank sync (then (c) becomes realistic); the owner wanting a separate phone product with no account (then (b), as a different app); the privacy review flagging server-held data.
- **Marketing.** May say, each once it is true and in the claims register (`docs/copy/COPY-GUIDE.md` section 7.4): the figures are worked out by open-source code anyone can read; no bank login is needed; you can delete your account in the app, at once; you can export everything; the copy on your phone is encrypted and removed when you sign out. Must not say: "your data never leaves your device", "end-to-end encrypted", "we cannot see your data", "zero-knowledge", "bank-grade", or anything in the present tense about a future encrypted mode.
- **Not verified [U].** The backup and storage platform facts (checked separately in plan revision 4, section 4.6); database encryption at rest on Railway; the 3 to 5 agent-day cost of the seams is the decider's estimate.
- Supersedes: nothing. Confirms round 2's E12 D4-A (encrypted read-only cache, 7 days, writes online only) as the offline behaviour.

# E28 Making Tax Digital: option (a) accepted (2026-11-25)

Relayed by the coordinator on 25 November 2026. Only the words in quotation marks are the owner's.

- The owner said: "accept the MTD recommendation and start the notice".
- **Now:** option (a) in [E28-mtd-plan.md](E28-mtd-plan.md). Flump stays out of MTD filing and shows a calm notice to users whose recorded income may be over a threshold. It never says a user is or is not mandated.
- **By the end of February 2027:** decide option (b), records and a quarterly export, against the plan's section 4 conditions. The reminder is in [`docs/technology-watch.md`](../../technology-watch.md).
- **Ruled out:** option (c), filing through HMRC's APIs, for 2027-28 and until the section 4 conditions change.
- Plan decisions 3 to 5 (interviews, a letter to HMRC's SDS team, foreign property) were not answered and stay open.
- **Notice, decided by the coordinator at the owner's delegation, 25 November 2026.** Wording approved with edits. The line is quiet and permanent: no dismiss button, no stored field, no alert styling, with the detail in a closed "Show details" section. It shows on Self Assessment and Invoicing only. The test is strictly more than the threshold (SI 2026/336 regulations 22 and 23), so the words say "over".

# Owner request (2026-11-25): the light logo is teal, not charcoal

Relayed by the coordinator on 25 November 2026. The owner reported the logo as black on the web app and marketing site.

- **Cause.** #901 painted the logo with the button fill tokens (`primary.solid`, `primary.hover`), following the mock-ups' charcoal light logo, so the light mark was charcoal from 24 November 2026. The CI visual baselines of that day recorded it.
- **Decision.** The light mark is teal (`#084f45` lit by `#0b6b5d`); dark stays mint. This changes the approved mock-ups at the owner's request; they are not redrawn and their README says so.
- **Tokens.** The mark has its own semantic tokens, `primary.mark` and `primary.markLit`, so a button restyle cannot recolour it. Contrast in light: 8.6:1 or more for the body and 5.8:1 or more for the lit edge on canvas, card and overlay.
- **Favicon.** The owner said: "make the favicon teal to match". The `favicon.svg` in both apps (still identical) has a `#084f45` tile in light and keeps its mint `#6fd0ba` tile in dark, through its own `prefers-color-scheme` rule (it follows the browser or system theme, not the app's theme switch). The "F" clears 9.2:1 on the light tile and 9.8:1 on the dark one. `chrome-parity.laws.test.ts` pins both fills to `primary.mark`. There is no `favicon.ico`, apple-touch icon, PNG size or manifest.
- **Left for other lanes.** The Expo `FlumpLogo` in `apps/mobile` uses the same button tokens and is still charcoal in light (mobile lane).

# Owner decision (2026-11-25): D5 revised for the retention purge

Relayed by the coordinator on 25 November 2026. Only the words in quotation marks are the owner's. The coordinator asked: "Keep my choice to run the retention purge inside the backend, reversing ruling D5?" The owner said: "Yes, keep it". An independent Fable decider, signed `fable-decider`, also reviewed the design (lock, restarts, several instances) and agreed; its conditions are below. Not legal advice; Fable is not a solicitor.

- **Ruling.** "D5 (revised 25 Nov 2026): the retention purge runs in-process in the backend, daily and shortly after boot, behind the advisory lock with an env kill switch; the Railway cron stays an optional trigger; other jobs keep the cron default."
- **Why.** D5's reason ("nothing double-runs across replicas") is met by the purge's advisory lock and single-`now` cutoffs. The privacy notice's timed lines become untrue from 3 December 2026 unless a purge runs, and the cron service needs an owner step. The owner prefers measures with no manual or recurring steps.
- **Conditions the decider set (`fable-decider`).** One dedicated connection, released in `finally`, never on the request path. First run a few minutes after boot; timers unref'd and stopped on shutdown. The last-run record is written only after a full run; health shows its age and never fails readiness on it. The kill switch is read at each run. Tests for two instances (one skips), a failure that does not crash, and logs of names and counts only. A run confirmed on staging before 3 December.
- **Strongest argument against.** A wrong policy now deletes within minutes of a deploy. Policy changes keep needing review and a real-database test.
- **What would change it.** A transaction-mode pooler in front of Postgres (it breaks session locks), or a pool with no spare connection.
- **Kill switch.** `RETENTION_SCHEDULE_ENABLED=false` on the backend service stops the in-process schedule without new code. The cron trigger is unaffected.
- Supersedes: D5 for the retention purge only.

# Owner decisions (2026-11-27): the marketing design language and its rollout

Relayed by the coordinator on 27 November 2026. Only the words in quotation marks are the owner's. The plan is [`docs/design/motion/ROLLOUT-PLAN.md`](../../design/motion/ROLLOUT-PLAN.md); the reference design is prototype 11 on branch `claude/marketing-motion-prototypes-66c08d`, which is never merged as it stands. The owner accepted all six recommendations: "Everything looks good with the recommendations".

| # | Decision |
| --- | --- |
| D1 | GSAP 3.15.1 and three.js 0.187.0 may ship to production on the marketing site only. Neither may be imported anywhere else, and the marketing site keeps a page-weight budget (plan section 2) whose baselines rise only under the Guard Changes law. GSAP's licence is recorded in [`docs/legal/third-party-licences.md`](../../legal/third-party-licences.md). |
| D2 | The same content and layout on every device. Where a device cannot hold the frame rate (under 28 fps, or the other still-path conditions in plan section 2), the orb is a still image. Revisit after real-device numbers. |
| D3 | The apps follow three tiers. A, always fine: changes no layout, timing or reading order. B, named moments only, once. C, never: scroll scenes, WebGL, parallax, bubble fields behind data, tilt on cards holding figures, count-up on real money. |
| D4 | The web app's empty-state and check-in pictures switch to the card and document style after the new home page ships. Error states stay still. |
| D5 | Real-device testing on a mid-range Android and an older iPhone before the new home page ships. The 730 ms main-thread stall is explained first. |
| D6 | The motion and band rules are rewritten to fit. The owner said: "happy to rewrite these rules to fit the new approvals". |

**The design rulings behind them** (the owner's choices across the prototype rounds, 26 and 27 November 2026, as summarised in plan section 1):

- **Approved:** the page is complete and still before any script runs; scroll triggers and time completes, so a changeover plays to its end and nothing rests half-finished; content holds still while it is read; one calm, slower speed scale with no overshoot, bounce, warp or skew; mint leads; images are tilted cards and paper documents with sample content tagged "Example"; sideways content shows dots and has real buttons; figures stay tabular and a screen reader gets the final value at once. The building blocks: the orb, bubble fields (sky and teal, violet and rose), the bead track, glass cards, document cards, tilt-and-light hover, entrances, count-up on sample figures, self-drawing charts, the unfolding payslip and accounts tiles, triggered changeovers, the receding scene and the carousel with dots.
- **Rejected:** fog over content; warped or distorting entries; fast motion; solid colour bands (the solid mint band and the charcoal closing band); top borders on hover; half-finished states; large empty gaps; orbs clipped by an edge or over a heading; FAQ items out of order or overlapping; glass objects in illustrations; bubble icons on feature tiles; violet or rose as a tint, gradient or background; counts such as "4 to 5 of 6" on carousels.
- **Standing rules kept:** colour never signals judgement (debt is never rose), no finance shaming, AA accessibility and the reduced-motion setting on every surface.

**Where it is written.** UX-GUIDELINES section 12 (12.1 the apps, 12.2 the marketing site); STYLE-GUIDE sections 2.4, 2.7, 8, 11 and 14. Supersedes: the 24 November 2026 marketing band order (solid mint band and charcoal closing band), STYLE-GUIDE 11.1 as the only list of decorative motion, and the "never count" rule outside the apps.

## D7 (2026-11-27): the pay rise tool's result glides on the marketing site

Relayed by the coordinator on 27 November 2026. Asked "Let the pay rise tool's result glide between values on the marketing site?", the owner answered: "Yes, let it glide".

- **Decision.** On the marketing site only, the result of an interactive calculator (the pay rise tool) may glide briefly from its old value to its new one when the visitor changes its inputs. It uses the short end of the marketing calm scale (`durations.marketing.glide`, `easings.marketing.calm`), settles on the exact value, never glides on load or on first view, gives assistive technology the final value at once with no intermediate value announced, and does not move at all under reduced motion.
- **Unchanged.** In the web and mobile apps a real figure still never counts, rolls or glides (UX-GUIDELINES M3, tier C). Count-up stays for fixed sample figures tagged "Example". Prices never move.
- **Where it is written.** UX-GUIDELINES M3, M4, MK10 and MK13; STYLE-GUIDE 11 and 11.2; ROLLOUT-PLAN sections 1 and 4. Supersedes: F1's limit of moving figures on the marketing site to "Example" sample figures.

## D8 (2026-11-27): overdrawn accounts on Home's "What you owe" and the accounts list

Signed by `fable-decider` (an independent Fable decider subagent, not the owner) for the coordinator on 27 November 2026, after the E12 S8 device check found an overdrawn savings account under "What you owe" on the list but not on Home. Read at `origin/main` `cac6aab93`.

- **Decision.** Home's "What you owe" counts cards, loans, Overdraft accounts and overdrawn Current accounts only; `getTotalConsumerDebt()` is unchanged. Only a Current account can be overdrawn (`OVERDRAWABLE_ACCOUNT_TYPES`): a savings, investment, pension or property balance below zero is a balance to check, not borrowing.
- **Null rule.** `selectConsumerDebtTotal` is null only when the total is 0 or less: an overdrawn current account with no debt account is owed. `selectDebtSummary` keeps its own rule that no debt account means no summary.
- **Web and mobile.** Web Home's strip reads the picture's `consumerDebtTotal`; mobile reads the same through `selectHomeStripFromRows`.
- **The list.** `selectAccountGroups` keeps its grouping (list totals still equal `getTotalLiabilities`) and flags an overdrawn row that is not a Current account. Both apps say on it: "This balance is below zero. Check the amount or the account type."
- **Unchanged.** Net worth, total assets and liabilities, `picture.debt.consumerDebt`, the Debt page total, DebtWidget, the debt-free date, the health score, the AI pack and MCP's `totalConsumerDebtGbp`.
- **Pinned by.** `packages/finance-engine/src/home-strip.overdrawn.test.ts` and the flipped case in `portfolio-totals.consumer-debt.test.ts`.

**Addendum (2026-12-09): Hide amounts on mobile.** Approved as a follow-up by the owner on 9 December 2026 ("complete the follow ups").

- **Scope.** Mobile Accounts list only, and only while Hide amounts is on: accounts are grouped by kind alone, so a savings, investment, pension or property balance below zero stays under what you own, the below-zero note is not shown, and group totals read "Hidden".
- **Reason.** Placing the account under "What you owe", or showing the note, would reveal the sign of a balance the person has chosen to hide.
- **Unchanged.** With Hide amounts off, D8 applies in full. Web (which has no hide mode), `selectAccountGroups`, the engine and every total are unchanged.

Signed: fable-decider, 9 Dec 2026

## D9 (2026-11-27): Breathing room's year form rounds down

Raised by the E12 S10 device check (21,000 / 1,275 = 16.47 read "About 1 year 5 months": the figure is stored at one decimal place, 16.5, and the year form rounded half up again to 17 months). Signed by a fable decider (`fable-decider`), 27 November 2026, and approved by the owner the same day. Asked "Breathing room wording: round down to whole months, or keep your nearest-month rule?", the owner answered: "Round down".

- **Decision.** `describeBreathingRoom` (`packages/finance-engine/src/breathing-room-wording.ts`) takes the figure to one decimal place, half up, once. Under 12 it reads as that, unchanged ("About 9.3 months"). From 12 the whole months are the one-decimal figure rounded down: 12.5 is "About 1 year", 16.47 is "About 1 year 4 months", 23.6 is "About 1 year 11 months", 23.99 is "About 2 years". Never "0 months" or "12 months"; the cap above 120 months is unchanged.
- **Storage unchanged.** `monthsOfCoverFor` keeps one decimal place; the MCP `emergencyRunwayMonths` number, every under-a-year text, the fixtures and the runway scoring do not change.
- **Stage threshold.** `evaluateFinancialStage` (`health-score.ts`) compares the unrounded ratio with 3 months, so 2.95 no longer counts as 3; the returned `emergencyRunwayMonths` stays rounded.
- **Supersedes:** the half-up whole months of the 18 November 2026 ruling (the years-and-months form itself stands).

## D10 (2026-12-11): agents may propose the business details on invoices, with a warning

Asked on 11 December 2026 with the card "Let agents change your business name, email, address and VAT number?", the owner answered "Yes, with a delete-style warning". The option said: "Agents can propose them, the rows start unticked, and you confirm a warning that every invoice, issued ones included, will print the new details."

- **Decision.** An AI connection's change set may edit the invoicing settings' business name, email, address and VAT number, with the settings form's own rules (`AgentUpdateInvoicingSettingsRequest`, `packages/api-contract/src/domains/invoicing.ts`). On the review page such a row starts unticked with a note. Saving it ticked needs a warning confirmed in Flump, which says an AI connection proposed it and that every invoice, including ones already issued or sent, prints the new details, and shows the values now and after. The backend refuses the commit without that confirmation (`business_details_confirmation_required`).
- **Added with it.** Staged business details or an invoice note that look like a sort code, account number or IBAN get a note asking the user to check payment details. It is a note, never a block.
- **Supersedes:** the refusal of those four fields in PR F (the security review of 11 December 2026). Detail: `docs/legal/dpia-mcp.md` v0.9.

## D11 (2026-12-16): an area not open yet shows as "Coming soon"

Asked on 16 December 2026 whether pages in rollout areas not open to a person yet should be hidden or marked, the owner answered: "Let's use Coming soon for now and we can hide them if it doesn't work well."

- **Decision.** A page the person chose whose rollout area is closed (`GET /features`) stays in web's menus, phone bar list, More list, sidebar and footer tiles, tagged "Coming soon". Opening it shows "<Area> is coming soon" (area names from `FEATURE_NAME` in `packages/api-contract/src/domains/features.ts`) with one way back, never the page and never its reads. Web's area gate answers 404 with `comingSoon`; the phone's `AreaGate` covers `page/<key>` and the Accounts, Budget and Pay tabs. Pages the person switched off stay hidden as before.
- **Fallback.** Hiding closed areas, as the first version did, if the tags do not work well with testers.
- **Supersedes:** the plan's "a closed area's page is a page the app does not know" (404 or PageNotFound).

## Mortgage rate start and end dates for let property interest (21 December 2026)

The owner wrote on 20 December 2026 (web app feedback A13): "allow setting the mortgage rate start and end dates so this can be accurate for mortgage rate changes during the year". The owner was away, having given the project's sessions leave to decide ordinary design questions; these were decided by the session and signed by `fable-decider` (an independent Fable decider, not the owner) on 21 December 2026.

- **Decision.** A buy-to-let mortgage keeps a list of rates between dates (`accounts.rate_periods`, both days included, no two sharing a day). Self Assessment's interest estimate gives each day the rate of the period covering it, else the mortgage's own rate; a month's interest is its one recorded balance times the average of its days' rates over 12. A month at one rate is exactly the old figure.
- **Where it is set.** A Rate dates dialog from the mortgage's card under "Figures to check", on the Self Assessment page and the rental source page. A buy-to-let mortgage with no estimate card keeps a card with the button and the reason. Web only: the phone app has no calculated interest figures.
- **Fallback.** None needed: with no dates set, every figure is as before.

## A household works in one currency (22 December 2026)

> Superseded the same day by "Two currencies in one household" below.

The owner accepted the recommendation to block households whose two people use different currencies, before Ireland opens. Showing the two currencies apart, and converting, were the options not taken.

- **Decision.** Joining is refused when the two profiles' currencies differ (409 `household_currencies_differ`, the link not used up). A change of country that would leave the person's household in two currencies is refused (409 `household_currency_fixed`): they leave first. Moving to the other person's currency is allowed.
- **Safeguard.** A household that is mixed all the same gets no figures: `GET /household` says `currenciesDiffer`, every household figure answers 409, and web and phone show the reason and how to leave.

## Two currencies in one household (22 December 2026)

The owner asked for Frankfurter's exchange rates to convert between two people who use different currencies, and said "yes" to the scope put to him. It replaces "A household works in one currency".

- **Decision (owner).** Each person sees shared accounts, household net worth and the shared budget in their own currency. Converted amounts are marked approximate, with the date of the rate. Flump's server fetches and keeps the rates (`exchange_rate_days`, shared with Group expenses), and sends nothing about either person. Retirement for two and the Child Benefit charge for two stay for two people in the UK.
- **Joining and moving country.** Neither is refused any more, and joining says nothing about currency.

The session building it chose the rest:

- **One rate for the whole view.** Today's rate (London) converts every figure, past months included, so net worth over time moves with the accounts and never with exchange rates.
- **Convert, then add.** Each account is converted to the penny before anything is added, so the rows add up to the total. The original amount stays beside the converted one.
- **No rate, no figures.** With no recent rate for a currency the whole answer is a 503 (`household_rates_unavailable`), never a total that leaves an account out.
- **Stopping always works.** `GET /household` lists the accounts the person shares themselves, so they can stop sharing with no rate to hand. The retirement and Child Benefit switches stay in sight, while on, for someone who has left the UK or shares with someone in another currency.
- **The shared budget** is converted too: [its own file](decisions/2026-12-23-shared-budget-in-two-currencies.md).
- **Still to come.** Before bank sync brings in won, rupiah or dong, `crossRate` needs more decimal places: it gives no rate for them against pounds or euros.

## Budget lines with dates (22 December 2026)

The owner said "start" to dated budget lines on 22 December 2026, the first piece of the financial planning work. The choices below are the session's design, shared with him that day.

- **Decision.** A budget line can start, end and change its amount in a month the person picks (`budget_entries.start_month`, `end_month`, `amount_changes`). Both months count in full, by the London calendar. A line with no dates counts every month at its one amount, exactly as before.
- **One filter.** `withLinkedBudgetRows` settles links over every line, then cuts the budget to the month. No selector filters by month itself. A linked line that has ended still holds its fact, so the engine does not add take-home pay or rent back. Where the person's own lines of that kind have all yet to start, the saved figure counts up to the month before the first of them.
- **Linked lines.** Take-home, housing, savings and debt lines can start and end, but never hold an amount change: their amount lives with the saved fact.
- **Retirement.** A line that has ended is left out of the plan. One that ends by the year of retirement always stops, whatever was saved for it.
- **AI tools.** They read the dates. A change set cannot set them, nor the amount, frequency or link of a line whose amount changes later.
- **Rollout.** The `budgetDates` area, off by default, gates setting a date only. Saved dates always count and can always be cleared, so switching the area off never moves a figure.
- **Before it opens to everyone.** A phone app or local AI server from before this change ignores the dates and counts every line in every month, so the lowest supported phone version (`CLIENT_POLICY_*_MIN_VERSION`) must be raised to one that reads them first.

## Child Benefit on Income (22 December 2026)

Asked "Allow Flump to estimate Child Benefit, childcare help and leave pay?", the owner chose "Yes, and save number of children": estimates are allowed, Income can show the Child Benefit charge from one saved number, and no names or ages are kept. The options not taken were saving nothing about children, and keeping the rule against benefit estimates.

The owner decided the above. The design below was chosen by the session building it.

- **Where.** A closed Child Benefit section on the Income page, web and phone, UK only: what it pays a year for a number of children, and the High Income Child Benefit Charge on the higher income of the household. The sums are the pay rise calculator's (`uk-hicbc.ts`), through `selectChildBenefit`.
- **What is saved.** The number of children alone (`user_profiles.child_benefit_children`, 1 to 12, empty for none), only on Save. It is in the export, and goes with erasure and a financial data reset. The income typed is never saved. AI connections and the household never read the number.
- **Starting income.** The person's adjusted net income from their saved pay, the figure the household comparison uses. Where that comparison says the other member's income is higher, the field starts empty. The household is asked only once the section is open, and no charge shows from the person's own saved income until it answers.
- **What leaves it out.** Take-home pay and the Self Assessment estimate do not include the charge, and the section says so.
- **One section, not a what-if zone.** The income field is a figure to try, beside saved details, in a section of its own: a deliberate exception to the "what ifs sit in a scenario zone" rule, because the income is the one input the estimate needs and nothing else on the page moves with it.
- **Sign-off.** `fable-decider` (an independent Fable decider, not the owner) ruled twice on 22 December 2026: first on the estimate, with conditions on the wording, the policy and the privacy notice; then on the branch, finding those conditions met and approving the final words with one label change, applied here. GOV.UK was not reachable in either session, so it relied on the repo's record of 13 and 25 November. The building session then read the rates, the thresholds and the payment rules again on GOV.UK the same day, and they agree (`packages/finance-engine/docs/tax-sources/hicbc-child-benefit.md`).
- **Open for the owner.** The owner approved the policy conditions (v1.3) and the new sentence in the money guide `help-with-living-costs` on 22 December 2026. Privacy notice 0.13 must be live on the marketing site no later than the app release with this section.
- **Supersedes:** E25 D4 for the number of children only. Who claims, and how a pension is paid, stay in the session.

## Public Child Benefit calculator (22 December 2026)

Offered "a public Child Benefit calculator with the other calculators", the owner said "yes".

- **Decision.** A tenth calculator, `/tools/child-benefit-calculator`, on web and the phone, signed in or out: what Child Benefit pays a year for a number of children, the charge on the higher income, and what is left. The figures and words are those of Income's Child Benefit section, under the same policy conditions (v1.3).
- **What is saved.** Nothing: not the number of children, not the income. It starts from an example, never from saved figures, and does not read the saved number of children, which only Income's section reads.
- **What it leaves out.** No link from the money guide `help-with-living-costs`, as ruled for the Income section. That a person can claim and choose not to be paid stays in the working only (policy v1.3), so the questions under the tool do not repeat it.
- **Sign-off.** `fable-decider` (an independent Fable decider, not the owner) approved the figures, and the words with two changes made here: that question left out, and who pays the charge said for a person with no partner too. GOV.UK was not reachable, so it relied on the repo's record.

## No help line on the household screens for now (22 December 2026)

Superseded in part by [two launch conditions are dropped](decisions/2026-12-23-household-launch-conditions.md): no help line is needed, so its wording is no longer a launch condition.

Asked to approve the help line wording (E34 CD10, [`E34-help-line-wording.md`](./E34-help-line-wording.md)), the owner said "let's avoid writing anything about economic abuse for now".

- **Decision.** The line, built and marked "not yet approved", is removed from the Household tab and the join page. No other wording replaces it and the policy is not amended.
- **What this leaves.** The household switch stays off by default and only the owner turns it on. Still open for the owner: the approved wording is one of the three launch conditions in `apps/backend/src/config/household-gate.ts`, and the household DPIA counts the line (G10) as a safeguard. Both stand as written until the owner says what replaces them.

## Split costs (22 December 2026)

The owner asked on 22 December 2026 for "a bill splitting/expenses splitting feature", "completely free for all users always" and "simple, useful and easy for customers to use". The same day the owner chose, on a card, "Build it, guests can only look". The rest of the design is the session's, in the plan shared with the owner.

- **Name.** People see "Group expenses" (owner, 22 December 2026, on a card). The code, the switch and the API keep `split-costs`.
- **Decision.** A group of people share costs in one currency. People are added by name; those with a Flump account can change anything, equally, and nobody is in charge of a group. Guests with a link can only look, so no write route is open to them.
- **Share link.** A group has one link or none, off until somebody turns it on. Everyone in the group with an account can see it, send it on and turn it off, and the activity list says who did. The secret is 256 random bits, found by its hash and kept with the encryption the names have, so the same link can be sent again. That encryption works only while `NAME_ENCRYPTION_MODE` is set, so setting it comes before the area opens to anybody, testers too. Listing the `flump_split_link` cookie on the cookies page comes before it opens to everyone. It does not run out, because a flat share can last years. It shows names, costs and payments, and never who has an account, who added what or what was changed. A person whose name was cleared shows as "Former member", which tells a guest that somebody unnamed deleted an account, and no more. It works only while the area is open to somebody in the group, because once it is not, nobody could reach the page that turns it off. With an account, the holder can take the place of a name nobody's account has.
- **Ending access.** Someone who joined can be put out only by somebody who was in the group before them, so a stranger with a leaked link can never put the others out. Their name and costs stay, and the link is turned off, because they still have it. Someone who leaves is only leaving: the link stays on for the others, as leaving should not break it, and the leaver can look for as long as anybody with the link can. Coming back counts as joining again, so they are then the newest.
- **Free.** No part of it may ask about Flump Plus (`split-costs-free.spec.ts`). The ceilings (`SPLIT_COSTS_LIMITS`) stop misuse and are the same for everyone.
- **Sums.** The finance engine's `split-costs` works out parts, balances and settling up. The app makes each cost's id, which decides who takes the odd penny, so sending a cost twice adds it once and the preview is what is saved.
- **Currency.** A cost can be in another currency, at an exchange rate or at what the bank charged. This is Flump's first conversion. It stays inside the group and never reaches accounts, budget or net worth.
- **Exchange rates.** They come from Frankfurter (owner, 22 December 2026, on a card: free, no key, central bank rates). The server asks for a whole day at a time and keeps it: a recent day is asked for again after six hours, and an older one is not once it is whole. It sends a date and a fixed list of currencies, nothing about a person. The form for a cost starts from the rate for its day, which can always be changed. With no answer it starts from the rate last used in the group, or asks for one, so an outage never stops a cost. The service (`exchange-rates` in the backend) stands alone, for any other part of Flump that needs a rate.
- **Leaving.** Deleting a Flump account clears the person's name ("Former member") and keeps the costs, because the others need them. When the last person with an account leaves, the whole group is deleted, and they are told first. Someone who leaves a group and later deletes their account keeps the name the group knew them by, since Flump no longer knows it was them.
- **Kept apart.** Household, AI connections, the in-app AI questions and the workspace read know nothing of groups. A financial reset leaves them.
- **Rollout.** The `splitCosts` area, off by default. While it is off the API still lets someone leave a group, but the pages are closed, so a member needs a way to it before the area is ever closed again after opening. The privacy notice, terms and data protection records are updated before it opens to anyone but testers.

## One slider above its chart on the Debt page (22 December 2026)

The owner approved the design review's item on "Estimate a change" on the Debt page (W13): the left column held one slider and was mostly blank.

- **Decision.** `PayExtraTool` sets its slider above its chart instead of beside it. The two-column rule for calculators (`docs/agents/ui-laws.md`, section 3) stands everywhere else, and names this exception.

## One sentence on how lenders use loan to value (23 December 2026)

- **Decision.** The owner approved this sentence for the Mortgage page, for everyone and behind no switch: "Lenders often group mortgage rates into loan to value bands, and each lender sets its own." It sits in the Loan to value tip on web and phone, home and buy to let.
- **Limits.** It is a general fact. Flump gives no alert about a band, and no view on whether to reach one.

## Date reminders on the phone (22 December 2026)

The owner said on 22 December 2026 that everything in the feature plan ships before launch, and then "Start all the new feature work in parallel now". This is F2, "Dates that matter". The design below was chosen by the session building it.

- **Decision.** A person can ask the phone for a reminder before a saved date: a mortgage's fixed rate end, a card's 0% end, and in the UK the Self Assessment payment dates. Each kind is off until turned on, and they choose how long before.
- **On the phone only.** The notifications are local, as the check-in reminder's are: no push token, no server, no new column. The phone keeps which kinds are on and how long before (`flump.date-reminders`). The website has no date reminders, on purpose.
- **What a notification says.** The kind of date and the date. Never an account, a lender or an amount, because it can show on a locked screen.
- **Once each.** One reminder a date, at the time chosen, and no number on the app icon. A date whose reminder day has passed says so on Preferences; nothing is sent late. (Superseded in part on 24 December 2026: [reminders come at 9am or later](decisions/2026-12-24-reminders-at-9am-or-later.md).)
- **Left out.** Goal and paid-off-by dates (E35 test N3: a goal's date passing is never pointed out), invoice due dates (invoices are never kept on the phone), and budget lines that end. Yearly bills and renewals join once they exist.
- **Sign-off.** `fable-decider` (an independent Fable decider, not the owner) approved the words on 22 December 2026 with changes, all applied: the January sentence covers a first payment on account, titles say "end date" and not "ending", and every kind starts at one month so none looks like one to act on sooner. A second Fable decider approved the final words the same day, with a shorter line under the Self Assessment switch. The building session read the two payment dates on GOV.UK the same day ("Pay your Self Assessment tax bill"). When a date falls on a weekend, GOV.UK asks for some kinds of payment by the working day before; every reminder comes at least a week ahead, and the words leave this out.
- **Rollout.** The `dateReminders` area, off by default. Switching it off cancels what is scheduled the next time the app opens, and keeps the person's choices.

## Business costs (22 December 2026)

The owner asked on 22 December 2026 for "features for managing our business costs within the Flump app" and for "more simple business features as an mvp", useful "to ourselves as we build the Flump business". The same day the owner chose, on a card, to build the first version now, visible only to them: costs, payments with receipts, and what the company owes them. The rest of the design is the session's, in the plan shared with the owner.

- **Decision.** A person can name one company and list what it pays for. It is a record for the owner of a small company, not the company's accounts.
- **Kept apart.** The company's money has its own tables. Budget, net worth, breathing room, Self Assessment, the household, the AI connections and the in-app AI questions never read them.
- **No tax.** Flump works out no Corporation Tax, VAT or payroll here, and never says whether a cost can be claimed.
- **Sums.** The finance engine's `business-costs` works out the totals and each next date from what was typed. Only active monthly and yearly costs count. Flump never assumes that a cost was paid.
- **Payments.** Each payment is typed in, with the day, who paid and, if there is one, a receipt. When the owner paid with their own money, the company owes them its share until they mark it as repaid. That figure shows only in the Business area.
- **Receipts.** A payment's receipt is kept as a Self Assessment one is: encrypted in receipt storage against its own row, deleted with it, and in the data export. Both kinds share the 250 MiB of space and, as the owner chose on 22 December 2026, the free plan's 20 receipts a tax year. No AI reads a business receipt.
- **Currency.** Amounts are in the person's own currency. A price in another keeps both, with a typed rate, as in Group expenses. No rates are looked up.
- **Leaving.** The rows are in the data export, and go with a financial reset or a deleted account.
- **Rollout.** The `business` area, off by default, then on for testers only (the owner). The privacy notice, terms and data protection records are updated before it opens to anyone else.

## Breathing room target (22 December 2026)

Marc asked for the "Safety cushion target" idea to be built: "Pick how many months of essentials you want set aside; breathing room shows progress towards it".

- **No number from Flump.** The person types 1 to 120 whole months into an empty field. Nothing is suggested, not even as an example, because a usual number of months would read as a recommendation (advice policy R2, copy guide 2.3).
- **One sum.** The target is the months at Breathing room's own monthly figure, beside its own money to draw on, so the accounts left out and income kept apply to both.
- **Facts only.** It shows the amount, what there is now and the difference. No date, no praise, no colour that judges, no reminder.
- **Name.** "Your target" inside Breathing room, so the page keeps one word for one thing.
- **AI connections.** They never read or set it.
- **Rollout.** The `breathingRoomTarget` area, off by default. While it is off neither app shows a target or a way to set one. The API still takes one, on purpose: the phone keeps profile changes made offline in one edit, so refusing the target there would hold up pay and every other profile change behind it.

## Help with living costs on Budget (22 December 2026)

Idea F10 in the owner's feature plan was signposts to official help "from Budget when money is tight". On a card on 22 December 2026 the owner chose "Yes, two GOV.UK links and the guide".

- **Decision.** One quiet note at the foot of Budget, on web and phone, with GOV.UK's benefits calculators, its Council Tax Reduction page and the money guide `help-with-living-costs`. The conditions are in the advice policy (R3, v1.5).
- **Never because a budget is short.** Everyone in the UK sees the same note in the same place, so "when money is tight" is dropped.
- **Left out.** The Warm Home Discount (mostly taken off the bill without a claim, and not in Northern Ireland) and help with NHS costs (the rules differ by nation). The guide mentions both. The nidirect benefits calculator is held until someone reads the page and the owner allows nidirect by name.
- **Rollout.** The `helpSignposts` area, off by default and UK only.

## Where to get help with money (22 December 2026)

The owner asked for "links to official resources from gov / respected national bodies / charities etc" across the site or on a page of their own. On two cards on 22 December 2026 the owner chose "Yes, with this list" and, for debt charities besides MoneyHelper, "Yes, on that page only".

- **Decision.** One public page, web `/learn/help` and a row in the phone's More, linked from the menu, the foot of every money guide and the public footers. The conditions are in the advice policy (R3, v1.6). The words are `MONEY_HELP` in `@flump/copy/moneyHelp`, so web and phone cannot drift.
- **Differs from the approved list.** Help with NHS costs is left out, because GOV.UK's page does not say which nations it covers. Citizens Advice has three entries, not four: its site says it does not cover Northern Ireland.
- **Held until someone reads their pages and the owner approves them by name.** Turn2us, Age UK, Advice NI, Shelter Scotland, Shelter Cymru, mygov.scot, TaxAid, Tax Help for Older People and Scotland's Accountant in Bankruptcy. StepChange waits for the solicitor, because it also arranges debt management plans.
- **Link check, 22 December 2026.** Every link was opened live and read that day. The two MoneyHelper pages and Report Fraud refuse automated reading, so the owner opened those in a browser. "Impartial" was dropped from the MoneyHelper pensions entry, because the owner did not find it on the page.
- **No rollout area.** It is public reading, like the money guides. Links are opened and read again each quarter.

## Benefits and Gift Aid above £100,000, and student loan beside a pension (22 December 2026)

The owner said on 22 December 2026 that the ideas in the roadmap proposal can start in parallel, before launch, with the ones close to personal advice checked by Fable first. The design is [`E25-calculator-extensions-design.md`](./E25-calculator-extensions-design.md).

- **Decision.** The calculator for income above £100,000 counts taxable benefits from work and Gift Aid. Its details show the pension contribution where adjusted net income is £100,000 in pounds, as a share of pay, and the drop in take-home pay, in rows of the same size. It stays last in the list and is not promoted.
- **Built and closed.** A student loan or pension calculator shows one tax year of extra loan payments beside a pension contribution that lowers take-home pay by the same amount. It has no winner, difference or total. All of its figures stay in view, an exception to the first-view limit of three, because hiding some would give one side less weight. `STUDENT_LOAN_PENSION_SWITCH` keeps it out of every list, and its address is not found, on web and the phone.
- **Open for the owner.** Whether that calculator may open waits for the solicitor, with the lines under each side. It gives no estimate from 6 April 2029, until the engine applies the £2,000 National Insurance limit on salary sacrifice.
- **April 2029 limit.** The Act that allows it received Royal Assent on 29 April 2026 (2026 c. 15). The regulations that apply it are not made yet, so the engine still treats it as an illustration, used only when asked for.

## Your year (22 December 2026)

The owner, on 22 December 2026: "the feature is purely a stats based thing to look at your history year by year, with nice charts/graphs. Maybe the user can customise what is shown here. It's definitely not like a "spotify wrapped" clone". This replaced a first design of sentences about goals reached and check-ins done, which was never merged. The rest is the building session's design, checked by `fable-decider` (an independent Fable decider, not the owner).

- **What it shows.** One calendar year at a time, from recorded balances only: the change in net worth, net worth by month, what is owned and owed by month, each account at the start and end, and every year side by side. Flump keeps no history of pay or budgets, so neither is there.
- **How it differs from Net worth history.** That page is the latest months, all time, and where a check-in and the spreadsheet live. This one is one year, then the years next to each other. Both read the same series and draw the same charts, so they cannot disagree. Net worth history has the one link to it.
- **A year's change** runs from the last month recorded before the year to the last month recorded in it, so each year starts where the one before ended. A carried month is never one side of it. The first year runs from its first recorded month. As on Net worth history, once this month has a recorded balance its other accounts show their saved balances, so this year's figures can move until the month is over.
- **Nothing is graded.** Years are in their own order and cannot be sorted by change. A change reads the same whichever way it went, in the same colour. There are no goals, no check-in counts, no praise, and no projection for the year that is not over.
- **Superseded in part by** ["Your year" counts and says a change as Net worth history does](decisions/2026-12-23-your-year-counts-as-history.md) (23 December 2026): when the current month counts, and saying which way a change went.
- **The charts.** The owner, on 23 December 2026, on seeing the first pictures: "the charts are not very easy to read due to the colours all being very similar and they are generally not very clear. Have fable review the designs". An independent Fable review found the cause was the form more than the colours: a home and a cash account stacked on one scale leave the small groups as slivers, every bar looks alike from month to month, and dashed and faded bars for months with no check-in added noise. So each kind of account or debt now has its own small line chart with its latest and first amounts, a dot marks a month with a check-in, a dash is kept for forecasts, and each year's bar carries its amount. Each kind keeps its colour, one a panel; the phone app's line took web's teal. Net worth history and the account page draw the same charts, so they changed with it, on web and phone.
- **Choosing what shows.** The hidden parts are saved on the profile (`user_profiles.your_year_hidden`), shared by web and phone. Hidden rather than shown, so a part added later appears. The year's change always shows. Hiding a part is silent.
- **Kept apart.** Household view, AI connections, emails and analytics know nothing of it. AI connections cannot change the choice.
- **Rollout.** The `yourYear` area, off by default.
- **Changes:** the "no year in review" line in E35, set 2, now says what it rules out: a look back at what the person did or reached.

## Household privacy assessment: six of its seven questions (22 December 2026)

Superseded in part by [two launch conditions are dropped](decisions/2026-12-23-household-launch-conditions.md): H5 and the signature no longer wait for a charity's view, and no help line is needed.

The owner answered these on two cards, from a page that set out each question in [`dpia-household.md`](../../legal/dpia-household.md) section 11 in plain words. On the first card the owner chose "Accept and build the fixes"; on the second, about waiting for the solicitor, "Open without waiting".

- **H1.** Once two people can edit the same item, the other person keeps a copy when one deletes it. Nothing built needs this: each account has one owner and the other person can only look.
- **H2.** Leaving deletes the household and membership rows. No record of a former member is kept.
- **H3.** A joint item the other person entered never reaches my AI connection without their say. Nothing of a household does today.
- **H4.** The household switch may be turned on before the solicitor has answered. The recommendation was to wait.
- **H6.** Joining and leaving are written to the audit trail of the person who did it, naming nobody else. Sharing choices are not written.
- **H7.** Joining shares nothing, accounts marked joint included. Each account is chosen one by one.
- **Fixes, same card.** The switch that shared every account marked joint at once is removed, with the summary it fed. The join page says either person can stop sharing or leave at any time and Flump does not tell the other. The account switches say past monthly balances are shared. The phone can leave a household. Joining and leaving are recorded (H6).
- **Still open for the owner.** H5 (the risks no control removes) and the signature, both after the charity's view, and what replaces the help line wording as a launch condition. `HOUSEHOLD_LAUNCH_CONDITIONS_MET` stays false.
- **Supersedes:** in the E34 plan, edit rights for the other member on joint items, a copy of joint items for each person on leaving, and an AI token reading "joint items".

## This file is closed

Add nothing below this line. A new decision is a new file in [`decisions/`](./decisions/README.md).
