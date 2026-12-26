# Flump App Functionality Overview

Flump is a personal finance and tax planning app for UK users: you type in your own figures (ballpark figures are enough to start) and it shows net worth, what is left over each month, take-home pay, savings, pension, retirement, debt and mortgage figures. This document is a short overview of the modules, how the code is organised and how the pieces connect.

> **Source of truth for routes and features:** the **[Pages & Features Catalog](pages_and_features.md)**, and for every route and section the [functionality map](system/functionality-map/README.md). This overview stays thin, so do not rely on it for feature-level detail. Unknown values are shown as "Not set", never as a default or invented figure.

---

## 1. Core Modules

### 1.1 Home and net worth

- **Net worth**: latest balances across accounts give what you own, what you owe and net worth. Two choices in Settings decide whether property (less its mortgage) and the student loan count; the page says what the figure leaves out.
- **Change and trend**: the change since the last check-in and trend bars on Home; the net worth history page leads with net worth, its latest change beside it, and shows every recorded month, holdings and debts over time, month-by-month changes, and recorded net worth beside an estimate from saved rates.
- **Section summaries**: Home shows a summary for each switched-on area (accounts, budget, cards and loans, savings, pension, mortgage, Self Assessment), which the person can show, hide and order.

### 1.2 Accounts and the monthly check-in

- **Typed-in accounts**: Current, Saving, Investment, Pension, Property, Mortgage, Loan, Credit Card, Overdraft, Student Loan and Owed, in GBP. Joint accounts keep the person's share (shown with Partner mode in Settings), and an account can have a goal.
- **Monthly check-in**: a short walk-through that records each account's month-end balance, on the check-in day the person picks.
- **Bank connections (not offered)**: code for connecting Monzo, Starling and Trading 212 by personal access token sits behind `BANK_CONNECTIONS_ENABLED` and an allowlist of user ids. In production it is off for everyone, the allowlist included, until the bank launch gate passes (`launch-gate.ts`). Connecting by OAuth is not available. No marketing page or feature list offers it, and the security page says Flump does not currently connect to your bank.

### 1.3 Budget

- A planned monthly budget (no live spending from a bank): income, regular spending and savings lines, what is left over or short each month, safe to spend, and breathing room (how long savings would cover essential spending) with a what-if.
- Take-home pay, account contributions and housing details can be linked, so each figure is entered once.

### 1.4 Pay and tax

- **Take-home pay** (always on): an estimate under the UK tax-year rules (Income Tax bands, Personal Allowance, National Insurance, student loan plans, pension and salary sacrifice), for England, Wales and Northern Ireland or Scotland, with a bar that splits each month's pay, a line of pay over time from the changes saved and any earlier pay added, and a what-if for a change in pay, up or down, and what changes in each part. Without a salary and region it shows "Not set".
- **Self Assessment** (opt-in): cash-basis income and expenses by source (self-employed, rental, savings, PAYE) for each tax year (6 April to 5 April), receipts (PDF up to 4 MiB, or an image shrunk in the browser to a 2,000 px long edge and up to 2 MiB; 250 MiB per person; encrypted and stored in object storage, served through `/app/tax/receipts/:id`), payments into the person's own pension or SIPP with the 20% top-up, payments on account, tax year comparison, and an estimated bill covering higher rate relief on those payments, tapered Personal Allowance, Class 4 National Insurance, Section 24 finance cost relief and ownership shares. Flump files nothing with HMRC.
- **Invoicing**: a self-employed work log and invoices at `/app/invoicing`, which can send paid totals to Self Assessment. It sits in the Pay menu (web) and More (phone) for anyone self-employed or with Self Assessment on, and is linked from the Self Assessment self-employed page.
- **Tax-year rules** live in `packages/finance-engine`. Each year carries a sign-off status from its test vectors; 2027/28 is loaded as provisional (announced, not yet law) and never reports as verified. When a year's rates are not published, pages show a notice instead of guessing.

### 1.5 Savings, pension and retirement

- **Savings**: balances, average AER, ISA allowance used this tax year, a 12-month interest estimate, recorded investment returns, and what-ifs for how savings could grow (a low to high range, one point either side of the rate) and time to a target. The former Forecast page is part of Savings (`/app/forecast` redirects there).
- **Pension**: pots, employee and employer contributions, UK pension rules, and a contribution and salary sacrifice what-if showing the change to take-home pay. A self-employed person sees the payments into their own pots and the provider's top-up in place of the employer and rates.
- **Retirement plan**: a target the person sets, an estimate of yearly income in retirement in today's prices from saved pots and the State Pension (pensions counted only from the usual minimum age for taking them), the accounts and budget lines that count, a year-by-year breakdown, and what-ifs.

### 1.6 Debt and mortgage

Savings, Pension, Cards and loans, and Mortgage each draw their balance over time: the months recorded at check-ins, then an estimate for the next 12 months from the figures saved. Mortgage also shows the home's value split into what is owed and equity.

- **Cards and loans**: debts with rates, an estimated debt-free date on minimum payments, and a pay extra model comparing highest rate first with smallest balance first, plus UK debt estimates (when a 0% deal ends, arranged overdraft cost, car finance final payment, student loan outlook).
- **Mortgage**: residential and buy-to-let mortgages with balance, payment, rate, term, loan to value, home equity, fixed-rate alerts, a repayment schedule, and what-ifs for overpayments, a rate change, and overpaying versus saving.
- **Mortgage estimates**: what is left each month before housing, a loan from a monthly payment, a 4 to 4.5 times income range and rate-change estimates. Facts only: nothing says what a person can afford.

### 1.7 Onboarding, settings and households

- A four-step onboarding (Income, Housing, Savings, Review) with Save and exit. Fields start empty unless an onboarding seed carries a value.
- Settings: profile, age and pay, tax region and student loan plans, net worth choices, check-in day, which sections are switched on, Partner mode, sign-in security, AI connections and what AI can use, data download, resetting financial data and deleting the account.
- **Households** (behind a backend switch, off unless switched on): share accounts you choose, one by one, with one other person through an invitation link. Either person can leave at any time, on the web or the phone.

### 1.8 Marketing, calculators and AI access

- **Marketing site** (`apps/marketing`): home, a features index and five area pages, the AI connection page, pricing, security, contact and the legal pages. "Get started" goes to the web app's sign-up page. The AI connection page (`/features/ai-connection`, "Connect AI") is written for people, not developers: it leads with three uses, each with an example (asking about saved figures, setting Flump up from the spreadsheet a person already keeps, and keeping work log entries and draft invoices up to date by describing the work), then what the person controls, then how to get it (choose the AI app in Flump for its own steps, sign in with Flump and approve it in Flump) and the copy-a-summary option. Its technical details stay collapsed and list no tools. It never suggests reading emails, Slack or other messages.
- **Calculators**: eleven public UK calculators at `/tools` on the web app and in the mobile app, signed out or in. The marketing site embeds three of them in short form on its Pay and Debt and borrowing pages.
- **AI connection (MCP, preview)**: an authenticated MCP endpoint at `/mcp` on the backend, built from `packages/mcp`, reached by signing in to Flump from the AI app and approving it on web or phone, which lets it read what the person shares and propose changes for them to review (`write:stage` inside Flump). Tokens made before 24 December 2026 keep the scopes they were made with. It has 25 tools: 22 read tools (among them `list_work_log`, `list_invoices`, `list_budget_entries`, `list_tax_records`, `list_balances`, `list_check_ins`, `list_savings_goals`, `list_hours_log`, `list_business` and `get_profile_and_plan`, and, each only while its area is on for the person, `get_tax_allowances` (the Savings page's panel), `get_year_plan` and `get_year_history` (Your year), and `get_pay_history` once privacy notice 0.26 applies; `get_debt_overview` also reads each debt's paid-off-by month and the monthly payment it takes) and 3 staging tools (`stage_import`, `stage_changes`, `get_import_status`). `stage_changes` proposes adds, edits and deletes of fifteen kinds (work log entries, Self Assessment records, budget entries, draft invoices, invoicing settings, accounts, month-end balances, savings goals, the retirement plan, the profile's financial details, hours log entries on the Pay page, a card's, loan's or mortgage's paid-off-by month, the month's check-in, and a business's costs and payments while the `business` switch is on for the person). The staging prompts include `set-up-from-spreadsheet` (an old spreadsheet's accounts and balances proposed as an import, then its budget, debt details, goals, profile details, hours, tax records and work as changes) and `log-work` (work the person describes proposed as work log entries and, if asked, a draft invoice); both only propose. A change set holds up to 5,000 changes of any kind, at most 100 of them account edits and deletes. Its account type changes and deletes may cover 12,000 months of balance history at most. Nothing is saved until the user ticks and saves the rows at `/app/imports/:id`; deletes and business details changes need a warning confirmed, a saved set can be undone for 30 days (keeping later changes) and an unsaved one expires after 7 days. A person can also discard an unsaved one (`POST /imports/:id/discard`), which an AI app cannot do; the app is then told it was discarded and not to send it again unless asked. It is switched on one account at a time during testing. AI data access (`GET` and `PUT /ai-data-access`, signed-in sessions only) keeps the nine sets of data a person shares with AI (Accounts and net worth, Budget, Debt details, Self Assessment, Work log and invoices, Savings goals, Retirement and pensions, Income and profile details, and Business while its switch is on for the person) and whether personal details are shown. Nothing is shared and details stay hidden by default. Minting a token, the context pack and turning on Ask need at least one set (`409 ai_data_access_required`). `/mcp` reads the settings on each request and lists only the tools of shared sets; `stage_changes` refuses kinds of sets that are off, a figure from a set that is off is left out with a note, and names are anonymised unless personal details are on, whatever the token's scope. The context pack holds only shared sets, each Ask question needs its sets (one that reads the salary also needs Income and profile details, as the AI tools leave the salary and figures from it out without that set), and `/mcp/input` for the local connection needs every set. Settings > Connect AI on web and Connect AI on the phone open with Imports, once an app is approved or while an import waits, then "What AI can use": one switch, "Let AI use my Flump data", which shares every set whose area is open to the person, with names hidden, or nothing. "Choose what AI can use" opens the detail: a switch for each of those sets, with its name and one line on what it covers, and a "Show names and details" switch that asks first when turned on (what is shared, and that client email and postal address, notes and receipts never are). All start off, and each is saved as it changes (a conditional `PUT`; a stale save says the settings changed somewhere else and offers Reload). Until a set is shared, Approve and the summary export are held back with a line pointing to it, and the summary offers its names switch only while names and details are on. Token rows no longer say whether names are shown, since the setting decides. Sign-in connections (OAuth, off unless `MCP_OAUTH_ENABLED=true`, runbook `docs/runbooks/mcp-oauth-workos.md`): Claude and ChatGPT can connect to `/mcp` by sending the person to sign in with WorkOS AuthKit. `/.well-known/oauth-protected-resource` (and the same path ending `/mcp` or `/v1/mcp`) tells them where, and a 401 from `/mcp` names it in `WWW-Authenticate`. The backend accepts an AuthKit access token only with the MCP URL as its audience and refuses AI agent identities, so a web sign-in never works at `/mcp` and an AI app's token never works on the web API. Each app sign-in is a connection, recorded on its first call as waiting for approval: until the person approves it in Flump it reads nothing: `/mcp` answers the handshake so the app shows as connected, offers no tools or data, and says to open Flump, go to Connect AI and approve it (401 only for a token that is invalid, expired or disconnected). Approving (`POST /mcp-connections/:id/approve`, signed-in sessions only) needs at least one shared set (`409 ai_data_access_required`) and records the AI access consent. An approved connection reads, and proposes changes for review like `write:stage`; there is no separate switch for proposing (removed 24 December 2026), and turning AI access off stops both. Scopes a token claims beyond reading are ignored. Rate limits, usage and audit rows are kept per connection, as for a token. `GET /mcp-connections` lists a person's connections and `DELETE /mcp-connections/:id` disconnects every sign-in of that app; a disconnected connection is refused even while AuthKit still issues tokens for it, Flump then ends the person's authorization of that app at WorkOS so that signing in again makes a new connection, a later sign-in from the same app waits for approval again, and a financial data reset disconnects them all. A person can have at most 10 connections not disconnected, 3 from one app, and the optional `MCP_OAUTH_CLIENT_HOSTS` limits which apps may connect. Settings > Connect AI on web and Connect AI on the phone show them under "Connected apps", as step 3: each app's name, when it first connected, when it was last used and whether it is waiting for approval, approved or disconnected, with Approve (a confirm naming the app, what it can read and that what it proposes waits for review) and Disconnect (a confirm). Home shows a notice while an app waits. The list reads again when the window or screen regains focus. Step 2, "Add Flump to your AI app", gives the chosen app's own steps, with the address and what to put in each box. Creating a token left the web and phone apps on 24 December 2026: tokens made earlier stay listed, work until they expire and can be disconnected, and `POST /mcp-tokens` stays on the backend. The feature is called "Connect AI" everywhere: on the phone Connect AI is its own Settings page, as web's tab, with no row under Security. Every name an AI app reads first loses the characters a person cannot see, and a new budget line name stops at 64 characters.

### 1.9 Mobile app

- `apps/mobile` is an Expo app for iOS and Android with the tabs Home, Accounts, Budget, Pay and More, covering the same pages as the web app (Self Assessment, Savings, Pension, Retirement, Cards and loans, Mortgage, Mortgage estimates, Connect AI, Calculators, onboarding, the check-in and Settings). It adds a phone-only choice, Hide amounts, an App lock that is always on (a 6 digit PIN, or Face ID, Touch ID or a fingerprint), and it shows saved figures offline and keeps changes made offline to budget entries, accounts, pay and profile details, the retirement plan, work log entries and the monthly check-in, sending them when it reconnects. Those changes are also kept, not refused, when the network is up but Flump cannot be reached (no answer, a timeout, or a 502, 503 or 504 from the gateway), and sent once Flump answers again. It is one app for phones and tablets, and its words name the device: "this iPad" or "this device" on a tablet where a phone says "this phone". Phones stay in portrait; on an iPad or Android tablet it turns with the device and each page keeps one column of at most 720 points (dp on Android) in the middle, while a wide page (the Calculators list and each calculator, Home, Budget, Pay, Cards and loans, Savings, Pension, Retirement, Mortgage, Mortgage estimates, Self Assessment, Invoicing, Accounts and net worth history) runs up to web's 1,200 point main column from 840 points wide with its cards side by side and, on Home, the trend bars beside the net worth figure (from 600 points wide, more at larger text sizes so the sidebar can grow with the text, a sidebar listing every switched-on page, with Add for the quick actions, replaces the tab bar). From 840 points wide Settings shows its list beside the picked page (Profile until a row is picked), and a page picked there opens on its own page if the window narrows; a value typed in it and not yet saved is not carried over. Turning the iPad while a page opened from that pane covers Settings leaves Back going to the list, not to a page pushed on return. A sidebar place's own page (Settings, Calculators, Profile) has no Back arrow beside the sidebar, and the status bar text follows the theme picked in the app, not only the system's, on every page. See section 4 of the catalog.

---

## 2. Technical Architecture

### 2.1 Monorepo Layout

- `apps/web`: React Router 8 app styled with Panda CSS; the signed-in web app and the public calculators.
- `apps/backend`: NestJS REST API with TypeORM on PostgreSQL; WorkOS JWT verification; `/health` and `/health/ready`.
- `apps/marketing`: public marketing site (Vite and React, server-rendered by Express).
- `apps/mobile`: Expo Router mobile app.
- `apps/e2e`: end-to-end and visual tests.
- `packages/ui`: design system (components, semantic tokens and the calculators).
- `packages/tokens`, `packages/icons`, `packages/format`: design tokens, icons and en-GB number formatting.
- `packages/finance-engine`: UK tax and finance calculations with test vectors.
- `packages/api-contract`, `packages/api-client`: the API's shared schemas and client.
- `packages/banking`: bank provider clients (behind the switch in 1.2).
- `packages/mcp`: MCP server, auth, tools, resources and prompts.
- `packages/business-details`: company details and the legal pages' paths.
- `packages/observability`: safe error reporting settings and scrubbing of private data from error events.

### 2.2 Data Model

- **Account / AccountDetail / AccountGoal**: accounts, monthly balance snapshots and goals; **SnapshotCheckin** records a check-in.
- **BudgetEntry**: planned budget lines.
- **TaxRecord**: Self Assessment ledger entries.
- **WorkLogEntry / Invoice / InvoicingSettings**: invoicing.
- **RetirementPlan**: the retirement plan details.
- **UserProfile**: salary, region, employment type, ownership share, switched-on sections and checklist state; **TermsAcceptance** records agreement to the terms, and **Consent** records AI and bank access being granted and withdrawn.
- **Household / HouseholdMember / HouseholdInvitation**: households (behind their switch).
- **McpToken / ImportBatch / AgentAuditEvent**: AI connection tokens, staged imports and their audit trail.
- **BankConnection / Transaction / BankOauthState**: kept for the switched-off bank connection code.

---

## 3. Integration Points

```mermaid
graph TD
  User -->|Sign in| WorkOS[WorkOS AuthKit]
  User --> Web[apps/web]
  User --> Mobile[apps/mobile]
  User --> Marketing[apps/marketing]
  Web -->|REST, bearer token| Backend[apps/backend]
  Mobile -->|REST, bearer token| Backend
  Agent[AI client] -->|MCP, personal access token or AuthKit sign-in| Backend
  Backend -->|Verify JWT| WorkOS
  Backend -->|TypeORM| DB[(PostgreSQL)]
  Backend -.->|Switched off for most accounts| Banks[Monzo / Starling / Trading 212]
```

Hosting is Railway (backend, web and marketing services from `main`, deployed through the release PR). Operations notes are in `docs/runbooks/`.
