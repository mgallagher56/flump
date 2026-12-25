# Goals in order (24 December 2026)

The owner asked for "goals in order" as part of the year plan on 22 December 2026. On 24 December 2026 they approved one new line in the advice policy (v1.10): "A person may save the order of their own goals. Flump never sets, sorts or suggests one."

- **The order is the person's own.** It starts empty, and what is not in it is listed as Flump holds it, never sorted by rate, size or date.
- **What is left goes to the first in the order.** Each one keeps the payment made now, which is already in the budget. This month's left over, held level, is added to the first one not reached, and what it does not need goes to the next in the same month.
- **A cleared debt's own payment stops.** It does not move to the next one.
- **Joint accounts count in full**, as on the Savings goals and Cards and loans pages.
- **The first month is next month**, because this month is part gone, and nothing past 50 years is given a month.
- **Moving a row is a try.** The page sets the order being tried beside the saved one, in months. Nothing is saved until "Keep this order".
- **Months only.** No interest saved, no total and no better order, because those would rank the choices.
- **No month where it could count money twice.** A payment that may not be in the budget, or an entry that is not set, gives no month in the order, and the page says why. A line that is not linked holds a payment only when its amount covers it.
- **A budget that leaves nothing adds nothing.** Each one is shown at what is paid now, and the page says so.
- **A goal with no amount is named and left out.** A goal rate that is not set counts as 0%, and the working says so. A debt with no rate has no month.
- **Trying is free and keeping needs Flump Plus.** Someone whose Plus has ended can still see and clear the order they saved.
- **What is stored**: `user_profiles.goal_order`, a list of goal and debt ids. A goal that is saved but has no row, such as one already reached, keeps its place when the order is saved again. Taking everything out of the order clears those too, so nothing stays saved that the page cannot show. No AI connection can save it.
- **A failed read is never an empty order.** If the goals cannot be read the page says so, so a saved order cannot be overwritten by one with goals missing.
- **One switch, off by default**: `goalsInOrder`, on the Year plan page.
- **Shown at one glance, loaded after first paint.** On the website the heading is in place at once, so a link lands on it, and the working part of the section loads after.

## The example the tests are checked against

£95 is left each month and nothing earns or costs interest. The card owes £1,200 and £50 is paid. The holiday has £600 of £1,500 and £25 goes in. The fund has £1,000 of £3,000 and nothing goes in.

- **At what is paid now.** Card: 1,200 / 50 is 24 months. Holiday: 900 / 25 is 36 months. The fund has no month.
- **Card, holiday, fund.** The card gets 145 a month. After 8 months 40 is owed, which its own 50 covers in month 9, so that month's 95 goes to the holiday: 600 + 9 x 25 + 95 = 920. The holiday then gets 120 a month and is at 1,400 after month 13. Month 14 needs 100, of which 25 is its own, so 20 goes to the fund. The fund is at 1,020 + 21 x 95 = 3,015 in month 35.
- **Holiday, card, fund.** The holiday gets 120 a month: 1,440 after month 7. Month 8 needs 60, of which 25 is its own, so 60 goes to the card: 1,200 - 8 x 50 - 60 = 740. The card then gets 145 a month and is at 15 after month 13. Its own payment clears it in month 14, so 95 goes to the fund: 1,095 + 20 x 95 = 2,995 in month 34 and 3,090 in month 35.
- **A cleared card's payment.** With £100 owed, £50 paid and nothing left over, the card is gone in month 2 and the fund still gets nothing.
- **Two goals on one account.** They share one balance of £600, which gets 25 + 95 = 120 a month. £1,500 is reached in 7.5 months, so month 8, and £1,800 in month 10.
- **Interest.** At 12% a year, or 1% a month, £100 becomes 101.00 - 50 = 51.00, then 51.51 - 50 = 1.51, then 1.53, which the third payment clears.
- **The last penny.** £98.52 becomes 99.51 - 50 = 49.51, then 50.01 - 50 = 0.01, which counts as cleared in month 2.
