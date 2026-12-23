# Group expenses

People share the costs of a trip or a home. Each cost is split between names, and the page says who owes whom. A link lets anyone look at the group with no account, and join it as one of the names once signed in.

## Sub-features

- `group-create`: start a group and name the people in it.
- `group-cost`: add a cost and see what you are owed.
- `group-settle`: mark a payment as made.
- `group-share`: make a link to the group.
- `group-look`: open the link signed out and choose a name.
- `group-join`: open the link signed in and join as a name.

## How to get to it (user POV)

- More, then Group expenses, once it is on in "Add or remove features".
- A shared link, signed in or signed out.

## Driving it with verify-phone

Preconditions: the baseline.

- **Create, add a cost and settle:** `V drive split-costs`. Alex starts "Lake trip" with Sam and Priya and adds a £90.00 dinner. `split-balance` reads "You are owed" £60.00. "Mark as paid" for Sam leaves £30.00. Read-backs: `split-groups-after-cost.json`, `split-groups-after-payment.json`.
- **Look at a link signed out:** `V drive split-link-signed-out`. The app is wiped, then opens the link. `shared-group-intro` shows, and choosing Sam shows £30.00 in `shared-group-balance`.
- **Join from a link:** `V drive split-link-join`. Sam opens the link, chooses Sam and presses `shared-group-join`. The group opens, and `sam-groups-after-joining.json` has a balance of -30.

## Gotchas

- Journeys open the link as `flump://split/<secret>`. That proves the page, not that a phone hands the `https` link to the app.
- The link page has its own error state, "We could not load this group". Check `logs/backend.log` for `/split-links/open`: if it is not there, the app never asked.
