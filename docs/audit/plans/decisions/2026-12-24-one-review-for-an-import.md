# One review for everything an AI app sends (24 December 2026)

The owner approved set-up with an AI app on 24 December 2026, with accounts, balances and everything else checked in one review. Before this, accounts and balances (`stage_import`) and other records (`stage_changes`) were two reviews, and the second had to wait until the first was saved. The rules below were set while building, not by the owner.

- **One import holds both parts.** Either tool can start it, and the other adds to it with the same `batchId`. The import says which `parts` it holds. It keeps the mode `import`, because a phone build from before this fails on a mode it does not know.
- **An older app cannot save half of it.** A save of a joined import must name both parts. One that does not is refused with `import_changed`, and nothing is saved.
- **A record can use an account from the same import.** A savings goal, a debt payoff goal and the retirement plan can name a new account by its ref. The account gets its id when it is staged, so nothing is guessed later. If the person leaves the account out, the record cannot be ticked and the review says why. A balance sent as a change still names a saved account only.
- **It is all or nothing.** The checks, the plan limits, the accounts, the balances and the other records run in one transaction. Any refusal saves none of it.
- **The preview writes nothing.** It works out the balances and checks each change as the save does. When a change names a new account, that account is made for the check and rolled back. Plan limits are checked only at the save.
- **One undo takes everything back**, within 30 days when the import holds other records. An import of balances alone has no such limit while Flump keeps its record, unless it replaced a set-up answer.
- **The limits cover the whole import:** 5,000 rows and changes together.
