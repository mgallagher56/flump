# Payments on account in the tax pot (24 December 2026)

The owner, on the tax pot's line saying that the monthly amount does not include payments on account: "Allow changing the mode to payments on account if the user's circumstances require it so it's easier to manage their tax pot".

It adds a choice to [the tax pot](./2026-12-22-tax-pot.md). `fable-decider` (an independent Fable decider, not the owner) ruled every sum, word and worked example the same day, before the build.

- **The choice.** "What the monthly amount covers": "Bills only" (the default) or "Bills and payments on account". One yes or no on the profile (`user_profiles.tax_pot_payments_on_account`), saved as it changes. With "Bills only" every figure and word is as it was.
- **The sums.** Each year's payment on account is half its estimated bill, to the nearest pound, when the estimate expects them. 31 January is the year's bill, less the two payments on account towards it, plus the first one towards the next year. 31 July is the second one. The pot counts towards the earliest payment first, and each remainder is spread over its months, as for the bills.
- **Never twice.** Each payment on account is added on two dates and taken off the next year's bill. The latest year's are added too: they are asked for on those dates, and the year they go towards has no bill listed yet.
- **Dates that have passed.** A payment on account with a past date counts as paid. Otherwise the next bill would jump by that amount the day after it was paid. Flump does not record payments to HMRC, so the card says that this is assumed.
- **No estimate for the year before.** Nothing is taken off, and the card says so.
- **More than the next bill.** The bill is £0, and the card states what is over. It is not taken off another payment, because Flump cannot know whether HMRC repays it.
- **Who sees it.** Everyone who sees the card, in the same place (R4). It is never picked, hidden or pointed to because of an estimate. If no estimate expects payments on account, the choice stays as saved, the figures are the bills alone, and a line says so.
- **Privacy.** One more setting about the person's own planner, as the 22 December ruling. It is in the export, goes with erasure and with a financial data reset, and is never read by the household or an AI connection. Turning it on needs the `taxPot` area open; turning it off never does.
- **Known limit.** Someone HMRC never asked for a past payment sees a lower amount than they need. "Payment dates" in the workings assumes no payments on account were made, so its January figure can differ. Each states what it assumes.
