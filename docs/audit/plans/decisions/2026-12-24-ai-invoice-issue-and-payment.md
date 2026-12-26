# AI apps can propose issuing an invoice and marking it as paid (24 December 2026)

The owner agreed on 24 December 2026 ("Yes, propose only") that a connected AI app may propose these two steps, and that the person confirms each in Flump. The rules below were set by an independent decider, not by the owner.

Superseded by [26 December 2026](./2026-12-26-links-names-and-pay-months-through-an-ai-app.md) for adding to Self Assessment only: an app can now propose it.

- **What can be proposed.** That a saved draft is issued, that an issued invoice was paid on a date, or both in one row for a draft, so a past invoice needs one review and not two. Nothing else about the invoice goes in the same row. A draft added in a review is saved first.
- **What cannot.** Sending, voiding, changing a paid date, undoing a payment, or adding to Self Assessment. A paid or void invoice cannot be changed.
- **The person's choice.** Each row starts unticked and nothing ticks them all. The save is refused without a warning confirmed in Flump. The warning names each invoice, its client, total, dates and the tax year of the payment, all from the saved record. It says that nothing is added to Self Assessment, how to add it, and not to add money already there. The tax year shows only on UK rules, and the Self Assessment lines only while that area is on. When the same save also changes Self Assessment records, a line to check that none is for these invoices replaces the line on how to add the income. Past eight invoices, the rest sit behind "Show all"; the title always gives the full count.
- **Dates.** The form's rules: no earlier than the issue date, no later than today in the UK. They are checked when the change is proposed, reviewed and saved.
- **The free plan's monthly limit** counts every ticked invoice to be issued together, before anything is saved and once every ticked change is known to be current. A past invoice counts in the month it is issued in Flump, as in the app.
- **Undo** puts an invoice back as it was: to issued, or to draft. It is kept as it is once anything about it has changed, and always once it is in Self Assessment. Flump does not know whether an invoice was sent, so undo names each invoice that goes back to draft and says to keep it issued if it was sent.
- **Text from an app.** A proposed client name cannot hold hidden characters or line breaks, and the warning shows a saved one on a single line, so it cannot pass for Flump's own words.
- **The record kept.** Only the existing entries for a change set saved or undone. The first decision asked for an entry for each invoice. It was not built, because issuing or paying in Flump keeps none either and a new kind needs a migration. A follow-up should add it for both ways at once.
- **What an app learns.** Refusals carry a code and a field name only. The invoices named in the undo warning are never sent to an app.

This replaces, for these two steps, the rule of 10 December 2026 that an app cannot issue an invoice or mark one as paid.
