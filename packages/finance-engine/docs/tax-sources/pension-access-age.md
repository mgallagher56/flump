# Minimum age for taking a pension

Read on 2026-12-22 by an independent decider (`fable-decider`). Held in `src/uk-pension-access.ts`, used by the retirement plan (`src/retirement.ts`) on the web, the phone, the household view and the AI tools.

## The rule

| Pension taken            | Usual minimum age |
| ------------------------ | ----------------- |
| Before 6 April 2028      | 55                |
| On or after 6 April 2028 | 57                |

- Finance Act 2004 s.279(1), as substituted by Finance Act 2022 s.10: "on and after 6 April 2028, 57". https://www.legislation.gov.uk/ukpga/2022/3/section/10/enacted
- HMRC manual PTM062100: "From 6 April 2028, the normal minimum pension age will increase from age 55 to age 57." https://www.gov.uk/hmrc-internal-manuals/pensions-tax-manual/ptm062100
- GOV.UK policy paper: "The increase in NMPA (normal minimum pension age) will have effect on and after 6 April 2028." https://www.gov.uk/government/publications/increasing-normal-minimum-pension-age/increasing-normal-minimum-pension-age

Exceptions the estimate cannot see: protected pension ages (PTM062205, PTM062215), ill health (PTM062100) and the police, fire and armed forces schemes, which stay at 55. So the words are always "the usual minimum age".

## From a birth year to an age

The plan knows a birth year and counts whole years. Born 1971 or earlier: 55. Born 1972 or later: 57.

- Born 1971: 57 in 2028. Someone still 56 on 6 April 2028 may have a gap of some months. The page says the estimate does not show it.
- Born 1972 or 1973 (to 5 April): 55 before the change, so may be able to take a pension for a time. The page says the estimate leaves that out.

Not found in the sources read: what applies on 6 April 2028 to someone aged 55 or 56 who has already started taking a pension. No wording states it.

## Worked example, signed 2026-12-22

Age 40, retiring at 50, plan to 90. Pension £200,000, ISA £80,000, State Pension £12,547.60 from 67. 2026/27, England. Middle case: real rate 1.05 / 1.02 - 1.

| Age | ISA      | Pension   | State Pension | Tax      | After tax |
| --- | -------- | --------- | ------------- | -------- | --------- |
| 50  | 4,580.91 | 0         | 0             | 0        | 4,580.91  |
| 57  | 4,580.91 | 15,636.06 | 0             | 0        | 20,216.97 |
| 67  | 4,580.91 | 15,636.06 | 12,547.60     | 2,340.93 | 30,423.64 |

Before the fix of December 2026 the estimate showed 16,033.19 a year from age 50, with 11,452.28 of it from the pension.
