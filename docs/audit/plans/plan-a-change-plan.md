# Plan a change: saved what-if plans

Decisions: accepted on 22 December 2026

A person tries one or more changes on their own budget and sees the next two years beside their own figures. A plan can be named and saved. It never alters a saved figure.

## The owner's choices (22 December 2026)

1. Budget becomes a menu group: Budget, Year plan, Plan a change. On the phone, two cards on the Budget tab open the last two.
2. Trying a plan is free. The free plan keeps one saved plan at a time; Flump Plus keeps more.
3. When Flump Plus ends, every saved plan stays and can be opened, used and deleted. Editing or adding needs one plan or fewer.
4. Plans can be saved: "A person may save a plan made of changes they typed. A saved plan never alters a saved figure, and its only way into the budget is the normal Budget form, filled in and unsaved."

## What a plan is

- The table `plans` keeps an id, the user, a name (up to 60 characters), up to 20 changes and dates. The name and the changes are encrypted at rest, because a plan can hint at a baby, a move or a lost job. No copy of the budget and no result is kept.
- Three kinds of change: add a line, change a line's amount, stop or pause a line. Each has a first month and, if it ends, a last month. The forms offer the next 24 months; monthly payments can run past them.
- The starters ("A big cost", "A spell of lower pay", "New hours or a new job", "Going self-employed", "If my income stopped", "If a cost went up", "Moving home", "Having a child", and "Plan next year") are forms that write those three kinds. A starter is not stored.
- The sums are in `@flump/finance-engine/plans`: `planDraftProblems` and `planDraftChanges` (forms), `comparePlan` and `planBreathingRoom` (results), `planChangeUse` (what "Use in my budget" opens). The words are in `@flump/copy/planAChange`, and those of the forms in `@flump/copy/planAChangeForms`, which loads with them. Web and phone add no sums and no words of their own.
- Switch: `plans`, off by default, never open to more people than `budgetDates`.

## Saving on the server

- `GET`, `POST`, `PUT` and `DELETE /v1/plans`. No plan route writes to the budget. A test against a real database checks that every budget row and account version stays the same.
- At most 100 plans for anyone (`SAVED_PLANS_MAX`). While `plus` is enforced, a person without Flump Plus is refused a save that would leave them with more than `FREE_PLAN_LIMITS.savedPlans`, and an edit while they have more than that. Copying a plan is an add. Reading, using and deleting are never refused. The count runs under a lock, as invoices do.
- "Use in my budget" is a normal budget save with `fromPlan: { planId, changeId }`. The line is saved and the change leaves the plan in one transaction. If the change has already left, the save is refused with 409 and nothing is written, so a retry cannot count it twice.
- Plans are in the data export, account deletion, the financial data reset, the data map and the privacy assessment. They stay out of AI tools, AI questions and analytics.

## The screens

**List.** The title, the intro and "Your budget stays as it is.", then "New plan" and "Your plans": each plan's name, its changes in one line each and "Last edited". Rename, copy and delete are in the plan's menu. With no budget at all, the page says so and links to Budget.

**A plan.** Its changes, each with edit, remove and "Use in my budget", then "Add a change", then the result. The result updates as the person types. "Save plan" asks for a name. A saved plan opens the same way. Leaving with unsaved changes asks first, as other forms do.

**Add a change.** The starters come first, in this order: a big cost, a spell of lower pay, new hours or a new job, going self-employed, if my income stopped, if a cost went up, moving home, having a child. Then add a line, change a line, stop or pause a line. Every amount starts empty and nothing is picked for the person.

**The result.** In this order:

1. "Your figures" (label "Estimate") beside "With this plan" (label "Illustration"), for the next 12 months: left over, short months, set aside by the end, savings balance at its lowest and at the end. Breathing room at the end is its own line.
2. "Guidance, not advice." with "About these estimates", always in view, once.
3. The savings basis line and "Children's accounts are not counted.", always in view.
4. For "If my income stopped", how far savings go (`coverWords`), in place of breathing room.
5. Month by month, with both figures in each month: the next 12 months, then the 12 after.

A figure that is not known reads "Not set", never £0.

**Offline on the phone.** Saved plans can be read and tried. Saving, using and deleting need a connection, and the page says so.

## Advice policy ruling (fable-decider, 24 December 2026)

The owner approved these conditions on 24 December 2026. They are in `docs/compliance/advice-boundary-policy.md` as v1.7. Every item above is allowed on them:

1. The savings balance shows on both sides, in the same words and order. It never shows below £0. No red, no warning, and none of "run out", "overdraft", "borrow", "only" or "low". Nothing says where extra money would come from.
2. "If my income stopped" fills nothing in. No "months of cover" or "runway", no breathing room figure, and no link to a help page.
3. "A spell of lower pay" starts empty and names no reason, such as leave, sickness or redundancy. It does not link to the leave pay estimate.
4. "A big cost" lists "In one go" first and "Some now and the rest monthly" second, with neither picked. Everything is typed. No interest, APR or fee, and none of "loan", "credit", "finance", "borrow", "interest-free" or "0%". A difference is a plain fact, never "cheaper", "better" or "costs you".
5. "If a cost went up" starts with the amount and the percentage both empty. No example figures and no inflation figure.
6. "Illustration" is the first label of every "With this plan" part, on reopened plans too. A list that shows a figure carries the guidance line as well.
7. The free limit line shows only when Save is pressed at the limit, by the Save button and outside the result.

Naming sick pay or insurance would need a new owner decision. The leave pay and Child Benefit estimates have one, for "Having a child" only.

## New hours or a new job, and moving home

The owner approved both on 24 December 2026 ("Build it"). They write the same three kinds of change, so nothing new is saved and the server does not change.

**New hours or a new job.** The person picks a pay line and types new hours or new pay before tax. `newPayEstimate` scales the saved pay and reads take-home pay from the Income page's own `selectTakeHome`. The form shows both sides with the same working. Take-home pay is typed instead when none can be worked out: outside the UK, with no saved pay, or with a pay fact missing.

**Moving home.** The person picks rent or buy, the lines that stop and the month. `moveHomeTax` is the Mortgage page's property tax and `moveHomePayment` its repayment sum. The form adds the stopped lines, the costs paid once in that month, and the new monthly lines. When the deposit covers the price there is no payment.

**Winding down.** It has no form of its own. The Retirement page already shows lower pay from an age the person picks, and "New hours or a new job" links to it.

Conditions, ruled by `fable-decider` on 24 December 2026. The owner approved them the same day. They are in the advice policy as v1.8:

1. Both forms start empty with nothing picked, the lines that stop included.
2. "Now" and "New pay" show the same lines in the same order, whatever the figures. No threshold, band or charge is pointed out. Nothing says what to do about pension, hours or loans.
3. "New hours or a new job" asks for no reason and uses none of "part-time", "leave", "sickness", "redundancy" or "retire". It reads no saved number of children.
4. "A spell of lower pay" is unchanged and does not link to it.
5. Hours, salary, price, rate, years and the first-time buyer answer are not kept.
6. Outside the UK no UK rule or figure shows.
7. The line to the Retirement page is the same words in the same place for everyone. It carries no figure and shows only while `retirementLowerPay` is open.
8. "Moving home" suggests no rate, term or deposit, and names no lender or product. It never ranks rent and buy.
9. Mortgage words are allowed in "Moving home" only.
10. The unverified sentence sits beside every take-home and property tax figure. The mortgage notice sits beside a payment worked out from a rate.

## Having a child

The owner asked for it on 24 December 2026 and chose "Yes, and let people save it". One form covers a birth or an adoption, one parent or two, and one child or more. It writes the same three kinds of change, so the server does not change.

- **Pay.** The person says whose pay would change: theirs, the second parent's, both or neither. For each parent they pick a pay line, the type of leave, its first month and the weeks off. `selectParentalLeavePlan` on the Income page works out each month's take-home pay. The second parent's pay before tax is typed. Their pay must be a budget line, or the form says to add it to Budget first. Pay is typed instead on a joint line, outside the UK, and when take-home pay cannot be worked out for every month.
- **Shared limits.** Two parents share 52 weeks off and 39 paid weeks of Shared Parental Leave (`sharedWeeksLeft`).
- **Child Benefit.** The person types how many children the plan adds and how many already count. The amount is the year for all the children less the year for those already counted, divided by 12, for each tax year. After the last known tax year the last amount carries on.
- **Costs.** Childcare and one-off costs are typed. The childcare calculator is a plain link that carries nothing.
- **Fitting in 20 changes.** The pay of both parents takes up to 14 changes, which leaves room for the form's other lines. Only when it needs more are months close in amount joined at their average. The total stays the same to the pound.

Conditions, ruled by `fable-decider` on 24 December 2026. The owner approved them the same day. They are in the advice policy as v1.9:

1. The form starts empty with nothing picked. Every sum is worked out on the device.
2. It reads no saved number of children and no household figure.
3. Only the monthly amounts are kept. The type of leave, the weeks, the salary, the number of children and any date other than a line's months are not. The form says so at the top.
4. No line name says "maternity", "paternity", "adoption", "baby" or "leave".
5. The number of children never changes leave pay. No type of leave is blocked, and nothing says who can get it.
6. The High Income Child Benefit Charge is not taken off, and the form says so beside the figure.
7. "Who can get it is not checked" and the unverified sentence sit beside every leave pay and Child Benefit figure. The assumptions and the working open from there.
8. Announced rates that are not yet law, and rates carried on past the last known year, are named as such.
9. "A spell of lower pay" and "New hours or a new job" do not link to it.
10. Outside the UK no UK rule, benefit or type of leave shows. Pay and money for children are typed.

## Things you could try

The Year plan ends with one fixed list of five options, for Flump Plus. Each opens a new plan with one empty form. The person picks a line of their own and types the change, and the form says what the next 12 months look like with it. Adding it to the plan makes the same kinds of change as every other form, so the server does not change.

- **Words.** The list, the forms and the results are in `packages/copy/src/thingsToTry.ts`.
- **Sums.** `packages/finance-engine/src/plan-try.ts` picks the lines that fit and compares the year with and without the change.
- **Flump Plus.** Without Plus the form does not open, and one note says it is part of Plus. The rest of the plan works as before. If Flump cannot find out whether the person has Plus, the form opens.

The conditions were ruled by `fable-decider` on 24 December 2026, and the owner approved them on 25 December 2026 with all five options. They are in the advice policy as v1.4:

1. Every person sees the same section, last on the Year plan. The rows, their order and their words are the same, and no row shows a figure.
2. Nothing is ranked, sorted, picked or filled in. Pickers follow the budget's own order, and nothing refers to the largest line.
3. The cost pickers leave out Essential, debt and savings lines, lines filled in from a debt account or home details, and names with a listed word.
4. The savings picker shows the person's own savings lines. It leaves out names with a listed word and lines paying into an ISA, a pension or an investment account.
5. A form with no fitting line says "No line in your budget fits this." The row on the Year plan stays the same.
6. The result is labelled "Illustration" and uses the fixed sentences. It never says "save", and set aside and left over are never merged.
7. A change to the amount set aside shows left over as well. A short side is stated plainly, with no difference, colour or judgement word.
8. Nothing saves by itself. The only way into the budget is "Use in my budget", from a saved plan.
9. It is never pushed. There is no notification, badge, email or check-in link, and presses on a row are not counted.
10. The Flump Plus line and note are the same for everyone. They show no figure and never say that Plus saves money.

## Going self-employed

The owner approved it on 24 December 2026 ("Build it, but timeline in Flump Plus"), for the UK only. The sums are in `packages/finance-engine/src/plan-self-employed.ts`. `fable-decider` ruled on them and signed the test figures on 25 December 2026.

- **What is typed.** The first month of the new work, the pay that stops, and what is left after costs. That is one amount for every month, or an amount for each of the first 12 months and one for the months after. Then pay before tax from jobs in the first tax year, the tax already taken from it if known, and job pay in each later tax year.
- **Tax years.** A plan has no days, so April to March stands for a tax year. A part first year is not scaled up. The last tax year the plan touches is counted to its March.
- **The tax for a year.** Income Tax on job pay and profit together, plus Class 4 National Insurance held to its annual maximum, less the tax taken from job pay. It is never below 0. That is the tax typed for the first year, or Income Tax on the job pay alone.
- **When it leaves.** January after the tax year: the bill, less payments on account already made, plus the first one for the next year. July: the second one. The £1,000 and 80% tests are those of `calculateSelfAssessmentPayments`.
- **Rates.** Every year uses today's rates year, and the form names it. Scotland has no published rates for 2027/28, so there the form shows the engine's notice and nothing can be added.
- **What is saved.** The pay that stops, "New work" lines and one "Self Assessment tax" line for each payment inside the plan. The amount to set aside is shown and never saved. The bill already leaves the plan, so saving both would count the tax twice.
- **Left out, and said so.** Student loan repayments, other income, other tax charges, pension contributions and losses.
- **Known limit.** Tax can fall due after the plan ends. A start in April 2027 seen from December 2026 has its first payment in January 2029, two months after the plan stops. The form names that payment.

Conditions, ruled by `fable-decider` on 25 December 2026. They wait for the owner's approval as v1.11 of the advice policy, which must come before the switch opens:

1. The form starts empty with nothing picked, the pay that stops included. Every sum is worked out on the device.
2. Nothing says whether going self-employed is wise. The form shows no difference from the pay that stops.
3. It asks for no reason. It uses none of "better off", "worse off", "afford", "worth", "risk", "safe", "redundancy", "quit" or "limited company".
4. Every year shows the same lines in the same order, whatever the figures. No threshold, band or allowance is pointed out because of a figure. The payments on account rule is stated once in the assumptions, the same for everyone.
5. No registration deadline, filing date, VAT rule or Making Tax Digital rule is worked out or shown.
6. No benefit is named or worked out. The form says that other income and other tax charges are left out.
7. Student loan repayments are left out. The form says so beside the figures, in the same words for everyone.
8. Job pay and tax already taken are typed. The form reads the saved country and tax region to pick the rates. It reads no saved pay, no saved loan plan and no household figure.
9. The amount to set aside is a figure in the form only. It is never saved and never called a target.
10. It names no account or product. It does not link to the tax pot, the Self Assessment page or Invoicing.
11. One year's rates are used for every year, and the form names that year. Announced rates are named as such.
12. Where the region's rates for that year are not published, the form shows the engine's notice and no figure.
13. Only the lines are kept. Job pay, tax typed and yearly profit are not. The form says so at the top.
14. The lines are named "New work" and "Self Assessment tax". No line name says why the work changed.
15. "Illustration" is the first label of the form's figures. The unverified sentence sits in view beside every tax, set aside and payment figure.
16. The working and the year of the rates show beside the figures. The assumptions open from there and are the same for everyone.
17. Tax due after the plan's last month is not saved. The form says so and shows the first such payment.
18. A repayment is never shown as money coming in.
19. Outside the UK the starter is not shown.
20. Other starters do not link to it. It is never opened, moved or pointed to because of a saved figure.

## Your next few years

The owner approved it on 24 December 2026 ("Build it, but timeline in Flump Plus"). `fable-decider` ruled on the rows, the words and the rules on 25 December 2026. One function, `selectNextFewYears` in `packages/finance-engine/src/plan-timeline.ts`, gathers months other pages already show. It shows dates and no amounts, saves nothing and has no switch of its own. All of this holds for web and phone alike.

**The rows.** They read the person's own open accounts and lines, never a household view. A joint account of their own is in. A past month is never a row.

| Row | Read from | Left out when |
| --- | --- | --- |
| Budget line starts, ends | `startMonth` and `endMonth` of the year plan's lines | A take-home or housing line the engine made. A line the person linked is in. Start and end in one month give one row. A change of amount is not listed |
| One-off | `endMonth` where `budgetOneOffMonths` is not null | The month has passed. The month setting aside begins gives no row |
| Yearly bill | `selectBudgetBills`, for the next 12 months | No due month, an amount of £0, or after the line's last month |
| Savings goal | `selectSavingsGoals`, `time.reachBy` | Reached, no amount, no saving, not reached, or a child's account. The month the person set is never shown |
| Card or loan paid off | The Debt page's own schedule, first month a debt is paid off | Any card or loan with no APR saved, as the Debt page gives no date then. Not paid off within 360 months. Student loans and overdrafts |
| Mortgage paid off | This month plus the years left saved | No term, no balance, interest-only, or a buy-to-let, as the Mortgage page gives no years left for one |
| Fixed rate ends | `selectFixedRateEnds` | It has ended, or the mortgage is a buy-to-let, as the Mortgage page shows no end date for one |
| Plan change | `planChangeMonths` for the one plan picked | No plan picked, or the month has passed |

0% card end dates, Self Assessment dates, changes of amount, a goal's own month and student loan dates are out. Each would need a new owner decision.

**How far ahead.** This calendar year and the next four. Later dates sit in one last group, "Later", with the year only.

**Order.** By month. In a month: saved rows (budget lines, then fixed rate ends), then estimates (goals, cards and loans, mortgages), then plan rows. Each kind keeps its own page's order. A year with no row has no heading.

**Place.** Last on the Plan a change page. It needs no saved plan and no budget. `plus` gates the list. A row whose page is closed to the person is left out.

Conditions, ruled by `fable-decider` on 25 December 2026. They wait for the owner's approval as v1.12 of the advice policy, which must come before the switch opens:

1. The list holds only these: budget line start and end months, one-off and yearly bill months, one-off money in, fixed rate end months, savings goal months, card, loan and mortgage paid-off months and one picked plan's changes.
2. No amount, balance, rate or payment of the person's shows in any row, label or note. The one rate shown is the assumed APR after a 0% deal, as the Debt page states it.
3. Every worked-out month carries "Estimate" as its first label. Every plan row carries "Illustration". The guidance line shows whenever the list shows.
4. A worked-out month is the one its own page shows, except a mortgage's, which is this month plus the years left saved. The list does no other sum.
5. No past month shows. Nothing is called late, behind, on track, overdue, due soon, early or missed. No row has a colour, icon or mark that another row of its kind lacks.
6. A goal's own month and a "Paid off by" month never show, so no estimate sits beside a date the person set.
7. The order is date, then the fixed order above. Nothing is ranked, counted or summed up, and no row says how long is left.
8. Rows say what happens in that month and nothing about what to do. They use none of "should", "consider", "remortgage", "switch", "overpay", "deal", "renew" or "in time".
9. A fixed rate row says only that the rate ends. It shows the account's own name and names no other lender, product, rate or comparison. It links only to the Mortgage page.
10. No children's accounts, no child's goal and no date about a child show, apart from a picked plan's own lines, under their saved names. The list reads no saved number of children.
11. No 0% end date, student loan date or tax date shows, apart from a picked plan's own lines, under their saved names.
12. No plan is picked for the person. The choice is not kept.
13. Each row links to its own page and opens nothing filled in. Nothing can be saved from the list.
14. The assumption sentences are fixed and show beside the list.
15. It is never pushed: no notification, badge, email, Home card or check-in link. Views and presses are not counted.
16. The Flump Plus line is the same for everyone, shows no figure or count of dates, and never says that Plus saves money.
17. It stays out of AI tools, AI questions and analytics.

## Plan next year

One form for the year after this one, behind its own switch, `nextYearPlan`. While it is on it is the first way to start a change, and the Year plan links to it. It goes through the budget in this order: money in, housing, bills and expenses, yearly bills, one-off costs, then the lines that end. The sums are in `packages/finance-engine/src/plan-next-year.ts` and the words in `packages/copy/src/planNextYear.ts`. The rules and the worked example are in `decisions/2026-12-25-plan-next-year.md`.

## Before the switch opens

- The owner approves v1.11 and v1.12 of the advice policy.
- The pricing page, the Plus page and the terms list saved plans, with the usual sign-off on the terms.
- The website's feature list names both plan pages. They leave `PAGES_NOT_LISTED` in `apps/marketing/src/utils/featureIndex.ts`, which was signed only while the switch is off.
- The minimum phone version is raised, with `budgetDates`.
- `NAME_ENCRYPTION_MODE` is set, so plan names and changes are encrypted (step 14 in `docs/legal/ropa.md`).
- If the backend is ever rolled back to a build without plans, close the switch first. Run again any account deletion, data reset or export made on that build: it does not know the table.
