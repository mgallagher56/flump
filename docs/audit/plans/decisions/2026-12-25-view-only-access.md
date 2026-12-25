# View-only access (25 December 2026)

The owner asked for "read only access" that a person can "give to their accountant or financial advisor", as a "simple view of their finances". They approved the privacy assessment and the notice and terms words for three kinds of viewer: accountant, adviser and someone else (card, 10:37 AM). The assessment is [`dpia-view-only-access.md`](../../../legal/dpia-view-only-access.md).

What follows, chosen by Claude:

- **The viewer never acts as the person.** They have their own look-only routes, which find the access first and then build the page from the giver's rows. No other route learns that access exists.
- **The server works the figures out and sends only the ticked parts.** The viewer never receives the saved rows, so a part left out cannot reach them by mistake.
- **The link is bound to a confirmed email address, which WorkOS gives the server when the link is opened.** The address in a sign-in token is never used for this. No confirmed address means no access.
- **After the link is opened, access belongs to that account**, so a viewer who later changes their email keeps it until it ends.
- **A person can have five accesses open at once** until the owner decides the price.
- **Reducing access, and stopping it, never ask for a recent sign-in.** Giving, adding a part or a tax year, and choosing a later end do.
- **A change to an access says what to add or take away**, never the whole list, so a page left open cannot put back something that was removed on another.
- **The viewer cannot tell a stopped access from one that ran out.** Both are "not found".
- **It ships behind the `viewAccess` switch, off for everyone.** While it is off the server refuses giving, opening and looking. Seeing what you gave, stopping it and leaving stay open, as with Flump Plus for two.
- **The budget is sent as the person sees it.** Flump fills in some of its lines: take-home pay, the mortgage payment, and an account's monthly payment or saving. They are part of the budget, and without them its totals would be wrong. So a viewer with the budget alone can see those lines, but not the salary, the deductions or any balance. The words beside the tick for the budget must say this before the area opens, and the preview shows the lines.
- **Any other figure worked out from a part that is not ticked is left out.** Breathing room needs the savings as well as the budget. A tax estimate needs the pay, and in a year with rent it needs the accounts too, because they hold the person's share of the property. A test changes each unticked part and checks that what is sent stays the same.
- **A viewer's download never says that access was stopped.** It gives the day they were given it, the end date they were told, and the days they looked. A viewer who remembers the end date can still work out that access stopped early. No wording can prevent that.
- **We remove a viewer's address with a command** (`view-access:remove-address`), because stored addresses are encrypted and cannot be searched for in the database.
- **Before the area opens to anybody but the owner, privacy notice 0.22, terms 0.12 and cookies page 0.12 must be released, and the terms in force** (12 January 2027, if they are released by 29 December 2026). The cookies page lists `flump_view_access_draft` and `flump_view_invite`. The owner approved the words of the notice, the terms and the two cookies items on 25 December 2026 (cards, 10:37 AM and 10:51 PM).
- **The phone shows who can look and stops it. Giving, changing and looking are on the website.** Somebody with only their phone can end access at once. The phone never keeps the list for use offline, because it holds other people's email addresses.
