# API versioning and deprecation

This is the policy for the Flump backend's HTTP API. The contract lives in `packages/api-contract`, and `packages/api-contract/openapi.json` is generated from it.

## The stable surface

- `/v1/...` is the stable surface. New clients call `/v1` only.
- The same routes without the `/v1` prefix are deprecated aliases. They keep working until the web app and the MCP client have moved to `/v1` (BE-10). After that they are removed, with notice first.
- Two unversioned paths are not deprecated: the health probes (`/health`, `/health/ready`) and the MCP endpoint (`/mcp`), because infrastructure and AI clients are configured with them.

## What may change within v1

Only additive changes:

- a new route, or a new optional request field;
- a new response field that carries a default in `packages/api-contract` (for example `z.boolean().default(false)`). The default is the value that is true of an older backend that never sent the field (what that backend actually does), so a client never offers something the backend cannot do; it is not simply the new backend's own default. Clients ignore fields they do not know (the api-client transport strips them), so an app installed last month reads a newer backend; the default lets a newer app read an older backend that does not send the field yet. The server still sends every field: the default lives only on the reading side, the generated document keeps the field required, and the backend's response check (`checkServerResponse`, in the contract-shadow interceptor) logs a `missing_field` when a defaulted key is left out, which the real-Postgres contract suites fail on. A new field the server may leave out is `.optional()` as before;
- a new error `code` (clients treat an unknown code like the generic one for its HTTP status).

Anything else is a breaking change: a new response field with no default, removing or renaming a route, a response field or an enum value; changing a field's type; making a request field required or adding a required one; narrowing what a request field accepts. Breaking changes go to `/v2`, and `/v1` keeps being served for at least 3 months after `/v2` ships.

`scripts/backend-laws/check-openapi-breaking.ts` (part of `bun run check:laws`) regenerates the document and compares it twice. Against the working-tree `openapi.json` any difference fails, so the committed file stays up to date: run `bun run --cwd packages/api-contract openapi:write` and commit it. Against `openapi.json` at the merge base with `main` every breaking change fails unless it is listed in `packages/api-contract/openapi-breaking-allowlist.json` as `{ "kind", "where", "reason" }` (matched exactly on `kind` and `where`). An entry that matches nothing only warns, so the list can be emptied in a later PR. The base comparison needs git history: CI checks out the lint job with `fetch-depth: 0`, and a checkout with no merge base fails rather than skipping. Say in the PR why any allow-listed change is acceptable.

### One-off pre-BE-10 exception

BE-09 makes deliberate breaking changes inside `/v1`, before any external client exists and while the web client is the only consumer (BE-10 moves it onto the new conventions). Each one is in the allow-list with its reason:

- `userId` and `externalAccountId` removed from account responses (audit L3);
- create POSTs answer 201 instead of 200, and action POSTs keep 200 instead of Nest's default 201 (audit M-API5); the web client accepts any 2xx;
- request bodies are strict, so unknown keys are a 400 instead of being dropped (audit M-API2); the web payload contract tests cover every web call.

Once BE-09 is merged these entries match nothing (the base then has the new shape) and warn; clear the list in a later PR. This is not a precedent: after BE-10, breaking changes go to `/v2` or through the deprecation policy.

## Deprecation signals

A deprecated route or alias:

- answers with a `Deprecation: true` header and a `Link: </v1/...>; rel="successor-version"` header naming its replacement;
- gets a `Sunset` header (an HTTP date) once a removal date is announced. No date is set yet (`UNVERSIONED_SUNSET` in `apps/backend/src/config/v1-alias.middleware.ts`);
- is marked `deprecated: true` in `openapi.json` when it is a route alias (`aliasOf` in the manifest).

Requests on `/v1` paths that are not aliases carry no deprecation headers.

## Money

Money is a JSON number in pounds, never a string or pence (decision D9). Request amounts have at most 2 decimal places. Every money field in `openapi.json` says so in its description.

## Errors

Every error response has the same body:

```json
{
  "code": "validation_failed",
  "message": "Request failed validation",
  "issues": [],
  "requestId": "..."
}
```

`code` is stable lowercase snake case (`validation_failed`, `invalid_json`, `unauthorized`, `forbidden`, `not_found`, `conflict`, `precondition_failed`, `idempotency_key_reused`, `payload_too_large`, `rate_limited`, `internal_error` and a few feature codes). `issues` is present only for `validation_failed`. `requestId` matches the `x-request-id` response header. Unexpected failures are a 500 with a generic message and no internal detail.

## Pagination

Every list route takes `?limit=` and `?cursor=` (BE-09). The body stays a JSON array, so existing clients keep working; when another page follows, its cursor is in the `X-Next-Cursor` response header, which is absent on the last page. Pass the cursor back unchanged: it is opaque, and a forged or malformed one is a 400 `validation_failed`. Page sizes live in `PAGE_LIMITS` in `packages/api-contract/src/pagination.ts`: small per-user lists default to their maximum of 500, so a client that does not page yet still gets every row; account values (`/account-details`, every account's monthly history) default to and cap at 5,000 and tax records at 2,000, because the web client reads them whole; transactions and token activity default to 100, maximum 500. Until BE-10 the web client ignores `X-Next-Cursor`; BE-10 must follow it. Timestamp keys in the cursor keep Postgres's full microsecond precision, so rows in the same millisecond still page in order. A contract test fails if a GET route returning an array has no `limit`.

## Safe retries and concurrent edits

- `Idempotency-Key` (optional, 1 to 255 printable ASCII characters) on create POSTs and on `accounts.saveHomePair` (which answers 200 but may add a row), except `imports.stage` (its key is in the body), `mcpTokens.create` (the plaintext token is never stored to replay) and `bankConnections.connect` (its body carries a bank token or code, whose hash is never stored). A repeat with the same key and body within 24 hours returns the first status, body and `ETag` / `Location` headers (when the create set them) with `Idempotent-Replayed: true` and creates nothing; the same key with a different body is a 422 `idempotency_key_reused`; a repeat while the first is still running is a 409 `conflict`. Keys are per user and route. Expired rows are ignored, and each new claim deletes that user's expired rows; a financial data reset deletes all of them. A sweep for users who never return is left to the BE-06 retention job, and account deletion (BE-04) must delete them by `user_id` (there is no users table to cascade from).
- `If-Match` (optional) on updates of accounts, budget entries, tax records and the profile (`PATCH`). Send the `ETag` header from the GET-one or the previous update (`"<updatedAt ISO string>"`). If the resource has changed since, nothing is written and the answer is a 412 `precondition_failed`. The ETag has millisecond precision (Postgres keeps microseconds; the comparison truncates the stored value to milliseconds, in UTC), so two writes to one resource within the same millisecond share a version. Without the header an update behaves as before.
- `If-Match` (optional) on `PUT /snapshots/:month` is a list, because one request writes several rows: the ETag of every row for that month the client has read (`"<updatedAt>"` of each account detail), comma separated, at most 200. The request is refused with 412, and nothing is written, when a row it would replace has a version that is not in the list. Without a list, `If-None-Match: *` says the client has read no figure for the accounts it sends: a row already there is refused the same way. Two exceptions keep it usable: a row that does not exist yet is always written, and a row that already holds the same value, date and source is let through (a repeat of a save whose answer was lost). The answer's `ETag` is the version of every row the request wrote.
- Every `PATCH` and `PUT` route is conditional, except the one listed with its reason in `UNCONDITIONAL_UPDATE_ROUTES` (`packages/api-contract/src/manifest.ts`): `PATCH /user-profile/checklist` (`PATCH /accounts/balances` was removed by system audit slice 4). The web app sends `If-Match` on every edit of a saved record and handles the 412 (BE-16). `scripts/backend-laws/check-conditional-writes.ts` (part of `check:laws`) fails a `PATCH` or `PUT` route that is neither conditional nor listed, a conditional route whose handler does not read the header, and a web caller that does not send it.

## Deprecated routes

No route alias is served any more. `PUT /accounts/:id` (use `PATCH /accounts/:id`) and `POST /bank-connections/:id/sync` (use `POST /bank-connections/:id/refresh`) were removed in BE-16, after BE-10 moved every client. A future alias is declared with `aliasOf` in the manifest and answers with the deprecation headers above.

These oddly named routes have no replacement yet and are listed so the next version can fix them.

| Route                                     | Replacement                                     |
| ----------------------------------------- | ----------------------------------------------- |
| `GET /account-details`                    | `GET /accounts/details` (planned)               |
| `POST /user-profile/send-password-reset`  | `POST /user-profile/password-reset` (planned)   |
| `POST /user-profile/reset-financial-data` | `DELETE /user-profile/financial-data` (planned) |
| `POST /budget-entries/categories`         | `POST /budget-categories` (planned)             |
| `GET /mcp-tokens/context-pack`            | `GET /context-pack` (planned)                   |

## Change log

- BE-09: `userId` and `externalAccountId` removed from account responses (audit L3). A breaking change made within v1 on purpose: removed before any external client; internal clients updated. Account responses gained `updatedAt` (the ETag).
- BE-16: the two deprecated aliases `PUT /accounts/:id` and `POST /bank-connections/:id/sync` removed (audit L11). `GET /mcp-tokens/:id/activity` now pages like every other list: the body is a JSON array and the next cursor is the `X-Next-Cursor` header, with `cursor` in place of `before` (audit N10). Both are breaking changes made within v1 on purpose, listed in `openapi-breaking-allowlist.json`: no client called either. `PUT /snapshots/:month` accepts an `If-Match` list and answers with an `ETag` (additive).
- 27 November 2026: a new response field needs a default (`new-required-response-field` in the law above). `wellbeingQuestions` on the profile (E35) gained `.default(false)`: a backend older than E35 asks no wellbeing questions, and a profile from it still parses.
- 28 November 2026: the wellbeing questions are removed (owner). `GET` and `POST /snapshots/wellbeing-questions` and the profile field `wellbeingQuestions` (response and `PATCH` body) go within v1 on purpose, listed in `openapi-breaking-allowlist.json`: only the web app used them and it deploys with the backend; the mobile app never did and has no released build. The `wellbeingAnswers` export section and the export profile's `wellbeingQuestions` went with the table (`DropWellbeingAnswers1795760000000`).
- 10 December 2026: an account holds several goals (owner). The one-goal `GET`, `PUT` and `DELETE /accounts/{id}/goal` go within v1 on purpose, listed in `openapi-breaking-allowlist.json`, replaced by `GET /account-goals`, `GET` and `POST /accounts/{id}/goals` and `PATCH` and `DELETE /account-goals/{id}`: only the web app used them and it deploys with the backend; the mobile app never did and has no released build.
- 23 December 2026: the switch that shared every joint account at once is removed (owner, 22 December). `POST /household/sharing` and `GET /household/joint-summary` go within v1 on purpose, listed in `openapi-breaking-allowlist.json`: households have never been on, so both answered 404 for everyone, and only the web app's server called them. `GET /household` still sends `sharesJointSummary`, always false, so an older client still reads the answer.
- 23 December 2026: invites end (owner). `GET /app/beta`, `POST /beta/invites/redeem` and the admin routes under `/beta/admin` go within v1 on purpose, listed in `openapi-breaking-allowlist.json`: only the web app and the phone app called them, the web app deploys with the backend and the phone app has no released build. So do two fields of the sign-in routes, which no release has carried: `isOpen` from `GET /sign-in` and `invite` in `POST /sign-in/code`. The refusals `not_invited` and `email_change_needs_support` are no longer sent.
- 23 December 2026: a date-time in a request must be real ISO text with seconds and a zone, such as `2026-12-23T09:30:00.000Z`. `startedAt` and `stoppedAt` on the work timer and `expectedUpdatedAt` on a home save took anything `Date.parse` reads, so 30 February became 2 March and a time with no zone was read in the server's own. It narrows a v1 request field on purpose: no Flump app sends the two timer times, and `expectedUpdatedAt` is the `updatedAt` this API sent. The breaking check cannot see it, since the rule is not in `openapi.json`.
- 25 December 2026: the export profile's `displayName` and `hasSecondIncome` are removed (decision 12 of the system audit). Both columns are retired: nothing reads them, the profile API stopped sending them in system audit slice 9 part three, and the columns drop a release later. The account export is not in `openapi.json`, so the breaking check cannot see it; like the wellbeing removal it goes within v1 on purpose. Signed: `fable-decider`, 25 December 2026 (decision 12 accepted 19 November 2026; the drop migrations follow in the next release).
- 24 December 2026: the separate "propose changes" switch for an AI app is removed (owner). `PATCH /mcp-connections/{id}` goes within v1 on purpose, listed in `openapi-breaking-allowlist.json`: it only set that switch, the web app deploys with the backend, and the phone app has no released build.
- 23 December 2026: `totalMonthly` on `GET /household/budget` can be null: with no recent exchange rate there is no total (owner, 22 December). Within v1 on purpose, listed in `openapi-breaking-allowlist.json`: households have never been on, and the web and phone readers move in the same change.
