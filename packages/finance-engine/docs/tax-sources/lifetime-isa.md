# Lifetime ISA

Read on 2026-12-23 by an independent decider (`fable-decider`). Held in `src/uk-lifetime-isa.ts`, used by the retirement plan (`src/retirement.ts`) on the web, the phone, the household view and the AI tools. Read again when the law for the First Time Buyer ISA is published.

## The rules

| Rule                                  | Figure                   |
| ------------------------------------- | ------------------------ |
| Most one person can pay in a tax year | £4,000                   |
| Government bonus                      | 25%, up to £1,000 a year |
| Payments and bonus stop               | on turning 50            |
| Taken out for any reason, no charge   | from age 60              |

- GOV.UK: "You can put in up to £4,000 each year, until you're 50." "The government will add a 25% bonus to your savings, up to a maximum of £1,000 per year." "When you turn 50, you will not be able to pay into your Lifetime ISA or earn the 25% bonus." https://www.gov.uk/lifetime-isa
- GOV.UK: withdrawals without a charge when "aged 60 or over", "buying your first home" or "terminally ill, with less than 12 months to live". https://www.gov.uk/lifetime-isa/withdrawing-money-from-your-lifetime-isa
- First Time Buyer ISA, government response: a new account from April 2029, with "existing LISA accounts opened until that point able to continue under existing terms". This is a stated policy, not yet law. https://www.gov.uk/government/consultations/first-time-buyer-isa-consultation/outcome/first-time-buyer-isa-consultation-government-response

Not modelled: the 25% charge on other withdrawals (20% for some first homes from 29 October 2026), first homes and terminal illness.

## In the estimate

The plan counts whole years, so payments stop at the start of the year someone turns 50, or when they retire if sooner. Payments above the limit are not counted: more cannot be paid in. The limit covers all of a person's Lifetime ISAs, each scaled by the same share, and stays £4,000 in today's money. The pot grows at its own saved rate until 60 (or the retirement age if later) and is then drawn to the plan's end, untaxed.

The bonus is counted only behind the `retirementLifetimeIsa` switch. The rest always applies.

## Signed cases

Inflation 2%, no State Pension. All cases are in `src/retirement-lifetime-isa.test.ts`.

| Case                                                       | Before the change | Without the bonus | With the bonus   |
| ---------------------------------------------------------- | ----------------- | ----------------- | ---------------- |
| Age 40, retire 55, plan to 90, £20,000, £200 a month at 2% | 1,600.00 from 55  | 1,466.67 from 60  | 1,666.67 from 60 |
| The same, retire 65                                        | 3,200.00          | 1,760.00          | 2,000.00         |
| Retire 65, £400 a month (£4,000 a year counted)            | 5,600.00          | 2,400.00          | 2,800.00         |
| Age 40, retire 55, at 4%                                   | 2,724.12 from 55  | 2,736.99 from 60  | 3,093.82 from 60 |
