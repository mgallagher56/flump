# The shared budget in two currencies (23 December 2026)

The owner said "yes" on 22 December 2026 to converting shared accounts, household net worth and the shared budget at Frankfurter rates ("Two currencies in one household" in [DECISIONS.md](../DECISIONS.md)). The budget came second. The session building it chose the rest.

- **Converted before any line is worked out.** Each saved amount is converted from the currency it is kept in. That includes a connected account in another currency inside a household where both people use the same one. A converted cost shows its original amount.
- **With no rate, the budget still answers.** It gives no figure (`totalMonthly` is null), but it does give the person's own lines, unconverted, so they can stop sharing one.
- **Only what is counted names a currency.** The rates listed cover shared items that a figure uses. An unshared line or account is never a reason to list one.
- **Housing in two currencies** (two mortgages, say) has no amount beside its own switch, because adding them needs a rate. The shared budget converts each and adds them.
- **An estimated minimum payment** is worked out from the converted balance, so its floor of 25 is in the viewer's currency. The two people can see slightly different estimates.
