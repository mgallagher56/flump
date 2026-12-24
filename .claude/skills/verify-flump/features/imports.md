# Imports

An import holds monthly balances sent from elsewhere, such as an AI app. Nothing in it counts until the person reviews and saves it, a saved import can be undone, and a waiting one can be discarded.

## Sub-features

- `imp-list` the list shows each import and whether it is ready to review, saved, undone, expired or discarded.
- `imp-review` the review page says what would change before anything is saved.
- `imp-save` saving adds the balances and the list says how many.
- `imp-undo` undoing takes them away again.
- `imp-discard` discarding a waiting import clears it without saving any of it.

## How to get to it (user POV)

- Open `/app/imports`.
- Choose an import by its name: one that is waiting to review it, a saved one to undo it. `Discard` is on the row of a waiting import.

## Driving it with verify-flump

Preconditions:

- `V up --persona everything`: it leaves at least one import waiting. Shipped journeys: `V drive imports <run-id>` for saving and undoing, and `V drive imports-discard <run-id>` on a new run, because each uses up a waiting import.

- **List.** Open `/app/imports`. Each waiting import has a link whose name starts `Review: ` and says what it holds, such as `Review: General investment account, April 2026`.
- **Review.** Choose one. The h1 is `Review import`, `getByTestId("import-plan")` says how many balances are new, replaced and unchanged, and `getByTestId("import-commit")` reads `Save 1 monthly balance`.
- **Save.** Choose that button. The h1 is `Import saved` and `#import-result` repeats the counts.
- **List again.** On `/app/imports` the row holding `import-open-<id>` says `1 saved`, and there is one fewer to review. On `/app/accounts/history`, `Show data: net worth by month` has the import's month as `Recorded`.
- **Undo.** Open the import, choose `getByTestId("import-undo")` and confirm `Undo import` in alertdialog `Undo this import?`. The h1 is `Import undone`, `#import-result` says what was restored and removed, the row on the list says `Undone`, and the month is no longer `Recorded` in net worth history.
- **Discard.** On the list, choose `Discard <name>` and confirm `Discard import` in alertdialog `Discard this import?`. The row holding `import-open-<id>` then has the status `Discarded` and the outcome `Cleared without saving`, and its month is not `Recorded` in net worth history.

## Gotchas

- Count the imports waiting before and after, rather than expecting a number: how many the persona leaves has changed before.
- An undone month can still show as `Carried forward` from an earlier import. Look for `Recorded`.
- An undone or discarded import no longer says what it held: its row reads `View: Accounts and balances`. Follow it by `import-open-<id>`, not by its name.
- Imports are not on the `/api` allow-list. Prove each state on the list page and in net worth history.
- The page only reviews imports; it cannot make one. `V seed everything` does not bring them back either, because it adds imports only when the list is empty: start a new run.
