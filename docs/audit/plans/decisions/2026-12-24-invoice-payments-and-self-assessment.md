# Changing or undoing an invoice's payment (24 December 2026)

The owner asked for a review of the app and for the work it found to be done. These rules were set by an independent Fable decider, not by the owner.

- **Changing a paid date** moves the Self Assessment record the invoice added to the new date, in the same save. The form says which tax year the income leaves and which it enters. UK cash basis counts income on the day it is received, so the paid date sets the tax year.
- **Marking an invoice as not paid** puts it back to issued, clears its paid date and removes that record, in the same save. The question names the record's amount and date as they stand.
- **A record that is no longer one-off self-employed income** is neither moved nor removed this way, and one with a receipt is not removed. Flump refuses and says what to do first. A record whose amount was edited by hand is still the invoice's payment, which is why the question names its amount.
- **Counting twice.** When the tax year of the paid date already has self-employed income that no invoice added, or when Self Assessment cannot be read, "Add to Self Assessment" starts unticked with the reason. The person can still tick it. The server does not enforce it, because both amounts can be real.
- **A void invoice** keeps a copy of the lines it billed. Voids made before this kept none, so they say so rather than showing no hours. Its preview, print and PDF do not say money is due and leave out the payment details (the owner agreed to leaving them out).
- **An invoice's own number** never moves the sequence. The sequence steps over numbers already used.
- **Connected AI apps** cannot change or undo a payment, or choose an invoice's number.

Superseded in part by [AI drafts with their own numbers](./2026-12-24-ai-drafts-with-own-numbers.md): the rule that a connected AI app cannot choose an invoice's number.
