# Changing the email someone signs in with (2026-12-23)

**Asked:** the owner noticed that Profile did not show the email a person signed up with, and gave no way to change it. We asked how a change should work.

**Answer (owner, on a decision card):** "Same, but with the form in the phone app". That is:

- The person signs in again if they last signed in more than 15 minutes ago.
- A code goes to the **new** address. The email changes only when that code is typed in.
- The **old** address gets a notice that it no longer signs in.
- The website and the phone app each have their own form. The phone does not send people to the website for it.

**What follows from it**

- WorkOS sends the code and makes the change. Flump sends the notice, and refuses to start a change while its own email is off.
- Typing the code does not ask for another sign-in: the code can take longer than 15 minutes to arrive, and it only works for the change that a recent sign-in started.
- The notice never holds the new address, since someone else may read the old mailbox. Flump stores and logs neither address; the audit trail records only that a change happened.
- A gap is left. The old address is held only in memory until it is told, so a restart, or a long outage at the mail provider or at WorkOS, can lose the notice. In the WorkOS case the audit row is lost too. The first address can also miss its notice if WorkOS's answer to one change is lost, that change is made all the same, and the person makes a second change within the next few minutes: only the address in between is then told. Closing that means storing the old address until the notice is sent, which we have not done. It is for the owner to say if they want it.
- An account that is let in only because its address is on the invited list (`BETA_ALLOWED_EMAILS`) cannot change its email itself, because the change would lock it out. It is told to ask us. This rule went with invites the same day ([`2026-12-23-invites-end.md`](./2026-12-23-invites-end.md)).
