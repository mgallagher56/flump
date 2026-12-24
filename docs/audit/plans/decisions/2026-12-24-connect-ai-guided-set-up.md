# Connecting an AI app in three steps (24 December 2026)

The owner connected Claude to Flump by hand and it took several tries. "It's working now, but we need to make it easier for the user to get that set up."

- **Guided set-up in Flump.** Offered better instructions only, a guided set-up, or approving on the sign-in page, the owner chose the guided set-up: "choose what AI can use, add Flump using your app's own steps, press Approve on the same page, with a notice while an app waits". Web and phone.
- **No new tokens.** "Let's remove it and maybe we can add it back another time if we need it." Creating a token is gone from web, phone and the instructions.
- **Proposing changes is asked with Approve.** After approving an app the owner had to find a second switch: "another step after that is enabling this toggle, so we should think about streamlining that too". The choice moved into the Approve step, then went altogether (below).
- **One switch for all AI access**, with a button to the detail "for whoever wants it".
- **No separate switch for proposing.** "Do we need the addition "propose changes" toggle if the changes are only proposed and have to be reviewed/approved by the user anyway?" The owner chose "Yes, remove it": every approved app can propose, including those connected before.
- **A narrower page on desktop, with sections that open and close.**
- **The sign-in page says what comes next.** The owner chose "Yes, add it" for "Next, approve this app in Flump" on the page where a person allows an AI app. It is custom CSS in WorkOS (Branding, on `.ak-Content[data-hak-page='application-authorization']`), not in this repository.

What follows is the building session's design.

- **Only the ways to create a token went.** `POST /mcp-tokens` and the tokens themselves stay, so nothing already connected stops working. Flump's own connector that runs on a computer needs a token, so nobody can set it up from new until creating one comes back.
- **Approval is still asked at each new sign-in.** Remembering an app would let a stranger's sign-in link read a person's data.
- **Each app's steps come from its own help page**, with the date they were read. Only Claude has been connected by hand.
- **Home puts the waiting app first,** above the monthly check-in, as the person has just come from the AI app to approve it.
- **The one switch shares every open set with names and details hidden.** Turned off and on again in one visit, it goes back to what was shared before, never to more. While it is off, the line under it names what turning it on shares.
- **The steps start open until an app is approved.** Approving on the page leaves them as they are, so nothing moves under the person's finger.
- **An import can only be saved as it was reviewed.** With proposing part of every approval, "nothing is saved until you review it" has to hold for balances too: an app could add rows to an open import while the person looked at it. Saving now fails if the import has changed since the page read it, and shows the new rows.
- **Apps approved before get an audit event each** when they gain proposing. Their earlier consent record stays as it was given.
