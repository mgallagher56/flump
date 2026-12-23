# E16. Overpaying the mortgage beside paying into a pension

Decisions: open (the solicitor's answer decides whether it is switched on; everything else is built)

> Go: owner, 22 December 2026 ("We can start these in parallel and all before launch"). Advice check: `fable-decider`, 22 December 2026: build it, keep it switched off until the solicitor answers "May Flump show mortgage interest saved beside a projected pension value including tax relief, on the person's own figures, with no ranking?". No Lifetime ISA column and no loan to value alerts. Not legal or tax advice.

## What it is

A fourth tool in the Mortgage page's "Estimate a change" zone, on web and phone: "Overpay beside a pension" ("or" would frame a choice). The same amount leaves take-home pay each month in both columns. Residential mortgages only (a buy to let's interest changes the owner's tax, which this does not work out), UK only, behind the rollout area `overpayBesidePension` (default off; unknown flags count as off). Nothing typed is saved or sent. A phone that is offline shows the areas it last saw, so someone who had the area on keeps the tool until the next read after it is switched off; it can never appear for someone who never had it.

Two exceptions to the UX guidelines, on purpose: a fourth tool in the zone (S6 asks for three), and two cards with headings inside it, because the two sides must look equal (R1). The tax rate and the years wait behind a quiet drawer, so three inputs are in view; the results name both. On the phone each side is a heading above its one card of rows, both sides alike, because a card round that card left too little room for the words at the largest text size.

## What it never does (advice policy R1 to R8)

- No winner, no difference between the columns, no "gives more", no chart, no sorting, no colour or size that differs between them. Same rows, same order, same type size. The mortgage comes first because it is the Mortgage page, whatever the figures.
- The words are fixed. None changes with which total is larger.
- The access age, the tax on taking money out and that values can fall are always in view, never behind a control.
- No button to change a saved overpayment or contribution (R5). No product or provider named (R3).
- The projection notice and the unverified tax notice stay (R6).
- It is not exposed to MCP, the AI context pack or AI questions (R7).

## Inputs

| Input | Starts at | Notes |
| --- | --- | --- |
| Less take-home pay each month | the zone's shared overpayment | the same amount in both columns |
| How the pension is paid | "Through work" when the saved facts allow, else "Your own pension" | "Through work" uses the saved method (salary sacrifice, or before Income Tax). It needs salary, employed, contribution and method saved |
| Pension growth a year, after charges | 5%, the retirement plan's middle case | an assumption the person sets, 0% to 12% |
| Tax rate when you take it out | 20% | 0, 20, 40 or 45%; in Scotland the year's Scottish rates |
| Years to compare | 10 | up to when the overpaid mortgage would end; the last year offered may stop part-way, and the page then says so |

## The sums

Let X be the monthly amount, m the months compared.

1. **Months compared.** `m = min(years x 12, M - 1)`, where M is the month the overpaid mortgage is cleared. In month M only part of X is needed, so the last month where both columns spend the full X is M - 1. An interest-only mortgage not cleared in the term uses the whole term as its limit.
2. **Overpaying.** Interest is added at a twelfth of the yearly rate, then the payment comes off (`simulateMortgageOverpayment`). Paid in = X x m. Less owed = balance without overpaying less balance with it, at month m. Repayment: interest not paid = less owed less paid in, and the total is less owed. Interest-only: less owed = paid in, the second row is "Lower interest payments over the period" (cash kept, not debt reduced), and the total is both together. The rate is held for the whole time.
3. **What reaches the pension each month.**
   - Your own pension: X / 0.8 = X x 1.25, the relief at source rate in every UK nation (never a Scottish band). Any further relief a higher rate taxpayer can claim is left out, and the page says so.
   - Through work: the extra yearly contribution C for which take-home pay falls by exactly 12X at this year's rates, from the take-home engine (`pensionForTakeHome`). Income Tax, National Insurance and, for salary sacrifice, student loan count, and the page then says that the cost of repaying that loan more slowly is not counted. Child Benefit's charge is left out: it moves in steps, so one cost could have two answers. An employer's own contribution, or National Insurance it passes on, is left out.
   - Salary sacrifice from 6 April 2029: National Insurance is due on sacrificed pay above 2,000 pounds a year (`UK_SCHEDULED_RULES`; the National Insurance Contributions (Employer Pensions Contributions) Act 2026, c. 15, got Royal Assent on 29 April 2026 and gives the power to make regulations, which had not been made by 22 December 2026). C is worked out twice, without and with that rule, and payments from April 2029 use the second.
4. **The pot.** Payments go in at the end of each month, as the overpayment does. Monthly growth is `(1 + g)^(1/12) - 1`. Growth shown = pot less paid in less relief.
5. **Tax when taken out.** Tax-free part = the lower of 25% of the pot and the lump sum allowance (268,275 pounds, from the year's rules). The rest is taxed at the chosen rate. The column's total is after that tax.
6. **The range.** Under the pension's total, the total after tax at the retirement plan's lower and higher cases (2% and 8%), always in view.

**No figures at all (both columns), with a plain reason**, when: paying through work is asked for without the saved facts it needs (the screens never offer it then); balance, rate, term or X is missing; the first month already clears the mortgage; the pay cannot carry the amount (C is above the pay left); C plus the saved employee and employer contributions is above the standard annual allowance; for your own pension, the yearly amount with relief is above the higher of 3,600 pounds and the saved salary; Scottish rates for the year are not published.

Each column's whole pounds add up on screen: paid in, relief and total are rounded, and growth or interest is what is left.

## Worked examples (2026/27, England; checked with a separate script, not the engine)

| Case | Figures |
| --- | --- |
| A. 200,000 at 4.5%, 25 years, X = 200, 10 years | paid 24,000; balances 145,316.96 and 115,077.34; less owed 30,239.61; interest not paid 6,239.61; overpaid mortgage ends in month 227 |
| A, own pension, 5%, 20% tax | 250 a month; relief 6,000; pot 38,590.79; growth 8,590.79; tax 5,788.62; total 32,802.17. At 2%: 28,176.82. At 8%: 38,276.41 |
| B. Interest-only, same loan | less owed 24,000; interest not paid 5,355.00; total 29,355.00 |
| C. 40,000 at 4%, 20 years, X = 1,000 | cleared in month 35, so 34 months at most |
| D. 45,000 salary, 5% salary sacrifice, X = 200 | C = 2,400 / 0.72 = 3,333.33 a year; from April 2029 2,400 / 0.80 = 3,000.00 (the 2,250 already paid is above the cap) |
| E. 60,000 salary, 5% salary sacrifice, X = 200 | C = 2,400 / 0.58 = 4,137.93; from April 2029 2,400 / 0.60 = 4,000.00 |

Design, then built figures and words, signed with conditions by `fable-decider`, 22 December 2026: it worked out every example and 14 more cases without the engine, and each total matched to the pound (a row can be a pound off, as the search lands a penny or two a year under). Every condition is in the text above and below. Known and not said on the page: the relief limit uses saved salary alone; sacrifice cannot take pay below the minimum wage; the low earner top-up, pots already saved using up the lump sum allowance, and effects on benefits and childcare help are not worked out.

## Words always in view

Under the mortgage column: "Money overpaid on a mortgage usually cannot be taken back out. Your lender may limit how much you can overpay without a charge."

Under the pension column (shared with the student loan calculator, `packages/copy/src/pensionAccess.ts`): "Most people cannot take it until 55, or 57 from 6 April 2028. Usually up to 25% is tax-free and the rest is taxed as income. Its value can go down as well as up."

Also under the pension column, following how the pension is paid and never the result:

- The monthly amount going in ("£277.78 a month goes in for £200 less take-home pay.") and the range line.
- Your own pension: "Not counted: extra relief that people who pay tax above the basic rate can claim, and the Child Benefit charge."
- Through work: "Not counted: anything an employer adds, and the Child Benefit charge."
- Salary sacrifice only: "With salary sacrifice, lower pay also lowers student loan repayments. The amount going in counts that, but not the cost of repaying the loan more slowly."
- A student loan plan whose threshold for the year is not published is left out of the sum, and the engine's own note says so in place of the line above.
- When the 2029 change alters the amount: "From April 2029 it is £250.00 a month in this estimate. National Insurance is planned on pay given up above £2,000 a year. The law allowing it has passed, and the rules setting the limit are still to come." Look at this line again when the regulations are made.
- "A lower annual allowance applies to some people. This uses the standard one."

The words live in `packages/copy/src/mortgageBesidePension.ts`, read by web and the phone.

Under both: "The mortgage rate, tax rates and growth are held the same throughout. Real ones change."

## Loan to value sentence

Separate from the comparison and not behind its switch: the owner approved the wording on 23 December 2026 and it is in the Loan to value tip (DECISIONS, "One sentence on how lenders use loan to value").

## Not in this piece

Overpayments that rise each year, a check on the lender's own limit, a Lifetime ISA, loan to value alerts, and pensions and inheritance tax. The older "Overpay or save" tool shows both totals with no winner since 23 December 2026, in its own change.
