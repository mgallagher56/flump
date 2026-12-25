# Advice boundary policy (E29-T1)

> **APPROVED by the owner on 2026-11-13. Not legal advice.**
> Version 1.0, 2026-11-13 (drafted by an agent as v0.1 on 2026-11-12). v1.2, 2026-12-21 ("Countries outside the UK"): agent-drafted, approved by the owner on 2026-12-21. v1.3, 2026-12-22 (Child Benefit, childcare help and statutory leave pay): agent-drafted, ruled by `fable-decider`, approved by the owner on 2026-12-22. v1.5, 2026-12-22 (Help with living costs on Budget): agent-drafted, ruled by `fable-decider`, approved by the owner on 2026-12-22. v1.6, 2026-12-22 (Where to get help with money): agent-drafted, ruled by `fable-decider`, approved by the owner on 2026-12-22. v1.7, 2026-12-24 (Plan a change), v1.8, 2026-12-24 (New hours or a new job, and Moving home) and v1.9, 2026-12-24 (Having a child): agent-drafted, ruled by `fable-decider`, approved by the owner on 2026-12-24. v1.10, 2026-12-24 (the order of a person's own goals): agent-drafted, approved by the owner on 2026-12-24. v1.4, 2026-12-25 (Things you could try): agent-drafted, ruled by `fable-decider`, approved by the owner on 2026-12-25. v1.11, 2026-12-25 (Going self-employed): agent-drafted, ruled by `fable-decider`, NOT yet approved by the owner. v1.12, 2026-12-25 (Your next few years): agent-drafted, ruled by `fable-decider`, NOT yet approved by the owner. A later solicitor view (E29b) may supersede this document.

This is the single numbered rule set for how Flump words and presents anything that could be read as a personal recommendation. The advice-language guard (E29-T3), the MCP output policy (E29-T6), the E25 tax copy, the E26 tools and every copy review cite these rules by id (R1 to R8) instead of inventing ad-hoc wording.

The rules are deliberately stricter than the likely legal line. Loosening a rule later is cheap. Walking back a shipped nudge is not.

**Status of the rules.** The owner approved this policy on 2026-11-13 (v1.0) and the v1.1 amendment (budget ideas) on 2026-12-20 and the v1.2 amendment (countries outside the UK) on 2026-12-21 and the v1.3 amendment (Child Benefit, childcare help and statutory leave pay) and the v1.5 (Help with living costs on Budget) and v1.6 (Where to get help with money) amendments on 2026-12-22 and the v1.7 (Plan a change), v1.8 (New hours or a new job, and Moving home), v1.9 (Having a child) and v1.10 (the order of a person's own goals) amendments on 2026-12-24 and the v1.4 (Things you could try) amendment on 2026-12-25; sign-off is recorded in the table at the end. The v1.11 (Going self-employed) and v1.12 (Your next few years) amendments await the owner's approval, and the `plans` switch stays off until then. The rules are the working standard for agents. A solicitor view (E29b) may supersede them later.

**Scope.** Every surface that shows a computed result or explanatory text to a user: `apps/web`, `apps/marketing`, `packages/ui`, `packages/finance-engine` (strings that flow into the UI, the context pack and MCP), `packages/mcp` (tool descriptions, prompts, results), the AI context pack, emails and any future agent. Tax-rule explanations are in scope for R2 and R6 treated here as in scope for wording, pending E29b, because the wording reaches the same reader.

**Line references** below were checked against `origin/main` at `5cfe3ef0` on 2026-11-12. They will drift. The T3 guard allow-list (once it lands) is the live source of truth, and `advice-copy-inventory.md` (T2) is the dated snapshot.

## Rule summary

| Id  | Rule                                                             | Short form                                                                                          |
| --- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| R1  | Guidance framing                                                 | Show the user's own figures, neutrally, options side by side                                        |
| R2  | No personal recommendations or imperatives                       | No "you should", "we recommend", "best", "optimal", "move/invest/put your ... into"                 |
| R3  | No product types with qualitative judgements, no named providers | No "top-tier Cash ISA", no brand names                                                              |
| R4  | No segment-based nudges                                          | A computed segment may only pick default modules, never action text, a call to action or priorities |
| R5  | No one-click data-changing action prompted by a computed outcome | "Model this" pre-fills a what-if and never saves                                                    |
| R6  | Required notices                                                 | `ProjectionNotice`, the MCP notice, "unverified" on tax outputs                                     |
| R7  | MCP output policy                                                | Same language rules for tool results, descriptions and prompts, machine-checked                     |
| R8  | Allowed vocabulary                                               | Narrow, explicit exceptions                                                                         |

## R1. Guidance framing

**Rule.** Show results computed from the user's own figures, neutrally, with the alternatives side by side and the same weight. State what the number is and the assumptions behind it. Do not rank the alternatives for the user and do not tell them which to take.

Neutral means the copy would read the same if the result were reversed. Both outcomes are described with the same verbs and the same tone.

**Before and after.**

| Before (source)                                                                                                         | After                                                                                                                                   |
| ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/finance-engine/src/ai-context-pack.ts:367` renders `Recommendation: CONSIDER_OVERPAYING` for the student loan | "Projected outcome: balance repaid before write-off" or "Projected outcome: balance written off first", with the assumptions listed     |
| `apps/web/app/routes/tools.$slug.tsx:94` "Should you overpay your UK mortgage or invest ...?"                           | "Compare interest saved by overpaying a mortgage with a projected investment return over 5 to 25 years, using your own figures."        |
| `apps/web/app/components/debt/PayoffStrategySwitcher.tsx:303` "Mathematically optimal" next to Avalanche                | "Pays the highest interest rate first. Total interest: £X. Debt-free date: DD Month YYYY." Show the Snowball card with the same fields. |

## R2. No personal recommendations or imperatives

**Rule.** No personal recommendation or imperative about investments, pensions, mortgages, savings or debt. The following are banned in any user-visible or model-visible string, whatever the surrounding sentence:

- "you should", "we recommend", "recommended", "recommendation" (as advice)
- "best option", "best choice", "best strategy", "best product", "best deal", "best move"
- "optimal", "optimise your pension / ISA / savings / wealth / tax"
- "maximise" as a goal for the user
- "actionable" (as in "actionable optimisation")
- an instruction of the form "move / put / invest / switch ... into an ISA / SIPP / pension / savings account"
- "highest-impact" or "top-impact" actions

Replace the instruction with a statement of fact about the user's figures, in the third person or passive voice.

**Before and after.**

| Before (source)                                                                                                                                            | After                                                                                                |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `packages/finance-engine/src/health-score.ts:59-61` "Prioritize high-interest cards and overdrafts with Avalanche strategy to eliminate interest burn."    | "£X of unsecured debt is at an APR above 20%."                                                       |
| `packages/finance-engine/src/health-score.ts:166` "Maximize remaining £20,000 UK ISA allowance before 5 April."                                            | "£X of this tax year's £20,000 ISA allowance is unused. The allowance resets on 6 April."            |
| `packages/finance-engine/src/health-score.ts:174-176` "Sacrifice £X into pension to reclaim your £12,570 personal allowance."                              | "Adjusted net income is £X, in the £100,000 to £125,140 band where the personal allowance tapers."   |
| Former MCP prompt, deleted in #637 (was `packages/mcp/src/prompts/uk-advisor.prompts.ts:28`) "Recommend the top 3 highest-impact mathematical actions ..." | "Summarise the three largest figures in my net worth, runway and debt, and state the assumptions."   |
| `apps/web/app/routes/tools.$slug.tsx:279` "Find out whether you should ever make voluntary overpayments ..."                                               | "See how a Plan 1, 2, 4 or 5 student loan balance develops with and without voluntary overpayments." |

## R3. No product types with qualitative judgements, and no named providers

**Rule.** Do not attach a quality or ranking word to a product type ("top-tier", "high-yield", "best-buy", "low-yielding"). Do not name any provider, brand, fund or platform as a suggestion. Neutral product names used to describe an input the user entered, or a legal wrapper that the rule itself defines, are fine ("Cash ISA", "workplace pension"). A provider name is allowed only where the user has connected or entered that provider themselves (for example a bank connection card), and never in advice-shaped copy.

**Before and after.**

| Before (source)                                                                                                                                     | After                                                                                                                                                                   |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/finance-engine/src/health-score.ts:137-138` "Move low-yielding current account cash to a top-tier Cash ISA or high-yield notice account." | "Liquid savings earn 1.2% AER on this account. The figure comes from the rate you entered."                                                                             |
| `apps/web/app/components/dialogs/addEditAccountsDialog/AddEditAccountsDialog.tsx:51` "Invest, Stocks ISA & CFD sync"                                | Reword to describe the connection ("Syncs a Trading 212 account's cash balance") and drop the product promotion. Name only because it is an integration the user picks. |

**Exception: MoneyHelper debt advice (owner decision, 2026-11-13, E31; wording changed by the owner, 2026-12-23).** The debt page shows one neutral line, "Free debt help is available from MoneyHelper", linking to MoneyHelper's debt advice locator with an external-link cue (`apps/web/app/features/debt/components/DebtHelpLink`). Conditions:

- MoneyHelper is the only named service. No other debt-advice provider, charity or commercial firm is named anywhere, except on the page "Where to get help with money" below.
- Every user sees the same line in the same place, with or without debts. It is never triggered, moved, reworded or emphasised by balances, arrears, missed payments, APRs or any other signal (R4). The component takes no props so it cannot be.
- The wording is a factual signpost, not a recommendation (R2) and not a judgement (copy guide 2.3, `docs/copy/COPY-GUIDE.md`).

**Exception: MoneyHelper pension guidance (owner decision RD11, 2026-11-17; wording changed by the owner, 2026-12-23).** The Retirement page (`/app/retirement`) shows one quiet note, "MoneyHelper offers free guidance on pensions, backed by the government.", followed by the link "Pension guidance from MoneyHelper" to MoneyHelper's pensions and retirement page, opening in a new tab (`apps/web/app/features/retirement/components/MoneyHelperGuidance`). Conditions:

- MoneyHelper is the only named service on the Retirement page. No pension provider, adviser, platform or other guidance service is named.
- Every user sees the same note in the same place, whatever their pots, contributions or projection. It is never conditional, and never triggered, moved, reworded or emphasised by any figure or signal (R4). The component takes no props so it cannot be.
- It is a muted note with an ordinary text link: not a button, card or banner, and not styled as a call to action.
- It never says or implies that the person should seek guidance because of their numbers. It is a factual signpost, not a recommendation (R2) and not a judgement (copy guide 2.3).

These two MoneyHelper lines and the page "Where to get help with money" below are the only named-service exceptions to R3.

**Universal Credit and other benefits (owner decision, 2026-11-13, E31; changed in part 2026-12-22).** Flump does not model benefits, apart from the three in the next paragraph. If a surface mentions any other, Universal Credit included, it signposts only, with no eligibility or amount estimate.

**Child Benefit, childcare help and statutory leave pay (owner decision, 2026-12-22).** Flump may estimate these three, and may save the number of children Child Benefit is paid for. No names or ages are kept, and Flump never says who qualifies. The owner decided that much. The working conditions below were drafted by an agent and ruled by `fable-decider` on 22 December 2026. The owner approved them the same day (v1.3):

- The amount is worked out from what the person says they get and the published UK rates. Beside the figures, always in view and not behind a control, the surface says that Flump does not check whether they qualify. It never says or implies that they do, or that they are missing out.
- Rates, income limits and who pays a charge are stated as facts, the same for every reader (R2). Nothing says what to do about them: not to claim or stop claiming, pay into a pension, change hours or time their leave. A rule about how a benefit is claimed or paid may be stated once, in the working, the same for every reader whatever their figures, and with both sides of it given.
- A line about who pays a charge says "partner", as the law does (ITEPA 2003 s.681G). It never says that a member of a household pays it without that condition.
- The estimate sits in the same place for every UK user. It is never opened, moved, reworded or pointed to because of the person's income, children or any other signal (R4), and it carries the "Unverified estimate" notice (R6).
- The number of children is saved only when the person chooses Save, and is the only thing saved. Anything else an estimate needs, such as a child's age, a due date, hours or who claims, stays in the session unless the owner decides otherwise.
- The saved number is read only by the Child Benefit section. Take-home pay, Home, cards, prompts, emails, the household, AI connections and AI answers never read it.
- UK only (see "Countries outside the UK").

**Help with living costs on Budget (owner decision, 2026-12-22).** The Budget page shows one quiet note, "Help with living costs", above the MoneyHelper debt line: a fixed sentence, a fixed list of GOV.UK links and a link to the money guide of the same name (`LivingCostsHelp`, words in `packages/copy/src/livingCosts.ts`). The owner approved the wording, the list of links and a policy line allowing them the same day (v1.5). The working conditions below were drafted by an agent and ruled by `fable-decider`:

- Every UK user sees the same note in the same place, with any budget or none. It is never triggered, moved, reworded, emphasised or hidden by a short budget, income, benefits typed in, or any other signal (R4). It takes no figures.
- It names GOV.UK only. No charity, calculator provider or firm is named. The MoneyHelper line below it is unchanged and stays last.
- It never says or implies that the person qualifies or is missing out, and it says Flump does not check. No amounts, thresholds or figures.
- The note counts nothing: no view, no press. The guide counts a visit as it does from anywhere, without saying where it came from. No other surface repeats or reads the note.
- The list of links is the owner's. UK only.

**Where to get help with money (owner decision, 2026-12-22).** One public page may name public bodies and registered charities that give free help with money: web `/learn/help` and the phone's Where to get help with money (words in `packages/copy/src/moneyHelp.ts`). The owner approved the page, its list and naming debt charities besides MoneyHelper on that page only (v1.6). The working conditions below were drafted by an agent and ruled by `fable-decider`:

- **Who can be listed.** A UK public body or a registered charity whose help is free, that sells nothing and arranges no paid product, and whose nations can be stated. No firm is named, though a listed government page may itself lead to one. No payment, referral or tracking link.
- **Whose list it is.** Each name is approved by the owner. Removing a dead or changed entry needs no approval; adding one does.
- **Kept to one page.** Charities are named there and nowhere else. The Debt, Retirement and Budget lines are unchanged.
- **The same for every reader (R4).** It reads no figures and checks no eligibility. It is never opened, moved, reworded or pointed to because of a balance, a short budget or any other signal. The links to it sit in the menu, at the foot of every money guide and in the public footers, the same for everyone. It is not in cards, emails, notifications, AI answers or AI connections.
- **Plain facts (R2).** Each entry says what it is, who runs it and which nations it covers. Entries and topics are in alphabetical order, so none is featured. The page says where it has gaps.
- **Kept true.** Every link is opened and read before release and each quarter, and the page shows the month.
- **UK only.** The menu row is hidden outside the UK, as for the money guides. No presses are counted.

## R4. No segment-based nudges

**Rule.** A computed segment (lifecycle stage, persona, income band, debt status) may only choose **which modules or widgets show by default**. It never selects:

- action text,
- a call to action,
- a priority order of what to do next, or
- a headline that frames the user's situation as a stage to be moved through.

CoachCard content is limited to app-housekeeping tasks, such as "add an APR to this debt" or "set your region". It never suggests a financial action.

The basis is the targeted support boundary: the FCA regime for targeted support went live on 6 April 2026, and segment-driven suggestions are the thing it regulates. This is a working assumption pending the E29b view.

**The order of a person's own goals (owner decision, 2026-12-24).** A person may save the order of their own goals. Flump never sets, sorts or suggests one. The order is the person's own choice, not a priority Flump computes, so the third line of the list above still stands. In practice:

- The order starts empty. The goals and debts not in it are listed as Flump holds them, never by rate, size or date.
- The same words and the same controls show for everyone. Nothing depends on a segment.
- An order being tried is set beside the saved one as months only, "earlier" and "later" alike, with no better or worse order, no interest saved and no total.
- Nothing is saved until the person presses "Keep this order", and saving it moves no money and changes no payment.

The internal stage enums (`packages/finance-engine/src/types.ts:2-4`) are stored data and may remain, used only for layout defaults (decision E29 OD2, option A).

**Before and after.**

| Before (source)                                                                                                                                         | After                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `packages/finance-engine/src/health-score.ts:317` subline "Amplify compound wealth, optimize pensions, and eliminate mortgage interest." (stage 3 copy) | "No unsecured debt" as a factual label, with no subline                                                                |
| `apps/web/app/components/dashboard/HomeDashboard.tsx:524` hero "Stage 1: Stabilize & Clear"                                                             | Show the figure (unsecured debt total) with a neutral label. No stage title and no action.                             |
| A stage-3 user sees a "Boost your pension" card by default                                                                                              | Stage 3 users see the pension and tax modules in the default layout. The module's content is identical for every user. |

## R5. No one-click data-changing action prompted by a computed outcome

**Rule.** A computed outcome may offer to **model** a figure. It must never offer to **apply** one. A button prompted by a result ("Model this contribution") pre-fills a what-if form and changes nothing stored. Saving is a separate, deliberate step by the user in the normal edit flow. No computed outcome opens a confirmation dialog that saves.

This is decision E29 OD1, option A.

**Before and after.**

| Before (source)                                                                                                                                                                                                                      | After                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/app/containers/pension/PensionContainer.tsx:455-457` button "Reclaim Allowance (SIPP £X) →" whose handler `handleOptimizeTaxTrap` (`:366-376`) calls `handleSyncContributions` and **saves a new contribution percentage** | Button "Model this contribution". It pre-fills the what-if with £X, and nothing is saved. A test asserts `handleSyncContributions` is not called. |
| `PensionContainer.tsx:447-452` "Actionable optimisation: Increase pension contributions or make a SIPP contribution of £X to recover ..."                                                                                            | "Adjusted net income above £100,000 reduces the personal allowance. A contribution of £X would bring it to £100,000 in this estimate."            |

**Plan a change (owner decision, 2026-12-24).** A saved plan may show the person's own figures beside the same figures with changes they typed: a big cost, lower pay, income that stops, a cost that goes up, and a line added, changed or stopped. A plan changes no saved budget line. "Use in my budget" opens the normal Budget form filled in and unsaved. The working conditions below were drafted by an agent and ruled by `fable-decider` on 24 December 2026. The owner approved them the same day (v1.7):

- The savings balance shows on both sides, in the same words and order. It never shows below £0. No red, no warning, and none of "run out", "overdraft", "borrow", "only" or "low". Nothing says where extra money would come from.
- "If my income stopped" fills nothing in. No "months of cover" or "runway", no breathing room figure, and no link to a help page.
- "A spell of lower pay" starts empty and names no reason, such as leave, sickness or redundancy. It does not link to the leave pay estimate.
- "A big cost" lists "In one go" first and "Some now and the rest monthly" second, with neither picked. Everything is typed. No interest, APR or fee, and none of "loan", "credit", "finance", "borrow", "interest-free" or "0%". A difference is a plain fact, never "cheaper", "better" or "costs you".
- "If a cost went up" starts with the amount and the percentage both empty. No example figures and no inflation figure.
- "Illustration" is the first label of every "With this plan" part, on reopened plans too. A list that shows a figure carries the guidance line as well.
- The free limit line shows only when Save is pressed at the limit, by the Save button and outside the result.

Outside "Having a child", linking a plan to the leave pay estimate and naming a benefit each need a new owner decision. So does naming sick pay or insurance in any plan.

**New hours or a new job, and Moving home (owner decision, 2026-12-24).** A plan may work out take-home pay from new hours or new pay, and property tax and a mortgage payment from what the person types. The conditions were drafted by an agent and ruled by `fable-decider` on 24 December 2026. The owner approved them the same day (v1.8):

- Both forms start empty with nothing picked, the lines that stop included.
- "Now" and "New pay" show the same lines in the same order, whatever the figures. No threshold, band or charge is pointed out. Nothing says what to do about pension, hours or loans.
- "New hours or a new job" asks for no reason and uses none of "part-time", "leave", "sickness", "redundancy" or "retire". It reads no saved number of children.
- "A spell of lower pay" is unchanged and does not link to it.
- Hours, salary, price, rate, years and the first-time buyer answer are not kept.
- Outside the UK no UK rule or figure shows.
- The line to the Retirement page is the same words in the same place for everyone. It carries no figure and shows only while `retirementLowerPay` is open.
- "Moving home" suggests no rate, term or deposit, and names no lender or product. It never ranks rent and buy.
- Mortgage words are allowed in "Moving home" only.
- The unverified sentence sits beside every take-home and property tax figure. The mortgage notice sits beside a payment worked out from a rate.

**Having a child (owner decision, 2026-12-24).** A plan may use the leave pay and Child Benefit estimates. It keeps the monthly amounts and never the type of leave or a due date. The conditions were drafted by an agent and ruled by `fable-decider` on 24 December 2026. The owner approved them the same day (v1.9):

- The form starts empty with nothing picked. Every sum is worked out on the device.
- It reads no saved number of children and no household figure.
- Only the monthly amounts are kept. The type of leave, the weeks, the salary, the number of children and any date other than a line's months are not. The form says so at the top.
- No line name says "maternity", "paternity", "adoption", "baby" or "leave".
- The number of children never changes leave pay. No type of leave is blocked, and nothing says who can get it.
- The High Income Child Benefit Charge is not taken off, and the form says so beside the figure.
- "Who can get it is not checked" and the unverified sentence sit beside every leave pay and Child Benefit figure. The assumptions and the working open from there.
- Announced rates that are not yet law, and rates carried on past the last known year, are named as such.
- "A spell of lower pay" and "New hours or a new job" do not link to it.
- Outside the UK no UK rule, benefit or type of leave shows. Pay and money for children are typed.

**Going self-employed (awaiting the owner's approval).** A plan may estimate Income Tax and National Insurance on profit the person types, and show the tax leaving in the months it is due. The conditions were drafted by an agent and ruled by `fable-decider` on 25 December 2026. **The owner has not approved them yet (v1.11).** The `plans` switch stays off until the owner does:

- The form starts empty with nothing picked, the pay that stops included. Every sum is worked out on the device.
- Nothing says whether going self-employed is wise. The form shows no difference from the pay that stops.
- It asks for no reason. It uses none of "better off", "worse off", "afford", "worth", "risk", "safe", "redundancy", "quit" or "limited company".
- Every year shows the same lines in the same order, whatever the figures. No threshold, band or allowance is pointed out because of a figure. The payments on account rule is stated once in the assumptions, the same for everyone.
- No registration deadline, filing date, VAT rule or Making Tax Digital rule is worked out or shown.
- No benefit is named or worked out. The form says that other income and other tax charges are left out.
- Student loan repayments are left out. The form says so beside the figures, in the same words for everyone.
- Job pay and tax already taken are typed. The form reads the saved country and tax region to pick the rates. It reads no saved pay, no saved loan plan and no household figure.
- The amount to set aside is a figure in the form only. It is never saved and never called a target.
- It names no account or product. It does not link to the tax pot, the Self Assessment page or Invoicing.
- One year's rates are used for every year, and the form names that year. Announced rates are named as such.
- Where the region's rates for that year are not published, the form shows the engine's notice and no figure.
- Only the lines are kept. Job pay, tax typed and yearly profit are not. The form says so at the top.
- The lines are named "New work" and "Self Assessment tax". No line name says why the work changed.
- "Illustration" is the first label of the form's figures. The unverified sentence sits in view beside every tax, set aside and payment figure.
- The working and the year of the rates show beside the figures. The assumptions open from there and are the same for everyone.
- Tax due after the plan's last month is not saved. The form says so and shows the first such payment.
- A repayment is never shown as money coming in.
- Outside the UK the starter is not shown.
- Other starters do not link to it. It is never opened, moved or pointed to because of a saved figure.

**Your next few years (awaiting the owner's approval).** The Plan a change page may list, in date order, dates Flump already has. The conditions were drafted by an agent and ruled by `fable-decider` on 25 December 2026. **The owner has not approved them yet (v1.12).** The `plans` switch stays off until the owner does:

- The list holds only these: budget line start and end months, one-off and yearly bill months, one-off money in, fixed rate end months, savings goal months, card, loan and mortgage paid-off months and one picked plan's changes.
- No amount, balance, rate or payment of the person's shows in any row, label or note. The one rate shown is the assumed APR after a 0% deal, as the Debt page states it.
- Every worked-out month carries "Estimate" as its first label. Every plan row carries "Illustration". The guidance line shows whenever the list shows.
- A worked-out month is the one its own page shows, except a mortgage's, which is this month plus the years left saved. The list does no other sum.
- No past month shows. Nothing is called late, behind, on track, overdue, due soon, early or missed. No row has a colour, icon or mark that another row of its kind lacks.
- A goal's own month and a "Paid off by" month never show, so no estimate sits beside a date the person set.
- The order is date, then the fixed order above. Nothing is ranked, counted or summed up, and no row says how long is left.
- Rows say what happens in that month and nothing about what to do. They use none of "should", "consider", "remortgage", "switch", "overpay", "deal", "renew" or "in time".
- A fixed rate row says only that the rate ends. It shows the account's own name and names no other lender, product, rate or comparison. It links only to the Mortgage page.
- No children's accounts, no child's goal and no date about a child show, apart from a picked plan's own lines, under their saved names. The list reads no saved number of children.
- No 0% end date, student loan date or tax date shows, apart from a picked plan's own lines, under their saved names.
- No plan is picked for the person. The choice is not kept.
- Each row links to its own page and opens nothing filled in. Nothing can be saved from the list.
- The assumption sentences are fixed and show beside the list.
- It is never pushed: no notification, badge, email, Home card or check-in link. Views and presses are not counted.
- The Flump Plus line is the same for everyone, shows no figure or count of dates, and never says that Plus saves money.
- It stays out of AI tools, AI questions and analytics.

**Things you could try (owner decision, 2026-12-25).** The year plan may show one fixed, unranked list of what-if options about day-to-day spending, money coming in and the amount set aside each month, the same for every person. R2, R3, R4 and R5 apply in full. The five options are a different amount for one cost, a pause on one cost, a different amount set aside each month, a one-off cost in a different month, and extra money coming in. The list is part of Flump Plus. The owner approved the first line on 22 December 2026. The conditions and the words "money coming in" were ruled by `fable-decider` on 24 December 2026, and the owner approved them on 25 December 2026 (v1.4):

- Every person sees the same section, last on the Year plan. The rows, their order and their words are the same, and no row shows a figure.
- Nothing is ranked, sorted, picked or filled in. Pickers follow the budget's own order, and nothing refers to the largest line.
- The cost pickers leave out Essential, debt and savings lines, lines filled in from a debt account or home details, and names with a listed word.
- The savings picker shows the person's own savings lines. It leaves out names with a listed word and lines paying into an ISA, a pension or an investment account.
- A form with no fitting line says "No line in your budget fits this." The row on the Year plan stays the same.
- The result is labelled "Illustration" and uses the fixed sentences. It never says "save", and set aside and left over are never merged.
- A change to the amount set aside shows left over as well. A short side is stated plainly, with no difference, colour or judgement word.
- Nothing saves by itself. The only way into the budget is "Use in my budget", from a saved plan.
- It is never pushed. There is no notification, badge, email or check-in link, and presses on a row are not counted.
- The Flump Plus line and note are the same for everyone. They show no figure and never say that Plus saves money.

Listed words: debt, loan, credit card, store card, overdraft, finance, hire purchase, BNPL, buy now pay later, repayment, arrears, mortgage, borrowing, pension, SIPP, ISA, LISA, invest, stocks, shares, insurance and assurance, with their plurals and other forms (`packages/finance-engine/src/plan-try.ts`).

## R6. Required notices

**Rule.** Each surface carries its notice, from one canonical source once `disclaimers.ts` exists (E29-T7). Until then use the existing wording.

| Surface                                                                                            | Notice                                                           | Source today                                                                                                 |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Any projection surface (debt, mortgage, pension, savings, tax, budget runway, sandbox, tool pages) | `ProjectionNotice`                                               | `packages/ui/src/patterns/ProjectionNotice/ProjectionNotice.tsx` (`PROJECTION_NOTICE_TEXT`, interim wording) |
| Every MCP tool result                                                                              | A `notice` string, `MCP_NOTICE`                                  | Planned in E29-T7, carried by the E17-N8 envelope                                                            |
| Every tax output (UI and MCP)                                                                      | The word "unverified" until the tax vectors are signed off       | E17 decision D4-B; E25 sign-off                                                                              |
| Friends beta                                                                                       | `BETA_NOTICE`: guidance and calculations, not advice, unreviewed | Planned in E29-T7                                                                                            |

Owner decision, 19 December 2026: on projection surfaces the always-visible part of `ProjectionNotice` is `PROJECTION_NOTICE_SHORT` ("Guidance, not advice.") with a page's `lead` or override shown in full; the rest of `PROJECTION_NOTICE` is unchanged and shown inline by one tap on "About these estimates". The short line is never hidden, collapsed or reworded.

Owner decision, 20 December 2026 (Home and Self Assessment): a tax lead may sit behind its badge. The "Unverified estimate" badge stays visible and opens the tax sentence (`DELTA_PANEL_COPY.unverifiedBanner`) word for word in a popover; "Guidance, not advice." and "About these estimates" stay visible beside it. On Income the hero's tag reads "Estimated", and the page keeps the full unverified sentence in its notice. Signed by `fable-decider`, 21 December 2026.

Owner decision, 20 December 2026, in the owner's words: "shorten \"Unverified estimate\" or put it behind a tooltip". Scope: the marketing site's short sample tools only (`PayRiseTeaser`, the self-employed example in the Income page's set piece, `JourneySample`, and, by the owner's answer of 21 December 2026 ("Yes, short label with info tip"), the home page's ballpark figures, `HomeWhereYouStand`). By the owner's answer of 24 December 2026 ("Yes, the short label"), the scope also covers the marketing site's fixed example pictures of tax figures: the `AreaCharts` cards for a month's pay, Child Benefit kept after the charge and this tax year's allowances, `WaysOfWorking` and `SelfEmployedPage`. All of these use `UnverifiedLabel`. There the label "Unverified estimate" (`DELTA_PANEL_COPY.unverifiedBadge`) is always visible, and the fixed sentences of `DELTA_PANEL_COPY.unverifiedBanner` after it are unchanged and one tap away in the info tip beside the label. The label is never hidden or reworded, and the sentences are never edited or dropped. Every other tax output, in the app, the marketing site's full calculators and MCP, keeps the full notice.

Notices state facts about the service. They never state regulatory status. Statements about FCA authorisation are owner-only wording (E7) and are held by the claims guard.

A notice never excuses a rule break. Copy that breaks R2 stays broken beside a notice.

## R7. MCP output policy

**Rule.** MCP is the same product reaching the user through a third-party model, so every tool **result**, **description** and **prompt** obeys R1 to R6. In addition:

- Result keys must not be advice-shaped: `recommendation`, `recommendedX`, `favoursOption` and `favorsOption`, `best*`, `guaranteed*`. Neutral keys such as `projectedOutcome` or `monthlySetAsideEstimateGbp` are fine.
- Tool descriptions and prompts must not instruct the model to recommend, rank or "crush" anything. They ask for calculations and summaries.
- Every result carries the notice (R6) and states its assumptions.
- No provider names appear in outputs.
- Free-text user notes are excluded from tool output by default.
- Compliance is machine-checked (`assertToolOutputPolicy`, `assertDescriptionPolicy`, E29-T6). A violation fails a test, and a shrinking allow-list tracks current ones.

**Before and after.**

| Before (source)                                                                                                                       | After                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `packages/mcp/src/tools/mortgage-isa.tool.ts:88` key `recommendation` ("Not applicable ... not advice")                               | key `note`, plain statement: "No active mortgage balance was found, so there is nothing to compare."       |
| `packages/mcp/src/tools/mortgage-isa.tool.ts:132` `guaranteedInterestSavedGbp`                                                        | `interestSavedGbp`, with the assumption stated beside it                                                   |
| `packages/mcp/src/tools/mortgage-isa.tool.ts:143-146` `favorsOption: "TAX_FREE_ISA_COMPOUNDING" or "GUARANTEED_MORTGAGE_OVERPAYMENT"` | Remove the key. Return both projected end values and the difference, and let the user read the comparison. |
| `packages/mcp/src/tools/uk-tax-trap.tool.ts:53` "Simulates optimal pension salary sacrifice ..."                                      | "Calculates income tax and National Insurance at a given pension contribution."                            |
| `packages/mcp/src/tools/financial-audit.tool.ts:113` `recommendations: healthScore.topRecommendations`                                | `observations: healthScore.observations`                                                                   |

Status: every row above is resolved. `mortgage-isa.tool.ts` and `financial-audit.tool.ts` were deleted by E17-N11, whose replacement tools use neutral keys (`interestSavedGbp`, `projectedOutcome`) and no `favorsOption`. `recommendedMonthlyTaxSetAsideGbp` is now `monthlySetAsideEstimateGbp` in the section 24 tool and the permanent allow-list is gone.

## R8. Allowed vocabulary

**Rule.** The guard bans advice **contexts**, not words, because the house spelling is "optimise" (`docs/copy/COPY-GUIDE.md`). The exceptions are narrow and need a reason in the allow-list.

Allowed:

- **"optimise" as a neutral technical verb about the user's own settings**, for example a heading "Optimise display settings", where R2 is otherwise met. It is never used about pensions, ISAs, savings, wealth or tax.
- **"Recommended" for a product or technical setting that is not a financial action**, for example `McpConnectionCard.tsx:581` "90 Days (Recommended)" for token expiry and `ConnectBankWizard.tsx:575` "Personal Access Token (Recommended)". These stay on the permanent allow-list with a reason. Where an alternative is simple, prefer it. Status (2026-11-13): both examples were reworded ("90 days (default)", "Personal Access Token") and their allow-list entries removed, so no "Recommended" label remains in the app.
- **A disclaimer that tells the reader to consult a professional**, for example `packages/finance-engine/src/tax-rules.ts:52`. This is not a recommendation by Flump about a product.
- Code identifiers, comments and the word "optimistic" in an interest-rate scenario (`debtSummary.ts`, `DebtContainer.tsx`).

Preferred:

- **"Below £100,000" over "escape the tax trap".** "Escape" reads as an outcome promise. Use a threshold statement in the neutral voice.
- "Estimate" over "will" and "can" over "will".
- "Compare" over "choose" and "model" over "optimise".

## Countries outside the UK

R1 to R8 are the same in every country Flump opens, word for word. A country never gets a looser rule. Each country has one entry here before `OPEN_COUNTRIES` may name it, and an area that needs UK rules stays closed there (`UK_ONLY_FEATURES`, `packages/api-contract/src/domains/countries.ts`).

### Ireland

- **Not checked against Irish law.** The rules were written against the UK advice boundary. Working assumption, not verified: the Central Bank of Ireland regulates financial advice in Ireland. The solicitor question (E29b) asks about Ireland too. Whether Ireland opens before that view arrives is the owner's decision.
- **No Irish rules worked out or explained.** Flump shows no Irish tax, pension, state benefit or property tax rule, figure, threshold or deadline, in any surface or AI answer. Where a UK figure would have been, the person types their own figure or the part is not shown. A UK rule is never shown as if it applied in Ireland.
- **No named service (R3).** The two MoneyHelper lines are UK services. They must be hidden in Ireland before `OPEN_COUNTRIES` names it. No Irish service takes their place until the owner approves one by name, as an R3 exception with the same conditions: one line, the same for every user, never triggered by a figure. No Irish public body is named either. The page "Where to get help with money" is for the UK and says so: its menu row is hidden in Ireland, and it lists no Irish service.
- **Notices (R6).** `PROJECTION_NOTICE` and `MCP_NOTICE` name no country and are used unchanged. No surface says or implies that Flump is, or need not be, authorised in Ireland.
- **AI questions.** Closed in Ireland (`ask` is in `UK_ONLY_FEATURES`) until the eval has been re-run and the solicitor view and DPIA cover Ireland. The fence is the same in every country, and Irish names of fenced topics are refused too. Property tax and motor tax named as a bill pass, as council tax does.
- **Wording.** Shared areas use words that are true in both countries. A UK name (council tax, HMRC, ISA, National Insurance) appears only in a part shown to people in the UK, in what the person typed, or in a list of words a model must refuse.

## Using these rules

- **Reviewing copy.** Cite the rule id in the review comment ("R2: imperative").
- **Writing the guard.** Each `ADVICE_PATTERNS` entry in `advice-lexicon.ts` carries a `rule` field set to one of these ids.
- **Adding an allow-list entry.** The `reason` must name the sub-bullet in R8 that applies. A temporary entry names the owning ticket.
- **A new surface.** Run through R1 to R8 before the first merge. If a rule does not fit, raise it with the owner. Do not stretch a rule to make copy pass.

## Exceptions and rulings log

Cases the rules do not settle on their own. Each was ruled on by a fable decider subagent during the E29 copy sweep (2026-11-13). The rulings are **pending owner approval** as a v1.0 amendment. Until then they are the working reading for agents.

| Date       | Rule              | Ruling                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Status                                          |
| ---------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| 2026-11-13 | R2                | A neutral list of tax rules on a public guide is allowed where each item states the rule and its costs or conditions, with no "mitigation", "strategy" or "save tax" framing. Applied to the Section 24 guide (`apps/web/app/routes/tools.$slug.tsx`, "Other rules that affect the figures"). If a list sits directly under the user's own computed tax figure, remove it instead.                                                                                                         | Pending owner; on the E29b solicitor list       |
| 2026-11-13 | R5                | Copying a figure from the user's own profile into an unsaved edit form is a pre-fill, not an apply. The button says "Use", never "Apply". Applied to the budget setup wizard's take-home callout.                                                                                                                                                                                                                                                                                          | Pending owner                                   |
| 2026-11-13 | R4                | A card shown only for a computed segment is allowed when its content is the same factual summary for everyone, with plain navigation links and no action button. It is not a CoachCard, because R4 keeps CoachCard to app housekeeping. Applied to the dashboard's unsecured debt card (`StageCoachCard`). No exception to R4 is created.                                                                                                                                                  | Working reading (no amendment needed)           |
| 2026-12-20 | R1, R2, R3        | In-app AI questions ("Ask about this page") offer general budgeting ideas, see "In-app AI ideas questions" below.                                                                                                                                                                                                                                                                                                                                                                          | Approved by owner 20 Dec 2026 10:48 PM (v1.1)   |
| 2026-12-21 | R3                | Naming a public body or public reporting line as a fact about how the system works is not naming a provider: GOV.UK, HMRC, the FSCS, the Financial Conduct Authority register, the Financial Ombudsman Service, Report Fraud, Police Scotland, 7726 and report@phishing.gov.uk, plus the free 159 short code (run by an industry body). No charity, guidance service or firm is named. Applied to the money guides `spotting-scams` and `understanding-investing`.                         | Approved by owner 21 Dec 2026 4:29 PM           |
| 2026-12-21 | R3 (benefits)     | The "signposts only" benefits decision allows a public guide to describe who each main benefit is for in generic, GOV.UK-style words, the same for every reader, with no amounts, no income thresholds and no use of the reader's figures, beside "Flump does not estimate benefits" and the GOV.UK calculators link. Applied to the money guide `help-with-living-costs`.                                                                                                                 | Approved by owner 21 Dec 2026 4:29 PM           |
| 2026-12-21 | R1 to R8          | The rules apply unchanged in every country Flump opens, and each country has an entry under "Countries outside the UK" first. Ireland is the first entry. Ruled by `fable-decider`.                                                                                                                                                                                                                                                                                                        | Approved by owner 21 Dec 2026 10:50 PM (v1.2)   |
| 2026-12-22 | R3 (benefits)     | The 2026-12-21 guide ruling stands, with its quoted sentence replaced by "Flump can estimate Child Benefit from the number of children you enter. It does not check who can get any benefit.", because the owner's decision of 22 December allows that estimate. The sentence names no other estimate and need not change when one is added. The guide still gives no amounts, no income thresholds, no use of the reader's figures and no link to the estimate. Ruled by `fable-decider`. | Approved by the owner, 22 December 2026         |
| 2026-12-22 | R3 (benefits), R4 | A fixed GOV.UK signpost may sit on the Budget page beside the person's own figures, under the conditions in "Help with living costs on Budget". Ruled by `fable-decider`.                                                                                                                                                                                                                                                                                                                  | Approved by the owner, 22 December 2026 (v1.5)  |
| 2026-12-22 | R3, R4            | One public page may name public bodies and registered charities, under the conditions in "Where to get help with money". This replaces "No charity, guidance service or firm is named" in the 2026-12-21 public bodies ruling for that page only. Ruled by `fable-decider`.                                                                                                                                                                                                                | Approved by the owner, 22 December 2026 (v1.6)  |
| 2026-12-24 | R1, R2, R5        | A plan may show the person's own figures beside the same figures with the changes they typed, under the conditions in "Plan a change". Ruled by `fable-decider`.                                                                                                                                                                                                                                                                                                                           | Approved by the owner, 24 December 2026 (v1.7)  |
| 2026-12-24 | R1, R2, R4        | A plan may work out take-home pay, property tax and a mortgage payment from what the person types, under the conditions in "New hours or a new job, and Moving home". Ruled by `fable-decider`.                                                                                                                                                                                                                                                                                            | Approved by the owner, 24 December 2026 (v1.8)  |
| 2026-12-24 | R1, R2, R4        | A plan may use the leave pay and Child Benefit estimates, under the conditions in "Having a child". Ruled by `fable-decider`.                                                                                                                                                                                                                                                                                                                                                              | Approved by the owner, 24 December 2026 (v1.9)  |
| 2026-12-24 | R4                | A person may save the order of their own goals. Flump never sets, sorts or suggests one. The conditions are in "The order of a person's own goals" under R4.                                                                                                                                                                                                                                                                                                                               | Approved by the owner, 24 December 2026 (v1.10) |
| 2026-12-25 | R2, R3, R4, R5    | The year plan may show one fixed, unranked list of what-if options, the same for every person, under the conditions in "Things you could try". Ruled by `fable-decider`.                                                                                                                                                                                                                                                                                                                   | Approved by the owner, 25 December 2026 (v1.4)  |
| 2026-12-25 | R1, R2, R4        | A plan may estimate Income Tax and National Insurance on profit the person types, under the conditions in "Going self-employed". Ruled by `fable-decider`.                                                                                                                                                                                                                                                                                                                                 | Awaiting the owner's approval (v1.11)           |
| 2026-12-25 | R1, R2, R4        | The Plan a change page may list, in date order, dates Flump already has, under the conditions in "Your next few years". Ruled by `fable-decider`.                                                                                                                                                                                                                                                                                                                                          | Awaiting the owner's approval (v1.12)           |

### In-app AI ideas questions (Fable ruling, 2026-12-20)

The owner chose "ideas questions only" for in-app AI questions on 2026-12-20. A fable decider ruled the same day on where the advice boundary sits for them. This is the working reading for agents. The owner approved the v1.1 rulings-log line above on 2026-12-20 at 10:48 PM: "Budget ideas answers may offer general, unranked options about day-to-day spending; R2 and R3 apply in full."

- **Questions.** Two only, on the Budget page: "How can I improve my budget?" and "How could I make my budget easier to keep to?". The explanation questions (budget, tax, mortgage, home, pay) are removed, because each page's own working already explains its figures.
- **Figures.** The budget pack, with debt left out (`buildAskFigurePack`, `packages/finance-engine/src/ask/figure-pack.ts`). Excluded: the debt payments figure; any category whose name holds a debt word (the built-in Debt category, or a custom one such as "Credit card"); and any line whose own name or category holds one (a "Car loan" line under Bills). The debt words are debt, loan, credit card, store card, overdraft, finance (car finance, a finance agreement), hire purchase, BNPL or buy now pay later, repayment, arrears and mortgage, each as a whole word in any case. Debt payments stay inside the group totals (Essential, not marked Essential, going out) and so inside left over or short by, and a debt-like line stays inside its other category's figure (the Car loan in Bills), but none has a slot of its own. Savings are figures only. A short budget gets the same kind of answer, with no urgency.
- **Allowed.** Two to four general budgeting ideas tied to the person's categories or lines not marked Essential: review regular payments, set their own limit for a category, spread yearly costs over the months, check what they pay at renewal, track a category for a month.
- **Framing (R1, R2).** Options only ("You could", "One option is", "It may be worth looking at"). No order of priority, no promised saving, no target or rule of thumb, no "most people" comparison.
- **Fenced (R2, R3).** Tax (a council tax, car tax, road tax or vehicle tax bill named as a bill is not; nor is a property tax or motor tax bill, v1.2), pensions, ISAs, investing, savings products or rates, interest in its financial sense, debt repayment, credit, borrowing, lending, mortgages, state benefits, insurance, any provider, supplier or brand, switching or comparing deals, cashback, stopping or cancelling an Essential payment, and every judgement word. Everyday senses pass: a weekly allowance for a category, one benefit of tracking, a holiday fund, "of interest", own-brand.
- **Enforced by** the system and review prompts (`apps/backend/src/modules/ask/ask-prompts.ts`; the system prompt lists the words to avoid) and the per-question word list `ASK_IDEAS_FORBIDDEN` (`packages/finance-engine/src/ask/questions.ts`), read on the model's own text only, on top of the unchanged `ADVICE_PATTERNS` and `ASK_JUDGEMENT_PATTERNS`. A failed answer gets one repair try, re-checked by the same checks and review, before the fallback. The word list refuses "stop paying" and "stop spending" outright. Only the review model enforces "never stop or cancel an Essential payment" beyond that: the text alone cannot tell which slot is Essential, so "cancel" is not on the word list, and the review prompt vetoes stopping or cancelling a payment in a category or line the pack marks Essential. The answer footer reads "Written by AI from your figures. These are general ideas, not advice. What you change is up to you."

## Open points for the owner and solicitor

1. Whether the targeted-support regime applies to segment-driven layout defaults at all (R4 assumes the strict reading).
2. Whether "guidance" framing plus a notice is enough where R1 to R5 are all met (the solicitor view, E29b).
3. The final wording of `ProjectionNotice` and `BETA_NOTICE` (owner and solicitor).
4. Whether "Recommended" on a purely technical setting is acceptable long term, or should be removed everywhere to make the guard simpler.
5. Whether the public calculator guides may list tax rules that reduce tax at all (the Section 24 ruling in the log above), or whether the solicitor prefers those lists removed.
6. Whether R1 to R8 are enough in Ireland, and what Irish law asks of a guidance service ("Countries outside the UK").

## Sign-off

| Role                     | Name  | Date       | Notes          |
| ------------------------ | ----- | ---------- | -------------- |
| Owner                    | Owner | 2026-11-13 | Approved v1.0  |
| Owner                    | Owner | 2026-12-20 | Approved v1.1  |
| Owner                    | Owner | 2026-12-21 | Approved v1.2  |
| Owner                    | Owner | 2026-12-22 | Approved v1.3  |
| Owner                    | Owner | 2026-12-22 | Approved v1.5  |
| Owner                    | Owner | 2026-12-22 | Approved v1.6  |
| Owner                    | Owner | 2026-12-24 | Approved v1.7  |
| Owner                    | Owner | 2026-12-24 | Approved v1.8  |
| Owner                    | Owner | 2026-12-24 | Approved v1.9  |
| Owner                    | Owner | 2026-12-24 | Approved v1.10 |
| Owner                    | Owner | 2026-12-25 | Approved v1.4  |
| Solicitor (E29b, launch) |       |            |                |
