# Plan next year in Plan a change (25 December 2026)

The owner asked for "plan next year" as part of the planning features on 22 December 2026 and asked for the approved list to be built on 24 December 2026. It is a form in Plan a change. It is not a page or a kind of plan of its own.

- **It writes a plan like the others.** The answers become the same changes that the other forms make. Nothing new is stored, and the budget is never changed.
- **The year** is the one after this, from the month saved on the Year plan. Without a saved month it runs January to December. The form names its first and last month.
- **Everything starts the same.** Each income, rent and mortgage line starts on "Same". No percentage, amount or line is filled in, suggested or ticked. The form shows no inflation figure and no typical rise.
- **A percentage becomes an amount to the penny**, so the person sees the new amount before adding it. If the budget already changes that line later on, the percentage is kept in its place, so that later amount goes up as well.
- **A line that is not set takes no percentage**, and the form says why. It is never treated as £0.
- **An amount typed here replaces later ones.** If the budget already changes a line in the year, the form shows that amount and month under the line, and says that an amount typed here is used in its place.
- **A line the plan already changes is left to that change.** The form names it and does not ask about it again. A cost paid once that the plan already adds is not offered again.
- **An amount or percentage that cannot be read holds the form back.** It is never dropped without a word.
- **Money in is typed after tax.** The form does not work out tax. "New hours or a new job" does that.
- **A yearly bill changes from its next due month in the year.** Left empty, it stays the same.
- **A cost paid once can be added again a year on**, at the person's share, only when they tick it.
- **Savings and debt lines are left out**, also when they are paid once, and the form says so. Another change can be added to the plan for those.
- **An answer still to finish does not hide the rest.** The result counts every finished answer. The form can be added only when all are finished.
- **The year's totals** show "Your figures" beside "With this plan", with the same sums as the Year plan. Neither side shows while a line in the budget is not set.
- **Trying is free.** Saving follows the limit for every saved plan.
- **Lines that wait to be sent from a phone** are not asked about, because a plan cannot name them yet.
- **One switch, off by default**: `nextYearPlan`. It is never open to more people than `plans`.

## The example the tests are checked against

Pay is £2,400 a month. Rent is £950, other costs £1,155 and savings £150. Car insurance is £600 every March.

- **As it is.** 12 x 2,400 = 28,800 in. 12 x 2,105 + 600 = 25,860 going out. 12 x 150 = 1,800 saved. That leaves 1,140, and March is short.
- **Next year.** Pay is £2,500 from April, which adds 9 x 100 = 900. Rent is £1,000 from June, which adds 7 x 50 = 350. Car insurance is £660, which adds 60. 28,800 + 900 = 29,700 in and 25,860 + 410 = 26,270 going out. That leaves 1,630, and March is still short.
