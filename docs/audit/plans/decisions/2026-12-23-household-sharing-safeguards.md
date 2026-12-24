# Four changes that lower the household risks (23 December 2026)

Asked whether to accept the risks no control removes (household DPIA, H5), the owner chose "Suggest ways to reduce them". Four changes were proposed. The owner said: "the proposed changes sound good. implement them and set the app lock to be always required the same as it would for a bank".

- **Stop sharing from the phone.** Settings, Household on the phone lists the person's own shared accounts, each with "Stop sharing". It works at once, with no second question. Starting to share an account stays on the website.
- **Confirm it is you before sharing starts.** Making an invitation, joining, and turning on any sharing choice (an account, its past balances, a budget line, the retirement estimate, the income comparison) need a sign-in from the last 15 minutes, the same check as deleting an account. Turning one off, cancelling a link and leaving never ask, so an old sign-in can never keep someone sharing.
- **Share from now, not the past.** An account's monthly balances from before the month it was shared stay private. A second switch under a shared account, "Include past balances", adds them. It is off at first, and off again each time sharing starts. Both people see the same months, so the household history agrees for both. An account already shared when this arrives keeps its past private.
- **App lock always on.** See [its own decision](2026-12-23-app-lock-always-on.md).

**A gap until the next check-in.** The household history shows only months that were saved. An account whose last saved month is before the month it was shared has no point there until its next check-in, while the household's figures now do count its balance. Filling the gap would show a month nobody has saved, which the history never does, so it stays.

**What this leaves.** Someone who knows the phone's passcode or can sign in as the person, or who is pressing them to share, is not stopped by any of this (H14 and H17). The owner accepted that on 24 December 2026 ([decision](2026-12-24-household-dpia-approved.md)). Households stay off.

**Way back after "Sign in again":** the website returns to `/app/settings?tab=household` or `/household/join` through the `flump_sign_in_again` cookie. WorkOS is given only the bare app address, so it needs no new return address.
