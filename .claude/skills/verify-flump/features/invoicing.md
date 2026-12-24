# Work log and invoicing

The Work log and invoicing page records self-employed hours, builds numbered draft invoices from unbilled entries, and moves each invoice from Draft to Issued to Paid. A paid invoice can be added to Self Assessment as one-off self-employed income.

## Sub-features

- `inv-log` add a work entry; its line amount is hours times the hourly rate.
- `inv-draft` select unbilled entries and create a draft invoice.
- `inv-issue` issue a draft invoice.
- `inv-paid` mark an issued invoice paid.
- `inv-paid-date` change a paid invoice's date; its Self Assessment record moves with it.
- `inv-unpaid` mark a paid invoice as not paid; it goes back to Issued and its Self Assessment record is removed.
- `inv-own-number` give a draft its own number; the next one in the sequence stays the same.
- `inv-persist` after a reload the invoice keeps its status and the entry shows as billed.
- `inv-sync-tax` add a paid invoice to Self Assessment; the estimate counts its subtotal as self-employed income.

## How to get to it (user POV)

- Open `/app/invoicing`. Tabs `Work log`, `Invoices (<count>)` and `Invoicing settings`.

## Driving it with verify-flump

Preconditions:

- Any persona with no invoices; `selfemployed` fits (`V seed selfemployed <run-id>`). Shipped journey: `V drive invoicing <run-id>`.

- **Log work.** In tabpanel `Work log`, fill textboxes `Work description`, `Client name (optional)`, `Hours worked` (3) and `Hourly rate (£)` (65), then choose `Add work entry`. Region `Work log` shows the entry and `£195`.
- **Draft.** Check checkbox `Select <description> for draft invoice`, fill textbox `Client name` (exact) and choose `Create draft invoice from selected`. The tab reads `Invoices (1)`.
- **Issue.** Choose tab `Invoices (1)`. In the `article` with the client name, `Draft` and `£195` show; choose `Issue invoice`. `Issued` and button `Mark as paid` show.
- **Paid.** Choose `Mark as paid`. `Paid` and button `Add to Self Assessment` show.
- **Persist.** Reload, choose the Invoices tab: the article still shows `Paid`, with no `Issue invoice` or `Mark as paid` button.
- **Sync to Self Assessment.** Note the `Income outside PAYE` card in region `Summary` on `/app/self-assessment` (absent means £0). On the paid invoice's article choose `Add to Self Assessment`: `Added to Self Assessment` and link `View in Self Assessment` show. Follow the link: `Income outside PAYE` has risen by the subtotal (£195). `/app/self-assessment/self-employed` lists `Invoice INV-<n> - <client>`.
- **Change the paid date.** On the paid article choose `Change paid date`, pick another day in the dialog and choose `Change paid date`: the card shows `Paid <date>`, and the record on `/app/self-assessment/self-employed` has the same date.
- **Mark as not paid.** Choose `Mark as not paid`; the alert dialog names the income to be removed. Confirm: `Issued` and `Mark as paid` show again, and `Income outside PAYE` falls back.
- **Own number.** In the `Create invoice` dialog fill `Invoice number (optional)`: the draft carries it, and the next dialog still offers the same `INV-` number.

## Gotchas

- `Add to Self Assessment` starts unticked in a tax year that already has self-employed income no invoice added, so personas with records of their own show the warning first.

- Work logs and invoices are not on the `/api` allow-list: prove saved state by a reload.
- The page opens on the Work log tab after a reload; choose the Invoices tab again.
- Every invoice card has an `Issued <date>` line even as a draft (it is the issue date field), so read the status pill and the action buttons, not that line.
- `Income outside PAYE` is the engine's total, so it proves the estimate counts the synced record; the self-employed page's own Income card sums the records and would show it either way. A £195 invoice is under the £1,000 trading allowance, so the bill itself does not move on an otherwise empty persona.
- Deleting entries or invoices counts towards the backend's 10 destructive calls an hour; reseed instead.
