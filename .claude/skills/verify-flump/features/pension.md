# Pension for self-employed people

For a self-employed person, the Pension page counts the payments into their own pots, such as a SIPP. It shows no employer, rate or salary sacrifice. "Estimate a change" takes the pounds they pay a month before the provider's top-up, and nothing typed there is saved. The employed page is covered by unit tests and stories.

## Sub-features

- `pen-own-in` "Going in each month" is the payments into the pots, with the top-up.
- `pen-own-details` "Your pots" ends with the saved income and a link to Self Assessment.
- `pen-own-what-if` a change in pounds a month shows the change in take-home pay, in the pension and what is covered.
- `pen-own-hint` the pot form says to enter the amount with the top-up.
- `pen-own-child-benefit` Child Benefit starts from the saved income and says no pension payment is off it.

## How to get to it (user POV)

- Open `/app/pension` with "Self-employed" saved as the employment type in Profile.
- Choose `Show estimate: change what you pay in` to open the zone.

## Driving it with verify-flump

Preconditions:

- The `selfemployed` persona (£46,000, Wales, `Personal pension` paid £300 a month): `V up --persona selfemployed`. Shipped journey: `pension-self-employed` (`V drive pension-self-employed <run-id>`).

- **Going in.** `[data-kpi-card]` with `Going in each month` shows `£300` and `Payments into your pots`.
- **What-if.** Type `400` into textbox `You pay in each month`. The zone shows `-£160 a month`, `+£200 a month` and `£40 a month` covered.
- **Not saved.** Reload; the card still shows `£300` and the zone starts from `£240`.
- **Pot form.** Choose `Add pension pot`; the dialog says to enter £100 when £80 is paid and £20 is added.
- **Child Benefit.** On `/app/take-home`, open `Child Benefit` and choose 1 child; the income box holds `46,000`.

## Gotchas

- The pot holds the amount with the top-up; the what-if takes the amount before it. £300 on the pot is £240 in the input.
- Type into slider pills by clicking, selecting all and typing; `fill()` appends.
