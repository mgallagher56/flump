# Flump pages and features

> **Living documentation**: This inventory covers the routes, pages, and user-facing features currently in `apps/marketing`, `apps/web` and `apps/mobile`. Keep it in step whenever routes or features change.
>
> **How to edit it**: one block per page and one sentence per line, so two pull requests that change different facts do not clash. Do not turn the blocks back into tables, and do not join the lines.

---

## 1. Domain separation

Flump separates public acquisition and feature education (`apps/marketing`) from the signed-in personal finance app, which runs on the web (`apps/web`) and on phones (`apps/mobile`, an Expo app).
Both apps read the same backend (`apps/backend`) and work out figures with the same engine (`@flump/finance-engine`).

```text
Marketing site (apps/marketing)
├── /                               # Home: hero with the name and tagline, five areas, scroll journey, "Start in minutes" (steps with ballpark figures to try), mobile app, security, more detail, FAQ
├── /features                       # Grouped index of every feature, one line each, opening in place
├── /features/accounts              # Accounts and net worth area page
├── /features/budget                # Budget and breathing room area page
├── /features/pay                   # Income area page: take-home pay, Self Assessment if needed (with the pay rise tool)
├── /features/savings-and-pension   # Savings, pension and retirement plan area page
├── /features/debt-and-borrowing    # Debt and borrowing area page (with debt payoff and Stocks and Shares ISA or overpay mortgage tools)
├── /features/ai-connection         # Connect AI (MCP): example questions, how to get it, 15 tools
├── /features/self-employed         # Working for yourself: only while the workLog rollout area is on for everyone, else 404
├── /features/group-expenses        # Group expenses: only while the splitCosts rollout area is on for everyone, else 404
├── /features/for-two               # A budget for two: only while the household rollout area is on for everyone, else 404
├── /help, /help/:article            # Help centre: topics, search and step by step articles; only while the helpCentre rollout area is on for everyone, else 404
├── /pricing                        # One plan (Flump, Free) until Flump Plus opens, then both with their prices
├── /security                       # Six facts about what Flump can and cannot do, and the disclosure policy
├── /how-we-check-our-figures       # Where the rules come from, six worked examples, what the figures cover, corrections
├── /mobile-app                     # The mobile app, coming soon to Android and iOS: store badges, Get started, what it does
├── /contact                        # Support email for questions, feedback, privacy requests and complaints
├── /privacy, /terms, /cookies, /accessibility  # Legal pages
├── /mcp, /tools, /tools/:slug      # 301 redirects to /features/ai-connection, and the web app's /tools and /tools/:slug
└── /healthz, /robots.txt, /sitemap.xml, /.well-known/security.txt  # Server routes (server/ops.ts, server/sitemap.ts)

Web application (apps/web)
├── /                               # Signed in: Home dashboard. Signed out: redirects to the marketing site
├── /app                            # Redirects signed-in users to /app/welcome or /app/onboarding (if unfinished) or /, signed-out to /login
├── /app/welcome                    # Intro tour shown once before setup (one question, then the areas picked)
├── /app/start, /app/start/ai       # Set-up by questions or from a file with an AI app; the file way step by step (aiSetUp flag, testers only)
├── /app/onboarding                 # 4-step setup flow (Income, Housing, Savings, Your Flump)
├── /app/accounts                   # Accounts list (what you own, what you owe, net worth) and monthly check-in sheet
├── /app/accounts/:account          # Single account details, quick balance update, goals, and monthly history
├── /app/accounts/history           # Net worth history across months and monthly check-in sheet
├── /app/accounts/your-year         # Recorded balances one calendar year at a time (yourYear flag, off)
├── /app/budget                     # Budget overview, breathing room, housing cost link, categories, and setup wizard
├── /app/year-plan                  # The budget as twelve months side by side, and the year by group (yearPlan, moneyInOut and goalsInOrder flags, off)
├── /app/plan-a-change              # Saved plans: changes tried on the budget beside your own figures (plans flag, off)
├── /app/plan-a-change/new          # A new plan
├── /app/plan-a-change/:plan        # One saved plan
├── /app/take-home                  # Income: UK take-home pay and a change in pay what-if (always on under Income)
├── /app/self-assessment            # Self Assessment overview, tax years, records by source, and tax bill estimate (opt-in)
├── /app/self-assessment/:source    # One income source's ledger (self-employed, rental, savings, paye)
├── /app/invoicing                  # Self-employed work log and invoices (Income menu when the invoicing switch is on)
├── /app/savings                    # Savings balances, ISA allowance used, interest earned over the next year, goals, and scenario tabs
├── /app/pension                    # Pension pots, workplace and salary sacrifice contributions, and scenario model
├── /app/retirement                 # Your retirement: target, yearly income estimate, counted accounts, and budget lines
├── /app/debt                       # Cards and loans, overdrawn current accounts, avalanche/snowball model, and UK debt tools
├── /app/mortgage                   # Residential and buy-to-let switcher, LTV, home equity, alerts, repayment schedule, and scenarios
├── /app/split-costs, /app/split-costs/:group  # Group expenses: groups of people sharing costs, balances and settling up (404 while the splitCosts switch is off)
├── /app/business         # Business: what a small company pays for, in a year and a month (404 while the business switch is off)
├── /app/mortgage-estimates         # Left each month before housing, loan from a payment, 4 to 4.5x income range, and stamp duty estimates
├── /app/imports, /app/imports/:id  # Review, dry-run preview, commit, and undo for MCP-staged imports
├── /app/feedback                   # Beta admin feedback inbox: notes from Send feedback, status, GitHub issue and Trello card links (404 to others)
├── /app/features                   # Beta admin rollout page: each area's state (Off, Testers, On) and its review gate records (404 to others)
├── /app/profile                    # Profile: your details, age and pay, tax basis and Security; other old ?tab= links 301 to /app/settings
├── /app/settings                   # Settings (General, What you use, Connect AI, Data tabs, plus Plan while the plus area is on and Household when the household switch is on)
├── /app/plus, /app/plus/return     # Flump Plus: what it adds, the two ways to pay and Checkout; the page Stripe returns to (plus rollout flag)
├── /terms-acceptance               # Agree to the terms of use before using the app, and again when they change
├── /split, /split/:token, /split/join  # An expense group by its share link: look with no account, or join it
├── /email/news                     # Ask for news and offers by email, no account needed (404 while the mailingList rollout area is off)
├── /email/confirm, /email/unsubscribe  # Public pages the news confirm email and the check-in reminder email link to
├── /household/join, /household/join/:token  # Accept a household invitation (404 while the household switch is off)
├── /business/join, /business/join/:token  # Accept a link into somebody's business (business rollout flag)
├── /plus/join, /plus/join/:token   # Accept a link to somebody's Flump Plus for two (plusForTwo rollout flag)
├── /app/view-access/give, /app/view-access/:id  # Give somebody view-only access, or change it (404 while the viewAccess switch is off)
├── /connect-app, /connect-app/approve  # Approve an AI app while signing in from it (connectAi rollout flag; not switched on yet)
├── /view/join, /view/join/:token   # Open a view-only link (viewAccess rollout flag); read signed out too
├── /view, /view/:id                # Everyone who shares with you, and one person's figures to look at and print
├── /tools, /tools/:slug            # Calculators: public signed-out calculators with guides and FAQs
├── /learn/help                     # Where to get help with money: UK public bodies and charities by topic
├── /learn, /learn/:slug            # Money guides: public guidance on everyday money, payslips, help with costs, scams, debt, renting, mortgages, savings, investing, pensions and self-employment
├── /login, /signup, /callback, /logout, /account-deleted
└── /app/forecast, /app/tax, /:feature, /app/tax/receipts/:id, /app/onboarding/mortgage-with-property, /app/send-feedback, /app/public-areas, /api/*, /account/export, /healthz, /ping, /robots.txt, /csp-report

Mobile app (apps/mobile, Expo Router; see section 4)
├── Signed out: /, /tools, /tools/:slug    # Sign in or create account, and the eleven calculators with no account
├── Tabs: Home, Accounts, Budget, Income, More
├── /accounts/:id, /accounts/:id/edit, /accounts/new, /accounts/history, /accounts/your-year, /check-in
├── /page/:key                      # Pages under /page/:key: Self Assessment, Savings, Pension, Retirement, Cards and loans, Mortgage, Connect AI, Calculators from More; Year plan from Budget and More; Mortgage estimates from Mortgage, Savings and More
├── /self-assessment/:source, /calculators/:slug, /onboarding, /ai-set-up
├── /search, /help/:id, /help/topic/:topic    # Search pages and help, from More
└── /settings, /settings/profile, /settings/phone, /settings/widgets, /settings/security, /settings/plan, /settings/data, /settings/household, /settings/reset-data, /settings/change-email, /settings/change-pin, /settings/delete-account
```

---

## 2. Public marketing site (`apps/marketing`)

Header: the logo, **Features** (a menu of the five areas, Connect AI and "All features") and **Pricing**, then Reduce motion, the theme switch and **Sign in** (or **Go to dashboard** when the `flump_has_session` cookie is present).
The phone menu adds **Contact**.
Pages with their own rollout switch (`utils/switchedPages.ts`: Working for yourself, Group expenses, A budget for two) follow Connect AI in the menu and the footer while their switch is on.
Footer: Product (the five areas, Connect AI, All features, Mobile app, Pricing), Company (Security and privacy, How we check our figures, Contact, Sign in) and Legal (Privacy, Terms, Cookies and storage, Accessibility).
The call to action is **Get started** (`signUpHref` in `utils/site.ts`), to the web app's sign-up page. The pricing page adds **Get Flump Plus** once Plus is open.

#### `/`

Component: `HomePage`. Status: Usable.

- **Hero** (`HomeHero`): the Flump logo and name with "Finance without the fog", then "All your money.
  One clear picture." over a sample dashboard that assembles from money pieces as you scroll, the "Try your ballpark figures" button (`LitCtas`, to "Start in minutes" on the same page, `#start`; smooth unless motion is reduced, focus on the band's heading), the App Store and Google Play badges (pictures, "Coming soon to both stores") and the "See the five areas" link, which glides down to the areas (at once with reduced motion).
- **Flump features** (`HomeFeatures`): a tile for each of the five areas and Connect AI, a carousel with dots below wide screens, and a link to `/features`.
  Below them, `SwitchedTiles` has a tile for each page whose rollout switch is on (one across the full width, or two or three in a row), and nothing while none is.
- **Journey** (`HomeJourney`): "From ballpark figures to one clear picture" with the five areas as a numbered path, then six stops (the five areas in the order money moves, Pay, Budget, Debt and borrowing, Savings and retirement and Accounts, then the picture they make: net worth, left over each month, breathing room and what you owe) with a glass orb travelling between them; a plain list without JavaScript or with reduced motion.
- **Start in minutes** (`HomeRoughFigures`, `#start`): four steps (enter ballpark figures, see where you stand, add detail when you're ready, check in once a month).
  The first two are done on the spot (`HomeWhereYouStand`): five ballpark figures in the first step, net worth, left over each month and breathing room in the second, by the app's own sums; nothing is saved or sent.
  Links to `/features/budget`.
- **Flump on your phone** (`HomeMobileApp`): the app's real Home screen in a drawn Android phone (`AppPhone`), the official store badges (not links) with "Get started", and a link to `/mobile-app`.
- **Security and privacy** (`HomeSecurity`), linking to `/security`.
- **More detail when you want it** (`HomeMoreDetail`): Self Assessment, retirement plan, mortgage overpayments, and joint account shares, each a card with an example chart (`DepthPicture`) and a link to its area page, two to a row from tablets up.
- **Frequently asked questions** (`HomeFAQ`): five questions.
- **Close** (`HomeClose`): "Get started" (the journey's last stop has it too; the interactive preview page was dropped, owner, 20 Dec 2026).
- The section control at the bottom left (`HomeStopControl`) steps through the bands; the header's "Reduce motion" stops the ambient motion.

#### `/features`

Component: `FeaturesIndexPage`. Status: Usable.

Grouped index of every feature (`FeatureIndex`, data `FEATURE_GROUPS` in `utils/featureIndex.ts`): one line each (name and a short line), under `Home and setup`, the five areas in navigation order, `Connect AI` and `Settings and your data`.
Each line is a native `details` that opens two or three sentences and, where there is one, a link to the matching section of an area page, `/security` or `/accessibility`; `/features#<line>` opens and scrolls to it.
One quiet label: "Off by default" (Self Assessment).
A line with its own rollout switch (`key`: Work log and Invoices, `workLog`; Group expenses, `splitCosts`; A budget for two, `household`; Year plan, `yearPlan`; Money in and out, `moneyInOut`, and Goals in order, `goalsInOrder`, both only with `yearPlan`) is left out until that area is on for everyone.
A `StartHere` strip links four goals to their lines.
`featureIndex.test.ts` pins the list to the functionality map's signed-in pages and to this document; terms acceptance and import review are left out on purpose (`PAGES_NOT_LISTED`).

#### `/features/accounts`

Component: `AreaPage` (`accounts`). Status: Usable.

Explains listing accounts, the monthly check-in, net worth history, joint account shares, choosing what counts towards net worth, and changes by account.
A slider in the What you see set piece changes the example home estimate and the net worth with it.
Its charts (`AreaCharts`) draw a year of net worth (while the `yourYear` rollout area is on for everyone) and what counts towards it.
Includes an interactive `DashboardPreview` sample (renter and homeowner switch; its first card is the rent or the mortgage).

#### `/features/budget`

Component: `AreaPage` (`budget`). Status: Usable.

Explains income, regular spending (rent and mortgage counted the same way), left over or short each month, breathing room, essential and flexible spending, an illustration of income stopping, and housing cost links.
A slider in the What you see set piece changes the example groceries, and the bar, what is left over and breathing room with it.
Its charts (`AreaCharts`) draw costs in a month as a ring and, while `budgetDates` is on for everyone, what is left over as costs start and end.
Includes an interactive `BreathingRoomPreview` sample (no household switch): its "Estimate a change" heading is smaller than the frame's "Breathing room" title, and its two sliders, "Essential spending" and "Emergency savings", sit side by side where there is room and one above the other on a phone.

#### `/features/pay`

Component: `AreaPage` (`pay`). Status: Usable.

The Income area page ("Income and take-home pay"; Pay until 20 December 2026).
Explains UK take-home pay, pay rise modelling, and opt-in Self Assessment (income and costs by tax year, payments on account, receipts, comparing tax years, and a tax bill estimate; Flump files nothing with HMRC).
No sample frame.
What you see puts the set piece above the three cards: a switch of PAYE, Self-employed and Both shows the payslip (labelled "Payslip"), a small self-employed example (income, allowable costs, Income Tax, National Insurance and the estimated tax bill from the engine's Self Assessment estimate, tagged Example, with "Unverified estimate" and its wording in an info tip) or both.
Its charts (`AreaCharts`) draw where a month's pay goes and the Child Benefit kept after the charge, each marked "Unverified estimate".
Includes `TryItSection` with the embedded `PayRiseTeaser`, which shows what you keep a year and a month and puts the "Unverified estimate" wording behind an info tip, with no "In the app" line.

#### `/features/savings-and-pension`

Component: `AreaPage` (`savings-and-pension`). Status: Usable.

Explains savings accounts (AER and growth estimates), pension pots and salary sacrifice, ISA allowance used, a deposit timeline, investment returns, and, in "What you see", the **Retirement plan** (`#retirement`) with the fixed `MoneyHelperGuidance` line.
Its What you see set piece shows the savings line, the pension pot with what is paid in each month, and an estimate of the pot in an example 30 years (middle growth, today's money), with a slider for the years.
Its charts (`AreaCharts`) draw this tax year's allowances (while `allowances` is on for everyone) and spending that changes with age (while `retirementSpendingByAge` is); with both off the band is left out.
Includes an interactive `SavingsPensionPreview` sample (no household switch), which shows the pension paid in each month in total first, then the employee and employer split, with the basis of the estimate in an info tip.

#### `/features/debt-and-borrowing`

Component: `AreaPage` (`debt-and-borrowing`). Status: Usable.

Explains cards, loans, and overdrafts, 0% deal end dates, highest rate first (avalanche) and smallest balance first (snowball), mortgage repayment schedules and overpayments, the payment when a fixed rate ends, overpay or save, and LTV milestones.
A slider in the What you see set piece sets an extra payment a month, drawn as a second, dashed line.
Its charts (`AreaCharts`) draw £50 more a month on two debts and what a card would take to finish by each of three months.
Carries the fixed `DebtHelpLink`, the `DebtBorrowingPreview` sample, and `TryItSection`, where one toggle (the one `Tabs` component) shows one short-form calculator at a time, nothing saved: `DebtSnowballCalculator` first (four example debts, one bullet per way), then `MortgageVsIsaCalculator` as "Stocks and Shares ISA or overpay mortgage" ("Extra money a month" above "Mortgage details" and "ISA details" groups, no drawer).

#### `/features/ai-connection`

Component: `AiConnectionPage`. Status: Usable.

Worded as launched, with no badge and no access note (owner, 24 Dec 2026).
Shows three uses, each with an example, what the person controls, one change drawn in three steps (`AreaCharts`: you ask, it proposes, you decide), "How to get it" (`#setup`: two cards of numbered steps, and "part of Flump Plus" with a link to `/pricing` once the `plus` and `connectAi` areas are both on for everyone), and a collapsible technical details drawer with no tool list, then the area pills and the close.

#### `/features/self-employed`

Component: `SelfEmployedPage`. Status: Usable, shown only while the `workLog` rollout area is on for everyone; until then the route is the not-found page (404) and nothing links to it.

Shows with charts how Flump follows work for yourself, on invented figures (`utils/selfEmployedExample.ts`, which its test holds to the app's own sums): four steps from hours to invoice to an estimate of the tax bill (`BarChart`); income stepping down through costs and tax to what is left (`RunningTotal`); and two tax years side by side.
Three parts wait for their own rollout area: the tax pot card (`taxPot`), filling in from a receipt (`receiptReading`) and the band for someone who runs a company (`business`, `AmountBars`). A card left alone in its row takes the full width.

#### `/features/group-expenses`

Component: `GroupExpensesPage`. Status: Usable, shown only while the `splitCosts` rollout area is on for everyone; until then the route is the not-found page (404) and nothing links to it.

Shows with charts how Group expenses works, on invented figures (`utils/groupExpensesExample.ts`, which its test holds to the app's own sums): who owes what on a trip for three (`BalanceBars`) beside one way to settle up (`SettleRibbons`); a cost split equally, by percentage and by exact amounts (`SplitBar`); sharing a link, another currency and costs added with no signal; and one bill split equally, linking to the web app's Split a bill calculator.

#### `/features/for-two`

Component: `ForTwoPage`. Status: Usable, shown only while the `household` rollout area is on for everyone, which also needs the backend's `HOUSEHOLD_ENABLED` lock; until then the route is the not-found page (404) and nothing links to it.
This is the household feature, not Flump Plus for two (`plusForTwo`), which is a way to pay.

Shows with charts how two people share a budget, on invented figures (`utils/forTwoExample.ts`, which its test holds to `combineHouseholdBudget`): the shared costs as one total cut into categories (`SplitBar`), with who added each and no total for either person; shared breathing room as filled months (`MonthBlocks`); and what the other person sees beside what stays private (`SharingCard`).

#### `/pricing`

Component: `PricingPage`. Status: Usable.

Until the `plus` rollout area is on for everyone (public open-areas list, read at build), shows one plan (**Flump**, price **Free**) covering all five areas with your own typed figures, and names no paid plan.
Once it is, shows **Flump** (free, up to 3 invoices a month and 20 receipts a tax year) then **Flump Plus** (everything in Flump, Connect AI once the `connectAi` area is on for everyone too, no invoice or receipt limits) at £4.99 a month or £44.99 a year, with the key terms in brief and **Get Flump Plus** (`plusSignUpHref`), which goes to sign-up and then the web app's order form.
The free plan also names Group expenses, always free to use, once the `splitCosts` area is on for everyone.
Flump Plus also names the plan for two, £7.49 a month or £64.99 a year, and its refund after a move, once `plusForTwo` is on for everyone too.
Prices and limits come from `packages/business-details`.
The two plans sit side by side from 768px, one above the other on a phone.
No billing toggle.
The free plan card ends on "Get started".

#### `/security`

Component: `SecurityPage`. Status: Usable.

States six facts true today (you type your own figures and Flump does not currently connect to your bank, no payment or money-moving feature, Connect AI, downloading your saved figures from Settings, deleting your account and saved data from Settings, and never asking for a password, code or bank login by email) followed by `DisclosurePolicySection`.

#### `/how-we-check-our-figures`

Component: `FiguresPage`. Status: Usable.

How a published rule becomes a figure (three steps); six worked examples for 2026/27 (`WorkedExamples`: a pay rise with a student loan, a job and a small business, a landlord with a mortgage, the Child Benefit charge, stopping work at 60, and England against Scotland), each a native `details` with a table and its GOV.UK links; what the figures cover and leave out; and the corrections list, with an email link for a figure that looks wrong.
Every example figure is read from `@flump/finance-engine/worked-examples`, which the engine's tests compare with what Flump works out.
The footer's Company column links it.

#### `/mobile-app`

Component: `MobileAppPage`. Status: Usable.

The mobile app, coming soon to Android and iOS (owner, 9 Dec 2026): `HeroBand` with `StoreBadges` (the official App Store and Google Play badges as pictures, not links, "Coming soon to both stores" (the stores' trademark credit is in every page's footer, owner, 20 Dec 2026), and "Get started" to the web app's `/signup`); "What the app does", six facts true today beside the app's Home, Budget and check-in screens, captured on a Pixel 8 with example figures, in a drawn Android phone that goes through them once, with a choice of screen and a pause button (`AppPhoneTour`, `PhoneFrame`); while `workLog` is on for everyone, "However you are paid" (`WaysOfWorking`), one column for people paid through PAYE and one for people who work for themselves, three features each (Reminders take the place of the monthly check-in once `dateReminders` is on); "Until the app is out", saying the website works in a phone's browser.
The header's Features menu and the footer's Product column link it.

#### `/help`

Component: `HelpPage`. Closed until the `helpCentre` rollout flag is on for everyone and the site is built again.

- **Search** (`HelpSearch`): finds articles in the browser as somebody types, with small spelling mistakes allowed. The words typed are never sent anywhere.
- **Topics**: five cards, each listing its articles. An article whose own area is not open is left out, and so is a topic with none.
- Links to the money guides and to Contact.

#### `/help/:article`

Component: `HelpArticlePage`. Closed with `/help`. One article from `packages/copy/src/help/`, which the functionality map ties to the parts of the app it explains.

- **Steps** (`HelpSteps`): numbered steps for the web or the phone, with a picture under its own step, and **Open in Flump** to the page in the web app.
- **Common questions**, related articles, the other articles in the topic, and a link to Contact.

#### `/contact`

Component: `ContactPage`. Status: Usable.

Email card (`mailto:` link) for questions, feedback, privacy requests, and complaints, saying to leave out financial details, plus a link to `/security` for reporting a security issue. Under it, how to delete an account, what goes and what is kept (`#delete-account`, the address Google Play asks for).

#### `/privacy`, `/terms`, `/cookies`, `/accessibility`

Component: `PrivacyPage`, `TermsPage`, `CookiesPage`, `AccessibilityPage` (`LegalPage`). Status: Usable.

The privacy notice, the terms of use, every cookie and browser storage item with a switch for the optional ones, and the accessibility statement.
Each ends with links to the other three.
Paths and titles come from `LEGAL_PAGE_LINKS` in `@flump/business-details`, and versions from `LEGAL_VERSIONS` in `@flump/business-details/legal-versions`.

#### `*`

Component: `NotFoundPage`. Status: Usable.

HTTP 404 page for unknown paths, with one link back to the home page.

#### `/mcp`, `/preview`, `/tools`, `/tools/:slug`

Component: `redirectMiddleware` (`server/redirects.ts`). Status: Retired (301).

Permanent redirects after E42: `/mcp` -> `/features/ai-connection`; `/preview` -> `/` (the interactive preview was dropped, 20 Dec 2026); `/tools` -> the web app's `/tools`; the 8 canonical calculator slugs and their aliases under `/tools/:slug` -> the web app's `/tools/<canonical slug>` (section 3.2), the calculators' one home since 9 Dec 2026.

#### `/healthz`, `/robots.txt`, `/sitemap.xml`, `/.well-known/security.txt`

Component: `server/ops.ts`, `server/sitemap.ts`. Status: Usable.

Health check, robots rules and sitemap (the site is `noindex` unless both `ALLOW_INDEXING` and `FLUMP_LAUNCH` are exactly `"true"`), and the security contact file.
The server also serves the unlisted brand book (`server/brandBook.ts`), which no page links to.

---

## 3. Web application (`apps/web`)

### 3.1 Authentication, invites, terms, households, and retired demo routes

#### `/login`

Component: `login._index.tsx`. Status: Usable.

Initiates WorkOS AuthKit sign-in (or sets the test dev session cookie when `isDevSessionEnabled`).
Supports allow-listed `returnTo` paths (default `/app`).

#### `/signup`

Component: `signup._index.tsx`. Status: Usable.

Permanent 301 redirect from legacy `/signUp` casing to `/signup`.
Initiates WorkOS AuthKit sign-up, or opens Flump's own page while `OWN_SIGN_IN` is on.
Comes back to a shared expense group given as `returnTo`, or else opens `/app`.

#### `/callback`

Component: `callback.tsx`. Status: Usable.

Completes WorkOS AuthKit callback, sets host-only `flump_has_session=1`, clears legacy session cookies, and renders a plain error page on sign-in failure.

#### `/logout`

Component: `logout._index.tsx`. Status: Usable.

POST-only sign-out that clears session cookies and redirects to the marketing site. For "Sign in again" it keeps the page in a short-lived cookie, and the way back is WorkOS, `/`, then `/login?returnTo=...`.
GET requests redirect to `/`.

#### `/account-deleted`

Component: `account-deleted.tsx`. Status: Usable.

Signed-out confirmation (`AccountDeletedNotice`) after permanent account deletion, clearing per-user browser storage (`noindex`).
With `?state=pending` and an active session, completes a pending deletion.

#### `/terms-acceptance`

Component: `terms-acceptance.tsx`. Status: Usable.

Signed-in gate (`terms-gate.server.ts`): asks the person to agree to the terms of use and shows the privacy notice before they use Flump, and again when either changes; the text shown and agreed to is always the newest, and someone who agreed before is told the day the terms start when that is still to come.
When only the privacy notice changed, the person reads it and selects Continue under the terms already agreed (nothing new is agreed); a terms change not yet in force shows its date and can be agreed early.
While the `mailingList` rollout area is on for everyone, a new person also sees an unticked, optional box for news and offers by email, apart from the agreement; it is saved only once the agreement is.
Someone who does not agree can download their data (when there is something to export), delete their account or sign out.

#### `/email/news`

Component: `email.news.tsx` (`NewsSignUpForm`). Status: Behind a switch.

Signed-out page (`noindex`) with one email field, linked as "News by email" in the marketing site's footer. It adds nobody: it asks the backend to email a confirm link, and answers the same words whatever the address.
The ordinary 404, and no footer link, while the `mailingList` rollout area is not on for everyone.

#### `/email/confirm`

Component: `email.confirm.tsx` (`NewsConfirmNotice`). Status: Behind a switch.

Signed-out page (`noindex`) the news confirm email's button opens. Opening it changes nothing; its "Sign me up" button adds the address to the news and offers list.
A link that is too old, or was used before a later choice, says so. While the `mailingList` area is off the page still opens, but the button adds nobody and says to try again.

#### `/household/join`, `/household/join/:token`

Component: `household.join._index.tsx`, `household.join.$token.tsx`. Status: Behind a switch.

`/household/join/:token` keeps the invitation in a cookie and redirects to `/household/join`, which says joining shares nothing and that either person can stop sharing or leave at any time without Flump telling the other, and accepts the invitation (two people who use different currencies can join, and nothing is said about currency), then opens `/app/settings?tab=household`. Accepting needs a sign-in from the last 15 minutes: an older one gets "Sign in again", which comes back here with the invitation kept.
The ordinary 404 while the backend's household switch is off.

#### `/business/join`, `/business/join/:token`

Component: `business.join._index.tsx` (`BusinessJoin`), `business.join.$token.tsx`. Status: Closed (`business` rollout flag, off).

`/business/join/:token` keeps the link's token in the `flump_business_invite` cookie (HttpOnly, one hour) and redirects to `/business/join`, which names the business, says who the person would be in it and what the others see, then accepts and opens the business.
A link that cannot be used gets one message that does not say why, and somebody who already has a business is told so.

#### `/plus/join`, `/plus/join/:token`

Component: `plus.join._index.tsx` (`PlusJoin`), `plus.join.$token.tsx`. Status: Behind a switch (`plusForTwo`).

`/plus/join/:token` keeps the link's token in the `flump_plus_invite` cookie (HttpOnly, one hour) and redirects to `/plus/join`, which says what the person gets, that the two accounts share only the payment and when Plus stops, then accepts and opens the plan in Settings.
A link that cannot be used (used, cancelled, expired, the person's own) gets one message that does not say which.

#### `/connect-app`, `/connect-app/approve`

Component: `connect-app._index.tsx`, `connect-app.approve.tsx` (`ApproveSignIn`). Status: Behind a switch (`connectAi`), and both are a 404 until `AI_APP_SIGN_IN` is `true` on the web service ([runbook](./runbooks/mcp-oauth-workos.md)).

`/connect-app` is where WorkOS sends a person who is signing in from an AI app. It keeps the sign-in in the `flump_app_sign_in` cookie (HttpOnly, one hour, sent under `/connect-app` only) and redirects to `/connect-app/approve`, where a signed-out person signs in to Flump first. The page names the app by the web address of its id, warns the person to approve only a sign-in they started themselves, and says what the app will be able to read and propose. **Approve** finishes the sign-in and the app works at once. **Cancel** approves nothing.
WorkOS then shows its own page with a made-up address, and the page says so. Approving needs a sign-in from the last 15 minutes; otherwise the page offers **Sign in again** and comes back to the question. Nothing is approved while nothing is shared with AI, without Flump Plus, or once the sign-in has ended, and the page says which.

#### `/view/join`, `/view/join/:token`

Component: `view.join._index.tsx` (`ViewJoin`), `view.join.$token.tsx`. Status: Behind a switch (`viewAccess`).

`/view/join/:token` keeps the link's token in the `flump_view_invite` cookie (HttpOnly, one hour, sent under `/view` only) and redirects to `/view/join`. The page says who may open the link, what the giver can see, what the figures are and what Flump holds about whoever the link was made for, signed in or not. Pressing **Look at their finances** opens it and goes to `/view/:id`.
A wrong address offers signing out to use another, and never names the right one. A link that cannot be used gets one message that does not say why.

#### `/view`, `/view/:id`

Component: `view._index.tsx` (`ViewedList`), `view.$id.tsx` (`ViewedPage`, `ViewedGone`). Status: Behind a switch (`viewAccess`); the list and leaving stay open while it is off.

`/view` lists the people who let you look, by first name and last day. `/view/:id` is one page of plain rows and totals with its own bar and none of the app's menus: only the parts that were ticked, and no word about the others. It prints the figures alone. Access that ended, was stopped or never was answers 404 with "You can no longer look at this".

### 3.2 Signed-out calculator routes in `apps/web`

#### `/tools`

Component: `tools._index.tsx` (`ToolsIndex`). Status: Usable.

Calculators: signed-out directory of the calculators (`TOOLS_INDEX_TITLE` "Calculators", `ToolsGrid`).

#### `/tools/:slug`

Component: `tools.$slug.tsx` (`ToolDetailPage`). Status: Usable.

Renders one embedded `@repo/ui/calculators` tool with `ToolBreadcrumbs`, `PageHeader`, and `ToolGuide` (FAQs and guide sections), plus a "Get started" button to `/signup`.
Slugs match case-insensitively with 301 redirects from aliases to canonical slugs:

- `uk-debt-snowball-vs-avalanche-calculator`
- `0-percent-balance-transfer-payoff-calculator`
- `overdraft-cost-and-payoff-calculator`
- `split-a-bill-calculator`: a bill and an optional tip shared equally, to the penny; it is a sum, so it has no projection notice
- `childcare-cost-calculator`
- `child-benefit-calculator`
- `mortgage-overpayment-vs-isa-calculator`
- `uk-student-loan-overpay-or-invest-calculator`
- `uk-pay-rise-take-home-calculator`
- `section-24-landlord-tax-calculator`
- `uk-100k-tax-trap-calculator`: also counts taxable benefits from work and Gift Aid, and its details show the pension contribution where adjusted net income is £100,000, in pounds and as a share of pay, with the drop in take-home pay

Built but closed until a solicitor has answered (`STUDENT_LOAN_PENSION_SWITCH` in `@flump/copy/studentLoanPension`): `student-loan-or-pension-calculator`. It is in no list and its address is a 404.

Signed in, and only for the pay rise calculator, the loader reads the session without redirecting and asks the household whose saved income is higher (`GET /household/child-benefit-charge`); with an answer and Child Benefit on, the calculator says whose the charge is.
Signed out it asks nothing and the page is unchanged; every response is `no-store`.
Signed in, the childcare calculator's button is "Add to budget", which opens a filled-in entry on Budget to check and save.

#### `/learn`

Component: `learn._index.tsx` (`LearnIndex`). Status: Usable.

Money guides: the twelve guides as equal tiles (`LEARN_INDEX_TITLE` "Money guides", `LearnGrid`; an odd last tile sits centred) and the guidance line.
Linked from the side menu and the All features grid (Tools and guides), the signed-in footer (from 768px, where UK rules apply), the signed-out footer and the marketing footer.

#### `/learn/:slug`

Component: `learn.$slug.tsx` (`LearnGuidePage`). Status: Usable.

One guide from `@repo/ui/learn` rendered by `LearnGuide`: sections, the topic's calculators, GOV.UK links, the topic's fixed MoneyHelper line (debt, pensions), a link to `/learn/help` and the notice with the month checked.
Mixed-case slugs 301 to lowercase; unknown slugs 404.

#### `/learn/help`

Component: `learn.help.tsx` (`MoneyHelpPage`). Status: Usable.

Where to get help with money: a fixed list of UK public bodies and charities that give free help, by topic (`MoneyHelpList`, words in `@flump/copy/moneyHelp`).
Each entry links to its own site and says who runs it and which nations it covers.
The same for every reader; it reads no figures and counts no presses (a visit is counted as on any other page).
Linked from the side menu and the All features grid (Tools and guides), the foot of every money guide, the signed-out footer and the marketing footer; the menu rows are hidden outside the UK.
The phone app has the same page under More (`flump://page/moneyHelp`).

### 3.3 Onboarding and Home dashboard

#### `/`

Component: `_index.tsx` (`HomeDashboard`). Status: Usable.

Signed-out visitors are redirected to the marketing site.
Incomplete onboarding redirects to `/app/welcome` until the tour is seen (`introsSeen` holds "tour"), then to `/app/onboarding`, or `/app/start` while set-up with an AI app is open. Finishing set-up completes it, and so does saving an import that adds a figure or a record. After "Save and exit" (`introsSeen` holds "setup") Home opens too, with a "Finish setting up" row in place of the checklist until an account or a budget line is added. Finishing set-up then never adds a figure of a kind the account already holds.
Signed-in users see, top to bottom (owner, 20 December 2026):

- **Check-in row**: `CheckInRow` first under the page header when a monthly check-in is due or overdue, then `TaxRatesStatusBanner` when one is due and `SetupChecklist`.
- **Net worth card**: `HeroFigure` heading the sections, full width, with net worth from the shared workspace picture (`loadWorkspacePicture`), one check-in delta (`netWorthPrior`) and `NetWorthTrendBars` when there is a trend.
  While Net worth history is open the whole card is a link to `/app/accounts/history` (chart and table); the info button says what the figure leaves out, and a pencil in its corner (`NetWorthEditButton`) opens Settings' `NetWorthChoices` in a dialog, saved in place.
- **Bring figures in from a file** (`BringFiguresOffer`, `aiSetUp` flag, testers only): shown after set-up when no AI app is connected or waiting and no other notice shows. "Not now" puts it away for good (`introsSeen` gains "aiSetUp"), and "See how it works" opens `/app/start/ai`.
- **Enabled section cards**: User-ordered sections (`Budget`, `Cards and loans`, `Savings`, `Pension`, `Mortgage`, `Self Assessment`) in two columns, phones included, and three on a large screen, with the charts among them (`homeCharts` flag, off); the Self Assessment card's "Unverified estimate" badge opens the full sentence; one `ProjectionNotice` under the cards when estimates appear.
  Cards and loans, Mortgage, Savings and Pension draw a small graph (`HomeLineGraph`): up to 12 recorded months, then a dotted estimate for the next 12 from the saved rates and monthly amounts (owner, 24 December 2026).
- **Show, hide, and order**: "Change this page" (`HomeBoard`) lets a person drag cards and charts in one section, or move them from each handle's menu, make one wider, or take it off. "Add a card or chart" (`AddToHomePanel`) lists everything there is, by area, each card with the person's own figure. Thirteen cards beside the sections (income, left over, bills ahead, savings goals, next dates, breathing room, retirement income, work log, tax pot, group expenses, tax allowances, a saved plan and the business) and one for each account are on Home only once they are added. Twenty kinds of chart can be added with Flump Plus, among them where pay goes, bills by month, a debt countdown and retirement income. Each change is saved to the profile at once. Home alone is up to 1,760px wide, in three columns (owner, 25 December 2026).
- No left over and what you owe strip (owner, 21 December 2026): Budget shows the left over, the Cards and loans card what is owed, and the Pension card always shows the pots total.
- No Log work row (the phone's quick action menu has Log work) and no Your accounts or Net worth history text links.
- **Me / Household switch** (E34 C4, household members only when the household switch is on): `HouseholdViewSwitch` toggles between today's Me view and `HouseholdDashboardView`, which reads only `GET /household/view` (household net worth, owned and owed totals, shared accounts, and shared pensions shown side by side, never merged). When the two people use different currencies, each sees it in their own, converted at today's rate, with the original amounts, the rate and its date.

#### `/app`

Component: `app._index.tsx`. Status: Usable.

Signed-out redirects to `/login`.
Signed-in redirects, when set-up is due (`isSetUpDue`: not finished, and not left with "Save and exit"), to `/app/welcome` until the tour is seen and then to `/app/onboarding`, or `/app/start` while set-up with an AI app is open; otherwise to `/`.

#### `/app/onboarding`

Component: `app.onboarding.tsx` (`OnboardingFlow`). Status: Usable.

Focused 4-step setup flow (`Income`, `Housing`, `Savings`, `Your Flump`; one name for each step everywhere) with no app navigation (`FOCUSED_SHELL_HANDLE`).
A step left with nothing entered shows as Skipped, by Next as by Skip. On a phone each step has a slim band with its icon in place of the example picture. "Finish and open Home" is the one button.
Hydrates only fields carried by an onboarding seed (reading the onboarding seed cookie first, with `localStorage` fallback), supports "Save and exit", and writes profile settings, accounts, budget rows, and enabled pages before redirecting to `/`.
Redirects back to `/` once completed.

#### `/app/start`

Component: `app.start._index.tsx` (`SetUpStart`). Status: Behind the `aiSetUp` flag (testers only from 25 December 2026).

Two ways to set up, shown after the tour: answer the questions (`/app/onboarding`, free) or bring figures in from a file with an AI app (`/app/start/ai`, needs Flump Plus).
Open only while `aiSetUp`, `connectAi`, `imports` and `plus` are all on (`isAiSetUpOpen`); otherwise it redirects to `/app/onboarding`, so nobody is stopped part way when a flag goes off.

#### `/app/start/ai`

Component: `app.start.ai.tsx` (`AiSetUpFlow`). Status: Behind the `aiSetUp` flag (testers only from 25 December 2026).

Set-up from the person's own file, a screen at a time: pick an AI app, where the file goes and the price, what AI may read, add Flump to the app and approve it, send the file with a message to copy, the figures arriving, the import review, then only the answers the file left out.
The server says how far they have got (`aiSetUpScreen`), so a reload or a return carries on from there; `?step=` goes back to an earlier screen. The page checks for the app and the figures every 5 seconds while it is in front.
Nothing is approved or saved without a press. The file itself never comes to Flump.
Someone who has finished set-up can use it too, from Home's offer: it then ends at Home with no questions, and "Close" takes the place of "Save and exit".

#### `/app/welcome`

Component: `app.welcome.tsx` (`IntroTour`). Status: Usable.

Focused intro tour shown once before setup, with no app navigation.
A welcome, one question ("What would you like Flump to help with?", nothing ticked), then one to three screens with an example and two points: Budget, and the picked areas that have one. Skip keeps whatever is ticked. Someone who picks only Group expenses can go straight to it, with no figures typed; Home then opens with a "Finish setting up" row.
"Skip" (every screen but the last) or "Start setting up" makes one profile save (`introsSeen` gains "tour", and every switch is saved on or off as ticked) and goes to `/app/onboarding`, or `/app/start` while set-up with an AI app is open.
Redirects to `/` once setup is finished and to `/app/onboarding` once the tour is seen.
Section pages (Self Assessment, Mortgage, Work log and invoicing) show a first-visit intro while their switch is on, and every main page has a "How this page works" help in its header.

#### `/app/onboarding/mortgage-with-property`

Component: `app.onboarding.mortgage-with-property.ts`. Status: Usable.

Authenticated POST-only resource route action used during onboarding (`useFinishOnboarding`) to create and link a mortgage and property in one transaction (`POST /accounts/mortgage-with-property`) with an idempotency key.

### 3.4 Accounts, budget, and pay

#### `/app/accounts`

Component: `AccountsContainer`. Status: Usable.

- **Grouped accounts list**: `AccountsGroupList` showing what you own, what you owe, children's savings when an account is marked as a child's money (own total, in no figure of the person's own), and total **Net worth** from the shared picture (`loadWorkspacePicture`), with Home's trend bars (`NetWorthTrendBars`) beside the figure: net worth at the recorded months and today, each value on hover, tap or focus, shown from the first check-in.
  Every account is listed, with no "Show all", and the link to the ISA allowance shows once.
- **Account management**: Add, edit, and delete accounts via `AddEditAccountsDialog` (balances, rates, joint ownership share % gated by Partner mode while keeping already-joint items visible, and one combined "Home or property" form for a home and its mortgage: the two rows stay apart in the list, either opens the same form, and saving or deleting both goes through `POST /accounts/home-pair` and `POST /accounts/home-pair/delete` in one transaction).
- **Money they already had** (`HeldBeforeField`, 24 December 2026): a switch on every form that adds an account (Accounts, Savings, Debt, Pension and the phone's account form), on to start. On, the account's first balance counts in earlier months too, so net worth does not move; off (a bonus, say), its whole balance is a change this month. Home, net worth history, Your year, the check-in summary and the AI connection all follow the one answer, and Edit account changes it.
- **Closed accounts** (`ClosedAccounts`): under the open ones, shut to how many there are, each with the day it closed, no figure and a **Reopen** button, which opens it again at £0 without asking (owner, 25 December 2026). The row opens the account's page. Closed accounts are in no total of today, form, goal or check-in question.
- **Monthly check-in**: Opens `CheckInSheet` (`?checkIn=1`) to record month-end balances across accounts and view the **"Month in brief"** summary (`CheckInSummary`). For a household member (behind the household switch), a joint account not connected to a bank also shows `HouseholdMatch`: "Match a shared account", then "Use £X from your household", which fills the field and never saves.
- **Me / Household switch** (E34 C4, household members only when the household switch is on): `HouseholdViewSwitch` toggles between Me and `HouseholdAccountsView` (`GET /household/view` only, grouping shared accounts into what is owned and what is owed, with shared pensions shown side by side, never merged). When the two people use different currencies, each sees it in their own, converted at today's rate, with the original amounts, the rate and its date.

#### `/app/accounts/:account`

Component: `AccountDetailContainer`. Status: Usable.

- **Account hero**: Current balance (`HeroFigure`) with last-recorded or calculated month note (`balanceDateLine`), joint whole-value note when relevant, and net worth inclusion line, with **Update balance** and **Edit** together under it.
- **Saved details**: `AccountFacts` lists the type, the rate and the monthly amount where the type has them ("Not set" when nothing is saved), a current account's overdraft and your share of a joint account.
- **Quick balance update and goal**: Inline balance entry (`QuickBalanceUpdate`) and the account's goals (`SavingsGoals` on a savings or investment account: add, change, remove, progress, estimated time and savings with it spent; `PayoffGoal` on a card, loan or mortgage: a paid-off-by month and the monthly payment it takes against the saved payment, with a note on overpayment limits for a mortgage; `AccountGoalSection` keeps goals saved earlier on other types), alongside full account details (`AccountDetails`: balance history, open from the start, and can be closed to how many months are recorded; a month with no balance recorded holds the last one before it on the chart, with no dot, and reads **Carried forward** in the data; a closed account's history ends the month it closed), edit dialog, and delete flow.
- **Close account** (`CloseAccount`, not on a bank-connected account): asks first, then the balance, the monthly amount and any linked budget line go to £0 and today becomes its closing date. Every month before it stays, so past net worth does not change. It also stops being shared with the household, and a reopened account stays private until its owner shares it again. The page then shows the closing date, the saved details, the balance history and **Reopen account**, which starts again from £0. A closed mortgage does not stop its property being deleted: it stays, unlinked. When the account is shared with the person's household, the question also says that the sharing ends and that the account stays private if it is opened again; otherwise it says nothing about a household.

#### `/app/accounts/history`

Component: `SnapshotHistoryPage`. Status: Usable.

The card at the top leads with net worth in the latest month on the chart, this month's saved balances included. The change sits smaller beside it, against the last month recorded before this one ("£811 since November"), in the same words as Home, and with no earlier month a line says so (owner, 24 December 2026).
Historical net worth and per-account monthly balances computed under the user's `NetWorthBasis`, plus the monthly check-in sheet (`?checkIn=1`) with **"Month in brief"** (`CheckInSummary`) and next check-in date from `checkInDay`. An account closed since keeps its months up to the one it closed in.
The current month counts as recorded once its check-in is completed or every open account has a figure for it (`holdPendingMonth`); until then its balances show as an open dot, marked as not recorded, and the changes compare the month before. With every figure in but no check-in, the page says "December balances saved. Check-in not done".
**Download spreadsheet** and **Add earlier months** share a row under the chart, and **Where your money is held** follows without a button.
**Add earlier months** starts each empty field empty, with the last figure given beside it, and saves only what was typed or already recorded. It stays open after a save and moves to the month before (or after, when working forwards) until **Done**. A bank-connected account can be filled in for the months before the first one its bank recorded.
One "Show details" holds the changes by account, debts over time, and recorded net worth against the estimate.
Sentences say which way a figure went ("What you owe went down by £4,680", "above the estimate").
For household members when the household switch is on, `HouseholdViewSwitch` toggles to `HouseholdHistoryView`, showing the monthly balance series built from `GET /household/view` shared accounts only. Two currencies are converted to the viewer's at today's rate for every month.

#### `/app/accounts/your-year`

Component: `YourYearPage`. Closed until the `yourYear` rollout flag is on; the one way in is **See your history year by year** on Net worth history.

- A year picker (every year with a recorded month, this one "so far"), kept in the address as `?year=2025`.
- The change in net worth over the year, from the last month recorded before it to the last recorded in it, with its working. It always shows. The current month counts once its check-in is completed or every open account has a figure for it, as on Net worth history.
- Net worth by month, where the money is held and debts over time, from three recorded months: Net worth history's own charts over one year's months. What you own and owe is one small line chart for each kind of account or debt, on its own scale, with its latest and first amounts; a dot marks each recorded month when some have none.
- **Show each account**: each account at the start and end of the year, and its effect on net worth.
- Closed accounts count in the months before they closed. One is listed for the year it closed in, down to £0, and in no year after; when it closed in the current month, the £0 counts once that month is recorded (its check-in is finished, or every open account has a figure).
- Your years side by side: from three recorded years a bar for each with its amount above it, in order (two are given in words), with a table of net worth, change and last month recorded.
- **Choose what shows here** hides or shows each part. The choice is on the profile, so the phone app shows the same parts.

#### `/app/budget`

Component: `BudgetContainer`. Status: Usable.

- **Overview**: Left over (or Short), Money in, Going out (spending only, the same figure as Home's spending each month) and Saved (the savings rows, only when above £0; owner, 21 December 2026) (`BudgetOverview`, no safe to spend line since 20 December 2026), and `TaxRatesStatusBanner`.
- **Where your money goes**: each spending category and each opened entry shows its amount and its share of going out in whole percent ("<1%" under half a percent, from the engine's `goingOutShare`); a ring (`BudgetRing`) shows going out split into housing, debt, bills, expenses and Other, in that order whatever the amounts, with the list as its key; a slice or an open row puts its name, amount and share in the middle. The person's own categories sit under Other, which opens to list them. Savings come last, marked "Not part of going out", with no share or slice. The phone shows the same ring and category rows (24 December 2026).
- **How long your money lasts**: one collapsible section, closed to a summary with the saved figure: `BreathingRoom` (its info button ends with a link to Savings; a pencil in its corner opens `BreathingRoomChoicesDialog`: each spending entry's Essential flag, the accounts it draws on and the income kept, saved on the profile, by default every account and no income), "Your target" (`BreathingRoomTarget`: the months of essentials the person types, 1 to 120 with none suggested, saved on the profile; what that comes to, the money to draw on now and the difference; behind the `breathingRoomTarget` area, off by default) and the `RunwayCalculator` estimate (a lump sum and a spending reduction; it starts from the saved figure's own accounts and income and shows money to draw on and essential spending, or what is drawn from savings when income is kept, a month).
- **Linked figures**: Links take-home income (`take_home`), account contributions, and housing details (`HousingDetails`) so figures stay in one home (E40).
- **Editing and setup**: `BudgetCategoryList` (housing, bills, expenses, savings, income, and custom categories), inline `BudgetEditor` (each section's "Add to" beside its heading, "Finish editing" at the head and foot), and `BudgetSetupWizard` (including `?setup=common`).
  **Costs for children** (`ChildCosts`), a closed group on the wizard's Expenses step and at the foot of the editor, adds childcare, uniform and the like one at a time under Children (22 December 2026).
- **Entries with dates** (22 December 2026): an entry can have a first month, a last month and new amounts from later months (`EntryDates`, `BudgetDatesDialog`).
  New dates need the `budgetDates` rollout area, Off by default; dates already saved always count, show and can be removed.
  The page counts this month's entries at this month's amounts, and `DatedBudgetLines` lists what changes over the next 12 months, the entries coming up and those that have ended.
- **Yearly and one-off bills** (24 December 2026): a yearly entry can say the months it is paid in (`BudgetDueMonthsDialog`), and "Once" adds a cost set aside from one month to the month it is due, or money in that arrives once (`BudgetOneOffDialog`).
  Setting them needs the `yearlyBills` rollout area, Off by default; saved ones always count, show and can be removed.
  `YearlyBills` lists the bills of the next 12 months, what to set aside each month, what needs to be put by already, and yearly bills with no month yet.
- **Help with living costs** (`LivingCostsHelp`), behind the `helpSignposts` switch (off by default, UK only): a quiet note above the debt help line with GOV.UK's benefits calculators, its Council Tax Reduction page and the money guide of the same name.
  It is the same for everyone in the UK, whatever their budget, and never says who can get anything.
- **Me / Household switch** (E34 C5, household members only when the household switch is on): `HouseholdViewSwitch` toggles between Me and `HouseholdBudgetView`, which reads only `GET /household/budget`: the costs each person chose to share, their total, what each category comes to, and shared breathing room. Amounts kept in another currency are converted at the day's rate, with the original amount beside each cost and the rate's date.
  It has no income and no left over, and nothing in it can be edited.

#### `/app/view-access/give`, `/app/view-access/:id`

Components: `GiveViewAccessPage`, `ChangeViewAccessPage`. Closed until the `viewAccess` rollout flag is on. Opened from Settings, Data.

Who it is for, their own email address, what they can see (nothing ticked to start with) and when it ends (3 months unless changed). **See what they will see** draws the viewer's own page. The address is shown again before **Make the link**, and the link is shown once. Changing uses the same form without the address.

#### `/app/clear-view`

Component: `ClearViewPage`. Closed until the `clearView` rollout flag is on. A person chooses it in Settings, General (**How Flump looks**), and it then opens in place of Home.

- **Three figures**: net worth, left over each month and breathing room, the same ones the rest of the app shows.
- **Four lists**: what you own, what you owe, money in and money out each month. Each has its total and an **Update** link to Accounts or Budget. Accounts that net worth leaves out are listed apart.
- **Other totals**: savings and investments, pensions and the estimated tax bill, for the areas the person uses.
- **Print or save as PDF**, **Settings**, **Switch to Full view**, and the monthly check-in when it is due.
- **On the phone** (`ClearView`), the same page stands in for the Home tab from the same saved choice, which Settings, Preferences also has. The tab bar stays, Hide amounts masks every amount, the last figures show offline, and there is nothing to print.
- It has no charts, calculators or what-ifs, and it changes no figure.

#### `/app/year-plan`

Component: `YearPlanPage`. Closed until the `yearPlan` rollout flag is on; the way in is **Year plan** beside Budget in the menu.

- **When your year starts** (the next 12 months, or any month from January, saved on the profile), **The year after**, **Plan next year** (behind the `nextYearPlan` flag, opens that form in Plan a change), and **Yearly bills**: in the month they land, or spread over the year as Budget counts them.
- **Where the year could end**: what the savings entries would set aside from next month, marked as an estimate. What would be left over is a separate figure beside it.
- **Month by month**: money in, going out, saved and left over, twelve columns on a wide page and a row a month on a narrow one. A month opens to its entries; a short one says where the difference could come from.
- **Money in and out** (`MoneyInOutSection`, behind the `moneyInOut` flag): the same twelve months added up by budget group, each opening to its entries, largest first.
- **Goals in order** (`GoalsInOrderSection`, behind the `goalsInOrder` flag): savings goals and debts in the order the person gives them, with the month each could be done if what the budget leaves goes to the first, then the next. The order starts empty. Moving one sets the order being tried beside the saved one, in months, and "Keep this order" saves it (Flump Plus). Your savings and Cards and loans link to it.
- **Things you could try** (`ThingsToTry`, last on the page while the `plans` flag is on): the same five rows for everyone, with no figure on a row. Each opens a new plan with one empty form. Part of Flump Plus.
- A month with an entry that is not set reads "Not set", never £0. A past month shows the budget as it is now, and is left out of the estimate.

#### `/app/plan-a-change`

Component: `PlanList`. Closed until the `plans` rollout flag is on; the way in is **Plan a change** beside Budget in the menu. A plan holds the changes a person typed. It never changes the budget.

- **Your plans**: each plan's name, its changes in words and when it was last edited. A plan can be renamed, copied and deleted.
- **A plan** (`PlanEditor`, at `/new` and `/:plan`): up to 20 changes, from eleven starters: a big cost, a spell of lower pay, new hours or a new job, going self-employed, if my income stopped, if a cost went up, moving home, having a child, and add, change or stop a line. "New hours or a new job" works take-home pay out from the saved pay. "Moving home" works out the tax on buying and a repayment mortgage. "Having a child" works out leave pay for one or both parents and Child Benefit, and takes childcare and one-off costs as typed. "Going self-employed" (UK only) works out Income Tax and National Insurance on what is left after costs, the amount to set aside each month and the January and July payments. None of the four keeps what was typed, only the lines it adds.
- **Plan next year** (`PlanNextYear`, behind the `nextYearPlan` flag): the first starter, also opened by `?start=next-year` from the Year plan. One form goes through the budget for the year after this one: what comes in, rent or mortgage, a percentage on the bills and expenses the person ticks, renewals and one-off costs. Everything starts the same and no figure is suggested. It shows the year's totals beside the budget's own.
- **One of the "Things you could try"** (`?try=` on a new plan, from the Year plan): the form is open with nothing picked, and says what the change does to the next 12 months. Without Flump Plus one note says so and the rest of the plan works as before.
- **The result**, worked out as the person types: "Your figures" beside "With this plan" for the next 12 months, then month by month for two years.
- **Use in my budget** opens the normal Budget form, filled in and unsaved. Once it is saved, that change leaves the plan.
- Trying a plan is free. The free plan keeps one saved plan, while the `plus` area is on.
- **Your next few years** (`NextFewYears`, last on the list page): the months Flump already has or works out on its other pages, in date order, for this year and the next four, then a "Later" group. It holds budget lines that start or end, yearly and one-off bills, fixed rate ends, and estimates of when a savings goal could be reached and a card, loan or mortgage paid off. One plan's changes can be shown with them. It has no amounts, and each row opens its own page. Part of Flump Plus while the `plus` area is on.

#### `/app/take-home`

Component: `TakeHomeContainer`. Status: Usable.

Always-on page under **Income** (`AUTH_NAV_ROUTES`), headed Income (owner, 20 December 2026; it was Take-home pay).
Shows UK take-home pay from the saved salary and profile (`TakeHomeCalculator`, `salaryProfileFirst`) with **Where your pay goes** (`PayBar`, 24 December 2026), a bar that splits a month's pay before tax into take-home pay and what comes off it, with a list as its key (for pay that is not monthly, it also gives one pay day's take-home and, except for pay twice a month, say the monthly figures are for an average month: `PayDayFigures`); for hourly pay, an hours log (`HoursLog`, `/v1/user-profile/pay-hours`) where weeks or months of hours are logged and removed (each saying "Hours logged." or "Hours removed." once it goes through), and the salary uses their 13-week average over the usual hours; and estimates an increase or decrease in pay (`PayChangeTool`) with the changes in each part.
The hero is tagged "Estimated".
**Your pay over time** (`PayOverTime`, 24 December 2026, `/v1/user-profile/pay-history`) draws each saved pay as a stepped line up to now (`PayLineChart`), once two of the same kind have months. **Add earlier pay** adds past pay, and a closed list changes or removes it (`PayHistoryDialog`); the pay held now takes only the month it began. Changing pay on Profile adds to it, and Profile then asks when the new pay began, or whether it put right a mistake (`PaidFromNote`).
In the UK a closed **Child Benefit** section (`ChildBenefit`, 22 December 2026) estimates what Child Benefit pays a year for a number of children and the High Income Child Benefit Charge on the higher income of the household, starting from saved pay (for a self-employed person, their saved income with no pension payments taken off, which it says); only the number of children is saved, on Save.
Behind the `parentalLeave` switch (off by default, UK only), a closed "Parental leave pay" section (`ParentalLeavePlanner`) sits under "Estimate a change": it shows take-home pay month by month during leave beside usual pay, says when the employer's extra pay is not all filled in, saves and sends nothing typed, and does not say who qualifies.
The phone's Income tab shows the same.

#### `/app/self-assessment`

Component: `TaxContainer`. Status: Usable.

Opt-in page under **Income**.
Features:

- **Tax year navigation**: Switch UK tax years (`6 April` to `5 April`; every supported year up to the current one, with or without records, while **Year by year** and the tax pot keep to the current year, years with a record dated in them and years up to now that a monthly record runs on into), copy recurring records (`CopyTaxYearModal`; one that runs on carries straight into the new year with no month missed), and check `TaxRatesStatusBanner`.
- **Multi-source ledger**: Filter and record `self-employed`, `rental`, `savings`, and `paye` items (`TaxRecordsTable`), attach receipts (images shrunk in the browser to a 2,000 px long edge, up to 2 MiB; PDFs up to 4 MiB; 250 MiB per person), and manage property shares and calculated mortgage interest (`linkedAccounts`).
- **Tax bill estimate**: `TaxHeadline` (the estimated bill, then income outside PAYE, income after expenses and "2026/27 Self Assessment bill due" with its date), `CalculatedFigures`, `TaxReservePanel` ("How the estimate is worked out": opened from the bill card's info button, or beside the prompt while the estimate is unknown; a dialog with the PAYE salary before tax and Save details, the workings with a strong rule after Total income and, with a PAYE salary, "Income Tax on salary" among the tax lines, then "Income Tax and Class 4 National Insurance for the year" less "Tax taken through PAYE (estimate)", so the lines add up to the bill (owner, 21 December 2026), and, only when the tax lines as shown (each to the pound) miss the figure they lead to, a line saying so ("Each amount is rounded to the nearest pound, so the tax lines add up to £35,981 rather than £35,980."), and the payment dates with a Payments on account or All at once choice that starts on the one the engine expects, marked "expected", and is not saved; under All at once while payments on account are expected it says when HMRC asks for them, and the card says it assumes no payments on account were made for the year), and `TaxYearComparison` (with Section 24 rules, tapered Personal Allowance, Class 4 National Insurance and payments on account).
- **Pension payments you make yourself** (`PensionPaymentDialog`, `PensionPaymentsPanel`, 24 December 2026): "Pension payment you make yourself" in the add menu records what a person pays into their own pension or SIPP, and shows the provider's 20% top-up as the amount is typed. It can be linked to a Pension account and never changes its balance.
  In a year with payments, a panel shows what was paid, the basic rate top-up, the two together and the extra tax relief in the estimate. The relief comes off the bill as a line of its own in the workings, up to the year's earnings, and also counts towards the Personal Allowance and Child Benefit sums.
  The payments are a group of their own in the records and are never counted as a cost.
- **Tax pot (`taxPot` rollout flag, Off by default, UK only)**: `TaxPotCard`, under the bill, in the same place whatever it says.
  The person picks one of their own current or savings accounts in pounds; closed accounts, investments, a child's money, Junior ISAs and Lifetime ISAs are not offered, and a joint account counts at their share.
  It shows an estimate of the monthly amount that would bring that account up to every estimated bill still to come by its due date, how the amount steps down, and what is counted towards each bill, earliest first.
  "What the monthly amount covers" is **Bills only** (the default, where payments on account are stated and not added) or **Bills and payments on account** (`taxPotPaymentsOnAccount`, saved as it changes): the card then lists every payment due on a 31 January or 31 July, with each payment on account taken off the next year's bill, and counts those with a past date as paid.
  The account is saved on the profile (`taxPotAccountId`) only on Save, and goes with the account; Flump moves no money and sends no reminder.
- **Income by tax year** (web and phone): a bar for each tax year's income outside PAYE before expenses, from three years with a figure (`selfAssessmentIncomeBars`), above the records and "Year by year". A year with no estimate has no bar and says "no figure"; this tax year says "not over".
- **Income sources**: the list of sources with records in the year, with no visible heading or intro (owner, 20 December 2026).
- **Notice**: `TaxEstimateNotice` at the foot, the standard `ProjectionNotice` led by the "Unverified estimate" badge (`UnverifiedEstimateBadge`, shared with the Home tax card), whose popover holds the fixed tax sentence; "Guidance, not advice." and "About these estimates" stay in view, as do a Scottish taxpayer's rates note and the rental share note.
- **Delete all records for a year**: in the year's "More" menu beside the year select, at every width.
  The whole year goes in one request, so a year with many records is deleted in full or not at all (past 500 records it takes one request for each 500).

#### `/app/self-assessment/:source`

Component: `TaxSourceContainer`. Status: Usable.

Per-source Self Assessment ledger (`self-employed`, `rental`, `savings`, `paye`) for opted-in users; redirects non-opted-in users to `/app/self-assessment`.
For self-employed and rental, the collapsible **Expenses and the trading (or property) allowance** section ends with the page's one notice (`TaxEstimateNotice`), so it opens and closes with the comparison it covers.
The records table is always open, a record with a receipt says ", with receipt" after its category, and **Receipts** filters to the expenses with none.

#### `/app/invoicing`

Component: `InvoicingWorkspace`. Status: Usable.

Self-employed work log and invoice builder (`app.invoicing.tsx`).
Listed under Income in the row of page tabs, the side menu and the All features grid for anyone whose main work is self-employed or who has Self Assessment on, and linked from the Self Assessment self-employed page; `/features` lists it as Work log and Invoices once the `workLog` area is on for everyone.
Set a default hourly rate, log itemised work entries from a Log work button that opens a dialog (the quick action menu's Log work opens it straight away; it stays open until the entry is saved, so a refusal shows in it; each entry may have an optional extra detail for the person's own records, shown under the description and printed on an invoice only when Show extra detail is chosen in the preview; web and phone), narrow the list by billed state, words, client and a from and to date (a range that runs backwards says so), edit an unbilled entry, or delete it after a confirm, with icon buttons (web and phone), build a draft from a Create invoice button whose dialog lists the unbilled work to bill with its own client and date filters (started from the list's; with no client chosen there, it starts on the client of the newest work still to bill, with the name filled in and that client's work ticked) and a Select all shown box (up to 200 entries, a second click clears them; the invoice bills only the entries the dialog shows, and closing it clears the picks and its filters; web and phone), create and manage numbered draft/issued/paid/void invoices (an undo icon beside an issued or void invoice's status puts it back to draft; a void invoice takes back the work entries it had, refused if one was deleted or is now on another invoice; voids from before 17 December 2026 kept no entries and cannot be restored), Print / Save as PDF opens a preview dialog (`InvoicePrintDialog`, layout A: business details, client, number and dates, the line table, totals and payment details, black on white in both themes; a void invoice says "Amount" and "Total", not due or paid, and leaves the payment details out) with a Show extra detail tick, off each time and for each invoice, and greyed out when no entry has extra detail (on the phone Preview invoice opens the same preview, `InvoicePreview`, with Share as PDF in it); every figure shows pence ("£36.00 per hour", `formatInvoicePrintMoney` in the engine) and the rate shows once when every line shares it and as a Rate column when rates differ (`invoiceRateDisplay`), both shared with the phone's PDF; printing prints the invoice alone on A4 pages that keep their own 14mm by 16mm margins (`data-print-root` in `index.css`; the browser may add its header and footer lines there unless switched off in its print dialog), export formula-safe CSVs, and sync paid invoices into Self Assessment `tax_records` (a tick in the Mark as paid dialog or sheet, on by default, adds it in the same save; web and phone).
That tick starts off, and says why, when the tax year of the paid date already has self-employed income no invoice added, or when Self Assessment could not be read; it follows the paid date until the person ticks or unticks it, and the same warning sits beside a paid invoice's Add to Self Assessment. A paid invoice also has Change paid date and Mark as not paid: the Self Assessment record it added moves to the new date, or is removed, in the same save, and Flump refuses either when that record is no longer one-off self-employed income, and refuses to mark as not paid while it has a receipt. A draft can carry its own invoice number (up to 50 characters, not used by another invoice), for past invoices; the next number in the sequence stays the same and steps over numbers already used. A void invoice keeps showing the hours it billed; voids from before those were kept say so. Web and phone.
Under Invoices, **Paid each month** charts paid invoices with VAT, by the month they were paid (or issued, when no paid date was kept), for up to the last twelve months, once two of them hold one (web and phone).
The four figures at the top, and the list's filters, appear with the first entry (or invoice); work already on a draft shows under Unbilled amount ("Plus £337.50 on 1 draft invoice"). A draft says "Issue date" and can be deleted, not voided. The Making Tax Digital notice sits below the work log and invoices.
A work timer above the entries (`WorkTimerCard`, web and phone; one at a time, held on the server in `work_timers` so it keeps running when the page or app closes): start it for a new task or to add time to an unbilled entry, now or up to an hour ago; Stop and save adds the time (to 0.01 hour) to that entry, or saves a new entry dated the UK day it started if the entry was billed or deleted meanwhile; Discard asks first; after 10 hours it notes the hours can be changed after saving.

#### `/app/tax/receipts/:id`

Component: `app.tax.receipts.$id.tsx`. Status: Usable.

Authenticated resource route streaming uploaded tax receipt PDFs and images (encrypted in object storage) with sandbox CSP and `nosniff` headers.

### 3.5 Savings, pension, retirement, debt, and mortgage

#### `/app/savings`

Component: `SavingsContainer`. Status: Usable.

- **Saved summary**: Total savings balance, monthly contributions, average AER, ISA allowance used (`isaAllowanceUsed` from the shared picture; "Not known" in a tax year an ISA was closed in), interest earned over the next year (`SavingsSummaryCards`), then one quiet line with Breathing room as Budget shows it (the picture's `monthsOfCover` with the saved choices) linking to Budget's "How long your money lasts" (`/app/budget#breathing-room`, which opens that section; `BreathingRoomLine`, owner, 21 December 2026; hidden while Budget is turned off or its rollout area is closed), `SavingsAccountsList` (a second list, "Children's savings", holds accounts marked as a child's money, Junior ISAs included, outside every figure above) and `SavingsGoals` ("Your goals": add a goal on a savings account, its progress, estimated time to reach it and savings with it spent).
- **Your savings over time** (`AccountLineChart`, 24 December 2026, also on Pension, Cards and loans, and Mortgage): under the strip, the last 12 recorded months as a line, then a dotted estimate for the next 12 from the saved rates and monthly amounts, in words above it. **All** shows every recorded month, and **Show data** says which months were recorded, carried or estimated.
- **Your tax allowances** (`TaxAllowances`, 22 December 2026): behind the `allowances` switch (off by default, UK only), after the account lists and before the goals. One row each for the ISA allowance (monthly saving since 6 April), the Personal Savings Allowance and the dividend allowance (the Self Assessment estimate's own split, for the whole tax year), with what is and is not counted, the working and the unverified notice. A figure that cannot be worked out says why, never £0: with an adult ISA closed this tax year, the ISA row says what was paid in is not known. It states what is used and never what is left; capital gains is a line saying Flump does not record them. While it shows, it replaces the ISA card in the summary. The phone's Savings screen shows the same; offline, the two rows from tax records say they could not be loaded.
- **How your savings could grow**: `ScenarioZone`, always open, with `Tabs` for **Balance over time** (`SavingsForecast`, with axis lines on its chart, starting from the balance-weighted average of the saved rates and saying so; its result is a range, from a rate one point lower to one point higher, drawn as a band round the dotted line) and **Time to a target** (`DepositTimeline`: interest added monthly at the accounts' rate weighted by balance, up to 50 years).
  Each result card has an info button.

#### `/app/pension`

Component: `PensionContainer`. Status: Usable.

- **Your pots over time**: the line described under Savings, under the strip.
- **Saved facts**: Total in pension pots (`HeroFigure`), monthly employee and employer contributions, employer NI savings (`PensionSummary`), **Your pots** (what is paid straight into each one each month), the salary and contributions they are built from (`PensionDetails`, always shown, with Edit beside them).
- **Scenario zone**: Collapsible `ScenarioZone` (`PensionContributionScenario`) modelling contribution and salary sacrifice changes on take-home pay and on the pot after 10 years (in today's money, investments growing 5% a year before inflation of 2%), plus the £100,000 threshold factual note when in band.
- **Self-employed** (24 December 2026, also on the phone): the page reads only the payments on the person's pots, with no employer, rate or salary sacrifice. **Your pots** ends with their income and a link to record payments in Self Assessment (`OwnPensionDetails`). The what-if takes pounds a month before the provider's top-up (`OwnContributionScenario`), and the £100,000 line counts the payments on the pots, as it does for everyone. A rate saved in the profile is left out, and the page says so.
- **Foot of the page**: `PensionRules` drawer, then the link to `/app/retirement`. The same order on the phone.

#### `/app/retirement`

Component: `RetirementPlanner`. Status: Usable.

Follows Pension's switch (`AREA_PLACE` in `packages/api-contract/src/domains/areas.ts`).
Shows your retirement target, estimated yearly retirement income in today's prices, counted accounts, budget lines (`From budget lines`), housing assumptions, pot projection chart (`RetirementPotChart`) and year-by-year table, `MoneyHelperGuidance`.
Pension money is counted from the usual minimum age for taking it (55, or 57 for people born in 1972 or later). When the retirement age is earlier, the first figure leaves pensions out, a line under it says so and gives the estimate from that age, and the what-if adds a row for it.
Beside the estimate, a line says that housing costs are not taken off it and whether the target includes them (a typed target should count them; one from Budget lines has the saved housing cost added, averaged over retirement), and a State Pension with no forecast amount opens the form at that box.
The year-by-year table shows its first years, with the rest behind **Show all**.
Behind the `retirementMonthly` switch (off), a **Show figures** choice of "A year" or "A month" above the first figure shows the saved and what-if income by the month, each a twelfth of the yearly figure after tax. Nothing saves the choice; the tables stay yearly and say so.
Behind the `retirementLowerPay` switch (off), the what-if takes **Lower pay before retirement**: an age and a yearly pay from then. Workplace contributions are worked out on that pay at the same rates; amounts saved on accounts and the State Pension figure stay as they are, and a line says so. Never saved.
Behind the `retirementSpendingByAge` switch (off), the plan details take **Spending that changes with age**: up to three later ages, each with a yearly amount that replaces the target from then. Savings and pensions are then drawn in proportion to that spending, not evenly, and the page and the what-if add a line for each change with its estimate, target and difference. Each change has its name in view, and a save that fails a check marks the field at fault and moves to it. Saved on the plan; while the switch is off, saved changes are not shown or counted. The AI tool and the household view count them when the page does.
A Lifetime ISA is counted from age 60, or the retirement age if later; payments into it are counted until the year someone turns 50, at most £4,000 a year across all of them. When it joins later, a line gives its own yearly income then. The 25% government bonus is counted only behind the `retirementLifetimeIsa` switch (off), and a line says whether it is. The accounts list says a Lifetime ISA can also be used for a first home.

"Final salary or career average pensions" (`retirementFinalSalary`, off): up to three pensions that pay a set yearly amount, each with the amount before tax in today's money, the age it is paid from (50 to 75), whether it goes up with prices once paid, and whether payments from salary go into it. Each is counted from its own age, or the retirement age if later, and taxed as income. A line says when each is counted from. When salary payments go into one, the salary percentages build no pot. No scheme or employer name is asked for, and no transfer value or pot figure is shown for it.
**Your plan details** (the one place that saves) sit above the what-if, closed to a summary once a plan makes an estimate; the **Estimate a change** what-if stays collapsible and its "Update your details" opens the plan details.
For household members when the household switch is on, `HouseholdViewSwitch` toggles to `HouseholdRetirementView`, showing each shared estimate side by side, the combined total per case, the household target form (set or clear), and the per-person State Pension and tax note from `GET /household/retirement`. When the two retire in different years, **Until both of you have retired** gives the first one's own estimated income in their first retired year. It says the other's pay is not counted, and it is not compared with the target. Each person's estimate is worked out at most once every 30 days, so it can be behind their own page; a note says so, and so does the sharing switch. After a financial data reset, that person's estimate is left out until the 30 days end.

#### `/app/debt`

Component: `DebtContainer`. Status: Usable.

- **Saved debts**: `DebtSummary` and `DebtAccountsList` for credit cards and loans, with `AddDebtDialog` to add one, or to add a missing rate.
  A row opens the account's page, where it is edited or deleted.
  Each debt's row links to its paid-off-by month on its account page, or offers **Set a month to finish by**.
  The total is labelled **Cards and loans**, because a mortgage is not in it.
  Overdrawn current accounts are listed read-only after the debts and link to the account; an arranged overdraft is set on its current account.
- **What you owe over time**: the line described under Savings, on a scale from £0. The estimate assumes the saved minimum payments.
- **Pay extra model**: `PayExtraTool` comparing highest rate first (avalanche) and smallest balance first (snowball) with `ProjectionNotice`.
- **UK debt tools**: `UkDebtInstrumentsCard` with four tabs (0% balance transfer, arranged overdraft cost, car finance final payment, student loan outlook) and `DebtHelpLink`.

#### `/app/mortgage`

Component: `MortgageContainer`. Status: Usable.

- **Property switcher**: Tabs for **Residential** and **Buy to let** when both exist (the page opens on Buy to let when every mortgage account is one), plus a header link to `/app/mortgage-estimates`.
- **Saved overview**: Remaining balance, monthly payment, interest rate, years left, loan to value (LTV, its tip saying how it is worked out and, in general, that lenders group rates into bands of their own), `BtlOverview` yield (reading rental income from Self Assessment records), and `MortgageAlerts`.
- **What is owed and your equity** (`MortgageEquityBar`, 24 December 2026): the saved home value as one bar, split into what is owed and equity, at the person's share. It takes the place of the equity line in the details, and shows when something is owed and the value covers it.
- **Your balance over time**: the line described under Savings, for the mortgage shown, whole even when it is joint.
- **Scenario zone**: `Tabs` for **Overpay**, **Rate change** (`RateChangeTool`, modelling `+/- N` points projected to fix-end balance via `estimateMortgageAtFixEnd`), and **Overpay or save** (both totals at one size in one fixed order, never which gives more, stopping when the overpaid mortgage would end).
  Behind the `overpayBesidePension` switch (off by default, UK only, residential only), a fourth tool, **Overpay beside a pension** (`MortgageBesidePension`, also on the phone), puts the same amount less take-home pay each month towards the mortgage and into a pension, side by side, with no difference or winner named. Nothing typed is saved.
- **What your mortgage costs**: `MortgageTracker` (interest and total to the end of the term), always shown between **Your recorded balances** (collapsible, closed by default) and the scenario zone, with the page's one projection notice. On **Buy to let**, which has no cost section, that notice shows just above the scenario zone.

#### `/app/mortgage-estimates`

Component: `MortgageEstimatesContainer`. Status: Usable.

E39 mortgage affordability estimates from saved figures (`app.mortgage-estimates.tsx`).
Shows "Left each month before housing" (`selectHousingRoom` with planned-savings and other-spending switches), loan-from-payment with November 2026 LTV default rate bands (`calculateBudgetLoanEstimate`), 4 to 4.5x income multiple range (`calculateIncomeMultipleRange`) and a stamp duty estimate.
Rate changes live on Mortgage only: owners with a saved balance get a link to `/app/mortgage?tool=rate-change`.

#### `/app/split-costs`, `/app/split-costs/:group`

Components: `SplitGroupList`, `SplitGroupView`.
Status: Closed (`splitCosts` rollout flag, off).
The phone app has the same pages at `flump://split-costs` and `flump://split-costs/<id>`, where a cost can also be added with no signal: it is kept on the phone and sent when Flump answers.
It is in the Budget menu, beside Budget, on both, and only once the area is open to the person: until then Budget stays one direct link and nothing says the page is coming.

Free for everyone, always, with no Flump Plus check.
The list shows each group with your balance in it, keeps settled groups apart, and starts a new group from a name and the people in it.
A group opens on your balance and your own cost, then one way to settle up (`groupStanding` in the finance engine), the costs, the people, the payments and an activity list from which a deleted cost can be put back.
A cost is split equally, by whole percentages or by exact amounts.
Percentages are stored as shares, so 60% and 40% are 60 and 40 shares, and a cost saved with shares such as 2 and 1 opens as 67% and 33% and keeps its amounts until its split is changed.
A cost can be paid in another currency at an exchange rate or at what the bank charged.
The rate starts as the one for the day of the cost, from Frankfurter (looked up by the server and kept), then the one last used in the group, and can always be changed.
Balances are a record only: nothing here counts towards net worth, the budget or any other page, and Flump moves no money.
"Share" (`ShareDialog`) makes the group's one link, copies it, sends it with the device's share sheet where there is one, and turns it off.
"End access" beside a person is for a name somebody joined under by mistake: only a member who joined earlier sees it, and it turns the link off too.

#### `/split`, `/split/:token`, `/split/join`

Components: `SharedGroupView`, `AccountOffer`, `SharedGroupGone`, `JoinGroupCard`. Status: works while the `splitCosts` flag is open to somebody in the group.

`/split/:token` keeps the link's secret in a cookie for a week and redirects to `/split`, so the secret is never in the address bar.
`/split` shows the group to anyone with the link, with no account: balances, one way to settle up, costs, people and payments.
It links to the part of the privacy notice written for people who were added to a group.
Choosing a name shows where that person stands, and nothing can be changed there.
A link that was turned off is a 404 that says to ask the group for a new one.
`/split/join` asks somebody signed in to confirm the name, then opens the group.
It is offered only when Group expenses is open to the reader.
Signed out, the same card (`AccountOffer`) offers an account ("Get started"), with other things Flump does and the store badges (`StoreBadgeList`, "Coming soon to both stores").
What an account could do in the group is said only while the area is open to everyone.
Signing up or in from the card comes back to the group, or to joining as the chosen name.
The phone app has the same page (`SharedGroup`, `app/(app)/split.tsx`): signed out it takes the place of the sign-in screen, signed in it sits behind the app lock like any page.
There the link's secret is in the phone's secure store for a week, and the sign-in screen and the groups list lead back to the group while it is held.
Share links still open the website: the app opens them once the store listings exist, and until then only as `flump://split/<secret>`.
On the website, the page has the site's menu and, signed out, the public calculators' footer.
Signed out, the menu on every page is Home, Calculators and Money guides.

#### `/app/business`

Component: `BusinessView`. Status: Closed (`business` rollout flag, off). On the phone at `flump://business`, with a connection.
Once the area is open to a person they can switch Business on in Settings (What you use); it is then in the Income menu on web and phone, and never marked "Coming soon".

A person names one company, whose name is then the page title on web and phone, and lists what it pays for: monthly, yearly, once or pay as you go, and active, planned or ended.
The page leads with the active monthly and yearly costs in a year and a month (`businessCostTotals` in the finance engine), then each cost with its next date, worked out from any one date it is due.
A cost can be priced in another currency at a typed rate or at what the bank charged, and can be partly for the business, when only that share counts.
A person also lists each payment, on its own or for one of the costs, with who made it and its receipt (`/app/business/receipts/:id` serves the file).
What the owner paid and has not had back is added up as "Owed back to you", and can be marked as paid back in one go or payment by payment. With other people in the business, each has their own line (`owedByPerson`).
Receipts count towards the same free 20 a tax year as Self Assessment ones, and share their space.
What was paid each month shows as bars over the payments, the business's part only, for up to the last twelve months, once two of them hold a payment (web and phone).
Dates (`/app/business/dates`) keeps the deadlines the business has to meet: the person types each one, Flump never works one out, and one that repeats is given a suggested next date once it is marked as done.
People (`/app/business/people`) lists who is in the business: its owner, directors or partners, and bookkeepers. A person can be only a name, so a payment can say who made it. The owner can send one a link that works once for 7 days, hand the business over to a director who has joined, or close it for everybody. Anybody else can leave. Nobody sees anybody's own money or account.
Money in (`/app/business/money-in`) lists what came in, with money the owner put in as its own kind that never counts as earned, and compares each month with what was paid.
The balance is typed with its day; Home shows what is in the bank today, worked out from what is dated since, and how many months of the active regular costs that covers, rounded down, with a shared cost counted in full.
"For your accountant" on Home makes a year pack for any days up to 18 months apart (`GET /business/year-pack`): one ZIP of spreadsheets (payments, money in, what the owner paid and is owed, and a summary) and every receipt, named by its payment's number. The form says what the pack will hold first, with how many payments have no receipt.
It is a record, not the company's accounts: nothing here counts towards the budget, net worth or Self Assessment, and Flump works out no tax for it and never says what can be claimed.

### 3.6 Imports, settings, redirects, and system routes

#### `/app/imports`, `/app/imports/:id`

Component: `ImportsListPage`, `ImportReviewPage`. Status: Usable.

Lists staged, saved, undone, and expired imports and change sets created via MCP (`stage_import`, `stage_changes`).
A waiting import can be discarded (`POST /imports/:id/discard`, signed-in sessions only): nothing from it is saved, what it holds is cleared, and parts still to come are refused. The phone tells a screen reader once it is discarded, from the list and the review, as the web does.
Each row says what the import holds or saved beside its status, for example "12 monthly balances" beside "Undone".
While it waits, and once it is saved, a balances import also names its accounts and months ("Easy saver, December 2026"); the names go when it expires or is undone.
While one waits, Home, the menu and Settings (Connect AI) say so and lead here.
A balances import has one row an account (`AccountsReviewTable`), which opens to its months: the person matches it to an account in Flump, renames a new one, or leaves out an account or a month. Balances that would replace a saved one are listed apart (`FlaggedBalances`) and start unticked.
In a change set, plain new records of one kind are summed up in a row that opens to a tick for each; edits, deletes, possible duplicates and the kinds with more at stake are always listed one by one ([decision](audit/plans/decisions/2026-12-24-import-review-groups.md)).
The save bar stays in view, says what will be saved and why a save failed (`ReviewSaveArea`); Discard is at the top of the page. A saved import says what it saved and leads to the next one waiting (`SavedImport`).
The account matching also shows the interest rate, monthly contribution, term, fixed-rate end and repayment type a new account will be saved with.
A change set proposes adds, edits and deletes of fourteen kinds: work log entries, Self Assessment records, budget entries, invoices (drafts can be added, edited and deleted; a saved one can be issued or marked as paid only after a warning that names it, its dates and tax year; never sent or voided, or added to Self Assessment; a draft can bill work added in the same review, and can keep the number it already went out with), invoicing settings (edit only), accounts (edit, rename, close, open again and delete; a bank-connected account cannot be closed or deleted, or have its bank-set fields changed), month-end balances (for a bank-connected account, this month only), savings goals, the retirement plan (edit only), the profile's financial details (edit only; never the name, email or picture), hours log entries, a debt's paid-off-by month, and a business's costs and payments (a payment with a receipt cannot be deleted, and the business must be named first).
The user reviews a dry-run preview (`OpenImportReview`, `ChangeReviewTable`), ticks and saves rows (any delete needs the delete warning confirmed, `DeleteChangesDialog`; a change to the business name, email, address or VAT number starts unticked and needs the business details warning, `BusinessDetailsDialog`; an invoice to issue or mark as paid starts unticked and needs the invoice warning, `InvoiceStatusDialog`), or undoes a saved set within 30 days, which puts back only records not changed since and keeps later changes.
One import can hold accounts, balances and other records: the AI app sends both tools the same `batchId`, and the person checks, saves and undoes them together ([decision](audit/plans/decisions/2026-12-24-one-review-for-an-import.md)).
When it repeats answers given in set-up, a first step (`MatchReview`) shows each answer beside the rows from the file, with net worth now and after saving. The person uses the file, keeps Flump's or keeps both ([decision](audit/plans/decisions/2026-12-24-matching-set-up-figures.md)).
A set not saved within 7 days expires.
A save covers only what the page showed. If more of the set arrived after it was opened, nothing is saved: the page shows the new rows, keeps the person's ticks and asks them to save again.
While the AI app says more is to come, the set cannot be saved, for 10 minutes at most after its latest part and an hour after its first.
Changing an account match while more has arrived says so, and drops the tick of any row whose figures changed.
A change set holds up to 5,000 changes of any kind, at most 100 of them account edits and deletes.
Its account type changes and deletes may cover 12,000 months of balance history at most.

#### `/app/feedback`

Component: `app.feedback.tsx` (`FeedbackInbox`). Status: Usable.

Beta admin feedback inbox (`BETA_ADMIN_USER_IDS` only; non-admins get HTTP 404), linked from Settings, General ("Feedback and rollout").
Lists notes sent with Send feedback, newest first, with a status filter (opens on New), the sender's sign-in email, the page's name, platform and app version.
One Save sets the status (New, Accepted, Dismissed), the GitHub issue link and the Trello card link together (it sends `If-Match`), deletes a note (the retention purge also deletes notes 12 months after they are sent), and shows each note as sent beside a "Public summary" field the owner writes (kept in the page only, not stored).
"Make GitHub issue" is off until a summary is written, then opens a prefilled new issue on GitHub in a new tab with the kind and that summary only, never the sender or their words.

#### `/app/features`

Component: `app.features.tsx` (`FeatureFlagList`, `FeatureFlagRow`, `BulkStateBar`). Status: Usable.

Beta admin rollout page (`BETA_ADMIN_USER_IDS` only; non-admins get HTTP 404; under no rollout flag).
One row per area in `FEATURE_KEYS` order, with its state (Off, Testers or On) on the row: one press saves it, sending If-Match (a 412 says it changed elsewhere and reloads).
A search by name and a filter by state (with counts) narrow the rows. Ticked rows, or all those shown, are set to one state together from a bar at the foot; ticks stay when the search changes, and an area that could not be saved is named and stays ticked.
A change to or from On reaches everyone, so it is confirmed first; the question names the review steps not recorded. The gate is advisory, so the change can still go ahead.
"N of 7 steps" on a row opens its review checklist, one area at a time: the seven gate steps with their records (who, date, link, note, Delete) and a form that records a step.
Linked from Settings, General ("Feedback and rollout").

#### `/app/profile`

Component: `app.profile.tsx` (`ProfilePage`). Status: Usable.

Profile page ("Profile"), facts about you that the figures use, each saving as it changes: **Your details** (name, avatar upload and the sign-in email; **Change email** (`EmailChangeDialog`) sends a code to the new address, changes the email when the code is typed in, and Flump then tells the old address), **Your age and pay** (`AgeAndPaySection`, anchor `#settings-age-and-pay`, which salary links open; how often you are paid (monthly, twice a month, or every 4, 2 or 1 weeks), and pay typed as a yearly salary, an amount before tax per pay day (`payDayAmount`) or an hourly rate with usual hours a week; from the last two the server works out the yearly salary), **How we work out your tax** (tax region and student loan plans), **Security** (`SecuritySection`, anchor `#settings-security`: a password reset email).
Profile and Settings are tabs under the top bar.
Old settings links (`?tab=data`, `household`, `ai_connections`) answer 301 to `/app/settings` with the tab's new name, keeping other query parameters; `?tab=security` and `profile_security`, here or on `/app/settings`, answer 301 to Security on Profile; no tab, `?tab=profile` or an unknown tab shows Profile.

#### `/app/settings`

Component: `app.settings.tsx` (`SettingsPage`). Status: Usable.

Settings page ("Settings"), beside Profile in the row under the top bar, with four tabs (`?tab=general`, `what-you-use`, `connect-ai`, `data`; the old `ai_connections` name still works), plus `Plan` (`?tab=plan`) while the `plus` rollout flag is on and `Household` only when the backend's household switch is on (share individual accounts via per-account switches in "What I share", off by default with pensions included, from the month each is shared, with a second switch under a shared account to include its past balances, off at first, share your own budget lines one by one (`BudgetLineSwitches`, off by default, never income), share your retirement estimate off by default, compare your income for the Child Benefit charge off by default (with both members' switches on, the backend tells each only who has the higher saved income, worked out at most once every 30 days, shown in the pay rise calculator at `/tools/uk-pay-rise-take-home-calculator` when signed in), all with one other person; making a link and turning any of these on need a sign-in from the last 15 minutes, offered as "Sign in again", and turning them off never does; the page says what the other person will see before a link is made):

- **General**: Net worth choices (`NetWorthChoices`, anchor `#net-worth`: property less its mortgage, the student loan and pensions, each shown once the person has such an account; pensions are left out until turned on), monthly check-in day (`CheckInDaySetting`), Motion (reduce motion), then, last, as they matter on a phone: Phone tabs (`PhoneTabsSetting`, anchor `#settings-phone-tabs`: the three tabs between Home and More on the phone bar, saved as `phoneTabs`; a page already used swaps places, switched-off pages are marked and give way on the bar, and Use the default tabs goes back to Accounts, Budget and Income) and quick actions.
  News by email (`NewsEmailSetting`, `GET` and `PUT /v1/news-emails`): shown only while the `mailingList` rollout area is on for the person, or they still get the emails.
- **How Flump looks** (`ViewSetting`, in General, behind the `clearView` flag): Full view or Clear view, saved at once and shared with the phone.
- **Colour** (`AppColourSetting`, in General, behind the `appColours` and `plus` flags): Mint, Sky, Cobalt, Violet, Orchid or Rose, saved at once, or **Your own**: a colour wheel with two sliders and a sample in light and dark (`OwnColourPicker`), saved with its button. Flump keeps the picked colour's hue and strength and sets how light each shade is, so words stay easy to read. Every colour but mint needs Flump Plus, which also puts a **Plus** tag by the logo. Charts and account colours never change. When Plus ends the app goes back to mint and the choice is kept.
- **What you use** (`WhatYouUseTab`, also the menus' "Add or remove features" row; the phone has the same page at `flump://page/whatYouUse`): Every feature a person can switch on and off, in three groups (Your money: Cards and loans, Home and mortgage, and in the UK Pension and retirement; Work and property: Work log and invoicing, in the UK Self Assessment and Landlord and buy to let, and Business once its area is open; With other people: Group expenses once its area is open, and Partner mode); one just switched off says what is kept, and nothing is deleted. Retirement follows Pension. Partner mode is `partnerMode`, gating sole/joint ownership and share controls across accounts, debts, savings and budget while keeping already-joint items visible.
- **For admins only** (`AdminSections`, last in General): "Feedback and rollout", linking `/app/feedback` and `/app/features`, and "Legal change emails".
- **Plan**: `PlanSection`, only while the `plus` rollout flag is on: "Flump" or "Flump Plus" with the London date it is paid until or "No end date"; "Manage subscription" opens the Stripe customer portal for a Stripe plan; Flump links to `/app/plus`; beta admins also get the "Give this account Plus" switch posting `intent=admin-plus` to `POST /v1/beta/admin/plus`, its state read by the loader from `GET /v1/beta/admin/plus` and hidden if that read fails. Under it, the plan for two (`PlusForTwoSection`: the payer makes a link to pass on, shown once and good for 7 days, sees since when the place is taken and can remove the person, who keeps Plus for 14 days; the second person sees that somebody else pays and can leave; neither is told who the other is; making a link needs the `plusForTwo` flag, the ways out do not).
- **Connect AI**: "What AI can use" (`AiDataAccessCard`: one switch for all AI access, saved as it changes, a line naming what is shared, and "Choose what AI can use" for a window with a switch for each kind of data and one for names and details), then sections that open and close, held to a reading width on a wide screen: `AiAppSetupCard` (pick an AI app for its own steps, the address to copy and what to put in each box; the words are in `packages/copy/src/aiAppSetup.ts` with the date they were last checked; closed once an app is approved) and `McpConnectedAppsCard` (approve a waiting app, which can then read and propose changes for review, or disconnect one). `McpConnectionCard` lists `flump_pat_*` tokens made before 24 December 2026 so they can be disconnected (none can be created in the app) and exports the summary. The Imports section, with its link to `/app/imports`, heads the tab once an app is approved, an older token may propose changes, or while an import waits.
- **Data**: view-only access (`ViewAccessSection`: who can look, until when, what they see, the first and last day they looked, and **Stop access** in one press; giving and changing only while the `viewAccess` flag is on), JSON export (`/account/export`) or the same data as a spreadsheet (`/account/export?format=csv`, receipt files left out), permanent financial data reset (type `RESET`), and permanent account deletion (the delete-account and household intents post to this route).

#### `/app/plus`

Component: `app.plus._index.tsx` (`PlusPage`). Status: Usable.

Flump Plus page ("Flump Plus"), only while the `plus` rollout flag is on (the area gate answers "Coming soon" otherwise).
Facts about what Plus adds (Connect AI; banks are left off until bank connection opens to buyers, owner 16 Dec 2026; no monthly invoice limit, no yearly receipt limit, left out outside the UK) and that everything else, export and deletion included, stays free.
Two options (monthly £4.99, annual £44.99; no lifetime option, owner 22 Dec 2026; prices in `features/plus/plusPlans.ts`).
"Continue to payment" always shows and stays off until an option is chosen and its required tick box is ticked; choosing one shows its signed key terms (`features/plus/plusKeyTerms.ts`) above it (the tick clears when the option changes) and opens Stripe Checkout.
`already_plus` says so with a link to Settings; someone with Plus is told so instead.
While `plusForTwo` is on, a first choice asks who it is for: "Just you" or "You and one other person" (£7.49 a month, £64.99 a year, with their own signed key terms).
Someone who pays for one through Stripe gets "Add one other person", which opens Stripe's page to confirm the move (a yearly plan moves only to the yearly plan for two).
Someone whose Plus another person pays for can still pay for their own.
Its action (`intent=checkout`, `change-to-two` or `portal`) also opens the customer portal for Settings.

#### `/app/plus/return`

Component: `app.plus.return.tsx` (`PlusReturn`). Status: Usable.
While set-up with an AI app is open, someone who has not finished set-up, or who paid from it in this tab, is taken back to `/app/start/ai` in place of Home.

Where Stripe Checkout returns ("Confirming your payment").
Reads the entitlement every 2 seconds for up to 30 seconds, then says "You have Flump Plus", or calmly that the payment can take a few minutes and Settings shows the plan later. "Go to Home" and "Go to Settings" show throughout.

#### `/account/export`

Component: `account.export.ts`. Status: Usable.

Authenticated resource route streaming the user's data export: the JSON document, or the CSV spreadsheet with `?format=csv`.

#### `/app/forecast`

Component: `app.forecast.tsx`. Status: Retired (301).

Permanent redirect to `/app/savings#forecast`.

#### `/app/tax`

Component: `app.tax._index.tsx`. Status: Retired (301).

Permanent redirect to `/app/self-assessment`.

#### `/:feature`

Component: `$feature._index.tsx`. Status: Redirect / 404.

Redirects legacy unprefixed paths (`accounts`, `budget`, `debt`, `forecast`, `mortgage`, `onboarding`, `pension`, `profile`, `savings`, `tax`) to their `/app/*` destinations; answers 404 otherwise.

#### `*`

Component: `$.tsx`. Status: Usable.

Catch-all 404 route inside the root layout so unknown URLs keep security headers and navigation.

#### `/api/*`, `/healthz`, `/ping`, `/robots.txt`, `/csp-report`

Component: System routes. Status: Usable.

Same-origin allow-listed backend API proxy (`/api/*`), container health check (`/healthz`), ping page (`/ping`), robots rules (`/robots.txt`), and CSP violation reporting (`/csp-report`).

---

## 4. Mobile app (`apps/mobile`)

An Expo Router app for iOS and Android, rebuilt from late November to early December 2026 (epic E12) to match the web app's pages, words and figures.
Routes live under `apps/mobile/app`, screens under `apps/mobile/src/screens`, and every figure comes from `@flump/finance-engine` over the same backend API as the web app.
Most pages also open from `flump://` links.
A link to a page that is not on the tab bar, such as `flump://debt`, opens it over the page the person was on, with Back to it (`linkedTab.ts`). A page whose area's first page is on the bar opens in the tabs, as from the row of the area's pages: `flump://pension` while Savings is on the bar.
Where the app does not have a part of a web page yet, it links to that page on the website in the system browser.

### 4.1 Signed out, sign-in and session screens

#### `/` (signed out)

Screen: `SignIn`.

The name and tagline, **Sign in** and **Create account** (WorkOS AuthKit in the system browser sheet, with PKCE), a quieter way to the free calculators, and the privacy and terms links.
`auth/callback` and `+native-intent.ts` finish the sign-in and handle incoming links.

#### `/tools`, `/tools/:slug`

Screen: `Calculators`, `Calculator`.

The eleven public calculators with no account (web's `/tools`), in four sections that each open with one tool on a picture card and list the rest as rows, starting from web's examples, each with a link to its guide on the website and a prompt back to sign-in.
Nothing is read, stored or sent.

#### (session gate)

Screen: `SessionGate` and its screens.

Before the tabs: Terms required (which opens the terms and the privacy notice in a sheet in the app, and offers download your data and delete your account), Update required, Session ended, Sign-in unavailable, and the app lock (`AppLockScreens`: choosing a PIN after signing in, the offer of Face ID or a fingerprint, and `Locked`).
A finished account deletion shows `AccountDeleted`.

### 4.2 Tabs

#### Home: `/`

Screen: `Home`.

One notice (an AI app waiting for approval, with none an import waiting for review, or with neither the monthly check-in row when one is due), the rates notice when one is due and the setup checklist, then the net worth hero with its change and trend bars, a link to net worth history, a link to Your accounts and a pencil that changes what counts in net worth in place.
The same section cards as the website follow (Budget, Cards and loans, Savings, Pension, Mortgage and Self Assessment), shown, hidden and reordered in "Choose what shows here", with the choice shared with the website.
Cards and loans, Mortgage, Savings and Pension draw the website's small graph, with its estimate. With Hide amounts on, there is no graph and none of its estimate.
The Log work row (opening Work log and invoicing at its add sheet) comes last, for anyone self-employed or with Self Assessment on.
A new account goes to onboarding first.

#### Accounts: `/accounts`

Screen: `Accounts`.

The total of the accounts listed with Home's trend bars from the first check-in (a tap names a month's figure) and what it leaves out, **Add account**, the way to net worth history and the check-in, then what you own, what you owe, children's savings and what is not counted, each row opening the account's page.

#### Budget: `/budget`

Screen: `Budget`.

Web's Budget page: left over, money in, going out (spending only) and saved (only with savings rows), saved figures not in the budget yet, where the money goes, breathing room with a pencil for what it counts (essential spending, accounts drawn on, income kept) and "Your target" (as web, behind the `breathingRoomTarget` area, off by default), the what-if zone (nothing saved or sent) and the debt help line.
**Edit budget** adds, changes and deletes entries, joint and linked ones too, links an entry to a saved figure or an account, and adds or removes the person's own categories; the setup wizard starts a first budget.
Both hold **Costs for children** (`ChildCosts`), as on web.
**Entries with dates** (22 December 2026): as on web, an entry can have a first month, a last month and new amounts from later months, set in its form while the `budgetDates` rollout area is on.
The page lists what changes next, the entries coming up and those that have ended (`DatedBudgetLines`), and moves on to a new month while the app stays open.
**Yearly and one-off bills** (24 December 2026): as on web, set in the entry's form while the `yearlyBills` rollout area is on, and listed by `YearlyBills`.
Behind the `helpSignposts` switch (off by default, UK only), web's **Help with living costs** note (`LivingCostsHelp`) sits above the debt help line; its guide opens in the app.
Online, a household member (only while the backend's household switch is on) gets web's Me / Household switch: Household shows the shared costs and shared breathing room (`HouseholdBudget`), and the person's own lines with a share switch each, off by default (E34 C5).

#### Income: `/pay`

Screen: `Pay`.

Web's Income page (Pay until 20 December 2026): the estimated monthly take-home pay with its working, **Where your pay goes** (`PayBar`: one bar of a month's pay before tax with its parts listed under it), **Pay over time** (`PayOverTime`: past pay as a stepped line and a list to add to, change and remove from, online only), the "Change your pay" what-if, and **Edit pay details**, a sheet that saves the facts the estimate needs (pay as a yearly salary, an amount before tax per pay day or an hourly rate, as web) and, when pay changes, asks when it began or that a mistake was put right.
For hourly pay, web's hours log (`HoursLog`, online only), which says "Hours logged." or "Hours removed." once a save or remove goes through.
In the UK, web's closed **Child Benefit** section (`ChildBenefit`).
The what-if's link opens the pay rise calculator with the saved pay.

#### More: `/more`

Screen: `More`.

Every page the person can open, the ones on the tab bar included, as an icon tile over its name, in the groups of web's All features grid: Everyday (Home, Accounts, and an area left with one page), Income, Savings and retirement, Debt and borrowing with Mortgage estimates, Tools and guides, and Your account (Profile, with the person's own picture once they have one, Settings, and the phone's own Imports, which says how many wait for review). Web leaves Profile and Settings to its profile menu.
Three tiles to a row on most phones, two on the narrowest, and fewer as the text grows.
A page whose area is not open yet is left out, where the website marks it "Coming soon" (both app stores refuse unfinished parts).
Somebody on Flump Plus has a **Plus** tag under Profile (behind `appColours`). While the `helpCentre` flag is on, a search box above the grid opens `/search`. Under the grid: the colour theme, Send feedback (opens `/feedback`), Sign out and the app's version.

### 4.3 Pages and flows

#### `/onboarding`

Screen: `Onboarding`.

Web's four steps (income, housing and spending, savings and debt, review) with a running take-home estimate, Save and exit, and Finish, which saves the profile, starting accounts and budget lines.
After Save and exit the app opens as normal, as on web, with a "Finish setting up" row on Home in place of its checklist while nothing has been added.
With the `aiSetUp` switch on, a choice of two ways to set up comes first: the questions, or `/ai-set-up`'s screens with a last step for what the file left out.
Needs a connection.

#### `/ai-set-up`

Screen: `AiSetUpLater`, `AiSetUp`. Behind the `aiSetUp` switch, open to testers only from 25 December 2026.

Bringing figures in with an AI app once set-up is finished, opened from a row on Home that "Not now" puts away. Pick the app, get Flump Plus if needed, pick what it may read, connect and approve it, send it the file, then check the figures. Nothing is approved or saved without a press.
No price shows until "See plans" is pressed. A build that cannot sell Plus offers this only to someone who has it.
Needs a connection.

#### `/check-in`

Screen: `CheckIn`, `CheckInDone`.

The monthly check-in: one card per account with Update or No change, a one-press keep for the rest, then the summary.
Online, a household member (behind the household switch) can match a joint account to one shared with them, as on web, and use its balance for the month.

#### `/accounts/:id`, `/accounts/:id/edit`, `/accounts/new`

Screen: `AccountDetail`, `AccountForm`.

One account's balance, joint whole and share, **Update balance** and **Edit** together, its saved details as web's, balance history chart and every month (open from the start); add, edit and delete with web's fields and rules (a mortgage can add the home's value with it).
A savings or investment account's goals, with add, change and remove; goals saved earlier on other types can be changed or removed.
**Close account** and **Reopen account** as on web, with a connection only, and the Accounts tab lists the closed ones under the open ones, each with **Reopen**.

#### `/accounts/history`

Screen: `NetWorthHistory`.

Net worth history: net worth with its latest change beside it, the chart, every month, each account's change, the next check-in date, **Download spreadsheet** (web's CSV, made on the phone and handed to the share sheet) and **Add earlier months** on one row and, from three recorded months, where your money is held as a small line chart for each kind, then **Show details**, one drawer with each account's change, debts over time in the same charts (each with its latest total, working and months), and recorded against estimate (a start month, the difference with its working, both lines and every month). **Add earlier months** opens a sheet with a month, a year and each account's balance then; a box with nothing recorded starts empty with the last figure beside it, and only what was typed or already recorded is saved; it stays open after a save and moves to the month before (or after, when working forwards) until **Done**; a balance recorded for that month on another device since is never replaced without asking; offline the month is kept on the phone and sent on reconnect.

#### `/accounts/your-year`

Screen: `YourYear`.

Your year, as web's `/app/accounts/your-year` and closed by the same flag: **Choose what shows here** (opened in place, under the page's description), the year picker, the year's change, net worth by month, what is owned and owed by month, each account and the years side by side. Opened from Net worth history.

#### `/page/yearPlan`

Screen: `YearPlan`.

Year plan and Money in and out, as web's `/app/year-plan` and closed by the same flags: the estimate, the start month, how yearly bills count, a row a month that opens to its entries, then the year by group, then Goals in order. Opened from a row on the Budget tab, or from More. "Things you could try" is last, as on web, while the `plans` flag is on. Offline it shows the saved figures and neither the start month nor the goal order can be saved. **Hide amounts** covers every figure and bar here.

#### `/plan-a-change`

Screens: `PlanAChange` and `PlanEditor`.

As web's `/app/plan-a-change` and closed by the same flag. Opened from a row on the Budget tab, or from More. "Plan next year" is the first way to start while the `nextYearPlan` flag is on, and the Year plan opens it too. Offline, saved plans can be read and tried; saving, using and deleting need a connection. "Your next few years" is last, as on web; offline it says that savings goals did not load. **Hide amounts** covers every figure here.

#### `/page/tax`, `/self-assessment/:source`

Screen: `SelfAssessment`, `SelfAssessmentSource`.

Self Assessment, off until switched on: the tax year, the estimated bill with "How the estimate is worked out" opening its workings and payment dates in a sheet, the income sources, the Making Tax Digital line and records by source; each source page adds, edits and deletes records, marks those with a receipt, filters by type or to the expenses with no receipt, and searches a list over eight, keeping the rest behind **Show all**.
The payment dates show payments on account or paying **All at once**. **Figures to check** offers interest worked out from mortgages and savings accounts, with a mortgage's rate dates. **Year by year** sets the tax years side by side. A year's records can be copied into another year or deleted, a record can be linked to its account, and each self-employed or rental page compares expenses with the allowance.
Not kept on the phone, so it needs a connection.
"Pension payment you make yourself" in the add menu, with the same form, figures and relief as the website, under the income sources.
While the `taxPot` rollout flag is on (UK only), the same "Tax pot" card as the website, under the bill.

#### `/page/savings`, `/page/pension`

Screen: `Savings`, `Pension`.

Web's Savings page (total savings, the strip, your savings over time, accounts, children's savings in their own list, your goals, how your savings could grow and the time to a target, always in view) and Pension page (total in your pots, going in each month, your pots over time, details, UK pension rules, the contribution what-if for take-home pay and the pot, and the £100,000 line when it applies).

#### `/page/retirement`

Screen: `Retirement`.

Web's Retirement page ("Your retirement"): the yearly income estimate with its prompts, the strip of four, the what-if, the rule drawers, the MoneyHelper line and the plan details form. The line and row saying when pensions join, for a retirement age before the minimum pension age, and the "Show figures" choice of a year or a month (`retirementMonthly`, off), and "Lower pay before retirement" (`retirementLowerPay`, off), and "Spending that changes with age" (`retirementSpendingByAge`, off), and the Lifetime ISA lines (the bonus behind `retirementLifetimeIsa`, off), and "Final salary or career average pensions" (`retirementFinalSalary`, off), are the same as web's. Offline without kept edits, the read-only plan details list the changes.
Online, a household member (only while the backend's household switch is on) gets web's Me / Household switch: Household shows each shared estimate, the first one's own income until both have retired, the combined figure against the household target (set or cleared here) and the person's own "Share my retirement estimate" switch, off by default (E34 C7).

#### `/page/debt`, `/page/mortgage`

Screen: `Debt`, `Mortgage`.

Cards and loans (the cards and loans total, the strip, what you owe over time, your debts, the pay extra what-if, the debt help line) and Mortgage (Residential and Buy to let tabs, the hero, the strip, the fixed rate line, the equity bar, your balance over time, details, **Your recorded balances** once the shown mortgage has two recorded months (against the schedule, equity and savings, each with its working and months, closed as on web) and the what-if).

#### `/page/mortgage-estimates`

Screen: `MortgageEstimates`.

Web's Mortgage estimates: left each month before housing with its strip and details, then the loan, income multiple and rate change tools and a stamp duty estimate, none of them saved or sent.
Opened from Mortgage, Savings and its tile in More.

#### `/page/connectAi`

Screen: `ConnectAi`.

Connect AI, in the same three steps as web: What AI can use (one switch, with the detail in a sheet), `AiAppSetup` (pick an AI app for its own steps), and Connected apps. The steps, connected apps and the summary open and close. While an app waits, its approval request (`WaitingAppRequest`) heads the screen. Then any tokens made before 24 December 2026, to disconnect them, the Imports section, first on the screen (once an app is approved or while an import waits; it opens the phone's own list), and copying a summary for an AI assistant.
Never cached offline.

#### `/search`

Screen: `Search`.

Opened from the box at the top of More and from Search in the tablet side menu, while the `helpCentre` flag is on.
Finds pages, settings, calculators, help answers and, where UK rules apply, money guides as the person types, on the phone itself: what is typed is not sent.
A business someone already has is found here too, though More leaves it to the switch at the top.
Before typing it lists the last three pages the person was on and three help answers to start with.
When nothing matches it offers the help topics and Send feedback.

#### `/help/:id`, `/help/topic/:topic`

Screen: `HelpAnswer`, `HelpTopic`.

A help article's short answer and phone steps, a button to the page it is about and related answers, or the answers in one topic.
"Read the full article on our website" shows only once the help centre and everything the article needs are open to everyone.

#### `/feedback`

Screen: `SendFeedback`, `SendFeedbackForm`.

Web's Send feedback form, opened from More, or from Search when nothing matches, with the words already in the message: what it is about (bug, problem or idea), the message (up to 4,000 characters) and the note to leave out account numbers and amounts.
Sends `POST /feedback` with the source `mobile.more` or `mobile.search`, the app version and `ios` or `android`, one Idempotency-Key per draft.
A failed send keeps the words; offline nothing is sent or queued, and it says so.

#### `/page/tools`, `/calculators/:slug`

Screen: `Calculators`, `Calculator`.

The eleven calculators signed in, in the same four sections as signed out, with the same tools as web's `/tools`; nothing they need is read, and nothing typed is saved or sent, so they work offline.
Online, the pay rise calculator also asks whose saved income is higher in the household (`GET /household/child-benefit-charge`, behind the backend's household switch) and says whose the Child Benefit charge is, as web's does.
Under Include Child Benefit it also holds the person's own "Compare my income for the Child Benefit charge" switch (`POST /household/income-comparison-sharing`), which web has in Settings (UK rules and one currency only, as there).
The childcare calculator's "Add to budget" opens Budget's add sheet filled in, to check and save.

#### `/settings` and its pages

Screen: `Settings`, `SettingsProfile`, `SettingsPhone`, `SettingsWidgets`, `SettingsSecurity`, `ChangePin`, `SettingsPlan`, `DataSettings`, `ResetFinancialData`, `DeleteAccount`.

Profile and Settings are tabs above the title (25 December 2026, as on web), except beside a tablet's side menu, which has a row or an icon for each. One takes the other's place, so Back leaves both. On a wide page the Settings list shows Preferences beside it first.

Profile (picture, chosen from the phone's photos or deleted while online and shown on More, name, year of birth, and sign-in email with **Change email** on its own page, `ChangeEmail`, and a **Security** row: **App lock** with **Change PIN**, which offers Face ID or a fingerprint with the new PIN, and Change password, which opens the website), Preferences (Full view or Clear view while its area is on, the app's colour while `appColours` and `plus` are on, net worth switches, check-in day, date reminders while their area is on, phone tabs, quick actions), What you use (every feature a person can switch on and off, in web's three groups), This phone (theme and **Hide amounts**), Plan (only while the `plus` area is on: **Your plan**, Flump or Flump Plus and the date it runs to, and the plan for two under it (`PlusForTwoSection`: make and share a link, remove the other person, leave, or paste a link somebody gave you; buying for two is in "See plans"; new plans and links need `plusForTwo`)), Data (who has view-only access, until when and the days they looked, with **Stop access** in one press, shown online while the `viewAccess` flag is on, access was given or the list could not be read, and giving or changing it opens the website; download your data through the share sheet, delete your financial data with the phrase RESET, delete your account with the phrase DELETE, the AI answers switch while the `ask` flag is on, and the legal pages), Household (only for someone in a household: who it is with, Leave household, and the accounts they share, each with Stop sharing).

**Date reminders** (Preferences; `dateReminders` rollout area, Off by default; phone only): notifications made on the phone itself, at 9am or later, before a date already saved in Flump.
Each kind has its own switch, off until turned on, and a time before (1 or 2 weeks, 1, 3 or 6 months; 1 month to start with): when a fixed mortgage rate ends, when a card's 0% deal ends, and the Self Assessment payment dates of 31 January and 31 July (UK only, while the Self Assessment section is on), and the dates a business has to meet (while Business is on and the business has a name; with no connection the switch shows only when it is already on, so that it can be turned off).
Under a switch that is on, each date ahead shows with the day its reminder comes, or says that day has passed.
A notification names the kind of date and the date, never an account, a lender or an amount, and opens Mortgage, Debt, Self Assessment or the business's Dates. A business date's own name is left out too.
Each date is reminded of once for the time chosen; a changed or deleted date moves or cancels its reminder the next time the app reads the accounts and the business.
Sign-out, deleting the account and a financial data reset cancel them all.

### 4.4 App-wide behaviour on the phone

- **Hide amounts**: a switch on this phone, off by default, that draws a mask in place of every amount on Home, Clear view and the Accounts list, and with them whether a figure is below zero (the labels, colours and test ids that would say so are neutral too).
  Other pages still show their figures.
- **Quick add widget** (22 December 2026): a home screen widget with a button for each of the person's quick actions, up to four (one on the small iPhone size), that shows no figures.
  Each button opens that form in the app (`flump://quick/<key>`), after sign-in and App lock like any link.
  Signed out, or with no quick actions, it only opens Flump.
  Status: Closed twice over: the `homeWidget` rollout flag is off, and a build holds the widget only when made with `EXPO_PUBLIC_HOME_WIDGETS=on`, because a flag cannot hide it from the phone's own widget list.
  Tried on simulators, 23 December 2026; not yet on a real phone.
- **Figure widgets** (23 December 2026): four more home screen widgets, closed and built in as Quick add is.
  One figure (breathing room, net worth, left over or short each month, or what you owe), Work timer (since when it has run), Savings goal (saved towards one goal) and Overview (two figures, the next check-in and two quick actions).
  Figures are off until switched on in Settings, This phone, Home screen, which also holds each widget's choices and a preview.
  While Hide amounts is on they say "Hidden", written the moment it goes on; Overview keeps its check-in date and buttons.
  A goal's name and a client's name each have their own switch, off at first.
  They show the pages' own figures with the day they were read ("Updated 22 Dec"), renewed whenever the signed-in app reads them; Start and Stop on the timer open the Work log.
  Sign-out, session end, deletion and a financial reset put every widget back to "Off" and forget the choices.
  On iPhone, what is the person's is marked to be covered while the phone is locked.
  A net worth that leaves something out says "Not everything counted"; a figure that needs a page to explain it says "In Flump".
  Must not open before the gate in `docs/legal/legal-pages-review.md`, Follow-ups for engineering.
  A widget's press, like a tapped reminder, first closes a form left open with nothing typed in it; one with something typed stays, and the page opens once the person is done with it.
  At large text sizes words stop growing where they would no longer fit, and the timer keeps its time and button over its name and note, and Android's Overview leaves out the next check-in; the smallest sizes can still cut a long figure.
  On Android the colours follow the phone's light or dark theme when Flump is opened or left, or within about an hour.
  Tried on simulators, 23 December 2026; not yet on a real phone.
- **App lock**: always on for everyone signed in, with no switch, as in a bank's app (23 December 2026).
  Flump has a 6 digit PIN of its own, chosen (twice) after each sign-in, before anything else shows; on a phone with Face ID, Touch ID or a strong Android fingerprint or face set up, Flump then offers to use that too (25 December 2026).
  It asks for one of them on a cold start and after 60 seconds away. The phone's prompt comes up by itself, "Use PIN" goes back to the PIN, and the phone's own passcode never opens Flump.
  After 5 wrong PINs in a row, only the face or fingerprint, or signing in again, opens it. "Forgotten your PIN?" signs in again as the same person and then chooses a new one.
  PINs with one digit repeated or six in a row are refused. **Change PIN** (Profile, Security) takes the current PIN first and works offline, and offers the face or fingerprint again where it is not in use. Security has no switch for it (26 December 2026).
  Someone signed in before the PIN existed signs in once more to choose one.
  On iOS the switcher snapshot is always covered.
  On Android, screenshots and the recents card are blocked while someone is signed in.
- **Offline reading**: restored without a connection, most pages show the saved figures with their age. Self Assessment, Connect AI and onboarding need a connection.
- **Offline edits** (11 December 2026): offline, changes to budget entries (add and change), accounts (the quick balance update and the edit form), pay and profile details (Income, Profile and the Pension details form), the retirement plan (only the fields changed), work log entries (add and change, the list itself kept for offline reading) and the monthly check-in (each month's answers kept as one change, each account's balance merged on its own) are kept sealed on the phone, marked "Not sent yet" (on Income, Pension and Retirement under the hero), and sent in the order made once Flump answers.
  The same happens online when Flump cannot be reached though the network is up (no answer, a timeout, or a 502, 503 or 504 from the gateway): the save is kept, not refused, and sent once Flump answers a read again; an add goes again under its first key and a change with its If-Match, so neither is saved twice.
  An answer from Flump itself (a 4xx or a 500) is not kept.
  Once a change from this phone lands, the changes kept behind it that set the same value (a quick balance update, then that month's check-in) count what it landed as Flump's, so only a change from another device counts as one.
  A row changed on another device too is merged field by field; only the same field changed both ways counts in "Changes to check" above the page, whose Choose now sheet lists each one with both values and a choice.
  Deletes, new accounts, invoices, invoicing settings, Self Assessment, goals and the other pages still need a connection.
  Signing out says how many changes would be lost.
- **Tablets** (11 December 2026): one app for phones and tablets.
  Phones stay in portrait; on an iPad or Android tablet (smallest width 600 dp or more) the app turns with the device, and every page keeps one column of at most 720 points (dp on Android) in the middle with the page title lined up over it, measured from the page's own width so Split View windows and sheets keep the phone gutter.
  From 600 points wide (less the side safe areas, so a narrow Split View window keeps the phone layout) a sidebar 264 points wide replaces the tab bar, More, the header menu button and the floating plus.
  Top to bottom it shows the Flump logo and name; Add, which opens the same menu the plus does for the page in view (its own actions, then the person's quick actions; none offline, while typing or where the plus would not show); Search, while the `helpCentre` flag is on; Home; every page the person has switched on, in web's groups and names (a group left with one page is one row; one group is open at a time, the one holding the current page until another is opened); then Accounts, Tools and guides (Calculators, Money guides, Where to get help with money), Settings, the colour theme switch, the Profile row with the person's name, Send feedback and Sign out.
  Connect AI and Add or remove features open from Settings, and mark it (23 December 2026).
  A button beside the name collapses it to a strip of icons 72 points wide and opens it again (owner, 25 December 2026): one icon for each area, which opens its first page, and one for each page outside an area, Imports only while one waits, with the names for screen readers and no theme switch. The row of page tabs then shows above the title, for Tools and guides too.
  It starts collapsed in a window held upright and open in one on its side, and each choice is remembered on the device. In Settings it collapses by itself; opening it there is not remembered.
  Accounts, Tools and guides and Settings scroll at the end of the list; the theme switch, Profile, Send feedback and Sign out stay pinned below it so they stay in view when groups open (17 December 2026; the theme switch since 22 December 2026, as the list's fading foot cut it in half).
  While more of the list is below, its foot fades into the sidebar over the last 48 points above the pinned rows (the last 16 solid, so a row cut at the edge never shows as a strip), so a row cut at the edge reads as the list going on; scrolled to the end, the fade goes.
  Where the other rows do not all fit above that pinned block with the groups folded (most tablets on their side, or large text), it drops to the end of the scroll list, so the whole sidebar scrolls together (24 December 2026).
  The current page is marked and announced as selected, and a closed group holding it is marked in its place.
  A tap on the current row does nothing on that page itself and goes back to it from a page under it (an account, net worth history, a Settings page, a calculator, Mortgage estimates).
  More is not shown beside the sidebar: a link to it, or More open as the window widens, goes to Home.
  The sidebar stays while pages are pushed, steps aside for onboarding and the check-in, and every page it lists opens as its own tab.
  The sidebar grows with the text size, so its names never break inside a word (528 points at 200% text), and the window keeps it only while the pages still have the 336 points beside it that a 600 point window leaves at the default size: at 200% text from 864 points wide, so an iPad mini in portrait keeps the tab bar (16 December 2026).
  Turning the device or resizing a Split View window switches between the sidebar and the tab bar live, keeping the page open as it is (a page not on the phone's bar stays in place with no tab selected, until the person leaves it).
  Wide pages (tablet plan, piece 3, 12 December 2026): a page may run wide, up to web's 1,200 point main column, once its own width is 840 points or more (under 840, and always in a sheet, it keeps the one column).
  Calculators does so: its four sections sit two across.
  Home does too: the net worth trend bars sit beside the figure at the end of the hero, larger (up to 112 points high), with a tap on a bar still naming its month under them, and the check-in and Log work rows sit side by side (one alone takes the row); the setup checklist stays full width above them.
  At large text, where the hero has no room for both, the bars go back under the figure.
  A strip of three or four figures on a wide page sits in one row, as web's, unless the text is large.
  The page title, the saved figures notice and Changes to check line up with the wide column.
  Budget, Income, Cards and loans and Savings run wide too: on Budget the setup wizard keeps to 720 in the middle; on Savings the goals sit two across, as web's goal list; the saved figures, lists and details stay full width as on web.
  Each page's what-if puts its inputs beside its outcome (the runway, Change your pay, Pay extra, and the savings forecast and deposit), and a typed figure, a focused field or an open drawer stays as the tablet turns across 840.
  Mortgage and Mortgage estimates run wide too (15 December 2026): Your details sit two across and the cost details three across, as web's lists; the partial state's card keeps to 720 as web's prompt; the overpayment tool puts its extra in 4 twelfths beside the outcome, and the rate change tool, the two estimate tools and the stamp duty estimate put their inputs in 5 twelfths beside the outcome (web's stamp duty panel does not split yet).
  On a phone the estimate tools still lead with the outcome above their inputs; the tool chosen, a typed figure and an open section stay as the tablet turns.
  Pension, Retirement, Self Assessment and its income source pages run wide too: Pension's what-if puts the contribution in 4 twelfths beside the take-home outcome, and its details form sets its three fields three across with the two switches under them (web's edit grid); Retirement's what-if puts its inputs in 5 twelfths beside its outcome, Pot each year grows with that column (a quarter of its width, 120 to 200 points), and while a typed figure is out of bounds the outcome's column says the estimate cannot be worked out for these figures, as web's empty prompt; on Self Assessment the workings open in a sheet, one column at any width as web's dialog.
  A typed figure, the form and an open drawer stay as the tablet turns.
  Invoicing runs wide too: its four figures sit in one row (web's strip of four; they stack at 150% text and more), each invoice's totals sit four across with the label over the figure (web's totals grid), and the invoicing settings sit three across (web's form grid); the sections, the work log and the invoices keep web's one column, and the sheets keep theirs.
  Accounts runs wide too (16 December 2026): the account groups sit two across, 32 points apart, as web's (What you own and What you owe side by side; a lone last group keeps its column), and an open total working stays open as the tablet turns; the hero, its links and the check-in stay full width above.
  Net worth history runs wide as web's page, its chart growing with the width on a wide page (a quarter of it, up to 200 points high).
  Each calculator (signed in or out) is laid out as web's tool page: the line across the top, then the inputs with their own drawers in 5 twelfths beside the outcome, the drawers that explain it and the projection notice; the outcome is not held at the top there, as it is on a phone.
  The section chosen, typed figures and open drawers stay as the tablet turns.
  A what-if zone on a wide page puts its inputs beside its outcome (web's simulator split, 5 to 7), with reset and the projection notice full width below.
  Error, empty and loading states keep the one column's width from the start of a wide page.
  An account page, its edit form, the add form or net worth history opened from Home, Savings, Pension, Cards and loans or Mortgage stays under that page in the sidebar; opened from Accounts or by a link, it is under Accounts.
  Words that name the device (sign-out, offline changes, Settings hints, app lock) say "this iPad" on an iPad and "this device" on a large Android screen (a tablet, an unfolded foldable, a Chromebook or a desktop window), where a phone says "this phone"; the Settings page for choices kept on the device is "This iPad" or "This device" there too (16 December 2026), and Phone tabs keeps its name.
  On a tablet the sign-in card, its legal links and the terms screen sit in the middle of the column.
  Settings is list and detail from 840 points wide (tablet plan, piece 3, PR F, as web's settings page shows one tab beside its tab list): the list sits on the left, 320 points wide, and the picked page (Preferences, What you use, This iPad or This device, Data, or Household for someone in one) fills the rest under its title, each scrolling on its own.
  Preferences shows until a row is picked, then the last one picked; the picked row is marked and announced as selected, and the path stays `/settings`.
  Connect AI, and the pages a pane opens (delete your account, delete your financial data, Connect AI), still open on their own pages, with Back to the list and the same pane.
  A link to `/settings/<page>` opens that page on its own as before.
  Picking a row moves screen-reader focus to the new page's heading, so the change is announced.
  Picking another row drops unsaved edits in the pane left.
  A field low in a pane scrolls above the keyboard.
  Turned or resized under 840 with a page picked, that page opens on its own so the person stays on it, with Back to the list; a value typed there and not yet saved is drawn afresh and not carried over.
  Narrowing while a page opened from a pane (delete your account, delete your financial data, Connect AI) is on top leaves that page on top, and Back goes to the list.
  Phones and windows under 840 keep the list that opens each page.
  Wider charts are planned.
- **Not on the phone yet**: inviting to a household, starting to share an account with it or including its past balances (stopping is on the phone), and the AI connection's setup page open the website or are not offered.

---

## 5. App-wide behaviour

- **What is on (`packages/api-contract/src/domains/areas.ts`)**: one list for web and phone of the pages, the switches, what is on by default and where every rollout area belongs (always there, its own switch, part of another area, or a setting of its own). A new rollout area does not compile until it has its line there.
- **Navigation (`navConfig.ts`)**: Single navigation source for the top bar, the tablet side menu, the All features grid and the phone bottom bar (`Budget`, a group with `Group expenses` once that area is open to the person and they have switched it on in Settings, never marked "Coming soon" (`onlyOnceOpen`), `Income` -> `Income` + opt-in `Self Assessment` + `Work log and invoicing` (invoicing switch on) + `Business` (open to the person and switched on, `onlyOnceOpen`), `Savings and retirement` -> `Savings` + `Pension` + `Retirement`, `Debt and borrowing` -> `Cards and loans` + `Mortgage` + `Mortgage estimates`), plus the pages outside an area (`Accounts`, `Tools and guides` -> `Calculators` + `Money guides` + `Where to get help with money`, `Settings`; `Connect AI` and `Add or remove features` are opened from Settings, not the menus) and the phone bottom bar tabs (`Home`, three tabs chosen in Settings, `Work log` among them for people who work for themselves, `More`; by default `Budget`, `Income`, `Savings`, which the mobile app shows until it reads `phoneTabs`).
  Accounts is not a menu area (owner, 12 December 2026): it is the data every area reads and writes, reached from the top bar's `Accounts` link (from 1024px, `AccountsLink`), the side menu, the All features grid and the mobile app's More; anyone can still pick it as a phone tab.
  From 768px to 1023px a side menu stays beside the page (`SideMenu`, owner, 23 December 2026): Home and every page, one area open at a time, then Accounts, Tools and guides, Settings, Profile and Sign out. Its first row collapses it to a strip of icons, remembered on the device: one for each area, which opens the area's first page, and one for each page outside an area, each named at once on hover and focus (owner, 25 December 2026). While it is collapsed, the row of page tabs (`AreaPages`) shows above the page, for Tools and guides too.
  Below 768px the bottom bar's More and the menu button, left of the logo, open the All features grid, which lists every page but Profile and Settings: those two are in the profile menu, at every width. The grid has a card for each area, one for Imports while any waits for review, then a footer with Security, Send feedback and, from 768px, Data and export. Signed out, the menu button opens a drawer with Home, Calculators, Money guides, Sign in and Sign up.
  From 1024px every area is in the top bar, its pages are in a row of tabs under it, and an All features button opens the grid.
  The mobile app mirrors the same groups (section 4).
  `Mortgage estimates` is always on (`alwaysOn`), so Debt and borrowing is always in the navigation; it is a tile in the mobile app's More, and the tablet sidebar does not list it yet.
  The avatar links to Profile, and hovering it (or a first tap, or the arrow button beside it) opens a menu of Profile, Settings and Sign out (owner, 25 December 2026). Profile and Settings share a row of tabs under the top bar at every width.
  `/app/invoicing` is under Income for people self-employed or with Self Assessment on, and Home's Log work opens its add form.
- **Rollout flags (`root-features.server.ts`, `area-gate.server.ts`, `utils/rollout.ts`)**: The root loader reads `GET /features` (the areas open to this person, kept 30 s per session) as `features`.
  A page the person chose whose area is closed stays in the menus and the All features grid marked "Coming soon" (owner choice, 16 Dec 2026; hiding them is the fallback); the phone bar, quick actions, the Settings pickers and Home's sections show a page only when its area is open.
  The choice is kept while an area is closed.
  `areaGate` answers a page of a closed area before loaders run with a 404 that names the area, and the error page then says "<Area> is coming soon" instead of "We cannot find that page"; the backend refuses that area's routes too.
  With the flags unknown every area counts as open.
  Onboarding follows them too (`onboardingSteps`, `withoutClosedAreaAnswers` in `@flump/finance-engine/onboarding`): an answer whose area is closed is not asked or saved (home value and mortgage feed Mortgage; savings, pension and debt their own areas; housing cost and other spending feed Budget), and a step with no open answer is left out.
  Home offers no link into a closed area (its net worth prompt and empty state point to Budget while Accounts is closed).
  The phone app reads the same list (`apps/mobile/src/data/features.ts`, kept in the sealed offline cache as an optional read; unknown means every area open): its tabs, quick actions and the Preferences pickers follow it, More and the tablet sidebar leave a chosen closed page out, unlike web (both app stores refuse unfinished parts; an old link still opens a page that says it is coming soon), and a queued change refused because its area is closed (404 `feature_disabled`, `isAreaClosed` in `@flump/api-client`) waits in the outbox instead of being dropped as gone.
  The tab bar and setup wait for the first read so a closed tab or step never flashes in.
  Phone setup follows the same engine rules as web, Home offers no way into a closed area (Accounts and history links, Add an account, the check-in row, setup checklist steps), and a `flump://page/<key>` link into a closed area says the area is coming soon, in web's words.
  Every area is open today.
  The admins (`BETA_ADMIN_USER_IDS`) set each area's state and keep its review records (the seven gate steps, in `feature_reviews`) through `features/admin` (the web page `/app/features`), which answers anyone else as an unknown route; the gate is advisory, so the server never refuses a state change for a missing step.
  `GET /features/public` needs no sign-in and lists only the areas on for everyone whose older switch is open to all, for the marketing site.
- **Country and the areas it opens (owner, 21 December 2026)**: each person has one country (`country` on the profile, `COUNTRIES` in `@flump/api-contract`), and their currency follows from it (GB is GBP, IE is EUR; one currency per person; their own amounts are never converted, and only a household in two currencies converts what is shared).
  Everyone is GB until the owner opens another country with `OPEN_COUNTRIES`; a profile save refuses a country that is not open and a currency that is not the country's, and Settings never resends either.
  Outside the UK the backend closes the areas built on UK rules (`UK_ONLY_FEATURES`: Calculators, Mortgage estimates, Pension, Retirement plan, Self Assessment, Parental leave pay, Fill in from a receipt, Connected banks, Help with living costs, Tax pot, and AI questions until the eval, the solicitor view and the DPIA cover the country; never Flump Plus, whose closed state lifts the free limits) in `GET /features` and on their routes, whatever their rollout state; their data is kept.
  Outside the UK the budget wizard does not offer council tax, and "Overpay or save" offers no UK tax rates and shows savings interest before tax.
  The UK parts of shared areas are left out too, on the website, the phone and the AI tools (`usesUkRules(country)`; `useUkRules()` in the apps): take-home pay is typed, never worked out, so setup and Income ask no salary, tax region, student loan or pension; no ISA kinds or ISA allowance card, Student Loan type or buy to let kinds when adding an account (a saved one keeps its kind); no UK calculators or MoneyHelper link on Debt, Budget, Savings or Mortgage; no tax rates banner; no tax year or Self Assessment step on the work log; no Self Assessment or landlord switch in the tour and Settings; no tax receipts line on Flump Plus; no tax records or tax code in the Data and Connect AI settings.
  A household gives no retirement estimate for a member outside the UK, and no Child Benefit charge answer when either member is; the choice to share is kept.
  A menu leaves out a page the country does not have, and its address says the page is only for the UK.
  The invoices page offers no way to add a paid invoice to Self Assessment, and the backend refuses it, whenever Self Assessment is closed to the person: here, or anywhere while its area is off.
  What a person saved while in the UK is kept and shows again if they move back.
  Every amount, amount field, chart and sentence on web, phone and the AI connection is written in the person's own currency (`@flump/format`'s display currency), and their accounts are all in it: the backend gives a new account the person's currency, refuses another one, and moves the accounts with the country, amounts unchanged (a connected account keeps the currency its bank reports).
  UK rules keep their figures in pounds.
  Dates stay in UK time until the later steps of the plan land.
  Through Connect AI, a person outside the UK gets no UK figures (21 December 2026): the tax records, tax year position, retirement and hours log tools are not offered, `get_profile_and_plan` leaves out the salary, pension, tax region, student loan and retirement plan answers, and the summary export has no Tax part, no student loan estimate and none of the answers behind them.
  Its set-up prompt, import prompt and data dictionary name none of those either.
  A proposed edit of one of those answers is refused, and the local AI connection is sent none of them.
  The saved answers are kept.
- **Send feedback (`SendFeedbackDialog`; on the phone `SendFeedback`)**: "Send feedback" in the app footer and at the foot of the All features grid opens a dialog (what it is about: bug, problem or idea; the message; a note to leave out account numbers and amounts).
  Once sent, the dialog's title is "Feedback sent" and it thanks the person; opening it again starts a new note.
  It posts to the `/app/send-feedback` resource route, which sends `POST /feedback` with the page key, app version and platform `web` and one Idempotency-Key per draft.
  The mobile app's More row opens the same form at `/feedback` and sends platform `ios` or `android` with the source `mobile.more`, or `mobile.search` from Search.
  The owner reads notes at `/app/feedback`.
  The signed-out footer, error pages and the sign-in callback keep the support mailto.
- **Dark and light themes**: Theme switcher in the marketing and web headers (light, dark or system), and in the mobile app's menu (More on a phone, the sidebar on a tablet) and Settings, This phone.
  The app's header has no theme button since 12 December 2026: its header is one band, with a button row above the title only where there is a button (Back, Pause motion, the phone tabs' menu button). Since 22 December 2026 only that button row stays put: the title and orbs scroll away with the page, and the page's name then shows in the bar. The header keeps its title on a page with no buttons there, on the import lists, on Settings beside its panes on a wide tablet, and while the offline or changes-to-check notice shows.
- **Formatting and numbers**: `tabular-nums` and `en-GB` formatting (`@repo/format`, `useFormatCurrency()`).
- **One home per value (E40) & functionality map (E43)**: Shared figures (net worth, savings balance, ISA allowance used, budget totals, breathing room, debt inputs, tax estimate) come from `loadWorkspacePicture` and `@flump/finance-engine` selectors; when a tax year's rates are not published, surfaces display an explicit refusal notice instead of guessing or carrying forward old figures.
  Every `apps/web`, `apps/marketing` and `apps/mobile` route is mapped in `docs/system/functionality-map/` (`bun run functionality-map` writes a readable overview) and enforced at 100% route coverage in `check:laws`.
- **Flump Plus billing and paywall backend (`plus` rollout flag, dark by default)**: `FEATURE_KEYS` includes `plus` (default `off`).
  The backend exposes `GET /v1/me/entitlements`, `POST /v1/billing/checkout`, `POST /v1/billing/portal`, `POST /v1/webhooks/stripe`, and the admin-only `GET` and `POST /v1/beta/admin/plus` (`BETA_ADMIN_USER_IDS` only; 404 otherwise): the POST grants or deletes a manual Plus entitlement for the caller's own account and records an audit event when changed, and both answer `enabled` (whether that grant exists) with the entitlement.
  The admin grant counts towards Plus only while the user is still in `BETA_ADMIN_USER_IDS`.
  The webhook handles checkout, subscription, invoice, dispute and early fraud warning events; a lost chargeback (`charge.dispute.closed` with status `lost`) ends the grant it paid for and cancels the subscription at once in Stripe.
  The person's data stays, and a grant ended that way is never reactivated.
  While `plus` is on for a caller, bank connect/refresh and Connect AI require active Plus (`403 plus_required`), and free accounts can issue up to 3 invoices per London calendar month and attach up to 20 tax receipts per UK tax year (`403 plan_limit_reached`); while `plus` is off, existing behaviour applies.
  On the web, a refusal shows a short note with a link to `/app/plus` (`PlusPrompt`), never an error: on issuing an invoice, on attaching a receipt (the record saves without it), on Connect AI, and in the accounts action for bank connect and refresh (which has no web screen today).
  Every Plus surface renders nothing while `plus` is off.
- **Look around with an example (`exampleView` rollout flag, Off by default; phone and web)**: `FEATURE_KEYS` includes `exampleView` (default `off`).
  With nobody signed in, the phone reads `GET /features/public`. While it lists `exampleView` and every area an example needs, the sign-in screen offers "Look around with an example", then "Pick an example" (Renting and Mortgage).
  The app's own pages then open filled in from `packages/example`, through an API client that answers from built-in figures and never reaches the network.
  A dark bar that cannot be closed says "Example figures" and leads to Create account. A floating switch, in place of the plus, changes example on the same page and shows that example's figures.
  A form, a setting or anything else that would save opens "This is an example" instead. Connect AI has a menu row and carries a "Flump Plus" tag while `plus` is open.
  On the web, `/example` is "Pick an example" (404 while none is on offer) and the choice is a session cookie, `flump_example`, that holds the example's name. A real session always wins and clears it.
  The web server gives such a visitor a stand-in session only on the pages in `examplePaths.ts`, and every backend call it makes is answered from `packages/example` (`fetchForSession`), so none reaches the backend. A page that is not listed answers as it does for anybody signed out, and a signed-in page that is only a form or a setting shows `/example/not-saved`.
  Connect AI opens at `/app/connect-ai` in an example. Leave the example goes to the marketing site.
- **Receipts from Google Drive (`driveReceipts` rollout flag, Off by default; web only)**: `FEATURE_KEYS` includes `driveReceipts` (default `off`).
  While it is on and the web service has `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_PICKER_API_KEY` and `GOOGLE_CLOUD_PROJECT_NUMBER` (passed by the Self Assessment loaders, never `window.ENV`), the record dialog offers "Choose from Google Drive".
  The browser loads Google Identity Services and the Picker on that press only, asks for the `drive.file` scope only, keeps the token in memory for that one pick, and copies the chosen PNG, JPEG, WebP or PDF in through the same checks and shrinking as a device file.
  The action sends the Drive file id as `X-Receipt-Drive-File-Id` beside the bytes; a plain upload sends none and clears it.
  A saved receipt with a Drive file id shows "Open in Google Drive" in the receipt dialog.
  Flump keeps its own encrypted copy and the backend never calls Google.
  The CSP adds Google's Picker origins only while the three values are set.
- **In-app AI questions backend (`ask` rollout flag, Off by default)**: Switched off for users on 24 December 2026 (owner), with the code kept. It must stay off until the terms and the privacy notice describe it again. `FEATURE_KEYS` includes `ask` (default `off`), and it can turn on only when `ASK_ENABLED` is `true` and `ANTHROPIC_API_KEY` is set.
  Signed-in sessions only (a Connect AI token gets 401).
  `POST /v1/ask` with `{questionId}` answers one of the fixed questions about the person's own figures: `answer` (blocks whose figures are filled in by the server, `saved` and `remaining`), `missing` (the figures it needs are not there yet), `fallback` (`busy`, `limit`, `check_failed`, `refused` or `error`) or `limit_reached` (`resetsOn`); it is 404 while `ask` or the question's own area is off, and 403 `ask_consent_required` until the person opts in.
  `GET /v1/ask/status` gives whether it is on, the opt-in, the month's questions used, the allowance and when it resets.
  `PUT /v1/me/ask-consent` with `{enabled}` opts in (only while `ask` is on) or out; opting out deletes every saved answer.
  The allowance is 3 questions a London month on Flump and 30 on Flump Plus (30 for everyone while `plus` is off), at most 10 questions sent to the model a day, at most 30 asks an hour (`askQuestion` rate limit), and a daily spend cap for everyone (`ASK_DAILY_SPEND_CAP_USD`) that counts a question being answered at its worst-case cost.
  A second click on a question being answered waits for it and gets its saved answer free; each question keeps one saved answer, and a change to the prompts or models asks the model again.
  An answer that fails a check or the second model's review is written once more with a note naming the rule it broke, then checked and reviewed again; if that fails too, or too little of the 30 second model budget is left, the question falls back.
  The repair counts as the same question, and `ask_usage.reason` records it by rule code only.
  A saved answer for the same figures, and a stop for missing figures, cost nothing and do not count.
  Saved answers (`ask_answers`) and the usage log (`ask_usage`, tokens and cost, kept 13 months) are in the data export; a financial data reset deletes the answers and keeps the log.
- **Receipt reading backend (`receiptReading` rollout flag, Off by default, UK only)**: reads a receipt with AI (Claude Haiku 5.5) so a self-employed or rental expense form can be filled in for the person to check and save.
  The flag can turn on only when `RECEIPT_READING_ENABLED` is `true` and `ANTHROPIC_API_KEY` is set, and it works only while Self Assessment is on too.
  Signed-in sessions only (a Connect AI token gets 401).
  `POST /v1/tax-records/read-receipt?source=self-employed|rental` takes a photo or other image as the body (PNG, JPEG or WebP up to 2 MiB; a PDF gets 415) and answers `read` (shop, date, amount, currency and category, each blank when it could not be read), `not_receipt`, or `unread` (`busy`, `limit` or `error`); it is 404 while the area is off and 403 `receipt_reading_consent_required` until the person opts in.
  It saves no expense, file or reading.
  `GET /v1/receipt-reading/status` gives whether it is on and the opt-in, and `PUT /v1/me/receipt-reading-consent` with `{enabled}` opts in (only while it is on) or out.
  At most 40 receipts a person a London day and 3 at once, 40 requests an hour, and a daily spend cap for everyone (`RECEIPT_READING_DAILY_SPEND_CAP_USD`).
  The log (`receipt_reads`: time, outcome and cost, kept 13 months) is in the data export and is kept by a financial data reset.
- **Receipt reading on web (`receiptReading` rollout flag, Off by default)**: while the flag is in the person's rollout list, a new self-employed or rental expense starts with its receipt, and shows "Fill in from receipt" once `GET /v1/receipt-reading/status` says it is open.
  A PDF can be attached but is not read, and a line says so.
  Nothing is sent until that press; the first one shows what is sent and to whom (Turn on and send, or Not now).
  It fills in the name, amount, date and category, makes the record one-off, opens "Category and notes", and says what it filled in and what it could not read; anything the person entered is kept, saving waits until the read ends, and a total in another currency is never put in the pounds field.
  The person checks the form and saves it, with the file attached as any receipt is.
  Editing a saved record, income and other sources do not offer it.
  Settings, Data, Privacy and browser storage has a "Receipt reading" switch on the same opt-in, with what is sent and to whom; it stays while the area is closed for anyone who has it on.
  The `/api` proxy forwards the file as raw bytes on that one route (images only, waiting up to 40 seconds), and the status and opt-in calls.
- **Receipt reading on the phone (same `receiptReading` flag)**: a new self-employed or rental expense starts with its receipt (from the camera, the photos or the files), and "Fill in from receipt" (`ReceiptReader`) works as on web, with the same words and the same rules for what it fills in and keeps (`@flump/copy/receiptReading`).
  Offline the button is disabled.
  Settings, Data has the same "Receipt reading" switch.
  Nothing read is kept on the phone beyond the open form.
- **In-app AI questions on web (`ask` rollout flag, Off by default)**: the page help (the info button) on Budget ends with "Ask about this page" while the `ask` flag is in the person's rollout list, the budget area is on and `GET /v1/ask/status` says AI questions are open.
  It shows two preset ideas questions as plain buttons ("How can I improve my budget?" and "How could I make my budget easier to keep to?"; owner's choice of 20 December 2026, ideas questions only: what a page already works out is explained by its own working) and one line with the month's allowance ("2 of 3 left this month").
  A first press before AI answers are on shows a consent step in the same dialog (what is sent and to whom; Turn on AI answers or Not now), which calls `PUT /v1/me/ask-consent` and then asks.
  While it waits it says "Writing your answer" once to screen readers.
  An answer replaces the questions: Flump's blocks with its own figures in the shared money and percent components, two to four general budgeting ideas framed as options, the footer "Written by AI from your figures.
  These are general ideas, not advice.
  What you change is up to you.", a "What was sent" list of the figures and Ask another.
  A missing figure says what to add with a link to where it is edited; the limit says when the allowance resets (with Flump Plus only while `plus` is on); offline the buttons are disabled with "Needs a connection"; any fallback says no answer was written.
  Settings, Data, Privacy and browser storage has an "AI answers" switch on the same opt-in; turning it off deletes saved answers.
  The `/api` proxy forwards `POST /ask` (waiting up to 40 seconds), `GET /ask/status` and `PUT /me/ask-consent`.
  A "Was this clear?" control waits for a backend endpoint.
- **In-app AI questions on the phone (same `ask` flag, 21 December 2026)**: signed in, the Budget page help sheet ends with the same "Ask about this page" section (`AskSection`, `AskAnswer`; words shared with web from `@flump/api-contract`'s `ask-copy.ts`): the two questions, the allowance line, the consent step, "Writing your answer", the answer with the fixed footer and "What was sent, amounts rounded" behind a toggle, the missing figure line (no link: the help is on Budget), the limit line (no Flump Plus link on the phone), "Needs a connection" with the questions disabled when the connection drops, and the fallback lines.
  Amounts in an answer are drawn as `Money` draws them, so the Hide amounts mask applies wherever that screen hides amounts.
  Settings, Data has the same "AI answers" switch (`AiAnswersSetting`) before the legal pages.
  Nothing is cached on the phone.
