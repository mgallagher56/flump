# Plan a change

A person tries changes to their budget and sees the next two years beside their own figures. A saved plan never changes the budget until they choose `Use in my budget` for one change and save it.

## Sub-features

- `pc-starters` eleven ways to start: a big cost, lower pay, new hours or a new job, going self-employed, income stopped, a cost that went up, moving home, having a child, and adding, changing or stopping a line.
- `pc-try` the five "Things you could try" on the Year plan, each a form in a new plan, for Flump Plus.
- `pc-next-year` "Plan next year", one form for the year after this one, from the starters or the Year plan.
- `pc-result` both sides worked out as the person types, before anything is saved.
- `pc-save` one saved plan on the free plan, and more with Flump Plus.
- `pc-use` one change opens in the Budget form, and leaves the plan once it is saved.

## How to get to it (user POV)

- In the menu open `Budget`, then `Plan a change`.
- Open `/app/plan-a-change`.

## Driving it with verify-flump

Preconditions:

- Start the run with `V up --admin`. Shipped journey: `V drive plan-a-change <run-id>`, with the homeowner persona. It switches on `Budget dates`, `Yearly and one-off bills`, `Plan a change` and `Flump Plus`.
- `V drive plan-a-change-pay-and-home <run-id>` works out new hours and a bought home in one plan. It leaves `Flump Plus` off and can run again on the same run.
- `V drive plan-a-change-having-a-child <run-id>` works out leave pay, Child Benefit and childcare in one plan, and checks that the saved plan names no leave. It can run again on the same run.
- `V drive plan-a-change-self-employed <run-id>` works out the tax on new work beside a job that stops, and checks that the saved plan holds only its lines. It can run again on the same run.
- `V drive plan-a-change-next-year <run-id>` opens the form from the Year plan, puts a percentage on one bill and reads the year's totals. It also switches on `Year plan` and `Plan next year`. It can run again on the same run.
- `V drive plan-a-change-things-to-try <run-id>` opens the list from the Year plan, pauses a cost and sets more aside. It switches on `Flump Plus` at the end to see the note, so drive it last or on a new run.
- `V drive plan-a-change-next-few-years <run-id>` reads the list of dates, sets its last debt's month beside the Debt page's, adds a plan's changes and turns `Flump Plus` on to see the one line. Drive it last or on a new run.
- `V drive plan-a-change` needs a run with no saved plan. A second drive on the same run fails at the first step, so start a new run.

- **Plan a big cost.** £6,000 in one go three months on takes left over from £1,620 to £4,380 short. The hand working is at the top of the journey.
- **Add a dearer bill.** 10% more on Energy from next month takes it to £4,534 short.
- **Save it.** The budget entries read back the same as before.
- **Save a second plan.** The free limit shows by the button and the typed change stays.
- **Use the cost.** The Budget form opens filled in. After Save the entry is a one-off due that month, and only that change has left the plan.

## Gotchas

- The free limit applies only while the `Flump Plus` area is on. With it off, a second plan saves.
- After the first save, wait for the address to hold the plan's id before a reload.
- `V seed` does not see a saved plan as a change, so it leaves the plan in place.
