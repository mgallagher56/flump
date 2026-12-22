# App store privacy labels: counting visits

Status: notes for the store filings (E12 OS7, S19). Not filed yet. The other entries (email, user ID, financial info, diagnostics) are in `docs/audit/plans/DECISIONS.md` item 10; this file adds what the phone app's visit counting needs, once it is switched on (`docs/runbooks/umami.md`, "The phone app"). The wording is privacy notice 0.11 and cookies 0.5, approved with changes in round 18 of `docs/legal/legal-pages-review.md`.

What is collected: per screen view and fixed named action, the screen's route name, the language, "mobile" or "tablet", and iOS or Android with its major version, sent to Flump's own Umami (hosted by Railway as processor). Umami works out the country, region and city from the internet address; the internet address itself is not stored. No device id, install id, account id or figure. Umami's visitor code changes every day. Kept 25 months. Nothing is sent until the person signs in. On by default once signed in; "Count my visits" on Settings, Data turns it off.

The owner files what each console's labels literally say at the time of filing: the console's own words and options may differ from the summary below, and the console wins. Check each answer against the console's help text before submitting.

## Apple, App Privacy

- Data type: Usage Data, Product Interaction.
  - Use: Analytics.
  - Linked to the user: No.
  - Used for tracking: No.
- Data type: Location, Coarse Location (the country, region and city Umami works out from the internet address).
  - Use: Analytics.
  - Linked to the user: No.
  - Used for tracking: No.

## Google Play, Data safety

- Data type: App activity, App interactions.
  - Collected: Yes. Shared: No (Railway is a service provider processing for Flump).
  - Processed ephemerally: No (rows are kept 25 months).
  - Required or optional: Optional (users can choose): the person can turn it off in Settings, Data.
  - Purpose: Analytics.
- Data type: Location, Approximate location (the country, region and city Umami works out from the internet address).
  - Collected: Yes. Shared: No.
  - Processed ephemerally: No.
  - Required or optional: Optional (users can choose), by the same switch.
  - Purpose: Analytics.
- Encrypted in transit: Yes (https only, `parseUmamiConfig`).
- Deletion request: not applicable, as the rows are not linked to an account; say so if Play asks.

## News and offers by email (once the `mailingList` area is on)

The phone app's Settings switch puts the person's sign-in address on a list at Resend, a processor, only if they turn it on.

- Apple: data type Contact Info, Email Address. Add the use "Developer's Advertising or Marketing" to the uses already declared. Linked to the user: Yes. Used for tracking: No.
- Google Play: data type Personal info, Email address. Add the purpose "Advertising or marketing" to those already declared. Collected: Yes. Shared: No (Resend is a service provider processing for Flump). Optional for this purpose.
