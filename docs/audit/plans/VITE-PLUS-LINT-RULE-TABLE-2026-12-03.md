# Lint rule table: Biome to Oxlint, with the Cloudflare base

**Signed:** coordinator, 3 Dec 2026, the table and lint config as corrected. Lint guard replaced under a signed rule table; independent opus check of the mapping; losses accepted: 26 CSS rules on seven files, two HTML files no longer linted (a11y gate advisory), 8 warn or info rules, useReactAsyncServerFunction, noShadowRestrictedNames and noInvalidUseBeforeDeclaration outside tsc-covered files. Later changes to the lint config, plugin rules or ratchet baselines go back to the coordinator as a diff (section 6 onward).

Vite+ migration, 3 December 2026. Biome 2.6.9 is replaced by Oxlint 1.94 (in Vite+ 1.8.0) and Oxfmt 0.79.

- **Base:** `@cloudflare/oxlint-config` 0.2.0.
- **Our rules:** the Biome equivalents, in `.oxlintrc.json` on top of the base. Ours win on conflict. Checked: an `any` in a backend spec still fails, although the base turns `no-explicit-any` off in tests.

## 1. What needs a decision

### Rows covered by nothing today

The full list is in section 4.

| Rows | Severity in Biome | Proposal |
|---|---|---|
| Eight rules (listed below) | error | Built: the local Oxlint jsPlugin `scripts/oxlint-plugin/flump.mts`, no new dependency, each rule with failing and passing fixture tests (`flump.test.ts`, 106 cases). `scripts/check-mobile-laws.test.ts` runs Oxlint and still proves the two React Native rules. Approved (coordinator, 3 Dec 2026). |
| useReactAsyncServerFunction | error | Nothing, accepted. No server functions exist (React Router, not RSC). |
| 26 CSS rules (unknown properties, duplicate properties, invalid grid areas and so on) | 23 error, 3 warn | Nothing for now, accepted: a known loss on the seven hand-written CSS files. Oxlint does not lint CSS; Panda styles are TypeScript, under check:laws. No Stylelint. |
| Duplicate JSON keys (125 JSON files) | error | Closed: `scripts/check-json-duplicate-keys.ts` in check:laws, with a fixture test. |
| HTML files no longer linted (two files) | error | Accepted as a loss. Biome linted `apps/marketing/index.html` and `docs/brand/BRAND-BOOK.html` (noDuplicateAttributes and the JSX/HTML a11y rules marked partial in section 4). The marketing index is the shell every marketing page renders into, and the a11y gate (`apps/e2e/a11y/checks.ts`, axe WCAG 2.0 to 2.2 A and AA, html lang and focus walk) runs on the rendered marketing pages; that job is advisory, not blocking. The brand book HTML is generated output of `scripts/brand-book/build.ts`. |
| 8 warn or info rules (listed below) | warn or info | Nothing, accepted. They never failed CI. |

The eight rules in the jsPlugin, each checked against Biome 2.6.9 on fixtures and on an origin/main export (both give 0 findings there):

- noReactNativeRawText (apps/mobile)
- useReactNativePlatformComponents (apps/mobile)
- noComponentHookFactories (react workspaces)
- noSvgWithoutTitle
- noStringCaseMismatch
- usePlaywrightValidDescribeCallback (apps/e2e)
- noAssignInExpressions (Oxlint's no-cond-assign is narrower)
- noScriptUrl (Oxlint's jsx-no-script-url misses the braced and template forms)

### Error-level rules covered only in part

| Biome rule | What Oxlint misses | Closed by |
|---|---|---|
| noAssignInExpressions | assignments outside conditions | the jsPlugin rule (ruling) |
| noScriptUrl | `href={"javascript:..."}` and template forms | the jsPlugin rule (ruling) |
| noShadowRestrictedNames | shadowing globals other than NaN, Infinity, undefined, eval and arguments | tsc for the harm that matters: using a shadowed builtin as the builtin is a type error (TS2351, TS2349, TS2339, checked). Proposed loss for scripts/ and tests, which no tsconfig checks |
| noInvalidUseBeforeDeclaration | uses from an inner scope (not errors at run time) | tsc: TS2448, TS2454, TS2449, TS2373 (checked); same-scope uses still fail Oxlint. Proposed loss for files no tsconfig checks |

The 8 warn or info rules: noThisInStatic, noUselessContinue, noUselessStringRaw, useSimpleNumberKeys, noFlatMapIdentity, noRedundantUseStrict, noSuspiciousSemicolonInJsx, noUndeclaredEnvVars.

Two more things were found:

- **Test rules (correction):** on origin/main every Vitest workspace pins `"vitest": "5.1.1"`, so Biome's test domain was on there. Running Biome 2.6.9 with origin/main's config on test files confirms noDuplicateTestHooks (error), noExportsInTest (error), noFocusedTests (warn) and noIdenticalTestTitle (warn) in apps/web, apps/backend, apps/marketing, packages/ui, packages/mcp, packages/finance-engine and scripts, as well as apps/mobile. The earlier "mobile only" reading came from this branch's `catalog:` pins. The Oxlint config now turns on jest/no-duplicate-hooks and jest/no-export (error) and jest/no-identical-title and jest/no-focused-tests (warn) for every test file; they found one duplicated test, removed. AGENTS.md law 17 now names these rules.
- **Focused tests:** the base adds `no-only-tests/no-only-tests` for every file; it does not add `vitest/no-focused-tests`. jest/no-focused-tests (above) now runs for every test file.
- The CSS override in biome.json named `apps/web/src/index.css`, which does not exist.

### The Cloudflare base on today's code

The base brings 44,900 findings from 76 rules beyond our Biome set. Our Biome-equivalent rules alone give 361 findings, 60 of them errors, which I fix by hand in this PR. The per-rule table is in section 3. Proposed handling by group:

| Group | Findings | Proposal |
|---|---|---|
| A. Safe autofix: 13 rules, including curly, numeric separators, array-type, catch-error-name and replaceAll | 17,453, plus 2,366 from the type-specifier style rule | One scripted command, `bun run lint:fix`, as its own commit after the reformat, added to `.git-blame-ignore-revs`. Open branches re-run it after rebasing. It touches 2,423 files, about 20,000 lines. |
| B. Type-aware rules: no-unsafe-call, no-unsafe-member-access, no-unsafe-assignment, no-unsafe-return, no-unsafe-argument, no-unsafe-type-assertion, unbound-method, no-floating-promises, no-misused-promises and others | 20,701 | Mostly not real findings (see below). Run group B only on files a tsconfig covers, behind a per-file ratchet. Add a follow-up to bring tests and scripts under a tsconfig. |
| C. Small, no autofix | 251 | Fix by hand in this PR. |
| D. no-console | 295 | Keep it in app and package source and fix those 25. Turn it off for scripts/** (247) and e2e (22), which are CLIs that print by design. Biome only had it for apps/web/app. |
| E. Large judgement rules with no autofix | 6,200 | Per-file ratchet as for B (ruling), except: `@nkzw/no-instanceof` off (ordinary runtime narrowing on Date, Response, Request and DOM classes; no law names it); `import/no-namespace` kept with an ignore list for @radix-ui/*, @sentry/*, expo-* and three (the vendors' documented namespace APIs), the rest ratcheted; `react/no-unescaped-entities` kept and fixed by hand; `no-explicit-any` stays under the existing check-explicit-any ratchet only. |

Notes on the groups:

- **A, style flip:** `import/consistent-type-specifier-style` flips the house style from `import { type X }` to `import type { X }`.
- **B, why the findings are not real:** 92% are in tests, stories, scripts and docs prototypes that no tsconfig covers, so every value there is `any` to the type checker. On files a tsconfig covers (app and package source) the rules give 1,715 findings. The ratchet would work like `check-explicit-any`: per-file counts that can only fall.
- **E, the largest rules:**
  - consistent-function-scoping: 1,055
  - the `quality` plugin rules: about 2,100
  - no-promise-executor-return: 139
  - no-explicit-any: 93
  - React compiler rules (refs, set-state-in-effect): 120

### What the base turns off that we rely on

- **Core rules in TypeScript files:** it turns off 15 rules that tsc also catches, including no-const-assign, no-dupe-keys, no-unreachable and getter-return. Our config turns them back on in the first overrides in `.oxlintrc.json`.
- **Test files:** it turns off `no-non-null-assertion` and `no-explicit-any`. Our config turns `no-non-null-assertion` back on. `no-explicit-any` is off everywhere but apps/backend, as in biome.json, and `check-explicit-any` counts it through the ratchet switch in every workspace, tests included (ruling, 3 Dec 2026): 431 across 91 files, 87 in source and 344 in tests, of which the backend packages' 51 were already counted. The baseline can only fall.
- **Categories:** it sets `categories.correctness: off`. Our config enables each rule explicitly, so nothing we rely on is lost.
- **Added:** `reportUnusedDisableDirectives: error`, so stale suppressions fail.

## 2. Formatting (Oxfmt)

These options stay closest to Biome:

- printWidth 100, with double quotes and trailing commas (the defaults).
- `sortPackageJson: false` and `embeddedLanguageFormatting: "off"`.
- HTML and TOML are not formatted, because Biome never formatted them.
- `sortImports` with no blank lines between groups, partitioned at blank lines and comments.

With these options the scripted reformat (`bun run format`) changes 135 files, about 1,050 lines. Differences from Biome's style that remain:

- Long `interface X extends Omit<...>` heritage clauses now wrap inside the type arguments.
- In four CSS files, selector lists inside `:is()` and `:where()` indent one level deeper.
- In Markdown, a link URL with parentheses is wrapped in `<...>`, and a few blank lines around lists move.
- Import order changes once in about 70 files. Oxfmt compares the whole path where Biome compared segments, so `./beta-admin.guard` now sorts before `./beta.controller`.
- Lines that grew past 100 characters because of the `vite-plus/test` import rewrap.

## 3. Cloudflare base: findings per rule on today's code

The proposal letters are the groups in section 1.

| Findings | Rule | Fix kind | Type-aware | src / tests / scripts / docs | Sample | Proposal |
|---|---|---|---|---|---|---|
| 10285 | typescript(no-unsafe-call) | none | yes | 24 / 4102 / 5917 / 242 | apps/backend/src/auth/auth.guard.spec.ts:322 | B |
| 6061 | eslint(curly) | fixable_fix | no | 3373 / 1738 / 935 / 15 | apps/web/app/features/dashboard/components/WidgetVisibilityPanel/WidgetVisibilityPanel.stories.tsx:42 | A |
| 5303 | unicorn(numeric-separators-style) | fixable_fix | no | 1133 / 4138 / 30 / 2 | apps/web/app/features/pension/components/AddPensionAccountDialog/AddPensionAccountDialog.stories.tsx:29 | A |
| 4158 | typescript(array-type) | fixable_fix | no | 2052 / 1482 / 622 / 2 | apps/web/app/features/dashboard/components/WidgetVisibilityPanel/WidgetVisibilityPanel.stories.tsx:19 | A |
| 4140 | typescript(no-unsafe-type-assertion) | none | yes | 509 / 3416 / 215 / 0 | .claude/skills/verify-flump/journeys/accounts-add.ts:56 | B |
| 3198 | typescript(no-unsafe-member-access) | none | yes | 209 / 2625 / 118 / 246 | apps/backend/src/auth/auth.guard.ts:115 | B |
| 2366 | import(consistent-type-specifier-style) | conditional_fix | no | 1504 / 752 / 108 / 2 | apps/web/app/features/pension/components/PensionContributionScenario/PensionContributionScenario.test.tsx:10 | A (style flip) |
| 1714 | typescript(no-unsafe-assignment) | none | yes | 401 / 1214 / 64 / 35 | apps/backend/src/auth/auth.guard.ts:114 | B |
| 1235 | typescript(no-unnecessary-type-assertion) | fixable_fix | yes | 97 / 1092 / 46 / 0 | .claude/skills/verify-flump/journeys/accounts-add.ts:55 | A |
| 1055 | unicorn(consistent-function-scoping) | pending | no | 53 / 935 / 66 / 1 | apps/web/app/features/dashboard/components/WidgetVisibilityPanel/WidgetVisibilityPanel.test.tsx:155 | E |
| 645 | quality(no-unsafe-dictionary-type) | jsplugin | no | 113 / 505 / 27 / 0 | apps/web/app/components/dialogs/addEditAccountsDialog/AddEditAccountsDialog.typeChange.test.tsx:9 | E |
| 580 | quality(no-known-value-widening) | jsplugin | no | 275 / 246 / 58 / 1 | apps/web/app/components/dialogs/addEditAccountsDialog/AddEditAccountsDialog.outcome.test.tsx:10 | E |
| 499 | typescript(no-unsafe-return) | none | yes | 31 / 435 / 30 / 3 | .claude/skills/verify-flump/scripts/lib.ts:131 | B |
| 432 | quality(no-chained-type-assertions) | jsplugin | no | 21 / 401 / 10 / 0 | apps/web/app/hooks/useScenarioState.ts:20 | E |
| 295 | eslint(no-console) | conditional_suggestion | no | 25 / 22 / 247 / 1 | packages/ui/src/patterns/KpiStrip/KpiStrip.tsx:94 | D |
| 285 | unicorn(catch-error-name) | fixable_fix | no | 103 / 174 / 5 / 3 | apps/web/app/features/ai-connections/components/McpConnectionCard/McpConnectionCard.tsx:213 | A |
| 258 | unicorn(prefer-string-replace-all) | fixable_fix | no | 98 / 81 / 79 / 0 | apps/web/app/features/savings/components/AddSavingsAccountDialog/AddSavingsAccountDialog.test.tsx:431 | A |
| 238 | typescript(no-unsafe-argument) | none | yes | 87 / 88 / 61 / 2 | apps/backend/src/auth/auth.guard.ts:140 | B |
| 228 | typescript(unbound-method) | none | yes | 222 / 2 / 1 / 3 | .claude/skills/verify-flump/journeys/accounts-add.ts:14 | B |
| 200 | quality(no-conditional-empty-object-spread) | jsplugin | no | 165 / 25 / 10 / 0 | apps/web/app/features/pension/components/AddPensionAccountDialog/AddPensionAccountDialog.tsx:117 | E |
| 154 | typescript(no-floating-promises) | fixable_suggestion | yes | 39 / 115 / 0 / 0 | apps/backend/src/security/user-rate-limit.interceptor.spec.ts:333 | B |
| 149 | quality(no-unknown-returns) | jsplugin | no | 53 / 90 / 6 / 0 | apps/web/app/hooks/useRootUser.ts:19 | E |
| 139 | eslint(no-promise-executor-return) | pending | no | 9 / 130 / 0 / 0 | apps/web/app/features/dashboard/components/HomeDashboard/HomeDashboard.firstPaint.test.tsx:84 | E |
| 94 | typescript(use-unknown-in-catch-callback-variable) | fixable_suggestion | yes | 2 / 90 / 2 / 0 | .claude/skills/verify-flump/scripts/lib.ts:97 | B |
| 93 | typescript(no-explicit-any) | conditional_fix | no | 87 / 6 / 0 / 0 | apps/web/__mocks__/user.ts:35 | E |
| 88 | typescript(no-misused-promises) | none | yes | 58 / 30 / 0 / 0 | apps/backend/src/health/health.controller.spec.ts:157 | B |
| 84 | quality(no-array-filter-map) | jsplugin | no | 39 / 32 / 13 / 0 | apps/web/app/features/mortgage/chartAxis.ts:19 | E |
| 64 | react(refs) | none | no | 64 / 0 / 0 / 0 | apps/web/app/hooks/useScenarioState.ts:43 | E |
| 63 | react(no-unescaped-entities) | fixable_suggestion | no | 60 / 3 / 0 / 0 | apps/web/app/features/debt/components/UkDebtInstrumentsCard/UkDebtInstrumentsCard.tsx:250 | E |
| 62 | import(no-namespace) | pending | no | 29 / 33 / 0 / 0 | packages/ui/src/primitives/Dialog/Dialog.tsx:1 | E |
| 60 | @nkzw(no-instanceof) | jsplugin | no | 33 / 27 / 0 / 0 | apps/web/app/utils/auth.server.ts:136 | off (ruling: ordinary runtime narrowing on Date, Response, Request and DOM classes; no law names it) |
| 56 | react(set-state-in-effect) | none | no | 56 / 0 / 0 / 0 | apps/web/app/features/dashboard/components/WidgetVisibilityPanel/WidgetVisibilityPanel.tsx:109 | E |
| 56 | unicorn(prefer-string-raw) | fixable_fix | no | 19 / 17 / 20 / 0 | packages/ui/src/testing/pageRules.ts:45 | A |
| 53 | unicorn(prefer-single-call) | conditional_fix | no | 3 / 3 / 47 / 0 | packages/ui/src/primitives/Illustration/Illustration.documents.ts:310 | E |
| 51 | unicorn(prefer-at) | fixable_dangerous_fix_or_suggestion | no | 29 / 22 / 0 / 0 | apps/web/app/features/retirement/components/RetirementPotChart/RetirementPotChart.tsx:93 | E |
| 48 | quality(no-object-parameters) | jsplugin | no | 6 / 41 / 1 / 0 | apps/web/app/security/session-cookies.server.ts:28 | E |
| 34 | unicorn(prefer-dom-node-append) | fixable_fix | no | 3 / 31 / 0 / 0 | apps/web/app/features/dashboard/components/HomeDashboard/HomeDashboard.firstPaint.test.tsx:72 | A |
| 27 | unicorn(text-encoding-identifier-case) | fixable_fix | no | 7 / 20 / 0 / 0 | packages/finance-engine/src/profile.ts:474 | A |
| 27 | eslint(no-undef) | none | no | 0 / 0 / 27 / 0 | apps/mobile/e2e/scripts/assert-account-data.js:11 | C |
| 26 | unicorn(no-useless-spread) | fixable_dangerous_fix | no | 1 / 23 / 2 / 0 | packages/ui/src/primitives/Button/Button.styles.ts:146 | C |
| 25 | typescript(only-throw-error) | none | yes | 23 / 2 / 0 / 0 | apps/web/app/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary.stories.tsx:14 | B |
| 23 | react-hooks(exhaustive-deps) | fixable_dangerous_suggestion | no | 23 / 0 / 0 / 0 | apps/web/app/components/dialogs/addEditAccountsDialog/AddEditAccountsDialog.tsx:336 | C |
| 23 | typescript(no-require-imports) | pending | no | 14 / 9 / 0 / 0 | apps/mobile/src/device/themePreference.ts:80 | C |
| 21 | unicorn(prefer-set-has) | fixable_dangerous_fix | no | 11 / 6 / 4 / 0 | apps/web/app/utils/pageConfig.ts:139 | C |
| 20 | typescript(require-array-sort-compare) | none | yes | 1 / 18 / 1 / 0 | apps/backend/src/beta/beta-invites.integration.spec.ts:85 | B |
| 15 | eslint(no-useless-assignment) | none | no | 13 / 1 / 1 / 0 | packages/ui/src/primitives/DatePicker/DatePicker.tsx:327 | C |
| 15 | typescript(no-misused-spread) | fixable_suggestion | yes | 10 / 3 / 2 / 0 | apps/backend/src/modules/finance/account-intake.service.ts:531 | B |
| 14 | unicorn(no-hex-escape) | fixable_fix | no | 4 / 10 / 0 / 0 | apps/web/app/routes/app.onboarding.mortgage-with-property.ts:39 | A |
| 13 | unicorn(prefer-structured-clone) | fixable_suggestion | no | 2 / 11 / 0 / 0 | apps/backend/src/contract/idempotency.interceptor.ts:227 | C |
| 11 | react(purity) | none | no | 11 / 0 / 0 / 0 | apps/web/app/features/mortgage/components/OverpaymentSimulator/OverpaymentSimulator.tsx:275 | C |
| 11 | unicorn(prefer-string-slice) | conditional_fix | no | 6 / 4 / 1 / 0 | packages/ui/src/foundations/ColorPalette/ColorPalette.tsx:9 | C |
| 10 | quality(no-reflect-get) | jsplugin | no | 6 / 4 / 0 / 0 | apps/mobile/src/data/exportData.ts:114 | C |
| 9 | unicorn(prefer-top-level-await) | pending | no | 5 / 1 / 3 / 0 | apps/backend/src/scripts/liability-signs-dry-run.ts:46 | C |
| 9 | unicorn(prefer-import-meta-properties) | fixable_fix | no | 5 / 4 / 0 / 0 | apps/web/app/observability/sentry.sources.test.ts:7 | A |
| 7 | eslint(object-shorthand) | fixable_fix | no | 7 / 0 / 0 / 0 | apps/web/__mocks__/user.ts:4 | A |
| 7 | unicorn(no-typeof-undefined) | fixable_safe_fix_or_suggestion | no | 7 / 0 / 0 / 0 | packages/ui/src/hooks/useSetupProgressOnce.ts:33 | C |
| 6 | import(export) | none | no | 6 / 0 / 0 / 0 | packages/ui/src/index.tsx:2 | C |
| 6 | unicorn(no-useless-promise-resolve-reject) | fixable_fix | no | 0 / 6 / 0 / 0 | apps/web/app/features/settings/components/DataExportSection/DataExportSection.stories.tsx:26 | A |
| 5 | react(globals) | none | no | 1 / 4 / 0 / 0 | apps/web/app/features/pension/components/PensionContributionScenario/PensionContributionScenario.test.tsx:31 | C |
| 5 | react(immutability) | none | no | 5 / 0 / 0 / 0 | packages/ui/src/primitives/Toast/Toast.tsx:219 | C |
| 5 | eslint(preserve-caught-error) | conditional_fix | no | 5 / 0 / 0 / 0 | apps/web/app/features/ai-connections/useMcpTokens.ts:139 | C |
| 5 | typescript(no-import-type-side-effects) | fixable_suggestion | no | 3 / 2 / 0 / 0 | apps/backend/src/modules/profile/profile-view.ts:12 | C |
| 4 | @nkzw(require-use-effect-arguments) | jsplugin | no | 4 / 0 / 0 / 0 | apps/web/app/features/dashboard/components/WidgetVisibilityPanel/WidgetVisibilityPanel.tsx:111 | C |
| 4 | typescript(no-empty-object-type) | conditional_suggestion | no | 4 / 0 / 0 / 0 | apps/web/app/services/backend-client.server.ts:214 | C |
| 4 | react(display-name) | none | no | 1 / 3 / 0 / 0 | apps/web/app/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary.stories.tsx:8 | C |
| 3 | react-hooks(rules-of-hooks) | none | no | 0 / 0 / 3 / 0 | scripts/lib/value-map.ts:439 | C |
| 3 | typescript(await-thenable) | fixable_suggestion | yes | 2 / 1 / 0 / 0 | apps/mobile/src/auth/sessionAccount.test.ts:422 | B |
| 2 | react(preserve-manual-memoization) | none | no | 2 / 0 / 0 / 0 | apps/web/app/components/dialogs/addEditAccountsDialog/AddEditAccountsDialog.tsx:213 | C |
| 2 | typescript(no-unsafe-function-type) | none | no | 1 / 1 / 0 / 0 | apps/backend/src/config/typeorm.options.ts:33 | C |
| 2 | eslint(no-empty) | fixable_suggestion | no | 0 / 0 / 2 / 0 | scripts/lib/fake-bin.ts:73 | C |
| 2 | quality(no-unknown-type-aliases) | jsplugin | no | 0 / 0 / 2 / 0 | scripts/brand-book/uiSpecimens.ts:17 | C |
| 2 | eslint(no-unused-expressions) | none | no | 1 / 0 / 1 / 0 | scripts/lib/design-tokens.ts:15 | C |
| 1 | unicorn(prefer-native-coercion-functions) | pending | no | 1 / 0 / 0 / 0 | apps/mobile/src/components/PercentInput/PercentInput.tsx:40 | C |
| 1 | quality(no-reflect-apply) | jsplugin | no | 0 / 1 / 0 / 0 | apps/backend/src/modules/profile/user-profile.service.spec.ts:659 | C |
| 1 | eslint(no-unexpected-multiline) | fixable_dangerous_fix | no | 0 / 1 / 0 / 0 | apps/backend/test/authz/authz.mcp.spec.ts:48 | C |
| 1 | react(static-components) | none | no | 1 / 0 / 0 / 0 | apps/marketing/src/lazyPages.tsx:35 | C |

## 4. Biome rule mapping (every rule Biome enforces today)

One row per Biome rule enabled anywhere today: the 217 global rules from `biome rage --linter`, the override-only rules, and the domain rules Biome turns on from package.json dependencies (verified by running Biome 2.6.9 on a replica tree with the repo's biome.json and HEAD package.json files). Severity is Biome's effective severity; only error fails `biome ci` (verified: a warning exits 0). Oxlint rule names verified against oxlint-rules.json; config verified by running oxlint 1.94 on fixtures and on the repo.

| Biome rule | Where | Oxlint equivalent | Type-aware? | Covered by (no-equivalent rows) | Note |
|---|---|---|---|---|---|
| a11y/noAccessKey | global JS/TS + HTML, error | jsx_a11y/no-access-key (partial) | no |  | JSX covered; the two HTML files Biome linted are not (section 1) |
| a11y/noAmbiguousAnchorText | global, error | jsx_a11y/anchor-ambiguous-text | no |  |  |
| a11y/noAriaHiddenOnFocusable | global JS/TS + HTML, error | jsx_a11y/no-aria-hidden-on-focusable (partial) | no |  | JSX covered; the two HTML files Biome linted are not (section 1) |
| a11y/noAriaUnsupportedElements | global, error | jsx_a11y/aria-unsupported-elements | no |  |  |
| a11y/noAutofocus | global, error | jsx_a11y/no-autofocus | no |  |  |
| a11y/noDistractingElements | global, error | jsx_a11y/no-distracting-elements | no |  |  |
| a11y/noHeaderScope | global, error | jsx_a11y/scope | no |  |  |
| a11y/noInteractiveElementToNoninteractiveRole | global, error | jsx_a11y/no-interactive-element-to-noninteractive-role | no |  |  |
| a11y/noLabelWithoutControl | global, error | jsx_a11y/label-has-associated-control | no |  |  |
| a11y/noNoninteractiveElementToInteractiveRole | global, error | jsx_a11y/no-noninteractive-element-to-interactive-role | no |  |  |
| a11y/noNoninteractiveTabindex | global, error | jsx_a11y/no-noninteractive-tabindex | no |  |  |
| a11y/noPositiveTabindex | global JS/TS + HTML, error | jsx_a11y/tabindex-no-positive (partial) | no |  | JSX covered; the two HTML files Biome linted are not (section 1) |
| a11y/noRedundantAlt | global, error | jsx_a11y/img-redundant-alt | no |  |  |
| a11y/noRedundantRoles | global JS/TS + HTML, error | jsx_a11y/no-redundant-roles (partial) | no |  | JSX covered; the two HTML files Biome linted are not (section 1) |
| a11y/noStaticElementInteractions | global, error | jsx_a11y/no-static-element-interactions | no |  |  |
| a11y/noSvgWithoutTitle | global, error | flump/no-svg-without-title | no |  | Local jsPlugin rule. Matches Biome on its fixtures, except three valid patterns Biome rejected: a `<title>` as first child, a title holding an expression, aria-labelledby without a matching id inside the svg |
| a11y/useAltText | global JS/TS + HTML, error | jsx_a11y/alt-text (partial) | no |  | JSX covered; the two HTML files Biome linted are not (section 1) |
| a11y/useAnchorContent | global, error | jsx_a11y/anchor-has-content | no |  |  |
| a11y/useAriaActivedescendantWithTabindex | global, error | jsx_a11y/aria-activedescendant-has-tabindex | no |  |  |
| a11y/useAriaPropsForRole | global, error | jsx_a11y/role-has-required-aria-props | no |  |  |
| a11y/useAriaPropsSupportedByRole | global, error | jsx_a11y/role-supports-aria-props | no |  |  |
| a11y/useButtonType | global JS/TS + HTML, error | react/button-has-type (partial) | no |  | Also needs the react plugin; Biome checks createElement("button") too, so does react/button-has-type; JSX covered; the two HTML files Biome linted are not (section 1) |
| a11y/useFocusableInteractive | global, error | jsx_a11y/interactive-supports-focus | no |  |  |
| a11y/useGenericFontNames | global CSS, error | no equivalent | no | nothing | CSS rule; Oxlint does not lint CSS |
| a11y/useHeadingContent | global JS/TS + HTML, error | jsx_a11y/heading-has-content (partial) | no |  | JSX covered; the two HTML files Biome linted are not (section 1) |
| a11y/useHtmlLang | global JS/TS + HTML, error | jsx_a11y/html-has-lang (partial) | no |  | JSX covered; the two HTML files Biome linted are not (section 1) |
| a11y/useIframeTitle | global JS/TS + HTML, error | jsx_a11y/iframe-has-title (partial) | no |  | JSX covered; the two HTML files Biome linted are not (section 1) |
| a11y/useKeyWithClickEvents | global, error | jsx_a11y/click-events-have-key-events | no |  |  |
| a11y/useKeyWithMouseEvents | global, error | jsx_a11y/mouse-events-have-key-events | no |  |  |
| a11y/useMediaCaption | global, error | jsx_a11y/media-has-caption | no |  |  |
| a11y/useSemanticElements | global, error | jsx_a11y/prefer-tag-over-role (partial) | no |  | Noisier: also maps role=status to <output> (about 22 new errors on the repo beyond the 6 suppressed sites) |
| a11y/useValidAnchor | global, error | jsx_a11y/anchor-is-valid | no |  |  |
| a11y/useValidAriaProps | global, error | jsx_a11y/aria-props | no |  |  |
| a11y/useValidAriaRole | global JS/TS + HTML, error | jsx_a11y/aria-role (partial) | no |  | JSX covered; the two HTML files Biome linted are not (section 1) |
| a11y/useValidAriaValues | global, error | jsx_a11y/aria-proptypes | no |  |  |
| a11y/useValidAutocomplete | global, error | jsx_a11y/autocomplete-valid | no |  |  |
| a11y/useValidLang | global, error | jsx_a11y/lang | no |  |  |
| complexity/noAdjacentSpacesInRegex | global, warn | eslint/no-regex-spaces | no |  |  |
| complexity/noArguments | global, warn | eslint/prefer-rest-params | no |  |  |
| complexity/noBannedTypes | global, warn | typescript/ban-types | no |  | Same default list as Biome (String, Boolean, Number, Symbol, BigInt, Function, Object, {}); ban-types is deprecated upstream but present in Oxlint 1.94 |
| complexity/noCommaOperator | global, warn | eslint/no-sequences | no |  |  |
| complexity/noEmptyTypeParameters | global, warn | no equivalent | no | tsc (TS1098 empty type parameter list is a syntax error; Oxc parser also rejects it) |  |
| complexity/noExtraBooleanCast | global, info | eslint/no-extra-boolean-cast | no |  |  |
| complexity/noFlatMapIdentity | global, info | no equivalent | no | nothing | info-level in Biome, never failed CI |
| complexity/noImportantStyles | global CSS, warn | no equivalent | no | nothing | CSS rule (55 current warnings); Oxlint does not lint CSS |
| complexity/noStaticOnlyClass | global, warn | unicorn/no-static-only-class | no |  | typescript/no-extraneous-class would also flag empty Nest @Module classes, so unicorn is the closer match |
| complexity/noThisInStatic | global, warn | no equivalent | no | nothing | warn-level, never failed CI |
| complexity/noUselessCatch | global, info | eslint/no-useless-catch | no |  |  |
| complexity/noUselessConstructor | global, info | eslint/no-useless-constructor | no |  |  |
| complexity/noUselessContinue | global, info | no equivalent | no | nothing | info-level, never failed CI |
| complexity/noUselessEmptyExport | global, info | typescript/no-useless-empty-export | no |  |  |
| complexity/noUselessEscapeInRegex | global, info | eslint/no-useless-escape | no |  | One Oxlint rule covers both regex and string escapes (Biome split them) |
| complexity/noUselessFragments | global, info | react/jsx-no-useless-fragment (partial) | no |  | Edge cases differ (Biome allows a fragment wrapping a single expression in some positions) |
| complexity/noUselessLabel | global, info | eslint/no-extra-label | no |  |  |
| complexity/noUselessLoneBlockStatements | global, info | eslint/no-lone-blocks | no |  |  |
| complexity/noUselessRename | global, info | eslint/no-useless-rename | no |  |  |
| complexity/noUselessStringRaw | global, info | no equivalent | no | nothing | info-level; unicorn/prefer-string-raw is the opposite rule |
| complexity/noUselessSwitchCase | global, info | unicorn/no-useless-switch-case | no |  |  |
| complexity/noUselessTernary | global, info | eslint/no-unneeded-ternary | no |  |  |
| complexity/noUselessThisAlias | global, info | typescript/no-this-alias (partial) | no |  | Noisier: flags every this alias, Biome only flags aliases inside arrow functions where this is already lexical |
| complexity/noUselessTypeConstraint | global, info | typescript/no-unnecessary-type-constraint | no |  |  |
| complexity/noUselessUndefinedInitialization | global, info | unicorn/no-useless-undefined (partial) | no |  | Broader than Biome (also return undefined, default params); options limit argument checks; eslint/no-undef-init is not in Oxlint |
| complexity/useArrowFunction | global, warn | eslint/prefer-arrow-callback (partial) | no |  | Narrower: only function expressions passed as callbacks; Biome flags any non-this function expression |
| complexity/useDateNow | global, warn | unicorn/prefer-date-now | no |  |  |
| complexity/useFlatMap | global, info | unicorn/prefer-array-flat-map | no |  |  |
| complexity/useIndexOf | global, info | unicorn/prefer-array-index-of | no |  |  |
| complexity/useLiteralKeys | global, info | eslint/no-useless-computed-key, typescript/dot-notation | yes: typescript/dot-notation |  | dot-notation is type-aware |
| complexity/useMathMinMax | global, warn | unicorn/prefer-math-min-max | no |  |  |
| complexity/useNumericLiterals | global, warn | eslint/prefer-numeric-literals | no |  |  |
| complexity/useOptionalChain | global, warn | typescript/prefer-optional-chain (partial) | yes: typescript/prefer-optional-chain |  | Type-aware and in Oxlint's nursery category; may report differently from Biome's syntactic rule |
| complexity/useRegexLiterals | global, warn | eslint/prefer-regex-literals | no |  |  |
| complexity/useSimpleNumberKeys | global, warn | no equivalent | no | nothing | warn-level, never failed CI |
| correctness/noConstAssign | global, error | eslint/no-const-assign | no |  |  |
| correctness/noConstantCondition | global, error | eslint/no-constant-condition | no |  |  |
| correctness/noConstantMathMinMaxClamp | global, error | oxc/bad-min-max-func | no |  |  |
| correctness/noConstructorReturn | global, error | eslint/no-constructor-return | no |  |  |
| correctness/noDuplicateArgumentNames | global GraphQL (no files), error | no equivalent | no | n/a | GraphQL rule; the repo has no .graphql files |
| correctness/noDuplicateAttributes | global HTML, error | no equivalent | no | nothing (react/jsx-no-duplicate-props covers JSX) | HTML rule; Oxlint does not lint HTML |
| correctness/noDuplicateEnumValueNames | global GraphQL (no files), error | no equivalent | no | n/a | GraphQL rule; the repo has no .graphql files |
| correctness/noDuplicateFieldDefinitionNames | global GraphQL (no files), error | no equivalent | no | n/a | GraphQL rule; the repo has no .graphql files |
| correctness/noDuplicateInputFieldNames | global GraphQL (no files), error | no equivalent | no | n/a | GraphQL rule; the repo has no .graphql files |
| correctness/noDuplicateVariableNames | global GraphQL (no files), error | no equivalent | no | n/a | GraphQL rule; the repo has no .graphql files |
| correctness/noEmptyCharacterClassInRegex | global, error | eslint/no-empty-character-class | no |  |  |
| correctness/noEmptyPattern | global, error | eslint/no-empty-pattern | no |  |  |
| correctness/noGlobalObjectCalls | global, error | eslint/no-obj-calls | no |  |  |
| correctness/noInnerDeclarations | global, error | eslint/no-inner-declarations | no |  | Options mirror Biome: var and function, but block-scoped functions allowed in ES modules |
| correctness/noInvalidBuiltinInstantiation | global, error | eslint/no-new-native-nonconstructor (partial) | no | tsc (TS2348 for Map()/Set()/Promise() called without new) covers the other half | Oxlint half: new Symbol()/new BigInt(); unicorn/new-for-builtins was tried and dropped: it also demands new Array(), 9 false errors |
| correctness/noInvalidConstructorSuper | global, error | eslint/constructor-super | no |  |  |
| correctness/noInvalidDirectionInLinearGradient | global CSS, error | no equivalent | no | nothing | CSS rule; Oxlint does not lint CSS (7 CSS files) |
| correctness/noInvalidGridAreas | global CSS, error | no equivalent | no | nothing | CSS rule; Oxlint does not lint CSS (7 CSS files) |
| correctness/noInvalidPositionAtImportRule | global CSS, error | no equivalent | no | nothing | CSS rule; Oxlint does not lint CSS (7 CSS files) |
| correctness/noInvalidUseBeforeDeclaration | global, error | eslint/no-use-before-define (partial) | no | tsc | Same-scope uses still fail Oxlint; tsc catches use before declaration (TS2448, TS2454), class use before declaration (TS2449) and a parameter default naming a later parameter (TS2373), checked. Uses from inner functions are not errors at run time. Loss in files no tsconfig checks |
| correctness/noMissingVarFunction | global CSS, error | no equivalent | no | nothing | CSS rule; Oxlint does not lint CSS (7 CSS files) |
| correctness/noNonoctalDecimalEscape | global, error | eslint/no-nonoctal-decimal-escape | no |  |  |
| correctness/noPrecisionLoss | global, error | eslint/no-loss-of-precision | no |  |  |
| correctness/noSelfAssign | global, error | eslint/no-self-assign | no |  |  |
| correctness/noSetterReturn | global, error | eslint/no-setter-return | no |  |  |
| correctness/noStringCaseMismatch | global, error | flump/no-string-case-mismatch | no |  | Local jsPlugin rule; `==` and `===` only, as Biome |
| correctness/noSwitchDeclarations | global, error | eslint/no-case-declarations | no |  |  |
| correctness/noUnknownFunction | global CSS, error | no equivalent | no | nothing | CSS rule; Oxlint does not lint CSS (7 CSS files) |
| correctness/noUnknownMediaFeatureName | global CSS, error | no equivalent | no | nothing | CSS rule; Oxlint does not lint CSS (7 CSS files) |
| correctness/noUnknownProperty | global CSS, error | no equivalent | no | nothing | CSS rule; Oxlint does not lint CSS (7 CSS files) |
| correctness/noUnknownPseudoClass | global CSS, error | no equivalent | no | nothing | CSS rule; Oxlint does not lint CSS (7 CSS files) |
| correctness/noUnknownPseudoElement | global CSS, error | no equivalent | no | nothing | CSS rule; Oxlint does not lint CSS (7 CSS files) |
| correctness/noUnknownTypeSelector | global CSS, error | no equivalent | no | nothing | CSS rule; Oxlint does not lint CSS (7 CSS files) |
| correctness/noUnknownUnit | global CSS, error | no equivalent | no | nothing | CSS rule; Oxlint does not lint CSS (7 CSS files) |
| correctness/noUnmatchableAnbSelector | global CSS, error | no equivalent | no | nothing | CSS rule; Oxlint does not lint CSS (7 CSS files) |
| correctness/noUnreachable | global, error | eslint/no-unreachable | no |  |  |
| correctness/noUnreachableSuper | global, error | eslint/no-this-before-super | no |  |  |
| correctness/noUnsafeFinally | global, error | eslint/no-unsafe-finally | no |  |  |
| correctness/noUnsafeOptionalChaining | global, error | eslint/no-unsafe-optional-chaining | no |  |  |
| correctness/noUnusedFunctionParameters | global warn; error in apps/backend, packages/{api-contract,banking,finance-engine,mcp,observability} | eslint/no-unused-vars | no |  | args "all" (Biome flags an unused parameter before a used one; verified) |
| correctness/noUnusedImports | global warn; error in apps/backend, packages/{api-contract,banking,finance-engine,mcp,observability} | eslint/no-unused-vars | no |  | One Oxlint rule covers imports, variables and parameters, so the global warn also warns on unused variables (35 warnings vs Biome 13); warnings do not fail CI |
| correctness/noUnusedLabels | global, warn | eslint/no-unused-labels | no |  |  |
| correctness/noUnusedPrivateClassMembers | global, warn | eslint/no-unused-private-class-members (partial) | no |  | Oxlint checks #private members only; Biome also checks TypeScript private members |
| correctness/noVoidElementsWithChildren | global, error | react/void-dom-elements-no-children | no |  |  |
| correctness/noVoidTypeReturn | global, error | no equivalent | no | tsc (returning a value from a function annotated void is TS2322) | JS files not covered; only 12 JS/CJS/MJS files in the repo |
| correctness/useGraphqlNamedOperations | global GraphQL (no files), error | no equivalent | no | n/a | GraphQL rule; the repo has no .graphql files |
| correctness/useIsNan | global, error | eslint/use-isnan | no |  |  |
| correctness/useLoneAnonymousOperation | global GraphQL (no files), error | no equivalent | no | n/a | GraphQL rule; the repo has no .graphql files |
| correctness/useParseIntRadix | global, info | eslint/radix | no |  |  |
| correctness/useValidForDirection | global, error | eslint/for-direction | no |  |  |
| correctness/useValidTypeof | global, error | eslint/valid-typeof | no |  |  |
| correctness/useYield | global, error | eslint/require-yield | no |  |  |
| performance/noAccumulatingSpread | global, warn | oxc/no-accumulating-spread | no |  |  |
| performance/noDynamicNamespaceImportAccess | global, warn | import/namespace (partial) | no |  | import/namespace flags computed namespace access but also checks names exist (needs resolution, can be noisier) |
| performance/useDomNodeTextContent | global, warn | unicorn/prefer-dom-node-text-content | no |  |  |
| security/noBlankTarget | global JS/TS + HTML, error | react/jsx-no-target-blank (partial) | no |  | JSX covered; the two HTML files Biome linted are not (section 1) |
| security/noGlobalEval | global, error | eslint/no-eval | no |  |  |
| security/noScriptUrl | global, error | react/jsx-no-script-url and flump/no-script-url | no |  | Biome checks JSX `href` values only (probed). jsx-no-script-url misses `{"javascript:..."}` and template forms; the local rule covers all three, case-insensitive |
| style/noDescendingSpecificity | global CSS, warn | no equivalent | no | nothing | CSS rule; Oxlint does not lint CSS (7 CSS files) |
| style/noNonNullAssertion | global, warn | typescript/no-non-null-assertion | no |  | 95 current warnings |
| style/useArrayLiterals | global, info | eslint/no-array-constructor | no |  |  |
| style/useConst | global, warn | eslint/prefer-const | no |  |  |
| style/useDeprecatedReason | global GraphQL (no files), warn | no equivalent | no | n/a | GraphQL rule; the repo has no .graphql files |
| style/useExponentiationOperator | global, info | eslint/prefer-exponentiation-operator | no |  |  |
| style/useExportType | global, warn | typescript/consistent-type-exports | yes: typescript/consistent-type-exports |  | Type-aware in Oxlint; syntactic in Biome |
| style/useImportType | global warn; off in apps/backend | typescript/consistent-type-imports (partial) | no |  | disallowTypeAnnotations false so import("x").T types are allowed as in Biome; Biome auto style also merges inline types, Oxlint does not enforce placement |
| style/useLiteralEnumMembers | global, warn | typescript/prefer-literal-enum-member | no |  | allowBitwiseExpressions matches Biome |
| style/useNodejsImportProtocol | global, info | unicorn/prefer-node-protocol | no |  |  |
| style/useShorthandFunctionType | global, info | typescript/prefer-function-type | no |  |  |
| style/useTemplate | global, info | eslint/prefer-template | no |  |  |
| suspicious/noAlert | global, error | eslint/no-alert | no |  | error by explicit biome.json setting |
| suspicious/noApproximativeNumericConstant | global, warn | oxc/approx-constant | no |  |  |
| suspicious/noAssignInExpressions | global, error | eslint/no-cond-assign and flump/no-assign-in-expressions | no |  | The local rule matches Biome: an assignment is allowed as a statement, an arrow body, a for init or update, or in a chain or sequence that is itself a statement |
| suspicious/noAsyncPromiseExecutor | global, error | eslint/no-async-promise-executor | no |  |  |
| suspicious/noBiomeFirstException | biome.json, error | no equivalent | no | n/a: drop | Checks biome.json itself, which goes away |
| suspicious/noCatchAssign | global, warn | eslint/no-ex-assign | no |  |  |
| suspicious/noClassAssign | global, error | eslint/no-class-assign | no |  |  |
| suspicious/noCommentText | global, error | react/jsx-no-comment-textnodes | no |  |  |
| suspicious/noCompareNegZero | global, error | eslint/no-compare-neg-zero | no |  |  |
| suspicious/noConfusingLabels | global, warn | eslint/no-labels | no |  | allowLoop true, allowSwitch false matches Biome (verified: Biome flags a labelled block) |
| suspicious/noConfusingVoidType | global, warn | typescript/no-invalid-void-type | no |  |  |
| suspicious/noConstEnum | global, warn | oxc/no-const-enum | no |  |  |
| suspicious/noControlCharactersInRegex | global, error | eslint/no-control-regex | no |  |  |
| suspicious/noDebugger | global, error | eslint/no-debugger | no |  |  |
| suspicious/noDeprecatedMediaType | global CSS, warn | no equivalent | no | nothing | CSS rule; Oxlint does not lint CSS (7 CSS files) |
| suspicious/noDocumentCookie | global, warn | unicorn/no-document-cookie | no |  |  |
| suspicious/noDoubleEquals | global, error | eslint/eqeqeq | no |  | null ignored, as Biome ignoreNull default |
| suspicious/noDuplicateAtImportRules | global CSS, error | no equivalent | no | nothing | CSS rule; Oxlint does not lint CSS (7 CSS files) |
| suspicious/noDuplicateCase | global, error | eslint/no-duplicate-case | no |  |  |
| suspicious/noDuplicateClassMembers | global, error | eslint/no-dupe-class-members | no |  |  |
| suspicious/noDuplicateCustomProperties | global CSS, error | no equivalent | no | nothing | CSS rule; Oxlint does not lint CSS (7 CSS files) |
| suspicious/noDuplicateElseIf | global, error | eslint/no-dupe-else-if | no |  |  |
| suspicious/noDuplicateEnumValues | global, warn | typescript/no-duplicate-enum-values | no |  |  |
| suspicious/noDuplicateFields | global GraphQL (no files), info | no equivalent | no | n/a | GraphQL rule; the repo has no .graphql files |
| suspicious/noDuplicateFontNames | global CSS, error | no equivalent | no | nothing | CSS rule; Oxlint does not lint CSS (7 CSS files) |
| suspicious/noDuplicateJsxProps | global, error | react/jsx-no-duplicate-props | no |  |  |
| suspicious/noDuplicateObjectKeys | global JS/TS + JSON, error | eslint/no-dupe-keys (partial) | no |  | JS/TS covered; the 125 tracked JSON files are checked by the new `scripts/check-json-duplicate-keys.ts` in check:laws (with a fixture test), since neither Oxlint, Oxfmt nor JSON.parse rejects a repeat |
| suspicious/noDuplicateParameters | global, error | no equivalent | no | tsc (TS2300) and the Oxc parser (duplicate parameters are a syntax error in strict-mode modules) | eslint/no-dupe-args is not in Oxlint |
| suspicious/noDuplicateProperties | global CSS, error | no equivalent | no | nothing | CSS rule; Oxlint does not lint CSS (7 CSS files) |
| suspicious/noDuplicateSelectorsKeyframeBlock | global CSS, error | no equivalent | no | nothing | CSS rule; Oxlint does not lint CSS (7 CSS files) |
| suspicious/noEmptyBlock | global CSS, warn | no equivalent | no | nothing | CSS rule; Oxlint does not lint CSS (7 CSS files) |
| suspicious/noEmptyInterface | global, error | typescript/no-empty-interface | no |  | allowSingleExtends matches Biome (3 false errors without it) |
| suspicious/noExtraNonNullAssertion | global, warn | typescript/no-extra-non-null-assertion | no |  |  |
| suspicious/noFallthroughSwitchClause | global, error | eslint/no-fallthrough | no |  |  |
| suspicious/noFunctionAssign | global, error | eslint/no-func-assign | no |  |  |
| suspicious/noGlobalAssign | global, error | eslint/no-global-assign | no |  |  |
| suspicious/noGlobalIsFinite | global, warn | unicorn/prefer-number-properties (partial) | no |  | Also flags global parseInt/parseFloat; NaN/Infinity checks turned off |
| suspicious/noGlobalIsNan | global, warn | unicorn/prefer-number-properties (partial) | no |  | Shares the rule above |
| suspicious/noImplicitAnyLet | global, error | no equivalent | no | tsc strict/noImplicitAny (partial: catches evolving-any lets only where the type cannot be inferred, TS7034/7005) |  |
| suspicious/noImportAssign | global, error | eslint/no-import-assign | no |  |  |
| suspicious/noImportantInKeyframe | global CSS, error | no equivalent | no | nothing | CSS rule; Oxlint does not lint CSS (7 CSS files) |
| suspicious/noIrregularWhitespace | global JS/TS + CSS, warn | eslint/no-irregular-whitespace (partial) | no |  | JS/TS covered; Biome also checked CSS |
| suspicious/noLabelVar | global, error | eslint/no-label-var | no |  |  |
| suspicious/noMisleadingCharacterClass | global, error | eslint/no-misleading-character-class | no |  |  |
| suspicious/noMisleadingInstantiator | global, error | typescript/no-misused-new | no |  |  |
| suspicious/noMisrefactoredShorthandAssign | global, error | oxc/misrefactored-assign-op | no |  |  |
| suspicious/noNonNullAssertedOptionalChain | global, error | typescript/no-non-null-asserted-optional-chain | no |  |  |
| suspicious/noOctalEscape | global, warn | no equivalent | no | tsc and the Oxc parser (octal escapes are a syntax error in strict-mode modules) | eslint/no-octal-escape is not in Oxlint |
| suspicious/noProto | global, warn | eslint/no-proto | no |  |  |
| suspicious/noPrototypeBuiltins | global, warn | eslint/no-prototype-builtins, eslint/prefer-object-has-own | no |  | Biome covers both foo.hasOwnProperty() and Object.prototype.hasOwnProperty.call() |
| suspicious/noQuickfixBiome | biome.json, info | no equivalent | no | n/a: drop | Checks biome.json itself, which goes away |
| suspicious/noRedeclare | global, error | no equivalent | no | tsc (TS2451/TS2300 redeclaration errors) | eslint/no-redeclare exists but is not usable: 154 false errors on the zod pattern const X = z.object(); type X = z.infer<typeof X>; left out of the config |
| suspicious/noRedundantUseStrict | global, warn | no equivalent | no | nothing | warn-level, never failed CI; ES modules are strict anyway |
| suspicious/noSelfCompare | global, error | eslint/no-self-compare | no |  |  |
| suspicious/noShadowRestrictedNames | global, error | eslint/no-shadow-restricted-names (partial) | no | tsc | Narrower: Oxlint covers NaN, Infinity, undefined, eval and arguments; Biome also flagged other globals (`escape` in scripts/vite-plus-imports.ts:30). Shadowing itself is harmless; using the shadowed builtin as the builtin fails tsc (TS2351, TS2349, TS2339, checked). Loss in scripts/ and tests, which no tsconfig checks |
| suspicious/noShorthandPropertyOverrides | global CSS, error | no equivalent | no | nothing | CSS rule; Oxlint does not lint CSS (7 CSS files) |
| suspicious/noSparseArray | global, error | eslint/no-sparse-arrays | no |  |  |
| suspicious/noSuspiciousSemicolonInJsx | global, warn | no equivalent | no | nothing | warn-level, never failed CI |
| suspicious/noTemplateCurlyInString | global, warn | eslint/no-template-curly-in-string | no |  | 58 current warnings |
| suspicious/noThenProperty | global, error | unicorn/no-thenable | no |  |  |
| suspicious/noTsIgnore | global, warn | typescript/ban-ts-comment | no |  | Options limited to @ts-ignore, as Biome |
| suspicious/noUnknownAtRules | global CSS, error; off for apps/marketing/src/index.css (the apps/web/src/index.css path in biome.json does not exist, so apps/web/app/index.css is linted) | no equivalent | no | nothing | CSS rule; Oxlint does not lint CSS (7 CSS files) |
| suspicious/noUnsafeDeclarationMerging | global, error | typescript/no-unsafe-declaration-merging | no |  |  |
| suspicious/noUnsafeNegation | global, error | eslint/no-unsafe-negation | no |  |  |
| suspicious/noUselessEscapeInString | global, warn | eslint/no-useless-escape | no |  | Same Oxlint rule as noUselessEscapeInRegex; set to warn, the higher of the two Biome severities (warn and info) |
| suspicious/noUselessRegexBackrefs | global, warn | eslint/no-useless-backreference | no |  |  |
| suspicious/noWith | global, error | eslint/no-with | no |  |  |
| suspicious/useAdjacentOverloadSignatures | global, warn | typescript/adjacent-overload-signatures | no |  |  |
| suspicious/useBiomeIgnoreFolder | biome.json, warn | no equivalent | no | n/a: drop | Checks biome.json itself, which goes away |
| suspicious/useDefaultSwitchClauseLast | global, warn | eslint/default-case-last | no |  |  |
| suspicious/useGetterReturn | global, error | eslint/getter-return | no |  |  |
| suspicious/useGoogleFontDisplay | global, warn | nextjs/google-font-display (partial) | no |  | Needs the nextjs plugin; checks <link> Google Font URLs in JSX like Biome; HTML files not covered |
| suspicious/useIsArray | global, warn | unicorn/no-instanceof-array | no |  |  |
| suspicious/useIterableCallbackReturn | global, error | eslint/array-callback-return | no |  | checkForEach true as Biome default |
| suspicious/useNamespaceKeyword | global, error | typescript/prefer-namespace-keyword | no |  |  |
| suspicious/noExplicitAny | apps/backend, error (global off) | typescript/no-explicit-any | no |  | Error in apps/backend as before; every other workspace counted by the check-explicit-any ratchet |
| correctness/noUnusedVariables | apps/backend, packages/{api-contract,banking,finance-engine,mcp,observability}, error (global off) | eslint/no-unused-vars | no |  | Biome defaults reproduced: _ prefix ignored, ignoreRestSiblings, caught errors reported (verified) |
| style/noRestrictedImports | apps/mobile/{app,src}/** (three overrides with different lists), error | eslint/no-restricted-imports | no |  | Messages, importNames and patterns carried across; plus react-native/* deep-import pattern (see noReactNativeDeepImports) |
| style/noRestrictedGlobals | apps/mobile/{app,src}/** except src/data, error | eslint/no-restricted-globals | no |  |  |
| suspicious/noConsole | apps/web/app/** except *.stories.* and *.test.*, error (allow warn, error) | eslint/no-console | no |  | allow warn and error |
| correctness/noChildrenProp | apps/web, apps/marketing, apps/mobile, packages/ui (react domain), error | react/no-children-prop | no |  |  |
| correctness/noComponentHookFactories | apps/web, apps/marketing, apps/mobile, packages/ui (react domain), error | flump/no-component-hook-factories | no |  | Local jsPlugin rule. Matches Biome on origin/main (0 findings each) and its fixtures: methods, `vi.mock` and `jest.mock` factories, and functions taking a PascalCase parameter (higher-order components) are exempt, hook-named object properties are not definitions |
| correctness/noJsxNamespace | apps/web, apps/marketing, apps/mobile, packages/ui (react domain), error | react/no-namespace | no |  |  |
| correctness/noRenderReturnValue | apps/web, apps/marketing, apps/mobile, packages/ui (react domain), error | react/no-render-return-value | no |  |  |
| correctness/useHookAtTopLevel | apps/web, apps/marketing, apps/mobile, packages/ui (react domain), error | react/rules-of-hooks (partial) | no |  | Noisier: flags hooks inside Storybook render functions that Biome accepted (about 5 new errors) |
| correctness/useJsxKeyInIterable | apps/web, apps/marketing, apps/mobile, packages/ui (react domain), error | react/jsx-key | no |  |  |
| correctness/useReactAsyncServerFunction | apps/web, apps/marketing, apps/mobile, packages/ui (react domain), error | no equivalent | no | nothing | No server functions in the repo (React Router, not RSC) |
| security/noDangerouslySetInnerHtmlWithChildren | apps/web, apps/marketing, apps/mobile, packages/ui (react domain), error | react/no-danger-with-children | no |  |  |
| suspicious/noReactStringRefs | apps/web, apps/marketing, apps/mobile, packages/ui (react domain), warn | react/no-string-refs | no |  |  |
| correctness/noReactNativeRawText | apps/mobile (reactNative domain), error | flump/no-react-native-raw-text | no |  | Local jsPlugin rule; text counts as inside Text when any ancestor is Text, Animated.Text or TSpan, as Biome |
| correctness/useReactNativePlatformComponents | apps/mobile (reactNative domain), error | flump/react-native-platform-components | no |  | Local jsPlugin rule |
| suspicious/noReactNativeDeepImports | apps/mobile (reactNative domain), error | eslint/no-restricted-imports | no |  | Reproduced with a "react-native/*" pattern in every apps/mobile override |
| suspicious/noDuplicateTestHooks | every workspace with Vitest or Jest tests, and scripts/ (test domain), error | jest/no-duplicate-hooks | no |  | On for every test file (`*.test.*`, `*.spec.*`, `__tests__`) at error; apps/e2e too, which Biome did not cover |
| suspicious/noExportsInTest | every workspace with Vitest or Jest tests, and scripts/ (test domain), error | jest/no-export | no |  | On for every test file (`*.test.*`, `*.spec.*`, `__tests__`) at error; apps/e2e too, which Biome did not cover |
| suspicious/noFocusedTests | every workspace with Vitest or Jest tests, and scripts/ (test domain), warn | jest/no-focused-tests | no |  | On for every test file (`*.test.*`, `*.spec.*`, `__tests__`) at warn; apps/e2e too, which Biome did not cover |
| suspicious/noIdenticalTestTitle | every workspace with Vitest or Jest tests, and scripts/ (test domain), warn | jest/no-identical-title | no |  | On for every test file (`*.test.*`, `*.spec.*`, `__tests__`) at warn; apps/e2e too, which Biome did not cover |
| correctness/noPlaywrightMissingAwait | apps/e2e (playwright domain), error | typescript/no-floating-promises (partial) | yes |  | Type-aware; catches the unawaited matcher but also every other floating promise in apps/e2e |
| correctness/usePlaywrightValidDescribeCallback | apps/e2e (playwright domain), error | flump/playwright-valid-describe-callback | no |  | Local jsPlugin rule: callback must be the last argument, a function, not async, with no parameters (Biome does not check return values) |
| suspicious/noUndeclaredEnvVars | files whose nearest package.json is the root (scripts/, .claude/ etc.; turborepo domain), warn | no equivalent | no | nothing | warn-level (22 current warnings), never failed CI; turbo env checks are separate |

Rules explicitly off in biome.json, still off in the Oxlint config: suspicious/noExplicitAny (global; on for backend), suspicious/noArrayIndexKey (react domain; Oxlint react/no-array-index-key), correctness/useExhaustiveDependencies (react domain; Oxlint react/exhaustive-deps), correctness/noUnusedVariables (global; on for backend and five packages), security/noDangerouslySetInnerHtml (react domain; Oxlint react/no-danger).

Domain rules that were not active: correctness/noPrivateImports (project domain needs opt-in; verified it does not fire), next, qwik, solid, vue, svelte, drizzle and astro domains (no trigger dependency). The test domain was on in every Vitest workspace on origin/main, which pins vitest by version (verified by running Biome on origin/main test files; section 2). The "not active" reading came from this branch's `catalog:` pins and was wrong. AGENTS.md law 17 held on origin/main, and now names the Oxlint rules that replace noFocusedTests: no-only-tests and jest/no-focused-tests on every test file.

Footnote, nursery domain rules (never enabled by the recommended preset, biome.json names none): types domain (noFloatingPromises, noMisusedPromises, noArrayDelete, noUnsafeUnaryMinus, noUselessTypeAssertion, useExhaustiveSwitchCases, useStringStartsEndsWith), test noReturnInTest, react noReactObjectTypeAsDefaultProp, playwright noPlaywrightUnsafeReferences, tanstackQuery rules, project noUnresolvedDefaultImport and useValidNamespaceImports, and the vue/svelte/astro/tailwind/biomePlugin/reactNative nursery rules.

## Suppressions

31 real `biome-ignore` comments (the 32nd grep hit, scripts/__fixtures__/pr-body/pr-890.json:3, is PR body text inside a JSON fixture, not a suppression). A search for other forms (`biome-ignore-all`, `biome-ignore-start/end`, `biome-ignore format`, block comments) found none outside docs.

| file:line | Biome rule | Oxlint replacement |
|---|---|---|
| scripts/run-expo-doctor.ts:129 | suspicious/noControlCharactersInRegex | eslint/no-control-regex |
| packages/ui/src/tools/ToolGuide/ToolGuide.tsx:80 | suspicious/noArrayIndexKey | drop: rule is off in biome.json (stale today) and not enabled in Oxlint |
| packages/ui/src/patterns/HeroFigure/HeroFigure.tsx:130 | a11y/useSemanticElements | jsx-a11y/prefer-tag-over-role |
| packages/ui/src/patterns/HeroFigure/HeroFigure.tsx:185 | a11y/useSemanticElements | jsx-a11y/prefer-tag-over-role |
| packages/ui/src/patterns/ResultBlock/ResultBlock.tsx:62 | a11y/useSemanticElements | jsx-a11y/prefer-tag-over-role |
| packages/ui/src/patterns/TopBar/TopBar.test.tsx:285 | a11y/noStaticElementInteractions | jsx-a11y/no-static-element-interactions (verified it fires at line 286) |
| packages/ui/src/primitives/CarouselDots/CarouselDots.tsx:48 | a11y/useSemanticElements | jsx-a11y/prefer-tag-over-role (JSX comment form {/* oxlint-disable-next-line ... */} verified) |
| packages/ui/src/primitives/Illustration/Illustration.documentShapes.tsx:39 | suspicious/noArrayIndexKey | drop: rule off (stale today) |
| packages/ui/src/primitives/Switch/Switch.tsx:51 | a11y/useAriaPropsForRole | jsx-a11y/role-has-required-aria-props (verified it fires at line 52) |
| packages/ui/src/primitives/CurrencyInput/useNumericText.ts:144 | correctness/useExhaustiveDependencies | drop: rule off (stale today) |
| packages/mcp/src/testing/fake-provider.ts:5 | complexity/noBannedTypes | typescript/ban-types |
| apps/web/app/features/settings/components/ProfileTab/ProfileTab.tsx:107 | correctness/useHookAtTopLevel | react/rules-of-hooks (react-hooks/rules-of-hooks also accepted; verified) |
| apps/web/app/features/settings/components/SettingsPage/SettingsPage.tsx:76 | correctness/useHookAtTopLevel | react/rules-of-hooks |
| apps/web/app/features/settings/components/DataTab/DataTab.tsx:37 | correctness/useHookAtTopLevel | react/rules-of-hooks |
| apps/web/app/features/snapshot/components/CheckInList/CheckInList.tsx:26 | correctness/useExhaustiveDependencies | drop: rule off (stale today) |
| apps/web/app/features/tax/components/CopyTaxYearModal/CopyTaxYearModal.tsx:362 | a11y/noNoninteractiveTabindex | jsx-a11y/no-noninteractive-tabindex (verified it fires at line 363) |
| apps/web/app/features/signed-out/components/SandboxBar/SandboxBar.tsx:24 | a11y/useSemanticElements | jsx-a11y/prefer-tag-over-role (role=note; confirm with --report-unused-disable-directives) |
| apps/web/app/utils/legalLinks.ts:32 | correctness/useHookAtTopLevel | react/rules-of-hooks |
| apps/web/app/components/navigation/AvatarMenu/AvatarMenu.tsx:89 | a11y/noStaticElementInteractions | jsx-a11y/no-static-element-interactions; Oxlint also reports jsx-a11y/interactive-supports-focus at line 90, so the replacement needs both rules |
| apps/web/app/services/api-proxy.server.ts:102 | suspicious/noControlCharactersInRegex | eslint/no-control-regex |
| apps/web/.storybook/react-router-mock.tsx:88 | correctness/useHookAtTopLevel | react/rules-of-hooks |
| apps/backend/test/contract/route-inventory.spec.ts:266 | suspicious/noTemplateCurlyInString | eslint/no-template-curly-in-string (warn-level; keep so the line stays quiet) |
| apps/backend/src/instrument.ts:6 | style/noCommonJs | drop: noCommonJs is not enabled (not in the recommended preset), stale today |
| apps/backend/src/config/typeorm.options.ts:32 | complexity/noBannedTypes | typescript/ban-types |
| apps/backend/src/observability/scrubbing-console-logger.ts:30 | suspicious/noControlCharactersInRegex | eslint/no-control-regex |
| apps/backend/src/entities/table-laws.spec.ts:35 | complexity/noBannedTypes | typescript/ban-types |
| apps/marketing/server/security.ts:78 | suspicious/noControlCharactersInRegex | eslint/no-control-regex |
| apps/marketing/src/components/Header/Header.test.tsx:10 | suspicious/noDocumentCookie | unicorn/no-document-cookie |
| apps/marketing/src/components/Header/Header.test.tsx:185 | suspicious/noDocumentCookie | unicorn/no-document-cookie |
| apps/marketing/src/components/Header/Header.test.tsx:265 | suspicious/noDocumentCookie | unicorn/no-document-cookie |
| apps/e2e/sweep/metrics.ts:194 | performance/useDomNodeTextContent | unicorn/prefer-dom-node-text-content |

## Rows covered by nothing

The six rules now in the local jsPlugin are no longer listed here. Accepted losses (section 1): the CSS rules, the two HTML files, the warn and info rules and useReactAsyncServerFunction.

- a11y/useGenericFontNames (global CSS, error)
- complexity/noFlatMapIdentity (global, info)
- complexity/noImportantStyles (global CSS, warn)
- complexity/noThisInStatic (global, warn)
- complexity/noUselessContinue (global, info)
- complexity/noUselessStringRaw (global, info)
- complexity/useSimpleNumberKeys (global, warn)
- correctness/noDuplicateAttributes (global HTML, error)
- correctness/noInvalidDirectionInLinearGradient (global CSS, error)
- correctness/noInvalidGridAreas (global CSS, error)
- correctness/noInvalidPositionAtImportRule (global CSS, error)
- correctness/noMissingVarFunction (global CSS, error)
- correctness/noUnknownFunction (global CSS, error)
- correctness/noUnknownMediaFeatureName (global CSS, error)
- correctness/noUnknownProperty (global CSS, error)
- correctness/noUnknownPseudoClass (global CSS, error)
- correctness/noUnknownPseudoElement (global CSS, error)
- correctness/noUnknownTypeSelector (global CSS, error)
- correctness/noUnknownUnit (global CSS, error)
- correctness/noUnmatchableAnbSelector (global CSS, error)
- style/noDescendingSpecificity (global CSS, warn)
- suspicious/noDeprecatedMediaType (global CSS, warn)
- suspicious/noDuplicateAtImportRules (global CSS, error)
- suspicious/noDuplicateCustomProperties (global CSS, error)
- suspicious/noDuplicateFontNames (global CSS, error)
- suspicious/noDuplicateProperties (global CSS, error)
- suspicious/noDuplicateSelectorsKeyframeBlock (global CSS, error)
- suspicious/noEmptyBlock (global CSS, warn)
- suspicious/noImportantInKeyframe (global CSS, error)
- suspicious/noRedundantUseStrict (global, warn)
- suspicious/noShorthandPropertyOverrides (global CSS, error)
- suspicious/noSuspiciousSemicolonInJsx (global, warn)
- suspicious/noUnknownAtRules (global CSS, error; off for apps/marketing/src/index.css (the apps/web/src/index.css path in biome.json does not exist, so apps/web/app/index.css is linted))
- correctness/useReactAsyncServerFunction (apps/web, apps/marketing, apps/mobile, packages/ui (react domain), error)
- suspicious/noUndeclaredEnvVars (files whose nearest package.json is the root (scripts/, .claude/ etc.; turborepo domain), warn)

## 5. Evidence for claims the checker could not verify

- **Rule list:** `oxlint --rules` prints nothing in 1.94, but `node_modules/.bun/oxlint@1.94.0+663ab8b4a45af1ac/node_modules/oxlint/bin/oxlint --rules -f json` lists 872 rules (`--version`: 1.94.0), the same list this table was built from. Every "no equivalent" row was checked against it.
- **.gitignore:** `vp lint` respects it. A file with `debugger` under `.verify/` and another under a `.vitest/` folder (both git-ignored) gave no finding; the same file outside them did.
- **Override options replace the base's:** with `no-restricted-imports` restricting `a` in an extended base, `b` at the top level gives only the `b` finding, and `c` in an override for `sub/**` gives only the `c` finding there. Options replace, they do not merge.
- **The jsPlugin against Biome:** Biome 2.6.9 with origin/main's biome.json, run on an export of origin/main, reports 0 findings for the eight rules; the plugin with the same scopes reports 0 too.

## 6. Group C outcome (after the hand fixes)

134 of 261 findings fixed by hand (122 code fixes, each behaviour change with a covering test). What is left follows the ruling: a fix that would change behaviour with no test on the line is ratcheted. Added to the ratchet: react/exhaustive-deps, react/purity, react/immutability, react/preserve-manual-memoization, react/static-components, quality/no-reflect-get, unicorn/no-useless-spread, unicorn/prefer-set-has, unicorn/prefer-structured-clone (the JSON round trips copy the wire format on purpose) and unicorn/prefer-top-level-await (CommonJS entries, and CLI entries a top-level await would block).

Two narrow overrides, each naming its files (signed, 3 Dec 2026):

- `eslint/no-undef` off for `apps/mobile/e2e/scripts/*.js`: Maestro's `runScript` injects `http`, `json` and each flow's `env:` names, which differ per flow.
- `typescript/no-require-imports` off for twelve named mobile files: Jest mock factories and setup, the CommonJS Jest and Metro configs, `__DEV__`-only screens, lazily loaded native modules, and the GrainLayer and OrbGroup styles, which `require` image assets for Metro to bundle.

`react/rules-of-hooks` stays on in story files, as Biome's useHookAtTopLevel did: its four findings, all `useState` inside a story's `render`, carry a per-line disable with that reason (coordinator ruling: no override).

`react/display-name` is disabled with a reason on three factory-returned functions (renderNavLink, rootLoaderRouter, a RouteErrorBoundary story): naming them would trip flump/no-component-hook-factories, the Biome rule.

## 7. Group A in practice (the scripted lint:fix)

Two group A rules have fixes that are not safe, found by reading the fix diff and the bundle comparison:

- `unicorn/catch-error-name` renamed a shorthand `{ cause }` to `{ error }` (seven places, dropping an error's cause) and can shadow an outer `error`.
- `unicorn/prefer-dom-node-append` turned `const el = parent.appendChild(child)` into `append`, which returns undefined (six test sites).

Both are ratcheted instead. `vp lint --fix` on the repo config also applies the fixes of every other enabled rule, warnings included, and `typescript/prefer-optional-chain` turned `typeof window === "undefined" || typeof window.sessionStorage === "undefined"` into `window?.sessionStorage === undefined`, which throws on the server. So `bun run lint:fix` (`scripts/lint-fix.ts`, with a test) fixes with a temporary config holding only the eleven safe group A rules at the base's settings, repeats until a pass changes nothing, then formats.

Bundle comparison, before and after the scripted commit (web, marketing and backend built with `--force`): the same chunks on both sides. Every remaining difference is one of: `replace(/x/g, ...)` to `replaceAll`, escaped strings to `String.raw`, `utf-8` to `utf8`, hex escapes to unicode escapes, `return void 0` to `return` inside a block `curly` added, and the manifest version hash. Backend JavaScript is identical after esbuild normalisation apart from `replaceAll`, every call of which takes a global regex or a string (checked); its declaration files differ only in array type spelling and type import style.

Also: `eslint/prefer-arrow-callback` now carries the base's `allowNamedFunctions: true`. Our line had replaced the option, which made it stricter than Biome's useArrowFunction (which skips named function expressions, checked with Biome).
