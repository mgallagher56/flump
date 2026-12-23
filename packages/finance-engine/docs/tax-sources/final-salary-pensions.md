# Final salary and career average pensions

Read on 2026-12-23 by an independent decider (`fable-decider`). Held in `src/retirement.ts` (`finalSalaryAtAge`), behind the `retirementFinalSalary` switch. The people who run a scheme call these defined benefit pensions.

## The rules

- What it pays: "How much you get depends on your pension scheme's rules, not on investments or how much you've paid in." "The pension provider will promise to give you a certain amount each year when you retire." https://www.gov.uk/pension-types
- Tax: "You'll usually pay tax on income from your pensions. This includes your State Pension." https://www.gov.uk/tax-on-pension
- A lump sum from the scheme uses the lump sum allowance: "The full value of the pension commencement lump sum will be deducted from the member's lump sum allowance." https://www.gov.uk/hmrc-internal-manuals/pensions-tax-manual/ptm063240
- Ages: "The tax rules do not set a maximum age by which pension benefits must be put into payment." Ill health and protected pension ages allow earlier payment. https://www.gov.uk/hmrc-internal-manuals/pensions-tax-manual/ptm062100
- Rises once paid: public service pensions rose by 3.8% from 6 April 2026, "in line with the September-to-September increase in the Consumer Price Index (CPI)". https://www.gov.uk/government/publications/public-service-pensions-increase-2026 Other schemes must raise service from 6 April 1997 only, up to a limit of 5% or 2.5%. https://www.legislation.gov.uk/ukpga/1995/26/section/51
- Annual allowance: tested on "the increase in the value of the individual's promised benefits over the pension input period", with the yearly pension multiplied by 16. https://www.gov.uk/hmrc-internal-manuals/pensions-tax-manual/ptm053301

No official source says that statement figures are in today's prices, so the form says what the estimate assumes.

## In the estimate

- The person types the yearly amount before tax, in today's money, and the age the scheme pays it from (50 to 75). Nothing is added for the years between, or taken off for an earlier age.
- It is counted from the later of that age and the retirement age, and not at all when the plan ends first.
- One that goes up with prices is the same in today's money every year. One that stays the same amount is `amount / (1 + inflation)^years`, counted from the later of the age it starts and today.
- All of it is taxed as income with the State Pension and the taxed part of pension withdrawals. It is the same in every growth case and does not follow spending changes.
- When the salary percentages go into it, they build no pot and are left out of the amount paid into pensions.

Not modelled: a lump sum from the scheme and the allowance it uses, limits on yearly rises, early or late payment, the annual allowance for the pension. The estimate never shows a transfer value or sets one beside a pot.

## Signed cases

2026 to 2027, England. Age 55, retire at 65, plan to 85, inflation 2%, State Pension £12,000 from 67. All are in `src/retirement-final-salary.test.ts`.

| Pension                                        | Age | Before tax | Tax       | After tax |
| ---------------------------------------------- | --- | ---------- | --------- | --------- |
| £10,000 from 65, goes up with prices           | 65  | 10,000.00  | 0.00      | 10,000.00 |
|                                                | 67  | 22,000.00  | 1,886.00  | 20,114.00 |
| The same, stays the same amount                | 67  | 21,611.69  | 1,808.34  | 19,803.35 |
|                                                | 84  | 18,864.31  | 1,258.86  | 17,605.45 |
| £10,000 from 60, stays the same amount         | 65  | 9,057.31   | 0.00      | 9,057.31  |
|                                                | 67  | 20,705.60  | 1,627.12  | 19,078.48 |
| £10,000 from 68, goes up with prices           | 67  | 12,000.00  | 0.00      | 12,000.00 |
|                                                | 68  | 22,000.00  | 1,886.00  | 20,114.00 |
| £10,000 from 65 and a £100,000 pot (growth 2%) | 65  | 15,000.00  | 236.00    | 14,764.00 |
|                                                | 67  | 27,000.00  | 2,636.00  | 24,364.00 |
| £30,000 from 65 and £20,000 from 67            | 65  | 30,000.00  | 3,486.00  | 26,514.00 |
|                                                | 67  | 62,000.00  | 12,232.00 | 49,768.00 |
