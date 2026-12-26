# Payment dates in the Budget (2026-12-25)

The owner asked: "in the budget, we should allows users to set the date each expense comes out of their account. It's optional, just so they can track what comes out when. The quick add button for a budget item is label "add an expense", but that would be confusing if you have SA or business enabled". The session made the choices below and told the owner.

- **What is saved.** The day of the month, 1 to 31 (`budget_entries.payment_day`), or nothing. The 29th to the 31st mean the last day of a shorter month.
- **Which costs.** A cost paid monthly, a cost that happens once, and a yearly one whose months are named. A weekly cost has no one day, and a yearly one with no months has no month to put it in. Money in has none.
- **It changes no figure.** Totals, what is left over and Breathing room do not read it.
- **Setting them on the website.** One "Set payment dates" button in Edit budget opens the date lists, and saved dates are said in words without it. A list on every cost all the time cost keyboard users 16 more Tab presses in the interaction-cost check.
- **What it shows.** "What comes out when" on Budget lists this month's dated costs in date order, each with the whole payment at the person's share. It appears once a cost has a date, and says how many others have none.
- **Rent and mortgage lines that Flump adds.** Choosing a date saves the line as a linked entry, so its amount still comes from the housing details.
- **When a cost stops fitting,** the server clears its date, whichever app sends the change.
- **AI tools** read the date and cannot set it. An edit that would clear it is refused.
- **No rollout switch.** The field is optional and the owner asked for it directly.
- **The quick action** is "Add a budget expense". Self Assessment keeps its own "Add an expense" button, because on that page it is clear which expense is meant.
- **Left out.** Reminders before a payment, a calendar view, and paydays beside the payments.
