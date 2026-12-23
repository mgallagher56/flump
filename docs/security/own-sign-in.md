# Flump's own sign-in page

Built and switched off. With `OWN_SIGN_IN` unset, people sign in on WorkOS's hosted page, `/sign-in` answers 404 and so do the backend's calls to send a code and to check one (or 400 to a request that is not even the right shape). `GET /v1/sign-in` says only that it is off. Switching it on: [the runbook](../runbooks/own-sign-in.md). WorkOS still holds every account and makes every session; only the page is ours.

## How it works

1. A person gives their email address on `/sign-in`, or on the phone app's own screen. Cloudflare Turnstile checks that they are human. On the phone that check is a small web view of `/sign-in/check`.
2. `POST /v1/sign-in/code` checks the limits and the Turnstile answer, then asks WorkOS to email a six-digit code. It always answers with a ticket, whether or not a code was sent.
3. The code and the ticket go to `POST /v1/sign-in/session`. If they belong together, the backend exchanges the code at WorkOS for the usual access and refresh tokens. Web seals them in the usual session cookie, and the phone puts them in its secure store.
4. Google, Microsoft and Apple buttons go straight to the company through WorkOS and come back to `/callback`, or `flump://auth/callback` on the phone. A link opens WorkOS's page for a passkey, a password or anything this page cannot do.

Only the backend holds the WorkOS key. Neither client can skip a check, because every check is in `apps/backend/src/modules/sign-in/sign-in.service.ts`.

## What protects it

| Risk                                          | What stops it                                                                                                                                                                                                                                                                |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Guessing a code                               | Five tries at each code, counted before the code is looked at, and a right code works once; ten wrong tries a day for an address from browsers that have not signed in to it, and 20 from all that have; 30 tries in 15 minutes from one internet address                    |
| Using someone else's code                     | A code works only with the ticket for that request. Web keeps the ticket in an HttpOnly cookie and the phone keeps it in memory                                                                                                                                              |
| Filling someone's inbox                       | Two codes a minute, six an hour and 15 a day for an address; 20 in 15 minutes from one internet address; the human check first. A known browser has the same allowance of its own, and all of them together get 30 a day. `me+tag@` counts as `me@`, and so do dots on Gmail |
| Locking someone out by using up their limits  | A browser or phone that has signed in to an address before carries a sealed pass, and is counted apart from strangers. Another holder of a pass for the same address can still use up the second count. WorkOS's page is there for everyone                                  |
| Finding out who has an account                | The answer to a request for a code is the same, and goes out after the same second, whether or not one was sent. An invite link is counted against every address it is used with, account or not                                                                             |
| Making accounts while Flump is invite-only    | The backend looks for an account, an allowed address or a usable invite before it asks WorkOS for anything. One invite link works for two addresses a day, with an account or not. The company buttons rely on WorkOS's own sign-up setting, as its page does                |
| Reusing a human check made elsewhere          | Turnstile's answer must name the action `sign-in` and the host in `WEB_ORIGIN`. Cloudflare's test keys stop a deployed backend from starting                                                                                                                                 |
| Tokens or codes in logs                       | Nothing here logs an address, a code, a ticket or a token. A fault at WorkOS is logged by its status and code, not its words                                                                                                                                                 |
| Sending the person to another site afterwards | `returnTo` must be a path on this site (`returnPathOr`)                                                                                                                                                                                                                      |

When the limits or the human check cannot be reached, nobody is signed in, and the page always links to WorkOS's own. If WorkOS is slower than a second, the person is told a code is on its way when it may not be, since saying otherwise would show who has an account.

## What is kept

- `sign_in_codes`: a ticket's random id, a keyed digest of its code, WorkOS's name for the attempt and an end time. No address and no account. A row works for ten minutes, and is deleted by a right code, or when the next code is sent after that.
- `rate_limit_buckets`: counters under a keyed hash, as for every other limit.
- In the browser: `flump_sign_in` for ten minutes and `flump_sign_in_device` for 180 days, with `__Host-` in front over https. On the phone: `flump.sign-in-device`. The pass signs nobody in. Deleting the account removes it from that browser or phone; a copy elsewhere names an account that no longer exists, and ends by itself.

## Accepted limits

- The keys for tickets, passes and digests come from the WorkOS API key. Changing that key ends tickets in use and makes every browser unknown again. Nobody is signed out.
- A stranger's ten tries a day are one chance in 100,000 of a right code for that address each day, and send its owner at least two emails. Someone with a pass gets 30. Over many addresses the chances add up: with 1,000 known member addresses, about one in 100 a day that some account is opened. What holds that back is the limit for each internet address, the human check and the alert. WorkOS does not see the wrong tries, because they are refused here. Look at this again before the member list grows into the thousands.
- Two spellings of one inbox share its limits only where Flump takes them for one: `me+tag@` everywhere, and dots and googlemail.com on Gmail. Another company's own rule for spellings is not known, so a stranger could send 15 codes a day to each spelling there, up to 20 in 15 minutes from one internet address.
- A pass cannot be taken back before its 180 days are up, except by changing the WorkOS key. Whoever kept one, on a shared computer or a phone given away, cannot sign in with it, but can use up that address's allowance for a day. The person then has WorkOS's page.
- If WorkOS cancels a first code when a second is asked for, a stranger can spoil the code someone is about to type. Not yet known: the runbook has it checked before switching on.
- Whoever holds an unused invite link can have a code sent to two addresses a day that are not theirs, which makes an unproven WorkOS account for each. It gives them no way into those accounts.
- Totals over everyone (60 codes and 200 tries an hour) raise an alert and refuse nobody, since a refusal would let a few people stop everyone.
- WorkOS Radar is told the person's address and browser. On 23 December 2026 the staging account returned no Radar attempt id for these codes, so do not count on it.
- A person who has used up a stranger's allowance on a new browser waits, or uses WorkOS's page.
- Email codes can be phished, as WorkOS's own can. A passkey cannot, and is offered through WorkOS's page.
