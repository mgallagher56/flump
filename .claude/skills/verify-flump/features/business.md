# Business and receipts

The Business page keeps a small business's regular costs, the payments made, their receipts, and what the business owes back to its owner. None of it counts in the owner's own budget.

## Sub-features

- `biz-name` name the business.
- `biz-costs` monthly and yearly costs add up to a yearly and a monthly figure.
- `biz-payment` add a payment with a receipt and open the saved receipt.
- `biz-owed` a payment the owner made is owed back until marked as paid back.
- `biz-separate` business costs stay out of the owner's budget.

## How to get to it (user POV)

- Open `/app/business`, or choose `Business` in the navigation once the area is on.
- Choose a payment in `Payments` to edit it or open its receipt.

## Driving it with verify-flump

Preconditions:

- Start the run with `V up --admin`, then switch the area on: `openArea(j, "Business", "/app/business")` from `scripts/lib.ts` does it from the Rollout page (`/app/features`) and waits for the page to open. The persona must have no business yet; `selfemployed` is the natural one. Shipped journey: `V drive business <run-id>`.

- **Name it.** Choose `Name your business`, fill `Business name` in the dialog, then `Save`. The h1 is the name.
- **Costs.** Choose `Add a cost`, fill `What is it?` and `Amount`, pick from combobox `How often is it paid?`, then `Save`. With £20 `Every month` and £60 `Every year`, `#business-year` shows `£300.00` and `£25.00 a month, from 2 costs`.
- **Payment and receipt.** Choose `Add a payment`, pick `Hosting` in `Which cost is it for?` (it fills in the name and amount), choose radio `Me`, and set a PNG on the dialog's first `input[type="file"]`. After `Save`, region `Payments` says `with a receipt` and region `Owed back to you` shows `£20.00`.
- **Open the receipt.** Reload, choose the payment, and read the `View ...` link in dialog `Edit payment`. Its address starts `/app/business/receipts/` and answers 200 with a JPEG.
- **Pay back.** Choose `Mark as paid back`, and again in the dialog. The `Owed back to you` region goes, and `Payments` says `paid back` after a reload.
- **Budget.** `api("/budget-entries")` has no business cost in it.

## Gotchas

- The business is not on the `/api` allow-list. Prove it with a reload.
- A receipt photo is saved as a JPEG whatever type was chosen, so do not compare it with the file you sent.
- A second drive on the same run fails at naming, because the business is already named. Use a fresh run.
