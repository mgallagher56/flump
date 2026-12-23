# Switch on Flump's own sign-in page

Only on the owner's word. What it is and what protects it: [own-sign-in.md](../security/own-sign-in.md).

## Before

1. **Privacy notice and cookies page.** Publish wording that covers Cloudflare's human check, the two sign-in cookies and the phone's pass, and correct "Sign-in pages are run by WorkOS". Until then this must stay off.
2. **Cloudflare.** The Turnstile widget "Flump sign-in" must allow the host in `WEB_ORIGIN` and no other. Check that Cloudflare's data processing terms are in the record of processing.
3. **WorkOS.** Email codes, Google, Microsoft and Apple must be on in the environment in use, each company with Flump's own credentials in production. The redirect addresses must include the web app's `/callback` and `flump://auth/callback`.
4. **Preview password.** `SITE_PREVIEW_PASSWORD` on web stops the phone from loading `/sign-in/check`. While it is set, phone codes do not work and people there need the browser way in.
5. **WorkOS, to be seen working once with test accounts.** Whether asking for a second code stops the first from working. That Microsoft and Apple do not join an existing account through an address the company has not verified. That a phone signed in with a code can renew its session. That Google, Microsoft and Apple open no account for someone who is not invited.
6. **Phone.** The screen needs a build that carries `react-native-webview`. Older builds keep using the browser.

## Switch on

The backend first, so that the page never shows without its server.

| Service | Variable               | Value                                                    |
| ------- | ---------------------- | -------------------------------------------------------- |
| backend | `TURNSTILE_SECRET_KEY` | the widget's secret, copied from Cloudflare by the owner |
| backend | `WEB_ORIGIN`           | the web app's address, already set if other links use it |
| backend | `OWN_SIGN_IN`          | `true`                                                   |
| web     | `TURNSTILE_SITE_KEY`   | the widget's site key, which is public                   |
| web     | `OWN_SIGN_IN`          | `true`                                                   |

Both also need `WEB_CLIENT_IP_HMAC_KEY`, the same on each, which production already has. Either service refuses to start, in any environment, if the switch is on and something it needs is missing.

## Check

1. Sign in with an emailed code on web and on the phone, then with each company.
2. Sign out and in again. Sign out must end the session.
3. Ask for a code for an address with no account. The page must say the same as for one with an account, and no email arrives.
4. On web, ask for one code. If the page says sign-in is not available and the backend logs `client address failed its check`, `WEB_CLIENT_IP_HMAC_KEY` or the clock differs between the services. Anyone can cause that line by sending the header, so on its own it proves nothing.
5. `/login?with=workos` still opens WorkOS's page.
6. Watch Sentry for `SignInAlert` and the logs for `human check unavailable` for the first day.

## Switch off

Remove `OWN_SIGN_IN` from web, then from the backend. People go to WorkOS's page at once, and nobody is signed out. The `sign_in_codes` table can stay.
