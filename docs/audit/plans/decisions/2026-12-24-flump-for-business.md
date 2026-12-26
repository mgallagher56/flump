# Flump for Business (24 December 2026)

The owner asked whether Flump for Business should be a switch inside the app, between personal and business, or a separate app on the shared base.

- **For whom:** "I mean business as in a limited company/partnership, not self-employed/freelance". The first case is a solo founder "managing everything". Companies and partnerships with several people "need to be included as well as they add complications". Self-employed people keep what they have today.
- **The answer:** "Switch in Flump, start now". One app, with a switch between Personal and the business. Only the owner sees it while it is built (rollout area `business`).
- **Approved:** records owned by the business and the switch (24 December), then all the steps after them: dates and money, a year pack, people and roles, business invoices and a paid plan ("carry on with building all the next steps", 25 December). Prices, legal wording and opening it to anyone else still need the owner.

What follows from it:

- **A cost or a payment belongs to the business, not to a person.** `business_costs` and `business_payments` name only their business, and `businesses` names its owner. A second person can then join a business without any record moving.
- **Who may use a business is decided in one place,** `businessFor` in `business-access.ts`.
- **The owner's account deletion and financial reset still remove the business and all its records,** and their export still holds them. A business with other people in it is covered under People and roles.
- **No record is lost in the move** (signed by `fable-decider`, 24 December 2026). The old foreign keys made each row's user the owner of its business. The migration counts any row where that is not so and, if there is one, stops with nothing changed. It was rehearsed on a database built by every earlier migration, with rows in it: every row was the same after it, and the same with its user after a revert. The two older migrations it touches are matched by name, so a database that has run them never runs them again.
- **Receipts still count towards the owner's own limits,** as decided on 22 December.

How the switch works (24 December 2026):

- **The address alone decides which one a page is in.** Everything under `/app/business` is the business, and nothing is stored. A link, Back or a second tab then always shows the menu that goes with its page.
- **It is a button at the start of the top bar that names where you are.** It takes the logo's place where the two do not both fit, which is on phones, and beside the personal areas on small laptops.
- **The business has its own menu:** Home, Costs and Payments. Business then leaves the Income pages. Settings and Profile belong to the person and are the same from both.
- **Only people who "have it enabled and set up" see it** (owner). The `business` area is open to them, they switched Business on in Settings, and the business has a name. Until it has one, Business is one of the Income pages, as the way to set it up. Everyone else sees no change.
- **On the phone the business has its own tabs,** opened over the person's: Home, Costs, Payments and More. The switch is at the top left of every tab in both, and in the side menu on a tablet. A page opened over the tabs has Back there instead. Money in and Dates are such pages: Back, on the screen or as a swipe, returns to the page that opened them, and a date reminder opens Dates over the business. The phone reads the name when the app opens, so with no connection, or if that read fails, there is no switch, and Business is in the Income pages until the name is read.
- **Switching Business off in Settings takes the switch away, not the pages.** What is saved in a named business is still there, so its page then links to Costs and Payments itself: a row of links on the website, a bar of three on the phone, with Back.
- **Two small limits, accepted.** With no JavaScript the switch cannot open, and the business is reached by its address. After a financial reset the header can show the old name for up to 30 seconds.

Dates and money (25 December 2026):

- **A deadline is typed, never worked out.** A wrong date from Flump could cost somebody a penalty. When a repeating one is marked as done, the next date is suggested and the person agrees or changes it.
- **Money in is kept as single entries with a day,** not one figure a month as first planned. One entry a month still works, and an accountant gets real dates.
- **Money its owner put in is its own kind.** It adds to the balance and is never counted as earned.
- **The balance is typed with its day.** What the business has today is that balance with everything recorded since, and is worked out when shown. A payment the business made takes the whole amount off, whatever share of it was for the business, because the whole amount left its bank.
- **Months covered is the balance divided by the regular costs,** as if no more money came in, rounded down. A cost shared with the owner's own use counts in full, because the whole of it leaves the business's account.

Year pack (25 December 2026):

- **The person chooses the first and last day.** Flump does not work out a company's accounting year, and a first one can be longer than twelve months, so up to 18 months fits. The form starts with the twelve whole months before this one.
- **One ZIP of plain spreadsheets and the receipts.** Four CSV files open in any spreadsheet or accounting program. Each receipt is named by its payment's number in the payments sheet, so the two can be matched.
- **It lists what the owner paid and is owed on the last day,** including payments from an earlier year, because an accountant needs that for the owner's loan account.
- **A receipt that cannot be read is named as such,** and the rest still arrives. If receipt storage is down, the download fails instead of arriving short.
- **No bank balance is in it.** Flump's balance is worked out from what was typed, and the accountant works from the bank statement.
- **It is made when asked for and never kept.** It uses the data export's limit of 10 an hour and is in the audit trail as an export.

What the year pack's code relies on:

- **The audit entry is written first in the transaction.** It holds off the caller's reset or erasure until the reads end, so the pack has all of the records or none.
- **Both checks run before the first byte.** After that the status is already 200, so a failure cuts the response. A short file must never look whole.
- **One deadline covers the whole download.** A slow reader must not hold the database connection. It is under the host's 15-minute limit on a request.
- **Each file is marked as deflated at level 0.** Some programs cannot read a stored file whose size comes after it.
- **A receipt's name in the ZIP is letters, digits and spaces only,** so what somebody typed can name no folder.

People and roles (25 December 2026):

- **Three roles.** The owner does everything. A director keeps the records and can rename the business. A bookkeeper keeps the records. Only the owner says who is in it, hands it over or closes it, because each of those decides what other people can see or lose.
- **A person is a name first, and may never have an account.** A business can owe money to somebody who does not use Flump. The owner types the name. Flump never fills it from a person's own profile, and never shows anybody's account or email to the others.
- **A link lets one person in.** It works once, for 7 days, is shown once and is kept only as a hash. The owner sends it themselves, so Flump learns nobody's email address. Making one, handing over and closing need a sign-in from the last 15 minutes.
- **One business for one person,** their own or somebody else's. The switch then always has one place to go. Being in several is left until somebody needs it.
- **What each person is owed is worked out from who paid.** A payment made with somebody's own money names them, or nobody when it was the owner. Whoever adds it is taken to have paid unless they say otherwise.
- **Handing over** goes to a director who has joined. The old owner becomes a director, and what each is owed goes with them. It is refused when the two use different currencies, because the business's figures are in its owner's. Every open link stops working, because the old owner has seen each of them and could come back with one after being removed. The new owner is not asked first: they can hand it back or close it. Look at this again before the area opens to anyone else.
- **Receipts, plan and currency stay the owner's,** whoever adds a record.
- **An owner cannot delete their account while others have joined** (owner of Flump, 25 December 2026, on a decision card). They hand the business over, remove the others or close it first. Somebody who has not agreed to the current terms cannot open the business to do that, so the refusal there says to agree or to email support. The solicitor is asked whether that is enough for a person's right to have their data erased.
- **An owner cannot reset their figures while others have joined.** They hand the business over, remove the others or close it first, each in one step.
- **Joining switches Business on for the person,** and they are not made to set up their own money first. Somebody who came only for the business may never want to.
- **Somebody else in the business can always leave or delete their account.** The business keeps its records. Their name stays only where payments say the business owes or owed them, because that is the business's own accounting record. It is then shown as no longer in the business, and goes with the last of those payments. Otherwise it goes at once. The solicitor is asked about this.
- **Resetting their own figures does not take a person out of a business,** because none of its records are theirs.
- **Money put in is not kept per person.** It says "an owner or director", on the pages and in the year pack, because Flump does not ask which of them it was. The notes can say.
- **Before anyone else can use it,** require a phone app that has this part. An older one cannot agree to delete the business with an account, and shows everything owed as owed to its reader.
- **Only its owner's AI app reaches a business.** An AI app connected by a director or bookkeeper reads and changes nothing of it, because its records are not theirs to share. The owner's AI app is told that somebody else paid, never who, and cannot change whom a payment is owed to.
- **Undoing a deleted payment never moves what is owed.** If the person who paid is no longer in the business's records, the payment stays deleted, and the review says that one change was kept.
- **Before anyone else can use it,** add what other people pay for the business to the privacy assessment of AI connections (`dpia-mcp.md`), for the owner of Flump to accept. The business's owner's AI app can read those payments, marked as paid by another person, and never whose they are.
- **An export gives the owner the business's records and the names in them.** Anybody else is given their own name, role and payments, and nothing about the others.

What the code for people relies on:

- **`businessFor` is the one place that decides what a person may do.** The business's row is the first row locked, always. The cost is locked before the payment. Another order can deadlock.
- **`lockBusinessPlaces` is taken before any row,** by everything that gives somebody a business or a place in one. The unique indexes alone would allow one of each.
- **A person's place is read twice before the answer is none,** because a hand-over between the two reads moves them from one place to the other.
- **A link is read again once the business is held,** so two people cannot both use it. Every link that cannot be used gives the same 410, and no token is ever logged.
- **`paidByMemberId` of null means the owner.** A hand-over swaps the two and gives each payment a new version, so a form from before it is refused.
- **`forgetLeavers` runs after a payment is changed or deleted,** because that can remove the last reason to keep a name.
- **The invitation cookie can be replaced by a link in another tab.** The page sends back which link it is about, never the token.

Guard changes that came with people (AGENTS.md section 15), approved by a Claude Fable 5.2 decider on 25 December 2026 on conditions that are met:

- **Data:** the migration `AddBusinessPeople1799600000000`, the user data registry and its erasure check that can refuse, `Business.ownerName` in the columns that do not link a user, a retention rule for invitations, and the synthetic seed list.
- **Permissions:** ten rows in the permission matrix, and rate limits on making, reading and accepting an invitation. A person has 5 tries an hour at opening or accepting a link, and an internet address 60 (the owner of Flump, 26 December 2026), so that colleagues in one office can join together. Opening a link counts as a try because it tells a real link from a made-up one.
- **Requests:** `business.createInvitation` left out of idempotent replay, because a stored reply would hold the link; the lists of routes that answer 201 and of write conventions.
- **Sign-in:** `/business/join` in the area gate, the terms gate and the return paths, and its token hidden from the access log and from error reports.
- **Structure:** the business module may import privacy, the web feature may import invites and sign-in, two layer labels, three page weight entries, and the AI connection's recorded surface.
- **Words:** `flump_business_invite` stays off the cookies page, and the new pages out of the public feature list, while only testers can see them.
