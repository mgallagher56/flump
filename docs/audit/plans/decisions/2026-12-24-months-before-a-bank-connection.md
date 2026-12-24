# Months before a bank connection are the user's own (24 December 2026)

Loading a real account's history showed that months from before a bank connection could not be entered. Asked what to fix, the owner said: "have fable review everything and then start work on everything it suggests is needed". The independent Fable decider ruled that those months open, for a person and for a connected AI app alike.

- **From the first month the bank recorded**, past months come from the bank and stay locked. A bank-connected account with no month recorded by the bank yet has every past month open.
- **The months before it** can be added and corrected in "Add earlier months" and proposed by an AI app. The current month stays open, as before.
- **The rule has one home**, `isBankMonthLocked` in `apps/backend/src/modules/snapshots/bank-months.ts`. The History save (`PUT /snapshots/:month`) and a balances import now obey it too: before, only the page held a person back, and an import could replace a bank figure with a tick.
- **The first bank month is the earliest one that still holds the bank's own figure.** A month whose figure the user corrected while it was current is their figure, so if it was the bank's first month it stays theirs to correct.
- **An earlier month's figure is never saved for a month nobody gave one for.** "Add earlier months" shows it beside an empty field.

This changes the ruling of 11 December 2026 (connected accounts, this month only). An AI app still cannot delete a balance on a connected account.
