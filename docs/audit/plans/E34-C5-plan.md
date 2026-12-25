# E34 C5: shared budget, shared breathing room and shared check-in

Decisions: accepted on 2026-12-22 for building behind the switch. The owner said "We can start these in parallel and all before launch" about the roadmap that names this work. Turning it on stays the owner's alone.

**Status.** Built behind `HOUSEHOLD_ENABLED`, which the owner decided to turn on on 25 December 2026 ([decision](decisions/2026-12-25-households-open.md)) (the owner approved the household DPIA on 24 December 2026). Nothing outside the household screens depends on the switch. The privacy side is in [dpia-household.md](../../legal/dpia-household.md), addenda 12C and 12D, approved the same day.

**Binding rules.** G1 to G10 in [E34-shared-finances-research.md](E34-shared-finances-research.md) section 3, and DECISIONS of 25 November 2026: partner mode never gains a second person's income fields. So C5 has no income in it at all, from either person.

## 1. Shared budget (PR 1)

**What it is.** The Budget page gains the Me / Household switch. Me is today's page, unchanged. Household lists the costs each person chose to share this month, with one total.

| Question | Answer | Why |
| --- | --- | --- |
| Which lines can be shared? | Spending, savings and debt lines, one by one, off by default. Never an income line | G2. A shared income line would tell the other person someone's pay, which the Child Benefit comparison takes care never to do. No "left over" figure either, since it would need income |
| What does the other person see of a line? | Its name, category, whether it is joint, and its monthly amount as it counts in its owner's budget | Minimal reveal. Not the notes, frequency, dates, planned changes, share percentage, essential mark or linked account |
| How does a joint line count? | At its owner's share, as in their own budget and as C4 counts a joint account | Each person already keeps their own copy of a joint cost at their own share. Two copies then add up to the whole and are never counted twice, and no name matching is needed. The page table in the research plan said "in full": that would count rent twice when both people have it |
| What if only one person has the joint line? | Only their share is counted. Whenever a joint item counts, a standing note beside the total and beside breathing room says each joint cost counts at its owner's share | Flump cannot say that the other person's copy is missing without revealing whether one exists (G3), so the note never depends on it |
| Who can edit a line? | Its owner only | G6, G7. Removes risk H11 (one person changing a record the other relies on). Editing by both stays unbuilt |
| Totals | Total, and one subtotal a category. No subtotal a person is shown | Presentation only: each line says who added it, so a reader can add up either person's shared lines (DPIA 12C says so) |
| Which month? | This month in the UK. A line that has not started or has ended is left out | The same rule as Budget |
| A linked line that is not set | Left out for both people | It has no amount, and leaving it out for both keeps the two people's totals the same |

**The housing line.** With a saved rent or mortgage and no housing line of its own, Budget adds the line itself, so it has no stored row to share. It gets its own switch: `household_members.shares_housing_line`. A line the person links to the same saved figure uses that switch too, so a share does not come or go as Budget moves between the two. A financial data reset turns it off.

**Stored.** Migration `AddHouseholdSharedBudget`: `household_shared_budget_entries (household_id, budget_entry_id, user_id)`, the same shape and cascades as `household_shared_accounts`, and `household_members.shares_housing_line boolean NOT NULL DEFAULT false`. Leaving or erasure removes both, so a later household starts with nothing shared. A trigger removes a line's share when the line becomes income or is linked to the saved rent or mortgage.

**Routes.** `POST /household/shared-budget-lines { line, shared }`, where `line` is a budget entry id or `"housing"`. Another person's id, an income line and an unknown id get one 404. `GET /household/budget` answers the shared lines, the totals, breathing room, and the caller's own lines with their switches. It reads one database snapshot, so a line unshared and then renamed is never shown under its new name.

**Reading.** One function, `householdBudgetSources`, decides whose lines and accounts may be read. The server works out each person's own budget lines from their own rows, as their Budget page does, then keeps only the shared ones before anything is added up.

## 2. Shared breathing room (PR 1)

How long the shared savings would cover the shared essential costs. It sits on the Household view of Budget.

- Money to draw on: shared current, savings and investment accounts (C4 shares), at each owner's share, never below £0 an account. No pensions, no children's money.
- Essential costs: each person's shared essential lines, plus the larger of their shared debt lines and the minimum payments on their shared debt accounts, plus savings lines marked essential. This is the personal rule, worked out for each person's shared items and then added.
- Worked out for each person first, so one person's debt line never stands in for the other person's debt account.
- No income is kept: the personal choices (accounts left out, income kept) are not read, and the page says every shared savings account counts.
- No figure without at least one shared line that is marked essential, is above £0 and is not a savings line (the personal rule, `hasEssentials`: a debt line marked essential counts), and at least one shared account that counts. The page states which kind of item is not among those shared, never whose, and never asks anyone to share.
- Sharing a debt account now feeds its minimum payment into a total the other person sees. The account sharing switches say so, and the budget line switches say that essential lines count towards breathing room.
- Neither person's own breathing room changes.

## 3. Shared check-in (PR 2)

Two people with a joint account each keep their own record of it, so today both look up the same balance every month.

**What it does.** On my own joint account I can say which of the other person's shared joint accounts is the same one. In my check-in, when their shared record has a balance for the month, my row offers it: "Use £212,000 from your household". Tapping it fills my field. I still save it myself.

| Question | Answer | Why |
| --- | --- | --- |
| Is my record changed by the other person's check-in? | Never. It is an offer I accept | G6. The research plan had one person's confirmation count for both, which would let one person write into the other's record |
| Does the other person see who has checked in? | No. No screen says who has or has not done theirs, and no date or time is shown | G4 |
| Is the other person told I matched the account? | No. The match is mine alone | G4. It lets me read nothing I cannot already see |
| Can I match an account that is not shared? | No, and nothing says one exists | G2, G3 |
| What does a refused match say? | One 404, the same for an account that is not shared, not joint, unknown or no longer shared | G3 |
| What ends a match? | Their stopping sharing, either of us leaving, either account being deleted, or my removing it | G5, by database cascade |
| Does Flump suggest a match? | No | The engine never guesses by name |
| Where do I match an account? | In the check-in itself, on the joint account's own step, on web and phone. A matched account can be changed or unmatched in the same place | The only place a match is used. No new settings page |
| Which accounts can be matched? | Two joint accounts of the same kind (both money held, or both money owed) and the same currency. The check-in only asks about mine while it is not connected to a bank | A balance copied from a debt to a savings account, or in another currency, would be wrong. A connected account fills itself in |
| Which balance is offered? | The whole balance the other person recorded for this month: never an estimate Flump worked out, the balance an account was added with, or an overdrawn one. The answer names its month, so one read around midnight on the last day is never used for the other month | Both records hold the whole balance of a joint account; the share percentage is applied later, in each person's own totals. An estimate would pass for a balance I had looked up. The check-in field takes no negative figure |
| When does the check-in ask? | Only when I hold a joint account that is not connected to a bank. On the phone, only online. If the household cannot be read, the check-in is as it is for one person | The check-in never waits for, or fails because of, the household |

**What an offer shows.** An offer means the other person's shared record has a balance this month. The household view already shows that through its history, so nothing new is revealed, but it is easier to notice. DPIA 12D says so.

**Stored.** Migration `AddHouseholdAccountMatches`: `household_shared_accounts.share_ref uuid`, a random reference made when an account is shared, so the other person's account id is still never sent; and `household_account_matches (account_id, user_id, share_ref)`, one match an account, with cascades from both sides.

## 4. Web and phone

Both ship together. On web the switches join "What I share" in Settings. The phone has no Settings household tab, so they sit in the Household view, as Retirement's do. On the phone every household read is online only and stays out of the offline cache.

## 5. Not in C5

Editing by the other person, income of any kind, a household "left over", shared goals, a joint budget with its own lines, and any household data in AI connections (G9).

## 6. Worked example, for sign-off

Rent, council tax and groceries are marked essential.

A shares: Rent £1,200 joint at 50%, Council tax £2,160 a year joint at 50%, Gym £40 (not essential), a credit card payment line £100. A also shares a savings account of £9,000 and that credit card, minimum £60.
B shares: Rent £1,200 joint at 50%, Groceries £90 a week, Regular saver £150 (savings, essential). B also shares a joint current account of £4,000 at 50% and a loan with a £120 minimum, with no debt line.

| Line | Working | A month |
| --- | --- | --- |
| A Rent | 1,200 x 50% | £600.00 |
| A Council tax | 2,160 / 12 x 50% | £90.00 |
| A Gym | 40 | £40.00 |
| A Card payment | 100 | £100.00 |
| B Rent | 1,200 x 50% | £600.00 |
| B Groceries | 90 x 52 / 12 | £390.00 |
| B Regular saver | 150 | £150.00 |
| **Total** | | **£1,970.00** |

Essential costs. A: 600 + 90 + the larger of 100 and 60 = £790. B: 600 + 390 + the larger of 0 and 120 + 150 = £1,260. Together £2,050. (Pooling the two people's debts first would give the larger of 100 and 180, which is £40 less than each person's own rule, 100 + 120.)
Money to draw on: 9,000 + 4,000 x 50% = £11,000. Breathing room: 11,000 / 2,050 = 5.37, stored as 5.4 months and shown as "About 5.5 months".

By category: housing £1,200, bills £90, everyday spending £430, debt £100, savings £150. They add up to £1,970.

Signed on 22 December 2026 by an independent Fable decider, who re-derived every line, total and breathing room figure above (the category subtotals were added afterwards at its suggestion).
