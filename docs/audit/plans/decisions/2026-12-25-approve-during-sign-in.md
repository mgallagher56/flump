# Approving an AI app inside its sign-in window (2026-12-25)

**Asked.** On 25 December 2026 the owner asked whether a second approval in Flump is needed after signing in from an AI app, and whether the approval page can open the way the sign-in page does. The choices were given with their risks. For this one: "Fewer steps, but someone tricked into opening a stranger's sign-in link could approve it in one go. Also tested away from the live site first."

**Answered.** "Approve inside the sign-in window". Then, for the test: "Yes, create a sandbox" (WorkOS). Switching it on for the live site is a separate yes that the owner has not been asked for yet.

**Security exceptions.** On 26 December 2026 the owner chose "Yes, allow both" on a card asking "Allow two small sign-in exceptions for the new approval page?". `/connect-app` runs before the terms check, and signing in may return to `/connect-app/approve`. Approving itself still needs the terms agreed.

**What the tests showed** (WorkOS sandbox, real sign-ins with made-up people, 25 December 2026):

- With a Login URI set, every sign-in of an AI app stops at that address, a repeat in the same browser included, and carries the app's client id.
- The same setting also takes over ordinary sign-in to Flump on the web and the phone, which then cannot finish. So it can never be set on the WorkOS environment people sign in to Flump with.
- WorkOS makes the person from the id Flump sends. An email address already in use there under another id is refused.
- Ending a person's authorization of an app, or deleting the person, stops the app's refresh token.
- Second test, 26 December 2026, with a registered app (DCR) and one with a metadata address (CIMD): ending the authorization just before a new sign-in is finished kills the earlier refresh token and a code not exchanged yet, and the new sign-in goes on working. A page of WorkOS that was already open is not ended: allowed later, it gives a token with its own id, and that token's refresh carries the id of the newest sign-in. A page more than ten minutes old still worked in the browser that started it.

- Third test, 26 December 2026, registered and metadata apps: each sign-in was finished as a new made-up person. Every token and refresh stayed with its own person, also for a page left open more than ten minutes and a repeat in the same browser. Deleting the person ended the refresh token, a code not exchanged yet and a page still open. WorkOS showed its own page, which names the app that is really signing in, each time.

**What follows.**

- AI apps get a WorkOS environment of their own, and Flump's page `/connect-app` is its only way in. The live environment keeps no Login URI. `docs/runbooks/mcp-oauth-workos.md` has the steps.
- Each press on Approve makes a random id. It is the id of one approval in Flump and of one made-up person at WorkOS, so it comes back as the `sub` of that sign-in's tokens and of no other's. The approval works for ten minutes, for the app the page named, and the app's first call uses it up. From then on the id names the connection.
- A token whose id Flump does not know is refused and nothing is recorded. It never waits in Connect AI, where the person could approve a sign-in that the page had named wrongly.
- The address of Flump's page names the app, and somebody could change that address. Then the token's app differs from the approved one. The approval is deleted, the person at WorkOS is deleted, and nothing connects.
- A sign-in left open cannot join a later one, because the two have different people. The first design kept one WorkOS person for each Flump user and told sign-ins apart by a claim. The second test showed that refreshed tokens take the newest claim, so that design was dropped before it was merged.
- WorkOS never learns from Flump who the person is in that environment. The address it shows is made up, at `ai-sign-in.flump.io`, where no mail is received. Flump's own page shows the real address.
- When an app connects again under the same client id, its earlier connection ends. Without that, each sign-in would leave a connection behind. An app that registers itself anew each time (DCR) has a new id, so its earlier connection stays until the person disconnects it. The page has no name for such an app and does not promise to replace it.
- Approving needs a sign-in to Flump from the last 15 minutes, as approving in Connect AI does (PR 1823).
- This closes a gap found on 25 December 2026: one approval used to cover every later sign-in of the same person and app. AI connections stay at Testers until it is on.
- The cookies page lists `flump_app_sign_in`. The set-up steps and Connected apps say that Flump asks for approval, in words that are true with the switch off and on.
- Before it is switched on: WorkOS is seen to take an address at `ai-sign-in.flump.io` (the tests used `example.com`), and the owner accepts the change note v0.39 of `docs/legal/dpia-mcp.md`. An app that is already connected has to sign in once more.

**Reasons the code relies on.** The code has no comments on these, so read them before changing it.

- Disconnecting an app also deletes its unused approvals, or the app would come straight back in. Both take the same lock on the person's AI connections, so neither misses the other.
- The approval is deleted and the connection made in one transaction. Two first calls at once make one connection, and a full list of connections leaves the approval as it was.
- The approval is saved before WorkOS is asked to finish, so an app that calls at once finds it. If finishing fails, the approval ends then and there.
- `mcp_sign_in_people` lists the made-up people that may exist at WorkOS, with no user id. A person is wanted only while an approval that has not run out or a connection that is not disconnected has the same id. `deleteUnusedSignInPeople` deletes the rest at WorkOS and then here, so an erasure, a reset and a disconnect only have to delete or end their own rows. It runs after each of them and once a day, and stops at the first failure. The access is shut in Flump first, so a failure at WorkOS never leaves data open.
- It waits a minute after an approval has run out, so that a sign-in being finished at that moment is not taken for an old one. It also leaves a person younger than a minute, unless a disconnect, a replacement or a changed link has just ended an id that an app had already called with: WorkOS may still be making them, and its "not found" would then be taken for "deleted".
- A request waits three seconds at most for this clean-up, and the rest goes on without it.
- A `sub` that is a uuid is always one of these ids, because WorkOS's own ids are not uuids. Any other `sub` is a sign-in from before the switch, or from the old environment after going back, and waits in Connect AI as today.
- `endRevokedAiAppAuthorizations` leaves out connections made this way: their person is deleted instead. It still ends the authorization of an app connected before the switch.
- The person's browser is sent only to an address on `MCP_OAUTH_ISSUER`, whatever WorkOS answers.
- `/connect-app` moves the sign-in's id into a short-lived HttpOnly cookie and redirects at once, so the id stays out of the address bar, the history and the Referer. That is why the terms and area gates do not stop on it: stopping there would leave the id in the address.
- The page's form sends back a mark made from the sign-in and the person. A sign-in opened in another tab, or another account signed in meanwhile, is then never the one approved.
- The form cannot be sent before React has loaded. The page's security policy stops a plain form that ends on another site.
- The page names an app only by the host of its id. A name the app gave itself proves nothing.
- Anyone can send a link to this page from their own AI app, so the warning comes first and Cancel stands before Approve.
