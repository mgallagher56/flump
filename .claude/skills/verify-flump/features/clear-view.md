# Clear view

Clear view shows a person's main figures as plain lists on one page. It is chosen in Settings and then opens in place of Home, until the person switches back.

## Sub-features

- `cv-choose` choosing it in Settings, General, saved at once.
- `cv-home` Home goes to it while it is chosen.
- `cv-lists` four lists whose rows add up to their totals, the same totals as the rest of the app.
- `cv-update` "Update" opens Accounts or Budget.
- `cv-back` "Switch to Full view" goes back to Home, and Settings says so.
- `cv-print` prints in dark ink on white, in either theme.

## How to get to it (user POV)

- Open `Settings`, `General`, `How Flump looks`, pick `Clear view`, then `Go to your figures`.
- Open `/app/clear-view`.

## Driving it with verify-flump

Preconditions:

- Start the run with `V up --admin`. The journey switches `Clear view` on from the Rollout page. Shipped journey: `V drive clear-view <run-id>`, with the homeowner persona.

- **Choose it.** Pick `Clear view` in Settings and follow `Go to your figures`. The h1 is `Your money`.
- **Check the figures.** For the homeowner persona net worth is £231,400, left over is £135, own is £427,000 and owe is £195,600.
- **Open Home.** `/` goes to `/app/clear-view`.
- **Go back.** Press `Switch to Full view`. Home opens with its cards.

## Gotchas

- The servers keep the list of open areas for up to 30 seconds, so Home can still show just after the switch goes on.
- The page draws its own bar, so the app's menu is not on it.
