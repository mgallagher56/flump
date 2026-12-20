# Runbook: RevenueCat for Flump Plus in the phone apps

> **DRAFT, agent-drafted, unreviewed.** Owner checklist. RevenueCat approved by the owner on 11 and 20 December 2026.

Flump Plus is sold in the iPhone and Android apps through the App Store and Google Play, with RevenueCat in between. The web keeps Stripe. The backend learns of each store purchase from RevenueCat's webhook, and `GET /v1/me/entitlements` stays the one answer to "has Plus". The `plus` rollout flag still decides whether Plus is enforced.

## Owner checklist

1. **RevenueCat project.** Create one project, `Flump`, with two apps: the App Store app (bundle id `app.flump.mobile`, from `apps/mobile/app.config.ts`) and the Google Play app (package `app.flump.mobile`). Connect App Store Connect (an in-app purchase key) and Google Play (a service account) as RevenueCat's guides say.
2. **Store products.** Make these in App Store Connect and in the Play Console, with exactly these product ids (the same names as the Stripe price lookup keys):

   | Product id            | Kind                                        | Price  |
   | --------------------- | ------------------------------------------- | ------ |
   | `flump_plus_monthly`  | auto-renewing subscription, 1 month         | £4.99  |
   | `flump_plus_annual`   | auto-renewing subscription, 1 year          | £44.99 |
   | `flump_plus_lifetime` | non-consumable (App Store), one-time (Play) | £149   |

   On Play the two subscriptions may have any base plan id: the backend reads only the part before `:`. Put both subscriptions in one subscription group on the App Store.

3. **Entitlement.** In RevenueCat make one entitlement, `plus`, and attach all three products of both stores to it. Make one offering, `default`, with the monthly, annual and lifetime packages, and mark it current.
4. **Webhook.** In RevenueCat, Integrations, Webhooks, add:
   - URL: `https://api.flump.io/v1/webhooks/revenuecat` (staging: `<staging backend URL>/v1/webhooks/revenuecat`, on its own webhook).
   - Authorization header value: a new random value, for example `Bearer ` and 32 random bytes in hex. Set the same value as `REVENUECAT_WEBHOOK_AUTH` on the backend service (`docs/runbooks/staging.md` section 4.1). A different value for staging.
   - Environment: both production and sandbox. Apple's reviewers buy with sandbox accounts against the production app, so sandbox events must reach production too; sandbox subscriptions end within hours.
   - Events: all. The backend records every event and acts on the ones it needs.
5. **App keys.** Copy the two public SDK keys (Project settings, API keys) into the EAS build environment: `EXPO_PUBLIC_REVENUECAT_IOS_KEY` (`appl_...`) and `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` (`goog_...`) (`docs/runbooks/staging.md` section 4.4). Never put a secret RevenueCat key (`sk_...`) in the app.
6. **Check.** Send RevenueCat's test event from the webhook page: the backend answers 200 and records it. Then buy the monthly plan with a sandbox account in a development build signed in to a test account, and check that `GET /v1/me/entitlements` answers `plus: true` with source `app_store` (or `play`).

## How the backend reads events

`apps/backend/src/billing/revenuecat.ts` (`planRevenueCatEvent`) is the full list. In short:

- A purchase, renewal, uncancellation, extension, billing issue or a cancellation of auto-renew keeps Plus until `expiration_at_ms`.
- A lifetime purchase gives Plus with no end.
- A refund (a `CANCELLATION` with `cancel_reason` `CUSTOMER_SUPPORT`) ends Plus, lifetime included, and the grant is never reactivated.
- `EXPIRATION` ends Plus. `TRANSFER` moves the store grants to the new Flump account.
- Only a known Flump user gets a grant. The app calls `Purchases.logIn` with the Flump user id after sign-in, so anonymous RevenueCat ids are ignored.

## Account deletion

Deleting a Flump account deletes its store grants with the rest of its data. Flump cannot cancel an App Store or Google Play subscription: only the person can, in their Apple or Google account. Telling them so on the Plus page is separate work.
