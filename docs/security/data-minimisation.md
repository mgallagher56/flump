# Data minimisation proposal (E36 H4)

Status: DECIDED, 25 December 2026 (proposal of 10 December 2026). The owner answered both questions
below on 25 December 2026, and the approved changes are built. Nothing here changes stored data. Each change that drops or rewrites a column is its own pull
request, under decision 12 of the system audit (a before-image table kept 30 days, the registry
entry removed in the same pull request).

Source: the entities on `main`, the profile wire format in `apps/backend/src/modules/profile/profile-view.ts`,
the contract in `packages/api-contract/src/domains/profile.ts` and [`docs/legal/data-map.md`](../legal/data-map.md).

## The test

Every stored field either has a reader that shows it or uses it in a figure, or it is dropped. A
field with a reader stays, but where it identifies a person or holds free text it is a candidate for
field encryption (see [`crypto-inventory.md`](./crypto-inventory.md)).

## Findings

| Field                                                                               | Reader today                                                                                                                                                    | Proposal                                                                                                                                                                                                                                   |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `user_profiles.display_name`                                                        | None. The household partner name fallback and the export entry are gone                                                                                         | **Drop** (decision 12, 19 Nov 2026). Readers removed 25 Dec 2026; the column drops a release later, with its values in the 30-day before-image                                                                                             |
| `user_profiles.has_second_income`                                                   | None. The export entry is gone                                                                                                                                  | **Drop**, with `display_name`: readers removed 25 Dec 2026, the column drops a release later                                                                                                                                               |
| `user_profiles.first_name`, `last_name`                                             | Settings name form; avatar initials and alt text in the web header; mobile Settings profile                                                                     | **Keep, encrypted.** Owner, 25 Dec 2026: both join name encryption (`NAME_COLUMNS` in `name-cipher.ts`), off until the name key is set. WorkOS also holds the name                                                                         |
| `user_profiles.avatar_url`                                                          | Web header avatar and Settings picture. Not shown in the mobile app                                                                                             | **Keep, uploaded images only.** Owner, 25 Dec 2026: requests take a png, jpeg or webp data URL of at most 256 KB, never a web address. Responses are unchanged. Adding it to field encryption is optional, since a picture is not searched |
| `user_profiles.country`, `currency`                                                 | Always `GB` and `GBP`; Settings writes the constants                                                                                                            | **Keep.** Not personal on their own, and they mark the record for when other countries are supported                                                                                                                                       |
| `transactions` (table)                                                              | Read by the agent tools, the data export and the import undo check; deleted by account deletion, single account delete and bank disconnect. Nothing writes rows | **Empty it, optional.** Decision 12 keeps the table empty until the bank plan returns. A one-off migration could delete any rows left from before bank sync stopped storing them. Left optional: not built with the drop                   |
| `tax_records.receipt_data`                                                          | Receipt route                                                                                                                                                   | **Keep.** Already encrypted (SEC-D). Gap: no re-encryption job, listed in the crypto inventory                                                                                                                                             |
| Free text: budget notes, invoice and work log notes, client name, email and address | Shown on their own pages; invoices go into the PDF                                                                                                              | **Keep.** Candidates for a later field encryption wave. Client details are approved by the owner (22 Nov 2026)                                                                                                                             |
| `idempotency_keys.response`                                                         | Retry of the same create request                                                                                                                                | **Keep.** Treated as absent after 24 hours, deleted on the next keyed request and swept by the retention job                                                                                                                               |

## Owner answers (25 December 2026)

1. Narrow `avatarUrl` to data URLs only: **yes**. Built: the request refuses a web address;
   responses are unchanged.
2. First and last names join name encryption: **yes**. Built, and inert until the owner sets
   `NAME_ENCRYPTION_MODE` after the restore drill (`docs/runbooks/name-encryption.md`).

For the `display_name` and `has_second_income` drop (decision 12) the readers are removed; the
columns drop a release later, once no running instance maps them. The `transactions`
clear-out is left optional.
