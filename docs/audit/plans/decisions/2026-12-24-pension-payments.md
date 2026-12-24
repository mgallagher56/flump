# Pension payments you make yourself (24 December 2026)

The owner thought the pension pages only suit pensions paid through an employer, "but there are a lot of self-employed people who pay into a SIPP", and asked for the gaps to be checked in the app, compared with the plans and then built (24 December 2026).

This is the first part: recording what a person pays into their own pension, showing the 20% top-up, and taking the higher rate relief off the Self Assessment estimate. The Pension page for self-employed people is the second part.

## What was wrong

The only pension record was "Employee pension contributions", under Employment (PAYE). It is taken off PAYE pay, and a self-employed person has none, so the record saved and changed nothing. With £60,000 of profit and £8,000 paid into a SIPP the estimate stayed at £13,888.60, where relief makes it £11,942.60.

## The record

- A pension payment is a tax record: source `savings`, type `expense`, category `personal_pension`. Nothing new is stored, so export, erasure, copying a year, offline changes and AI tools work as they do for other records. The API's list of sources cannot grow, because phone apps already installed refuse a source they do not know.
- The amount is what the person paid, before the top-up. The page shows the top-up and the total beside it.
- It can be linked to a Pension account. It never changes that account's balance.
- It is not a cost: it is left out of income after expenses and out of each source's total.

## The sums

For a year, P is what was paid.

1. **With the top-up:** G = P / 0.8, in every UK nation (relief at source, FA 2004 s.192).
2. **The limit:** relief is given on no more than the higher of £3,600 and the year's UK earnings (FA 2004 s.190): PAYE pay with bonuses and taxable benefits, and trading profit. Rent, interest and dividends are not earnings. A logged net pay pension uses the same limit first. Under salary sacrifice the amount sacrificed is not pay.
3. **Bands:** the basic rate limit, and every limit above it, goes up by the relieved amount (FA 2004 s.192(4)). In Scotland the 20% band's limit and those above it go up. Savings and dividends use the raised UK limits.
   The Personal Savings Allowance and the dividend bands use the same raised UK limits, in Scotland too.
4. **Personal Allowance:** the taper reads adjusted net income, which is total income less the relieved amount (ITA 2007 s.58).
5. **The estimate:** the year's Income Tax is worked out with and without 3 and 4. The difference is the extra relief, shown as one line. Every other line is as it would be without the payment, so the lines still add up.
6. **PAYE** tax is what the employer takes, so it does not change. If the relief is more than the rest of the bill, the difference is shown as an expected repayment.
7. **National Insurance** does not change.

A year can be worked out on two property routes, and finance cost relief (Section 24) has a cap. The estimate with relief decides both, as the return would: the payment can change what is carried forward. Payments on account and the "expected repayment" read the bill after relief.

## What the page says

- **Over the limit:** the page says what the payments come to and what the estimate counts. It never says how much more could be paid (advice boundary R1, R2).
- **Annual allowance:** when payments in the estimate pass the standard annual allowance, one line says so and that no charge is worked out. Other payments an employer makes are not in the records.
- **Age 75:** the form says the provider adds relief until 75. The estimate does not check the person's age.
- **A year with no estimate:** an estimate needs income outside PAYE, so an employee whose only record is a pension payment sees what was paid and the top-up, and a line saying when the relief will show. Working the relief out from a salary alone is not built.
- **No extra relief:** at the basic rate the top-up is all there is, and the page says why no more shows.

## Phones not yet updated

An app installed before this shows the record under Savings with its category's id, counts it as a savings expense and shows no relief, so its estimate is higher than the website's for the same year. It can delete it, but cannot save a change to it without choosing another category. Nothing is lost, and updating the app puts it right.

## Checks

- The sums, the record and the words were ruled by `fable-decider` (an independent Fable decider, not the owner) on 24 December 2026, signed with conditions, before the build. A second one worked the built sums by hand the same day, signed them, and set the final words.
- FA 2004 s.188, s.190 and s.192, and ITA 2007 s.58, were read from stored copies of legislation.gov.uk.
