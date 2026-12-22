# An expense can be filled in from its receipt

- **Web change:** behind the `receiptReading` rollout flag (Off by default), a new self-employed or rental expense starts with its receipt, and "Fill in from receipt" has AI fill in the name, amount, date and category for the person to check and save. The first press asks for a separate opt-in, and Settings has a "Receipt reading" switch
- **PR:** the PR that adds this file
- **Phone change:** the same step after "Add receipt" on a new expense, with the words from `@flump/copy/receiptReading`, and the same switch in Settings, Data
- **Slice:** the receipt reading build (owner, 22 December 2026)
- **State:** Not started
