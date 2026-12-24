# AI apps can propose an invoice's own number, and drafts of work logged in the same review (24 December 2026)

The owner loaded past invoices through a connected AI app. The app could not keep the numbers those invoices went out with, and could only bill work saved in an earlier review. The owner asked for both to be possible. This replaces the rule of the same day that a connected AI app cannot choose an invoice's number. The rules below were set by an independent decider, not by the owner.

- **A number is proposed, never set.** It is shown in the review, first among the draft's details, and saved only when the person saves the draft. It is only for an invoice that already went out with that number. A draft without one takes the next number, as before. The review says the number is the draft's own and that new invoices carry on with the usual numbering. A change to a saved draft's number shows the old and the new number.
- **A number is used once.** A number another invoice has is refused, void invoices included, whatever its capitals. So is a number named twice in one review. A number freed by a change in a review cannot be used again in that review. Numbers are compared after trimming spaces and ignoring capitals. INV-12 and INV-0012 are different numbers, as they are in the form.
- **A likely double starts unticked.** A new draft with its own number starts unticked, with the reason, when an invoice of any status has the same client and issue date. The person can still tick it.
- **Drafts with a number of their own are saved first**, so a draft that takes the next number steps over them.
- **A refusal does not give away a typed number.** An AI app without names and details reads only "Own number" for a number a person typed, as it can name a client. Staging refuses only a number that every AI app can read: the prefix and digits. Any other clash, for every app, is accepted at staging and only the review tells the person it is taken. The status an app reads back never counts such a row as a clash.
- **A draft can bill work added in the same review.** The person can save the draft only with that work. If they untick the work, the draft is unticked too and the review says why.
- **Undo removes both**, the draft first, unless either has changed or been issued since. Undoing a changed number puts the old one back unless another invoice has taken it since. Then the draft keeps the new one.
- An AI app still cannot change an invoice that is no longer a draft.

Two clauses first asked for in the review's note were withdrawn, as each is untrue in one case: that the number does not change the next one, and that an old number is not given out again.
