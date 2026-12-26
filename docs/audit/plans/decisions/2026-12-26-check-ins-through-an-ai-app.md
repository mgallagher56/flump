# Check-ins through a connected AI app (26 December 2026)

The owner asked for this: "For check-ins, users can get reminders through their agent and then complete the check-in via the agent and have them write to flump for it".

The rules below were set by an agent. Whether a check-in saves straight away or waits for the person in Flump was put to the owner; this is the way that was recommended and built.

- **The person saves it in Flump.** The AI app asks for each balance and prepares them with the check-in as one set. The person opens the review and saves it with one press. Undo takes back both.
- **A check-in is finished only when every account the person fills in has a balance for the month**, whoever gave it and however. That includes the balance an account was added with this month, which the apps ask for again. Accounts a bank fills in and closed accounts are left out. The check-in cannot be saved without the balances prepared with it.
- **A check-in is prepared for this month only.** An earlier month takes balances, without a check-in. One prepared at the end of a month can still be saved in the next, because its balances are for its own month.
- **It is not mixed with imported accounts.** Accounts prepared with `stage_import` are saved first, because the check cannot see them until then.
- **An account that has not changed takes its saved balance**, which the app reads as the whole balance of the account, joint or not. The person says that it has not changed; the app never assumes it.
- **Reminders come from the AI app.** Flump tells it when the next check-in is due. Flump sends no notice to an AI app, and its own reminders are unchanged.
