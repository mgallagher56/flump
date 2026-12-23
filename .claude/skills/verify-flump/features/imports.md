# Imports

An import holds monthly balances sent from elsewhere, such as an AI app. Nothing in it counts until the person reviews and saves it, and a saved import can be undone.

## Sub-features

- `imp-list` the list shows each import and whether it is waiting, saved or undone.
- `imp-review` the review page says what would change before anything is saved.
- `imp-save` saving adds the balances and the list says how many.
- `imp-undo` undoing takes them away again.

## How to get to it (user POV)

- Open `/app/imports`.
- Choose `Review import` on an import that is waiting, or open a saved one to undo it.

## Driving it with verify-flump

Preconditions:

- `V up --persona everything`: it leaves two imports waiting. Shipped journey: `V drive imports <run-id>`.

- **List.** Open `/app/imports`. Each waiting import has a link whose name starts `Review import received`.
- **Review.** Choose one. The h1 is `Review import`, `getByTestId("import-plan")` says how many balances are new, replaced and unchanged, and `getByTestId("import-commit")` reads `Save 1 monthly balance`.
- **Save.** Choose that button. The h1 is `Import saved` and `#import-result` repeats the counts.
- **List again.** On `/app/imports` the row holding `import-open-<id>` says `1 saved`, and there is one fewer to review. The chart on `/app/accounts/history` now says `since` the import's month, which is older than the persona's own.
- **Undo.** Open the import, choose `getByTestId("import-undo")` and confirm `Undo import` in alertdialog `Undo this import?`. The h1 is `Import undone`, `#import-result` says what was restored and removed, the row on the list says `Undone`, and the chart on `/app/accounts/history` starts at its old month again.

## Gotchas

- The persona is meant to leave one import saved and one waiting, but leaves both waiting: `apps/e2e/support/personas.ts` looks for `id` in the reply, which is called `batchId`, so it never saves the first. Count them before and after rather than expecting a number.
- Imports are not on the `/api` allow-list. Prove each state on the list page and in net worth history.
- The page only reviews imports; it cannot make one. `V seed everything` starts again.
