# A budget whose only entry starts at £0 (2026-12-23)

**Asked:** what the Budget page shows when its only entry is £0 now and £500 from next month. It said "No budget yet".

**Answer:** show the budget, with the change listed under what is ahead. Decided by the coordinator, not the owner, who can reverse it.

**What follows:** `isBudgetEmpty` counts an entry with an amount from a later month as a budget, on web and phone. Entries that are £0 throughout still read as no budget.
