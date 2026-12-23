# Invites, the waitlist and the AI allow list end (23 December 2026)

What the owner asked for in the project on 23 December 2026, word for word.

- **Invites:** "Let's turn off the invite functionality in workos for the waitlist and also for our internal invite link and functionality." Testers get in with the shared preview password in front of the site and the app. Sign-up itself is open to anyone past it.
- **AI connections:** "Let's turn off the allowed AI accounts in railway." `MCP_OPEN_ACCESS` was set to true on the backend the same day.
- **The code:** "Remove the code related to the invite check and access features we've now turned off". So the invite gate, the invite and member pages, `BETA_OPEN`, `BETA_ALLOWED_USER_IDS`, `BETA_ALLOWED_EMAILS`, `MCP_OPEN_ACCESS` and `MCP_ALLOWED_USER_IDS` go. `BETA_ADMIN_USER_IDS` stays: it names the owner's admin pages and the testers.
- **Saved invites and the member list:** "Yes, delete them".
- **"Join the waitlist" buttons:** "Yes, change them to Get started", on the marketing site and the calculators.

What this replaces in [DECISIONS.md](../DECISIONS.md): invite-only sign-up (round 3 item 9 and item 15), and AI connections and staged imports for listed accounts only (the `MCP_OPEN_ACCESS` row, and round 9 item 4). What holds AI connections now is the kill switch (`MCP_ENABLED`), the rollout states of `connectAi` and `imports`, and the person's own approval of each connection. Both areas default to On in the code (`FEATURE_DEFAULTS`), so only a saved state of Testers or Off limits them. The saved states had not been read when this was written, and must be before the release that carries it. The assessment of AI connections ([`dpia-mcp.md`](../../../legal/dpia-mcp.md)) is still unsigned and says both areas should stay at Testers or Off until it is. The owner has not been asked to change that.
