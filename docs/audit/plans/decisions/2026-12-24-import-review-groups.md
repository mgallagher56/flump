# New records in an import can be summed up in one row (24 December 2026)

The owner loaded a real account through a connected AI app and found the review page hard to use: hundreds of rows, no way to tick them all again, and the save button far below. Asked whether the page should be rebuilt, the owner chose "Yes, and group new records". The independent Fable decider set what may be summed up.

- **Plain new records of one kind are shown as one row**, with how many there are, their dates and their total. The row opens to every record, each with its own tick. A group needs at least four records.
- **An edit or a delete is never summed up.** Nor is a possible duplicate, or a change that cannot be saved.
- **These new records are always listed one by one:** draft invoices, invoicing settings and business details, the profile, the retirement plan, savings goals, paid-off-by months, a Self Assessment record that repeats, and any record another change in the import needs.
- **In an accounts and balances import, each account is one row** that opens to its months. A new account is always named. A balance that would replace one already saved is listed on its own and starts unticked.
- **The delete warning and the business details warning stay as they were.** The save button says what will be saved.
- **An invoice to issue or mark as paid starts unticked**, and no "tick all" selects it. This is for when an AI app can propose either, which comes later; the page holds the rule already.
- **The rows listed one by one, and the balances that would replace a saved one, are never put in a drawer**, however many there are. The usual rule folds lists of more than eight rows away, but it is for tables to look up, and each of these is a choice the person must see. Ruled by the decider; the wording of the general rule itself is the owner's to change.
- **Home shows one notice at a time.** A waiting import comes before the monthly check-in, since it is cleared after a week and the check-in stays due all month. The check-in row is back once no import waits. Ruled by the decider.
- **Nothing is saved without opening Flump.** An account or a month can be left out, a new account can be renamed, and the whole import can be discarded.

The rules live in `packages/finance-engine/src/imports/review-groups.ts` and `import-choices.ts`, so the website and the phone app cannot differ.
