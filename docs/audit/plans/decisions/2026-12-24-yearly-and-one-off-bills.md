# Yearly and one-off bills (2026-12-24)

The owner said "start all of the planned and approved list in parallel where possible" on 24 December 2026. This is the second piece of the financial planning work, after budget lines with dates. The choices below come from the design shared with the owner on 22 December 2026. The session made them, and the owner did not answer them one by one.

- **What a line can hold.** A yearly line can say the months it is paid in (`budget_entries.due_months`), in equal parts. A line can happen once (`one_off`): it is stored as yearly, set aside from `start_month` and due in `end_month`. An API answer cannot gain a new frequency without breaking older apps, so "once" is a mark and not a frequency.
- **What counts each month.** A yearly line counts a twelfth, whichever months it is paid in. A one-off is split evenly over its months, the due month included. No figure moves for anyone who sets neither. `budgetRowMonthly` stays the one place a monthly share is worked out, and `budgetRowLanding` says what lands in a month.
- **What needs to be put by already.** For each of the next 12 months, take the bills due by then and take away what is set aside by then. The largest gap is the figure, never below £0. For £600 in March, £180 in September and £480 in December, £105 is set aside a month. From January, £315 is set aside by March, so £285 needs to be put by already. It is worked out each time, rounded up to a whole pound and never saved. The card counts only the bills it lists, so a cost due later than that is not in either amount.
- **Money in** uses the same form, after tax, with the month it arrives. It counts in that month only, and Breathing room never offers it as income that carries on.
- **Essential.** A new one-off cost starts as not essential. Breathing room counts one only while it is being set aside, and only if the person marks it essential. A one-off debt payment always counts, as every debt payment does. Retirement never counts one.
- **Linked lines** hold neither: their amount lives with the saved figure.
- **When a one-off starts to repeat** its months go with it, whichever app sends the change. A saved pay, rent or mortgage line that Flump adds is saved first, so it stays beside it.
- **Undoing the migration** keeps a one-off as a yearly line with its two months, so it then counts a twelfth a month.
- **AI tools** read both. They cannot set either, nor change the frequency or link of a line that has one.
- **Rollout.** The `yearlyBills` area, off by default, gates setting either. Saved ones always count and can always be taken off.
- **Before it opens to everyone.** A phone app from before this change counts a one-off as a twelfth of its total each month. The lowest supported phone version (`CLIENT_POLICY_*_MIN_VERSION`) must be raised first, as for budget lines with dates.
- **Left out.** Reminders, a record of what was put by, and price rises.
