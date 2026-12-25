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
- The starters ("A big cost", "A spell of lower pay", "New hours or a new job", "If my income stopped", "If a cost went up", "Moving home", "Having a child") are forms that write those three kinds. A starter is not stored.
- The sums are in `@flump/finance-engine/plans`: `planDraftProblems` and `planDraftChanges` (forms), `comparePlan` and `planBreathingRoom` (results), `planChangeUse` (what "Use in my budget" opens). The words are in `@flump/copy/planAChange`. Web and phone add no sums and no words of their own.
- Switch: `plans`, off by default, never open to more people than `budgetDates`.

## Saving on the server

- `GET`, `POST`, `PUT` and `DELETE /v1/plans`. No plan route writes to the budget. A test against a real database checks that every budget row and account version stays the same.
- At most 100 plans for anyone (`SAVED_PLANS_MAX`). While `plus` is enforced, a person without Flump Plus is refused a save that would leave them with more than `FREE_PLAN_LIMITS.savedPlans`, and an edit while they have more than that. Copying a plan is an add. Reading, using and deleting are never refused. The count runs under a lock, as invoices do.
- "Use in my budget" is a normal budget save with `fromPlan: { planId, changeId }`. The line is saved and the change leaves the plan in one transaction. If the change has already left, the save is refused with 409 and nothing is written, so a retry cannot count it twice.
- Plans are in the data export, account deletion, the financial data reset, the data map and the privacy assessment. They stay out of AI tools, AI questions and analytics.

## The screens

**List.** The title, the intro and "Your budget stays as it is.", then "New plan" and "Your plans": each plan's name, its changes in one line each and "Last edited". Rename, copy and delete are in the plan's menu. With no budget at all, the page says so and links to Budget.

**A plan.** Its changes, each with edit, remove and "Use in my budget", then "Add a change", then the result. The result updates as the person types. "Save plan" asks for a name. A saved plan opens the same way. Leaving with unsaved changes asks first, as other forms do.

**Add a change.** The starters come first, in this order: a big cost, a spell of lower pay, new hours or a new job, if my income stopped, if a cost went up, moving home, having a child. Then add a line, change a line, stop or pause a line. Every amount starts empty and nothing is picked for the person.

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

## Before the switch opens

- The pricing page, the Plus page and the terms list saved plans, with the usual sign-off on the terms.
- The website's feature list names both plan pages. They leave `PAGES_NOT_LISTED` in `apps/marketing/src/utils/featureIndex.ts`, which was signed only while the switch is off.
- The minimum phone version is raised, with `budgetDates`.
- `NAME_ENCRYPTION_MODE` is set, so plan names and changes are encrypted (step 14 in `docs/legal/ropa.md`).
- If the backend is ever rolled back to a build without plans, close the switch first. Run again any account deletion, data reset or export made on that build: it does not know the table.
