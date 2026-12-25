# Business and receipts

The Business pages keep a small business's regular costs, the payments made, their receipts, what the business owes back to its owner, the money that came in, its bank balance and its deadlines. None of it counts in the owner's own budget.

## Sub-features

- `biz-switch` go between Personal and the business, each with its own menu.
- `biz-name` name the business.
- `biz-costs` monthly and yearly costs add up to a yearly and a monthly figure.
- `biz-payment` add a payment with a receipt and open the saved receipt.
- `biz-owed` a payment the owner made is owed back until marked as paid back.
- `biz-balance` a typed bank balance, what should be there today, and the months of regular costs it covers.
- `biz-money-in` add money that came in and see each month beside what was paid.
- `biz-dates` add a deadline, mark it as done and agree the next date.
- `biz-ai` a connected AI app reads costs and payments once Business is shared, and proposes changes for review.
- `biz-separate` business costs stay out of the owner's budget.

## How to get to it (user POV)

- Switch Business on in Settings, What you use. Until it has a name it is one of the Income pages. From then on use the switch at the start of the top bar (`#space-switch`).
- The business has its own pages: Home (`/app/business`), `Costs`, `Payments`, `Money in` (`/app/business/money-in`) and `Dates` (`/app/business/dates`).
- Choose a payment in `All payments` to edit it or open its receipt.

## Driving it with verify-flump

Preconditions:

- Start the run with `V up --admin`, then switch the area on: `openArea(j, "Business", "/app/business")` from `scripts/lib.ts` does it from the Rollout page (`/app/features`) and waits for the page to open. The persona must have no business yet; `selfemployed` is the natural one. Shipped journey: `V drive business <run-id>`.

- **Find it.** On `/app/settings?tab=what-you-use` turn on `#section-switch-business`. `Business` is then a link beside `Income`, and there is no `#space-switch` yet.
- **Name it.** Choose `Name your business`, fill `Business name` in the dialog, then `Save`. The h1 is the name, and `#space-switch` appears with the same name. The menu is now Home, Costs, Payments, Money in, Dates. Press the switch and choose the link `Personal` to go back.
- **Costs.** On `/app/business/costs` choose `Add a cost`, fill `What is it?` and `Amount`, pick from combobox `How often is it paid?`, then `Save`. With £20 `Every month` and £60 `Every year`, `#business-year` on `/app/business` shows `£300.00` and `£25.00 a month, from 2 costs`.
- **Payment and receipt.** On `/app/business/payments` choose `Add a payment`, pick `Hosting` in `Which cost is it for?` (it fills in the name and amount), choose radio `Me`, and set a PNG on the dialog's first `input[type="file"]`. After `Save`, region `All payments` says `with a receipt` and region `Owed back to you` shows `£20.00`.
- **Open the receipt.** Reload, choose the payment, and read the `View ...` link in dialog `Edit payment`. Its address starts `/app/business/receipts/` and answers 200 with a JPEG.
- **Pay back.** Choose `Mark as paid back`, and again in the dialog. The `Owed back to you` region goes, and `All payments` says `paid back` after a reload.
- **Balance.** On `/app/business`, in region `In the bank`, choose `Add bank balance`, fill `Balance` with 500 and `Save`. It shows `£500.00` and, with the costs above, `20 months`.
- **Money in.** On `/app/business/money-in` choose `Add money in`, fill `What was it for?` and `Amount`, then `Save`. Region `Month by month` says `£250.00 in and £20.00 out`.
- **Dates.** On `/app/business/dates` choose `Add Confirmation statement`, fill `Date it is due` and `Save`. `Mark as done: Confirmation statement` opens a dialog with the next year's date filled in.
- **People.** On `/app/business/people` choose `Add a person`, fill `Name` and `Save`. `Invite: <name>` opens a dialog, and `Make a link` there shows the link once. Then `Who paid?` on a payment lists them, and Payments has a `Mark as paid back to <name>` button.
- **Budget.** `api("/budget-entries")` has no business cost in it.

## Gotchas

- The page behind an open dialog has no roles, so wait for the dialog to close before checking that a region is gone.
- The business is not on the `/api` allow-list. Prove it with a reload.
- A receipt photo is saved as a JPEG whatever type was chosen, so do not compare it with the file you sent.
- A second drive on the same run fails at naming, because the business is already named. Use a fresh run.
