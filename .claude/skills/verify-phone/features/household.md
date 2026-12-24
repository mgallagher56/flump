# Household

Two people who share a household see each other's name in Settings, and either can leave.

## Sub-features

- `household-with`: who you share with.
- `household-leave`: leave, after a question.

## How to get to it (user POV)

- Settings, then Household. Only for somebody already in one: inviting and joining are on the website.

## Driving it with verify-phone

Preconditions: a run started with `HOUSEHOLD_ENABLED=true V up ios` (see "Households" in `SKILL.md`).

- **Both:** `V drive household`. `settings-household-with` names Sam. `settings-household-leave` asks "Leave the household?", then the page says "You have left the household." `sam-household-after-alex-left.json` shows Sam is in none either.

## Gotchas

- `settings-row-household` is in Settings only while the person is in a household, so it goes once they leave.
