# E25. Gift Aid and benefits in the £100,000 calculator, and student loan beside a pension

Decisions: open (whether the student loan comparison may be shown waits for the solicitor's answer, question 4 in the roadmap proposal; everything else follows the owner's go-ahead of 22 December 2026)

## A. The £100,000 calculator (open to everyone)

Slug `uk-100k-tax-trap-calculator`, web and phone. It stays last in the list and is not promoted (owner rule).

**New inputs**, both optional, both £0 to start, inside a closed "Benefits and Gift Aid" drawer under the three inputs there today:

- **Taxable benefits from work a year** (£0 to £30,000). Counts towards income for tax and adjusted net income. No employee National Insurance: employers pay it (Class 1A). It is not cash, so it is never part of take-home pay.
- **Gift Aid donations a year**, as paid (£0 to £20,000). Every £1 given takes £1.25 off adjusted net income and moves the band edges above basic rate up by £1.25. The donation itself is not taken off take-home pay, before or after, and the working says so.

**New in the details:** a table "Where adjusted net income is £100,000", with the pension contribution that brings it there in pounds, the same as a share of pay, and the drop in take-home pay, as three rows of the same size. That drop is labelled as compared with no contribution, since the headline figure is for the contribution typed. It shows for any pay above the line. The share is rounded up to one decimal place, the pounds up to a whole pound, so neither falls short. At or below the line, or where the contribution is over the calculator's £60,000 limit or the pay, one plain sentence takes its place. The contribution typed also shows its share of pay in the facts table.

It never says "to keep your allowance", offers no button that applies the figure, and says nothing about what to do (policy R1, R2, R5).

**Worked example (2026/27, England).** Pay £115,000, benefits £5,000, Gift Aid £800 paid, salary sacrifice £10,000.

| | Before | With £10,000 | At £100,000 |
| --- | --- | --- | --- |
| Adjusted net income: pay + 5,000 - 800 x 1.25 | 119,000 | 109,000 | 100,000 |
| Personal Allowance | 3,070 | 8,070 | 12,570 |
| Taxable income (Gift Aid does not lower it) | 116,930 | 101,930 | 88,430 |
| Tax: 38,700 at 20%, the rest at 40% | 39,032 | 33,032 | 27,632 |
| Employee NI on cash pay | 4,310.60 | 4,110.60 | 3,930.60 |
| Take-home pay (benefits left out) | 71,657.40 | 67,857.40 | 64,437.40 |

Contribution at £100,000: £19,000, 16.6% of pay (16.52 rounded up). Take-home pay is £7,220 lower.

## B. Student loan or pension (built, switched off)

A new calculator, `student-loan-or-pension-calculator`, web and phone. One switch, `STUDENT_LOAN_PENSION_SWITCH.open` in `@flump/copy/studentLoanPension`, is false: the tool is in no list, its address answers 404 on web and "not found" on the phone, and nothing links to it.

**What it compares.** The same drop in take-home pay for one tax year, used two ways: an extra payment to the loan, or a pension contribution by salary sacrifice.

**Inputs:** loan plan, whether a postgraduate loan is repaid as well, pay before tax, loan balance, less take-home pay a month (£10 to £500), and where you pay tax.

**Sum.** Extra payment = monthly amount x 12. Pension contribution = the sacrifice that lowers take-home pay by the same amount, found on the take-home engine by `pensionForTakeHome`, to be shared with the mortgage comparison (Income Tax, employee NI and the loan's own repayment all fall with it).

**Worked example (2026/27, England, Plan 2).** Pay £38,000, balance £45,000, £100 a month, so £1,200 a year. Each £1 given up costs 1 - 0.20 - 0.08 - 0.09 = 63p of take-home. 1,200 / 0.63 = £1,904.76.

| A year | Extra loan payment | Pension by salary sacrifice |
| --- | --- | --- |
| Extra paid to the loan | 1,200 | 0 |
| Repaid from pay: 9% above 29,385 | 775.35 | 603.92 |
| Paid into a pension | 0 | 1,904.76 |
| Loan left after the year, before interest | 43,024.65 | 44,396.08 |

The £1,200 less take-home pay is the same for both, so it stands once above the table.

**Why one year and no projection.** A 25 to 40 year projection would rest on guesses about pay, thresholds, inflation, loan interest and investment growth, and small changes would swap which side looks bigger. One year needs none of them. Both columns say what a year cannot show.

**Layout.** Two columns of equal weight, in a fixed order, same rows, same style. Each side is a list of the same rows with its own lines under it, side by side, or one under the other on a phone. No winner, no difference, no total, no colour (policy R1). Under each column, always in view and the same for everyone:

- Loan: repayments from pay depend on pay, not on the balance. An extra payment cannot be refunded. It lowers the total repaid only if the loan is cleared before it is written off. Any balance left when the plan ends is written off. Interest is added and is not shown.
- Pension: most people cannot take it until 55, or 57 from 6 April 2028. Usually up to 25% is tax-free and the rest is taxed as income. Its value can go down as well as up. Charges and growth are not shown. Salary sacrifice cannot take pay below the minimum wage. (The first three sentences are `PENSION_ACCESS_LINES`, to be shared with the mortgage comparison.)

**No figures** (one line instead): a blank figure, a date from 6 April 2029, nothing owed, a loan that would be cleared within the year, no published threshold for the plan and year, no Scottish rates for the year, or pay too low to cover the amount.

**In the working:** some employers do not offer salary sacrifice; it can affect pay-related benefits; employer's NI saving not counted; annual method.

**Not saved, not sent, no link from anyone's saved loan** (R4).

## Sources read on GOV.UK on 22 December 2026

- Adjusted net income (benefits counted, £1.25 for each £1 of Gift Aid): <https://www.gov.uk/guidance/adjusted-net-income>
- Class 1A is paid by employers only: CWG5 2026, paragraph 6
- Gift Aid: <https://www.gov.uk/donating-to-charity/gift-aid>
- Loan thresholds and rates: <https://www.gov.uk/repaying-your-student-loan/what-you-pay>
- Write-off terms, age 65, death and disability: <https://www.gov.uk/repaying-your-student-loan/when-your-student-loan-gets-written-off-or-cancelled>
- Extra repayments, no refund: <https://www.gov.uk/repaying-your-student-loan/make-extra-repayments>
- Salary sacrifice: <https://www.gov.uk/guidance/salary-sacrifice-and-the-effects-on-paye>
- National Insurance limit on salary sacrifice from April 2029: <https://www.legislation.gov.uk/ukpga/2026/15/enacted>
- Minimum pension age 57 from 6 April 2028: <https://www.gov.uk/government/publications/increasing-normal-minimum-pension-age/increasing-normal-minimum-pension-age>
