# App store privacy labels: counting visits

Status: notes for the store filings (E12 OS7, S19). Not filed yet. The other entries (email, user ID, financial info, diagnostics) are in `docs/audit/plans/DECISIONS.md` item 10; this file adds what the phone app's visit counting needs, once it is switched on (`docs/runbooks/umami.md`, "The phone app").

What is collected: per screen view and fixed named action, the screen's route name, the language, "mobile" or "tablet", and iOS or Android with its major version, sent to Flump's own Umami (hosted by Railway as processor). No device id, install id, account id or figure. Umami's visitor code changes every day. Kept 25 months. On by default; "Count my visits" on Settings, Data turns it off.

## Apple, App Privacy

- Data type: Usage Data, Product Interaction.
- Use: Analytics.
- Linked to the user: No.
- Used for tracking: No.

## Google Play, Data safety

- Data type: App activity, App interactions.
- Collected: Yes. Shared: No (Railway is a service provider processing for Flump).
- Processed ephemerally: No (rows are kept 25 months).
- Required or optional: Required in the form's terms (it is on by default), with a note that the person can turn it off in Settings, Data. Play's "optional" means the person chooses to provide it, which is not the case here.
- Purpose: Analytics.
- Encrypted in transit: Yes (https only, `parseUmamiConfig`).
- Deletion request: not applicable, as the rows are not linked to an account; say so if Play asks.
