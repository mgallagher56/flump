# A save covers only what the person was shown (24 December 2026)

A connected AI app sends a large set of changes in several calls. The review page could be opened and saved before the last call arrived. For accounts and balances, rows that arrived after the page was opened were then saved without being shown. The owner's rule is that nothing an AI app sends is saved until the person has reviewed it. The independent Fable decider ruled how that is kept.

- **Each set has a version**, which goes up with every part that arrives. The review names the version it showed when it saves.
- **A set that has grown is not saved.** The page shows the new rows, keeps the person's own ticks and asks them to save again.
- **A save that names no version is refused** in the same way, so an older phone app cannot save rows it did not show.
- **An AI app can say that more is to come** (`more: true`). The review can then say the set is still arriving. An app that never says so works as before.
- **That signal lasts 10 minutes** after the latest part, so an app that stops halfway does not leave a set stuck.
- **A set still arriving cannot be saved.** Without this, the person could save the first half and the rest would be refused.
