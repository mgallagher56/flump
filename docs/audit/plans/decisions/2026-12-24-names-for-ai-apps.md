# Names a connected AI app reads (24 December 2026)

On 23 December 2026 the owner asked for limits on name fields, because "a user could insert as many characters they want in the budget item names to try and prompt inject into the agent".

- **Asked:** whether to tighten the names that connected AI apps can read.
- **Answer:** "Strip hidden text, limit to 64".

What follows: characters a person cannot see are removed before an AI app reads a name (`visibleText`), and a new budget line name stops at 64 characters. A longer name saved earlier stays until it is changed, and an undo can put it back. A budget line added from an account takes the first 64 characters of the account's name.
