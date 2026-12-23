# Runbook: RevenueCat for Flump Plus in the phone apps

> **DRAFT, agent-drafted, unreviewed.** Owner checklist. RevenueCat approved by the owner on 11 and 20 December 2026.

Flump Plus is sold in the iPhone and Android apps through the App Store and Google Play, with RevenueCat in between. The web keeps Stripe. The backend learns of each store purchase from RevenueCat's webhook, and `GET /v1/me/entitlements` stays the one answer to "has Plus". The `plus` rollout flag still decides whether Plus is enforced.

## Owner checklist

1. **RevenueCat project.** Create one project, `Flump`, with two apps: the App Store app (bundle id `io.flump.app`, from `packages/product/src/phone.ts`) and the Google Play app (package `io.flump.app`). Connect App Store Connect (an in-app purchase key) and Google Play (a service account) as RevenueCat's guides say.
2. **Store products.** Make these in App Store Connect and in the Play Console, with exactly these product ids (the same names as the Stripe price lookup keys):

   | Product id           | Kind                                | Price  |
   | -------------------- | ----------------------------------- | ------ |
   | `flump_plus_monthly` | auto-renewing subscription, 1 month | £4.99  |
   | `flump_plus_annual`  | auto-renewing subscription, 1 year  | £44.99 |

   There is no lifetime product (owner, 22 December 2026): make these two in each store and no more. The plan for two has two products of its own, to make only on the owner's word: `docs/runbooks/plus-for-two.md`.

   On Play they may have any base plan id: the backend reads only the part before `:`. Put both subscriptions in one subscription group on the App Store.

3. **Entitlement.** In RevenueCat make one entitlement, `plus`, and attach both products of both stores to it. Make one offering, `default`, with the monthly and annual packages, and mark it current.
4. **Webhook.** In RevenueCat, Integrations, Webhooks, add:
   - URL: `https://api.flump.io/v1/webhooks/revenuecat` (staging: `<staging backend URL>/v1/webhooks/revenuecat`, on its own webhook).
   - Authorization header value: a new random value, for example `Bearer ` and 32 random bytes in hex. Set the same value as `REVENUECAT_WEBHOOK_AUTH` on the backend service (`docs/runbooks/staging.md` section 4.1). A different value for staging.
   - Environment: both production and sandbox. The backend decides what a sandbox event does, by `REVENUECAT_ALLOW_SANDBOX` (below).
   - Events: all. The backend records every event and acts on the ones it needs.
   - Backend variables (`docs/runbooks/staging.md` section 4.1):

     | Name                          | Production                  | Staging          |
     | ----------------------------- | --------------------------- | ---------------- |
     | `REVENUECAT_WEBHOOK_AUTH`     | the production header value | a separate value |
     | `REVENUECAT_ALLOW_SANDBOX`    | unset (off) at live launch  | `true`           |
     | `REVENUECAT_SANDBOX_USER_IDS` | the reviewers' accounts     | unset            |

     `REVENUECAT_ALLOW_SANDBOX` grants Plus for sandbox (test purchase) events only when it is exactly `true`; otherwise the backend records each sandbox event and ignores it, so nobody gets Plus from a free test purchase. Keep it on in staging and off in production at live launch.

     Apple's and Google's reviewers buy with a test card against the production app, and turn it down if Plus does not start. `REVENUECAT_SANDBOX_USER_IDS` lets their purchases count and nobody else's: set it to the Flump user ids of the accounts given to them, with commas between. Everyone else's sandbox events stay ignored. Reviewers come back for each new version, so leave it set. While the plan for two is on sale, a listed account can also buy that with a test card and give the second place to one other person, so keep those sign-ins to the reviewers.

5. **Deletion key.** Do this before step 6, so that nobody has a RevenueCat customer the backend cannot delete. In RevenueCat, Project settings, API keys, make a new secret API key: version V2, with only the customer information permission for customers, set to read and write (`customer_information:customers:read_write`), and nothing else. On the backend service set `REVENUECAT_SECRET_KEY` to it (`sk_...`) and `REVENUECAT_PROJECT_ID` to the project's id, shown in the project settings (`docs/runbooks/staging.md` section 4.1). The backend uses them only to delete the customer of a deleted account.
6. **App keys.** Copy the two public SDK keys (Project settings, API keys) into the EAS build environment: `EXPO_PUBLIC_REVENUECAT_IOS_KEY` (`appl_...`) and `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` (`goog_...`) (`docs/runbooks/staging.md` section 4.4). A store build stops on a key with any other start. Never put a secret RevenueCat key (`sk_...`) in the app.
7. **Check.** Send RevenueCat's test event from the webhook page: the backend answers 200 and records it. Then buy the monthly plan with a sandbox account in a development build signed in to a test account, and check that `GET /v1/me/entitlements` answers `plus: true` with source `app_store` (or `play`).

## The app's RevenueCat version

`react-native-purchases` stays on version 11.1.1. Version 12 dropped CocoaPods: on iPhone it installs through Swift Package Manager only, and RevenueCat's README says to use version 11 while any native module in the app still needs CocoaPods. The app's do, so with version 12 `pod install` fails (it asks for `PurchasesHybridCommon` 21, which is not published to CocoaPods) and the iPhone app does not build.

CocoaPods has taken no new versions since 2 December 2026, and 11.1.1 needs `PurchasesHybridCommon` 20.16.0, the last one it has. A later 11.x that needs a newer pod would fail the same way. `renovate.json` holds updates at 11.1.1 and `scripts/ci-config.test.ts` checks both. Lift them together when the iPhone app installs its native modules with Swift Package Manager.

## How the backend reads events

`apps/backend/src/billing/revenuecat.ts` (`planRevenueCatEvent`) is the full list. In short:

- A purchase, renewal, uncancellation, extension, billing issue or a cancellation of auto-renew keeps Plus until `expiration_at_ms`.
- A one-off purchase (`NON_RENEWING_PURCHASE`) changes nothing: Plus is sold only as a subscription.
- A refund (a `CANCELLATION` with `cancel_reason` `CUSTOMER_SUPPORT`) ends Plus. Apple keeps the same `original_transaction_id` when the person subscribes again in the same subscription group, so only an event of a later purchase (`purchased_at_ms`) turns Plus back on; a late event of the refunded purchase never does.
- A move to another product keeps the store's transaction id. The later purchase wins, by `purchased_at_ms`, whichever ends first; a late event of an earlier purchase, of the same product or another, or one of another product with no purchase time, changes nothing.
- `REFUND_REVERSED` (Apple undid a refund) turns the refunded grant back on until `expiration_at_ms`. A refund and its reversal take effect in the order they were made (`event_timestamp_ms`), however they arrive.
- `EXPIRATION` ends Plus. `TRANSFER` moves the old accounts' grants from the event's store to the new Flump account. The event names no transaction: RevenueCat moves every purchase of the Apple or Google account that restored, so all of that store's grants move. Every later event names the owner too, and the newest one decides, so a `TRANSFER` that RevenueCat gives up on is put right by the next event of the purchase.
- Only a known Flump user gets a grant. The app calls `Purchases.logIn` with the Flump user id when the person presses "See plans" or "Restore purchases" under "Your plan" (Settings, Plan) or while setting up with an AI app, and from then on at each launch until they sign out. For a purchase made before that finished (an anonymous RevenueCat id), the backend tries `original_app_user_id` and the `aliases` and uses the first known Flump user; with none, the event is ignored.
- Events can arrive late, twice and in any order. `.claude/skills/verify-plus-payments` checks every order: run it when any of these rules changes.
- A sandbox event counts only while `REVENUECAT_ALLOW_SANDBOX` is `true`, or for an account in `REVENUECAT_SANDBOX_USER_IDS`. A sandbox transfer counts only when every account in it is listed.
- Logs carry the event id, type and environment, never the store transaction id.

## Account deletion

Deleting a Flump account deletes its store grants with the rest of its data. Flump cannot cancel an App Store or Google Play subscription: only the person can, in their Apple or Google account. Both apps say so where the account is deleted.

RevenueCat knows each person by their Flump user id (its app user id) from the first time they press "See plans" or "Restore purchases" in the phone app, bought or not. Flump does not record who that is, so deleting any account also queues its id in `revenuecat_customer_deletions`, in the same transaction, and `RevenueCatCleanup` (`apps/backend/src/billing/revenuecat-cleanup.ts`) calls RevenueCat's `DELETE /v2/projects/{project_id}/customers/{customer_id}`.

- RevenueCat deletes some time after it accepts a request. The backend asks again after 10 minutes or more until RevenueCat answers 404, and only then removes the id from the queue.
- A 404 for a mistyped project id would look the same, so the first 404 counts only once the project's customer list answers. Otherwise the log says `project not readable, check REVENUECAT_PROJECT_ID` and the id stays queued.
- A failed call is tried again on a later run. The log line `revenuecat_customers_requested=... gone=... failed=...` gives counts only, never an id.
- A purchase event or transfer that Flump acts on (not a sandbox event it ignores, or a transfer to an anonymous id) and that still names a deleted account (a store renewal, say) queues its customer again. A phone that is still signed in while the account is deleted elsewhere, and logs in to RevenueCat before it learns of that, is not caught when nothing is bought: Flump hears nothing of it. Once the phone knows, it starts no new login as that person.
- With any RevenueCat variable set but not both of step 5, ids wait in the queue, the backend warns at start, and they are deleted once both are set. With no RevenueCat variable set, nothing is queued. An account deleted while the app has its keys but the backend has none is therefore missed: hence the order of the steps.
- To check it: delete a test account that has pressed "See plans" (Settings, Plan) in a build with the app keys, then look for its user id under Customers in RevenueCat. It is gone within about 20 minutes.
