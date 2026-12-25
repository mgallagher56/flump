# The Pension page for self-employed people (24 December 2026)

The second part of the owner's ask of 24 December 2026 (the first is `2026-12-24-pension-payments.md`). The page asked everyone for a salary, an employer's rate and salary sacrifice. A self-employed person who pays into a SIPP has none of these, so "Going in each month" stayed empty and "Estimate a change" always said details were missing.

## What counts

- The page is the self-employed one when the saved employment type is self-employed.
- Owner decision D-8-A stands: a percentage is for a workplace scheme, an amount is for a personal or SIPP pot. So this page counts the amounts on the pots and no rate. A rate saved in the profile still counts in take-home pay, and the page says it is left out here.
- A pot holds the full amount going in, with the provider's top-up, as the retirement plan already counts it. The form now says so.
- With no payment on a pot, the page asks for one. It never shows £0.

## The sums

1. **What the person pays** is the pot's amount x 0.8, because the provider adds basic rate relief (FA 2004 s.192(1)).
2. **The what-if** takes pounds a month before the top-up. Payments use relief at source: the basic rate limit goes up by the amount with the top-up, and Class 4 National Insurance does not change. The most it takes is the annual allowance a month, or the saved amount if that is higher.
3. **The £100,000 line** takes the payments on the pots off adjusted net income (ITA 2007 s.58). This now applies to employed people with a personal pot too. It does not lower the pay National Insurance is worked out on.
4. **Child Benefit** starts from a self-employed person's saved income, which was blank before. No pension payment is taken off it, and the note says to take it off. The household comparison is unchanged.

Worked by hand, England 2026/27:

| Case | Result |
| --- | --- |
| £60,000 income, £250 a month in the pot, paying £400 instead of £200 | Take-home £44,311.40 to £42,511.40, so £150 a month less. £250 a month more goes in, of which £100 is top-up and relief |
| £110,000 income, £500 a month in the pot | Adjusted net income £104,000. £4,000 more a year is £267 a month before the top-up, so the button fills in £667 |

## Limits

- The take-home estimate limits relief to the year's income. It does not count the £3,600 floor for someone who earns less than that.
- Payments above the income are left out of both sides of the estimate, and it says so.

## What the phone's input cannot take

The phone's what-if works from what the box holds now. An amount outside the limit, or words it cannot read, shows the error with no helper line and no result. A blank box counts as the saved contribution. It used to keep the last figure it could take, so typing 5000 showed results for the 500 it passed through (seen in the device check on Android, Pixel 8, 25 December 2026). This applies to the percentage for employed people too, and replaces ruling 7 of E12 S18 for this input.

## Checks

The sums and the choices were ruled by `fable-decider` (an independent Fable decider, not the owner) on 24 December 2026, before the build. A second one worked the built sums by hand the same day, signed them, and set the final words.

A third `fable-decider` (independent, not the owner) signed this departure from ruling 7 of E12 S18 on 25 December 2026, with the changed test expectations: keeping the last figure showed results for a figure nobody typed, and holding at the limit was rejected because it cannot express the half-step percentage and would show the outcome of the full annual allowance for a slip. It applies to `ContributionWhatIf` only; the other what-ifs in ruling 7 are unchanged. It asked for a second device check of the fix, which passed on Android (Pixel 8, light, normal text size) on 25 December 2026: 5000 typed slowly and quickly, and 41%, each showed only the error.
