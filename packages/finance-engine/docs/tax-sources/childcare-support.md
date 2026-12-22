# Childcare support: Tax-Free Childcare, funded hours and the Northern Ireland subsidy

Read on 2026-12-22 for tax year 2026/27. Held in `src/childcare-support.ts`, used by the childcare cost calculator. Flump does the sum for the support a person chooses to include. It never says whether they qualify.

## Tax-Free Childcare (all four nations)

Pages: https://www.gov.uk/tax-free-childcare, https://www.gov.uk/tax-free-childcare/check-if-youre-eligible

- "For every £8 you pay into the account, the government will top it up by £2": 20% of the bill.
- Up to £500 every 3 months for each child (£2,000 a year), or £1,000 every 3 months (£4,000 a year) for a disabled child.
- Each parent usually works and expects to earn at least the minimum wage for 16 hours a week on average over the next 3 months. Exceptions cover some leave, sickness, disability, caring and the first year of self-employment.
- Not available if either parent expects adjusted net income over £100,000 in the tax year.
- Until 1 September after the child turns 11, or 16 if disabled.
- Not at the same time as Universal Credit or childcare vouchers.
- The provider must be signed up to the scheme.

## Funded hours a year

| Nation           | Most                                                                                                                                            | Smaller amount                                                                  | Source                                                                                                                                                                                                  |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| England          | 1,140: 30 hours x 38 weeks, from 9 months to 4, working parents                                                                                 | 570: 15 x 38, every child aged 3 or 4                                           | https://www.gov.uk/free-childcare-if-working/check-youre-eligible and https://www.gov.uk/government/publications/early-education-and-childcare--2/early-education-and-childcare-valid-from-1-april-2026 |
| Scotland         | 1,140 a year, every child aged 3 to 5 before school, some aged 2                                                                                | none                                                                            | https://www.mygov.scot/childcare-costs-help/funded-early-learning-and-childcare                                                                                                                         |
| Wales            | 1,440: up to 30 hours x up to 48 weeks, aged 3 to 4, working parents. At least 10 of the hours are nursery education, which every child can get | not used                                                                        | https://www.gov.wales/childcare-offer-for-wales-campaign                                                                                                                                                |
| Northern Ireland | 855: full-time pre-school place, 22.5 hours x 38 weeks                                                                                          | 475: part-time place, usually at least 2.5 hours a day (12.5 a week) x 38 weeks | https://www.education-ni.gov.uk/sites/default/files/2026-03/Information%20for%20Non-Statutory%20PSEP%20Providers%20Guidance%20-%20Revised%20August%202025.pdf (paragraphs 10, 11 and 92)                |

Working conditions: England's follow Tax-Free Childcare's. Wales asks for the same earnings and gross income of £100,000 or less for each parent, or certain study or leave. Scotland and Northern Ireland have no work condition for the year or years before school.

Start dates and charges:

- England: from the term after the child reaches the age. Providers may charge for meals, nappies and trips, and may spread the hours over more than 38 weeks (https://www.beststartinlife.gov.uk/childcare-early-years-education/15-and-30-hours-support/faqs).
- Scotland: depends on the child's birthday (https://www.citizensadvice.org.uk/scotland/education_s/education_school_and_pre_school_education_s/pre-school_education_scotland.htm).
- Northern Ireland: the calculator links to https://www.nidirect.gov.uk/articles/pre-school-education-places, which covers applying for a funded pre-school place.
- Wales: usually from the term after the third birthday (the Childcare Offer page above).

## Northern Ireland Childcare Subsidy Scheme

Pages: https://www.nidirect.gov.uk/articles/help-paying-approved-childcare, https://www.early-years.org/nicss (Early Years runs the scheme for the Department of Education), https://www.education-ni.gov.uk/node/424281

- 15% off the bill, taken off by the provider, up to £203 a month for each child from 1 April 2026, or £406 for a child who gets the higher Tax-Free Childcare limit. Early Years asks for evidence that the child meets HMRC's Tax-Free Childcare test for a disabled child (https://www.early-years.org/nicss/parentsfaq), so one choice sets both higher limits. The Department says the 2025/26 limit of £184 rose by 10%.
- Parents must be using Tax-Free Childcare. From birth to 11.
- Order: the scheme's own example takes 15% off first, then Tax-Free Childcare covers 20% of what is left. £1,000 less £150 is £850, less £170 is £680.

## Choices in the sum

- One child at a time: every limit is for each child.
- The cost is taken as the same every month. A family whose bill is higher in some quarters may reach a limit the estimate does not show.
- Funded hours come off at the person's own hourly rate and never exceed the hours used. Providers may charge for meals and extras, which the estimate leaves out.
- The Childcare Element of Universal Credit is left out and only named (advice boundary policy: signpost only).
- The Northern Ireland limits change each April and the tool names the tax year of its rules. After 5 April 2027 it says they may be out of date until a new year is added.

## Sign-off

`fable-decider` (an independent Fable decider, not the owner) read these rules, the order of the sum and the calculator's words against the official pages on 22 December 2026 and signed them, with three wording corrections since made. Its hand-worked cases are the tests in `src/childcare-support.test.ts`.

- The words written after that were checked the same day by a second independent decider and signed, with three corrections to the Wales lines, since made. It also approved one switch for both higher limits.
- The calculator carries the standard projection notice and the tax year of its rules. Since the owner approved the advice policy's v1.3 conditions later that day, the notice leads with "Unverified estimate." and a line beside the figures says Flump does not check whether a family can get the support. A decider ruled on the same conditions that the starting values must be called an example, and that a change of nation never replaces funded hours the person set.
- Funded hours start from each nation's larger figure, with the smaller one and "Enter 0 for none" beside the field.
- Not confirmed by a Department of Education page: the £203 and £406 amounts. The Department confirms only the 10% rise from 1 April 2026; the amounts are Early Years'.
