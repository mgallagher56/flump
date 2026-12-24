# When this month counts as recorded (24 December 2026)

Balances for every account saved through an import still showed the month as not recorded, because only a finished check-in counted. The owner chose "Yes, count it as recorded". The independent Fable decider set the conditions.

- **This month is recorded** once its check-in is finished, or once every open account has a figure for it, whoever gave the figure: the person, a bank or an import.
- **One balance saved on its own still does not count** (CH-3) while another open account has no figure. With one open account, or the others standing at zero, one saved balance is every figure, so it does.
- **An account at zero is passed over** only when its saved balance and its last recorded value are both zero. Closed accounts are left out. An account added this month counts through the balance it was added with (saved as `backfill`); the check-in still asks for it.
- **"Check-in finished" is a separate fact.** Reminders, "Next check-in" and the check-in button read finished check-ins only. History then says "December balances saved. Check-in not done".
- **The rule has one home**, `holdPendingMonth` in `packages/finance-engine/src/check-in.ts`: net worth history, Your year and recorded against estimate use it on web and phone.
- **An AI app** sees how many accounts behind a figure are carried forward (`accountsCarried` of `accountsTotal`). `carriedForward` is true only when an amount other than zero is carried.
- **Left as they were:** the small trend bars on Home and Accounts draw a bar for any month with a figure.
