# Flump for Business (24 December 2026)

The owner asked whether Flump for Business should be a switch inside the app, between personal and business, or a separate app on the shared base.

- **For whom:** "I mean business as in a limited company/partnership, not self-employed/freelance". The first case is a solo founder "managing everything". Companies and partnerships with several people "need to be included as well as they add complications". Self-employed people keep what they have today.
- **The answer:** "Switch in Flump, start now". One app, with a switch between Personal and the business. Only the owner sees it while it is built (rollout area `business`).
- **Approved:** records owned by the business and the switch (24 December), then all the steps after them: dates and money, a year pack, people and roles, business invoices and a paid plan ("carry on with building all the next steps", 25 December). Prices, legal wording and opening it to anyone else still need the owner.

What follows from it:

- **A cost or a payment belongs to the business, not to a person.** `business_costs` and `business_payments` name only their business, and `businesses` names its owner. A second person can then join a business without any record moving.
- **Who may use a business is decided in one place,** `businessOf` in `business.service.ts`. Today it is the owner.
- **The owner's account deletion and financial reset still remove the business and all its records,** and their export still holds them. What happens to a business with several people is a question for the people and roles step.
- **No record is lost in the move** (signed by `fable-decider`, 24 December 2026). The old foreign keys made each row's user the owner of its business. The migration counts any row where that is not so and, if there is one, stops with nothing changed. It was rehearsed on a database built by every earlier migration, with rows in it: every row was the same after it, and the same with its user after a revert. The two older migrations it touches are matched by name, so a database that has run them never runs them again.
- **Receipts still count towards the owner's own limits,** as decided on 22 December.

How the switch works (24 December 2026):

- **The address alone decides which one a page is in.** Everything under `/app/business` is the business, and nothing is stored. A link, Back or a second tab then always shows the menu that goes with its page.
- **It is a button at the start of the top bar that names where you are.** It takes the logo's place where the two do not both fit, which is on phones, and beside the personal areas on small laptops.
- **The business has its own menu:** Home, Costs and Payments. Business then leaves the Income pages. Settings and Profile belong to the person and are the same from both.
- **Only people who "have it enabled and set up" see it** (owner). The `business` area is open to them, they switched Business on in Settings, and the business has a name. Until it has one, Business is one of the Income pages, as the way to set it up. Everyone else sees no change.
- **On the phone the business has its own tabs,** opened over the person's: Home, Costs, Payments and More. The switch is at the top left of every tab in both, and in the side menu on a tablet. A page opened over the tabs has Back there instead. The phone reads the name when the app opens, so with no connection, or if that read fails, there is no switch, and Business is in the Income pages until the name is read.
- **Switching Business off in Settings takes the switch away, not the pages.** What is saved in a named business is still there, so its page then links to Costs and Payments itself: a row of links on the website, a bar of three on the phone, with Back.
- **Two small limits, accepted.** With no JavaScript the switch cannot open, and the business is reached by its address. After a financial reset the header can show the old name for up to 30 seconds.

Dates and money (25 December 2026):

- **A deadline is typed, never worked out.** A wrong date from Flump could cost somebody a penalty. When a repeating one is marked as done, the next date is suggested and the person agrees or changes it.
- **Money in is kept as single entries with a day,** not one figure a month as first planned. One entry a month still works, and an accountant gets real dates.
- **Money its owner put in is its own kind.** It adds to the balance and is never counted as earned.
- **The balance is typed with its day.** What the business has today is that balance with everything recorded since, and is worked out when shown. A payment the business made takes the whole amount off, whatever share of it was for the business, because the whole amount left its bank.
- **Months covered is the balance divided by the regular costs,** as if no more money came in, rounded down.
