# The phone's Retirement what-if works from what each box holds now

25 December 2026. The owner asked for this fix the same day.

## The fault

The phone's Retirement what-if kept two records for each box: what it held, and the last figure it could take. Every result was worked out from the second. Typing 700 as a retirement age passes through 70, so the closed section went on saying "retiring at 70". Emptying a box, or adding a letter to it, left the result for the figure before it on the page.

## The rule

This replaces ruling 7 of E12 S18 for `RetirementWhatIf`, and matches what the Pension what-if already does (`2026-12-24-pension-page-self-employed.md`).

- An amount outside the limits, or words the box cannot read, shows the error. No result, chart or pounds line shows, and nothing is read out.
- A blank box counts as the saved plan's figure and stays blank. For plan-to-age, never lower than the retirement age in use allows.
- While a box is blank or refused, everything else on the page works from the saved figure for it, including the closed section's line and the limits of the other age box.
- A plan-to-age that is blank or refused is put back whenever the retirement age box changes, even to a blank or refused figure, because its limits move with it. It shows the figure the result uses, or the saved plan's while no result shows. A plan-to-age the box took is kept.

The two lower pay boxes never kept an earlier figure. They are used, and checked, only once both hold something. The other what-ifs that ruling 7 names are unchanged.

## Checks

Tests type each box through a figure it can take to one it cannot, add a letter to it, and empty it.

An independent `fable-decider` (not the owner) signed this departure from ruling 7 of E12 S18 and the changed test expectations on 25 December 2026. It applies to `RetirementWhatIf` only. Device check of 700 and 70x on a phone: outstanding.
