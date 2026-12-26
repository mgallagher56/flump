# Retirement extras, tax pot, target and goal order through a connected AI app (26 December 2026)

The owner asked for every gap in the connection to be built. This one replaces the "no AI connection" lines in [the tax pot](./2026-12-22-tax-pot.md), [its payments on account](./2026-12-24-tax-pot-payments-on-account.md) and [goals in order](./2026-12-24-goals-in-order.md). An agent set the rules below.

- **An AI app can read and propose** the retirement plan's spending that changes with age and its final salary pensions, the tax pot account and what it covers, the Breathing room target, and the order of goals and debts. The person saves each in Flump, and an undo puts back what was there.
- **Each area keeps its own switch.** While an area is off for the person, the AI app is told nothing of it. Any change to it is refused, clearing it included, both when the set is prepared and when it is saved: an answer such as "no change" would say what is saved.
- **The order stays the person's own.** The tool is told to send only an order the person gave it, and never to suggest or work out one. Flump itself still never sets, sorts or suggests an order. Keeping one needs Flump Plus when it is saved, as on the Year plan page.
- **Nothing hidden is overwritten or hinted at.** The tax pot account needs "Accounts and net worth" shared. The order needs both savings goals and debts shared, because a list with parts missing would drop them when it is sent back.
- **The review names what it shows.** Accounts and goals appear by name, and the order as a numbered list.
- **The tax pot and a change to that account never go in one set** when the account is deleted, closed, opened again or made another type. Nor does a new choice with the delete of the account chosen before, because an undo could not choose it again.

## Reading allowances, the year plan and Your year

- **Three tools only read.** `get_tax_allowances`, `get_year_plan` and `get_year_history` give the figures of the Savings panel, the Year plan page and Your year, from the same engine functions. They take no what-if figures: the owner removed calculators from the connection on 20 December 2026.
- **They add no new choice in Connect AI.** Allowances and Your year go with "Accounts and net worth", and the year plan with "Budget". Interest and dividends also need Self Assessment and the profile shared. A budget line or savings figure from a set that is off leaves every total that counts it empty.
- **Each is offered only while its area is on for the person.** The local connection never offers them, because what it is sent does not say which areas are on.
- **Plan next year needs nothing new.** It writes budget lines and their dates, which an AI app can already propose.
