# Owner runbook: the business details

All business details live in ONE typed file: `packages/business-details/src/index.ts` (`BUSINESS_DETAILS`). The marketing site (footer, pricing page, security page, security.txt) and the web app (footer, feedback mailto) read from it. Nothing else holds a copy. The trading name, the two inboxes and the web addresses come from the product's settings (`packages/product/src/product.ts`): change those there.

Nothing in the site references an ICO number yet; add an `icoRegistrationNumber` field when one is shown.

Every field is real since 22 December 2026, when the company was registered. Each field is `{ value, isPlaceholder }`. To change one, replace `value`; mark a stand-in `isPlaceholder: true`. The footers and emails print the name, "Registered in England and Wales", the number and the office, which the law asks a company to show.

| Field              | What it is                                            | Value today                                                                                   |
| ------------------ | ----------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `legalName`        | Registered company name                               | `Flump Tech Ltd` (real since 22 Dec 2026)                                                     |
| `tradingName`      | Name customers see                                    | `Flump` (already real)                                                                        |
| `companyNumber`    | Companies House number                                | `17648881` (real)                                                                             |
| `icoRegistration`  | ICO data protection registration                      | `ZC335894` (real since 24 Dec 2026)                                                           |
| `registeredOffice` | Registered office address                             | `124 City Road, London, EC1V 2NX` (real)                                                      |
| `supportEmail`     | Support mailbox (footer, feedback links)              | `support@flump.io` (real since 17 Dec 2026)                                                   |
| `securityContact`  | Vulnerability reports (security page, `security.txt`) | `security@flump.io` (real since 17 Dec 2026)                                                  |
| `price`            | Flump Plus `monthly` and `annual` (pounds)            | £4.99, £44.99 (real since 20 Dec 2026; Stripe charges the same figures, change both together) |

Placeholder emails use the RFC 2606 `.invalid` domain, which can never resolve, so nothing is ever sent to an address we do not own. The real ones are on flump.io, forwarded by Cloudflare Email Routing. The public addresses (`SITE_ORIGINS`: flump.io, app.flump.io, api.flump.io) live in `packages/product`.

## The launch guard

A public launch means `ALLOW_INDEXING=true` or `FLUMP_LAUNCH=true` (exactly `true`). While any field is still `isPlaceholder: true`:

- `bun scripts/check-launch-placeholders.ts <dir>` (run at the end of the web and marketing builds) exits 1 and lists the fields.
- The marketing server and the web server throw at boot (`assertLaunchReady`).

Without those flags, development, CI and noindex staging are unaffected. Run the guard yourself with `FLUMP_LAUNCH=true bun scripts/check-launch-placeholders.ts apps/marketing/dist`, or add `--force`.

## Steps

1. Edit the fields above in `packages/business-details/src/index.ts`, or in `packages/product/src/product.ts` for the trading name and the two inboxes. Clear `isPlaceholder` on each one you replace.
2. Set `SECURITY_CONTACT` in production if you want `security.txt` before editing the file (the env value wins; a placeholder contact is never published in `security.txt`).
3. Update the tests that quote values if you changed their shape (`packages/business-details/src/index.test.ts`).
4. Run `bun run lint`, `bun run check-types` and `bun run test`, then `FLUMP_LAUNCH=true bun run build`.
5. Then follow `docs/runbooks/launch-day.md`.

## Pre-launch password

Until launch, the marketing site and the web app sit behind HTTP Basic authentication (owner, 17 December 2026). Set `SITE_PREVIEW_PASSWORD` (and optionally `SITE_PREVIEW_USER`; unset, any user name is accepted) on both Railway services. Every path except `/healthz` then asks for it. Remove the variable at launch to open the site. The backend API is not gated: it has its own sign-in, and the phone apps call it directly. Code: `packages/business-details/src/previewGate.ts`.
