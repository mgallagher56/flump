# Group expenses

The Group expenses page keeps the shared costs of a group of friends. It shows what the reader is owed or owes, who should pay whom, each cost and payment, and a link that lets people without a Flump account look at the group.

## Sub-features

- `grp-create` make a group with named people.
- `grp-balance` costs paid by different people give the right balance, to the penny.
- `grp-settle` recording a payment takes it off what is owed.
- `grp-undo` a deleted cost can be put back from the activity.
- `grp-share` the share link shows the group to someone signed out, and stops when turned off.

## How to get to it (user POV)

- Open `/app/split-costs`, or choose `Group expenses` in the navigation once the area is on.
- Choose a group's name in the list to open it.
- Someone without an account opens the share link, `/split/<code>`.

## Driving it with verify-flump

Preconditions:

- Start the run with `V up --admin`, then switch the area on: `openArea(j, "Group expenses", "/app/split-costs")` from `scripts/lib.ts` does it from the Rollout page (`/app/features`) and waits for the page to open. Any persona in pounds works. Shipped journey: `V drive group-expenses <run-id>`.

- **Create.** Choose button `New group`. In dialog `New group` fill `Group name`, `Your name in this group`, `Name of person 2` and `Name of person 3`, then `Create group`. The h1 is the group's name and region `Costs` says `No costs yet`.
- **Add costs.** Choose `Add a cost`. In dialog `Add a cost` fill `Amount` and `What was it for?`, pick the name in combobox `Paid by`, then `Save`. For £90 paid by the reader and £30 paid by Priya, split between three, `#split-your-balance` shows `£60.00`, then `£50.00`. Region `Settle up` shows `Priya pays you` £10.00 and `Tom pays you` £40.00.
- **Settle.** Choose `Mark as paid: Tom pays you`. Dialog `Record a payment` already holds 40; choose `Save`. The balance is `£10.00`.
- **Delete and put back.** In `Costs` choose the cost, then `Delete cost`, and confirm in alertdialog `Delete Tickets?`. The balance is `£20.00`. Choose `Activity`, then `Put it back: Tickets`. The balance is `£10.00` again.
- **Persistence.** Reload. Then `/app/split-costs` lists the group with `3 people, 2 costs` and the same figure.
- **Share.** Choose `Share`, then `Make a link` in dialog `Share with the group`; its textbox holds the link. Open it in a new browser context with no session. After `Turn off the link`, confirmed in the alertdialog, the same link shows the h1 `This link does not work`.

## Gotchas

- Groups are not on the `/api` allow-list, so `api()` cannot read them back. Prove them with a reload and the signed-out link.
- The run's signed-in page cannot prove the share link: use `page.context().browser()?.newContext()`.
- Groups stay on the run after the journey. Give each one its own name.
