# Legal pages: review record

Status: version 0.1 of the terms and accessibility pages (25 November 2026), version 0.5 of the cookies page (21 December 2026, approved with changes in round 17 and, for the phone app, round 18), and the privacy notice at the version its latest round names.

- **Written by:** Claude Fable (an AI model), from the code, the hosting settings and primary legal sources read that day.
- **Approved by:** a separate Claude Fable reviewer that wrote none of the pages (owner decision, 25 November 2026: "use fable to write and approve the legal pages").
- **Not reviewed by a solicitor, and not signed by the owner.** Neither review is legal advice. Every page says so under its title.

Decisions: open. The owner steps and the solicitor list below are not answered here.

## The pages

| Page | Route | Source | Verdict |
| --- | --- | --- | --- |
| Privacy notice | `/privacy` | `packages/copy/src/legalPrivacy.ts` | 0.6 approved in round 13; 0.7 and 0.8 await a decider (rounds 14, 16); 0.11 approved with changes (rounds 17, 18, 19); 0.12 approved with changes (rounds 21, 22); 0.13 approved (rounds 23, 25, 26); 0.24 approved with changes (round 46) |
| Terms of use | `/terms` | `packages/copy/src/legalTerms.ts` | 0.1 approved on the second look; 0.2 awaits a decider (round 14); 0.5 approved with changes (round 22) |
| Cookies and browser storage | `/cookies` | `apps/marketing/src/pages/CookiesPage/CookiesPage.tsx` | Approved on the first look; 0.5 approved with changes (rounds 17, 18); 0.12 in round 43; 0.13 in round 45; 0.14 in round 46 |
| Accessibility statement | `/accessibility` | `apps/marketing/src/pages/AccessibilityPage/AccessibilityPage.tsx` | 0.1 approved on the second look; 0.2 in round 40 |

The words of the privacy notice and the terms live once, in `packages/copy`: the website draws them, and the phone app reads them from the backend (`GET /user-profile/legal-documents/:document`), so an installed app always shows the newest text.

Names, paths and version lines live in `packages/business-details/src/index.ts` (`LEGAL_PAGE_LINKS`) `legalPages.ts` (`LEGAL_PAGES`) and `legalVersions.ts` (the newest version of each). Change a page's wording and its version together, and add a row to "Review rounds".

**Approval is of the wording, on two conditions the reviewer set before real people are pointed at the pages:** owner step 1 (the provider contracts) and owner step 2 (a monitored mailbox and the real controller name). Until then the transfer safeguard and the contact route the notice describes are not in place.

## Review rounds

### Round 1: changes required on three pages

Cookies approved. Eight blocking findings on the others, all fixed:

1. **Transfers.** The notice said Flump relies on each provider's data processing agreement. Untrue while Railway's is unsigned or Sentry's not accepted. Replaced with wording that names the two possible safeguards and invites the reader to ask which applies.
2. **Client details.** "The AI connection cannot read them" and "deleted when you delete the invoice" were too broad. A paid invoice added to tax records copies the client's name into that record's name (`invoicing.service.ts`), which the AI tool returns when names are included; only draft invoices can be deleted. Both pages now say so.
3. **Invite retention.** A used invite stays while the person is a member (`apps/backend/src/modules/household/retention-policies.ts`). Reworded.
4. **Other retention lines.** Permission records have no purge; removed AI connections, import batches (30 days) and rollback copies (90 days) were missing. Added.
5. **Backups.** See round 2.
6. **AI imports.** The security page says the AI connection can stage imports; the notice and terms described reading only. One sentence added to each.
7. **Processor terms.** The client-details section lacked several Article 28(3) terms. Added: instructions, telling the user about an unlawful instruction, security suited to the risk, responsibility for providers, help with security and breach duties, download and reasonable checks, and the scope sentence.
8. **Accessibility.** "No known failures on the pages they cover" claimed more than the baseline file shows. Replaced with "our list of known failures from the page checks is empty".

Advisory points applied: the AI log's contents, network logs and internet addresses, the export description, the session cookie's lifetime, the onboarding seed's lifetime, and emailing people about any change to the terms beyond a wording fix.

### Round 2: three approved, one sentence on privacy

- **Backups.** "Kept for 35 days at most" has nothing behind it: no backup service or bucket exists, Railway's own retention is unknown, and manual dumps have no expiry. Replaced, word for word, with: "any backup of the database is kept for a limited period. Deleted data can stay in a backup until it expires. We will state the period here once scheduled backups are running."
- **Timed retention lines with no retention job deployed: accepted for now.** The Railway project was created on 3 November 2026, so no period can lapse before 3 December 2026. If the retention service is not running by then, the 30-day, 90-day, 13-month and 24-month lines become untrue and must be reworded.
- The reviewer's corrections to `ropa.md` were applied.

### Round 3: privacy approved

- The backup sentence is in word for word. **Privacy notice: approved.**
- A subsection added after round 2 at the coordinator's request, "Accounts and costs you share with someone" (joint items and partner mode: one person records a joint item and their share; no second person is identified, linked or invited), was checked against the entities and found true. The reviewer's one omission in the docs (`property_ownership_share`) was added to `ropa.md` and `data-map.md`.
- Not verified in this round: that every joint figure is counted at the user's share.

### Round 4: sentence splits

Seven sentences were split after approval to meet the 25-word copy law (three in the terms, one in the accessibility statement, three in the privacy notice). The reviewer read each new form as quoted to it, without re-opening the files, and approved all seven: no meaning changed and no protection is weaker.

### Round 5: after the rebase onto main

Main gained two stored items. A started monthly check-in is now stored (#922), so the privacy notice's list of what you enter gained one line: "the months in which you started or finished a monthly check-in". The reviewer checked it against the entity and the registry. A migration's rollback table of tax record ids (#916, kept 90 days) is already covered by the notice's line on copies kept to undo an update; it was added to `ropa.md` and `data-map.md`.

**Verdict: approved**, the new line and both doc entries. The reviewer agreed that the rollback table needs no new notice text.

### Round 6: terms acceptance at sign-up (privacy notice 0.2)

Terms acceptance was built (the follow-up below). A separate Fable decider, recorded as `fable-decider`, signed the plan and its wording on 25 November 2026: approved with four changes, all applied. Fable is an AI model, not a solicitor.

- **Framing.** The terms of use are a contract the person agrees to ("Agree and continue", with the line "By selecting Agree and continue, you agree to the terms of use" and the terms linked). The privacy notice is information they are shown, never agreed or consented to; a change to it alone asks them to read it and select "Continue". No checkbox, nothing pre-ticked, no marketing consent.
- **Notice period.** Each page carries a version history with the date each version applies from (`LEGAL_PAGES`). A new terms version normally applies 14 days after it is published, as the terms promise; until then people may agree early or carry on.
- **Privacy notice 0.2** adds one item under "Security records": "Which version of the terms you agreed to, which version of this notice we showed you, and when. We keep this until your account is deleted. Lawful basis: our legitimate interest in keeping a record of the agreement between us."
- `ropa.md` and `data-map.md` gained the record.

### Round 7: the retention purge runs in the backend (privacy notice 0.3)

D5 was revised so the backend runs the retention purge itself (`docs/audit/plans/DECISIONS.md`, 25 November 2026). An independent Fable decider, signed `fable-decider`, checked the timed lines against it. With the purge live, one line was not strictly true: a request counter can outlive its one-day window by up to 15 minutes before the sweep removes it, or longer after a failed check. "Request counters: one day at most." became "Request counters: each lasts one day at most and is removed shortly after." Privacy notice version 0.3. Not legal advice; Fable is not a solicitor.

### Round 8: the two optional questions after a check-in (privacy notice 0.4)

E35 W5 adds two optional questions after a check-in, at most once a calendar quarter. A Fable decider chose the lawful basis (legitimate interest for the choice and the free text, no Article 9 condition relied on), the period (13 months from the quarter's first day) and the default (on; switching off deletes earlier answers), and drafted the text. A separate Fable decider, signed `fable-decider`, reviewed it against the design. It required three changes: "at most once in each quarter of the year" in place of "once every three months", "which quarter it was", and "treat you differently from anyone else" in place of "change what you see", since the stop rules can pause a feature for everyone. All three were applied verbatim, and the second look approved it, with the `ropa.md` row 14 (numbered 13 before the households row took it) and the `data-map.md` row. Not legal advice; Fable is not a solicitor. The reviewer checked against the design while the backend was being built; An independent Fable decider, signed `fable-decider`, checked the final 0.4 text against the code as built on 26 November 2026 and approved it. On rebases onto main the version became 0.4, after round 6 took 0.2 and round 7 took 0.3.

### Round 9: the "Reduce motion" setting (cookies 0.2)

The marketing header gained a "Reduce motion" button (owner, 28 November 2026). It stores `flump-motion` (`reduce`) in localStorage, written only when the person presses it and removed when they press it again; the script before first paint only reads it, and nothing is sent. An independent Fable decider, signed `fable-decider`, checked the cookies page wording against the code on 28 November 2026 and approved it with changes: the label quoted as on screen, a data map row, and this record. It is strictly necessary (recording a selection the person made, PECR Schedule A1 paragraph 4), so no consent or banner change is needed, and the privacy notice needs no change.

### Round 10: the questions after a check-in removed (privacy notice 0.5)

On 28 November 2026 the owner removed the two optional questions after a check-in, with their Settings switch, and ruled that the stored answers are dropped (no one had answered). Migration `DropWellbeingAnswers1795760000000` drops `wellbeing_answers` and `user_profiles.wellbeing_questions`. Privacy notice 0.5 removes the section "Two questions after a check-in", the retention line for the answers and the mention in the right to object, and adds the 0.5 line to the version history. ROPA row 14 is withdrawn and the `data-map.md` row is removed. An independent Fable decider, signed `fable-decider`, reviewed it on 28 November 2026 and approved it with two changes, both applied verbatim: the history line says Flump "has deleted the answers" in place of "holds any answers" (backups may keep deleted data until they expire, which the Backups line already covers), and ROPA "Open for the owner" item 6 is withdrawn. It found the other legal pages, the data map, the functionality map, the export, the retention job and the tests otherwise clean. Not legal advice; Fable is not a solicitor. The notice is dated 2 December 2026, the day the release that removed the questions deployed; on the rebase onto main it became round 10, after round 9 took cookies 0.2.

### Round 11: the app's "Pause motion" button (cookies 0.3)

The app redesign (W1) gives the web app's header a "Pause motion" button that stops the decorative orbs' drift. It stores the same key as the marketing site's button, `flump-motion` (`reduce`), in the app's own localStorage: written only when the person presses it, removed when they press it again, read before first paint, and never sent anywhere. The site and the app are on different origins, so each keeps its own. Cookies statement 0.3 says so in the motion row's kind and purpose and adds a version line. An independent Fable decider, signed `fable-decider`, checked the wording against the code on 2 December 2026 and approved it with one change, the purpose, applied verbatim. It is strictly necessary (recording a selection the person made, PECR Schedule A1 paragraph 4), so no consent or banner change is needed, and the privacy notice needs no change. Not legal advice; Fable is not a solicitor. The statement is dated 2 December 2026; if it deploys later, the date moves to the deploy day in the version line, the registry's `updated` and `effectiveFrom`, and the CookiesPage test.

### Round 12: remembered open and closed sections (cookies 0.4)

Collapsible page sections in the web app can remember whether the person opened or closed them (owner: remember per device, under the optional storage switch). The state is kept in `flump.section-open` in the app's localStorage: a map of fixed section names to open or closed, written only when the person presses a section's title, only for a change from the section's default, and never sent anywhere. It is removed when every section is back at its default and when optional storage is switched off, and it is not written while the switch is off. It stays after sign-out, as the theme does. Cookies statement 0.4 lists it as the fourth optional item, and the switch's label and hint name it. An independent Fable decider, signed `fable-decider`, checked the wording against the code on 9 December 2026 and approved it with changes: the registry version, the item's lifetime line, a rule that section names are fixed, and this record. It rests on PECR Schedule A1 paragraph 6 (appearance and functionality), with the existing switch as the simple, free way to object, so no consent or banner is needed, and the privacy notice needs no change. Not legal advice; Fable is not a solicitor.

### Round 13: client details in the phone app (privacy notice 0.6)

The phone app gains "Share as PDF" on each invoice (S23 follow-ups ruling 3, 9 December 2026): expo-print renders web's print sheet to a PDF in the cache `Print` folder, the app moves it into the cache `exports` folder, hands it to the share sheet and deletes both files when the sheet closes; both folders are swept on launch, sign-out and deletion, as the CSV exports' folder already was. The invoicing reads stay in memory only and are never written to the sealed offline cache. Privacy notice 0.6 adds one item to "Details about your clients" saying so, with a version line; `data-map.md` gains "Phone app storage". An independent Fable decider, signed `fable-decider`, ruled the wording on 9 December 2026 (ruling 4), conditional on the PDF shipping in the same change with tests proving the removal, the sweep, and that invoicing query keys are never persisted; those tests are in `apps/mobile/src/data` (`invoicingExport.test.ts`, `invoicePdfDevice.test.tsx`, `exportData.test.ts`, `offlineCache.test.ts`) and `apps/mobile/src/auth/deletionWipe.test.tsx`. Not legal advice; Fable is not a solicitor. The notice is dated 10 December 2026; if it deploys later, the date moves to the deploy day in the version line, the registry's `updated` and `effectiveFrom`, and the tests that pin it.

### Round 14: AI connections can propose changes (privacy notice 0.7, terms 0.2)

An AI connection with the opt-in `write:stage` scope can now stage adds, edits and deletes for ten kinds of record through `stage_changes` (`packages/mcp/src/tools/write/stageChanges.ts`), not only imports of balances. Nothing is saved until the user ticks rows and saves them in Flump under a web session; deletes and business details need a warning confirmed; a saved set can be undone for 30 days; staged sets are cleared at 7 days (`IMPORT_EXPIRY_MS`, `CHANGE_UNDO_MS` in `apps/backend/src/modules/imports/imports.types.ts`; retention in `apps/backend/src/modules/imports/retention-policies.ts`). The pages said an AI app could only send figures to import, and the privacy notice said the AI connection cannot read invoices or work logs, which `list_invoices` and `list_work_log` now do.

Privacy notice 0.7 changes "The AI connection (preview)", two items in "Details about your clients", "Your AI app" under sharing, adds a retention line for staged changes and adds a version line. Terms 0.2 changes the "The AI connection (preview)" list: what the user decides, that the app only proposes, that deletes and business details need a warning, that the user is responsible for the changes they save without changing what Flump is responsible for under "What we are responsible for", and undo. The privacy notice applies on 11 December 2026, the day it was published, as earlier notice versions did; the terms version applies from 25 December 2026 (14 days' notice). The owner decided the dates on 11 December 2026 (`PRIVACY_AI_CHANGES_EFFECTIVE_FROM` and `TERMS_AI_CHANGES_EFFECTIVE_FROM` in `packages/business-details/src/index.ts`). Drafted by an agent on 11 December 2026 from the code at `origin/main` `9f43123d`. Not yet reviewed by a decider, and not legal advice. The owner should email testers about the terms change, as the terms promise for any change that is more than a wording fix.

A Fable decider reviewed round 14 on 11 December 2026 and asked for changes, all applied: privacy 0.7 was to apply from 25 December with terms 0.2 (later replaced by the owner's dates and the gate change below), the terms sentence on responsibility points to "What we are responsible for", staged changes are cleared "after" 7 days, the undo line separates the 30 days of undo from the removal 30 days after the set's last change, and the client name line no longer says "on an invoice". Not yet approved on a second look, and not legal advice; Fable is not a solicitor.

On 11 December 2026 the owner decided that privacy notice 0.7 applies that day and terms 0.2 still applies from 25 December. The terms acceptance gate used to record only the newest pair, so it would have made every user agree to terms 0.2 on 11 December without the promised notice. It now asks for the pair in force (`apps/backend/src/modules/profile/terms-acceptance.service.ts`). From 11 December, someone who agreed under privacy 0.6 is asked to read privacy 0.7 and continue under terms 0.1, and that records terms 0.1 with privacy 0.7. Until 25 December they see the coming terms change and may agree to 0.2 early. On 25 December anyone who has not agreed to 0.2 is asked to. Someone agreeing for the first time is shown terms 0.2 and privacy 0.7, the only text the pages carry, and that agreement counts early, so they are not asked again on 25 December. The server records only the pair it shows that person at that moment, by its own date, and refuses anything else with nothing written. Privacy 0.7 takes effect on the day it was published because the processing it describes is already live, and 0.6 was wrong to say the AI connection cannot read invoices or work logs; the owner will cover this in the email to testers. Drafted by an agent, not yet reviewed, and not legal advice.

On 24 December 2026 the owner changed which version people who agreed before are asked about: the newest, as for someone agreeing for the first time, because it is the only text the pages carry. When they must agree is still decided by the version in force.

### Round 15: bank connections are not offered "currently" (security page)

Agent-drafted on 11 December 2026, reviewed by a Fable decider on 11 December 2026. Bank connection code exists behind `BANK_CONNECTIONS_ENABLED` and an allow-list of user ids (`apps/backend/src/config/bank-connections.access.ts`). No web or phone screen offers it, and the backend refuses to start with the flag on until the bank launch gate passes (`apps/backend/src/config/boot-guards.ts:67-69`). The security page said "Flump does not connect to your bank", which reads as a promise about the product rather than a fact about today. It now says "Flump does not currently connect to your bank, so no bank login is needed." The security page carries no version.

The privacy notice is not changed. Its sentence "Flump does not connect to your bank and holds no bank login." is true for every user today, so version 0.7 stays. A draft version 0.8 adding "currently" was dropped on 11 December 2026: a new version would make every user agree again for no change in what Flump does. The notice will change before Flump offers bank connections.

### Round 16: notes sent with "Send feedback" (privacy notice 0.8)

A signed-in person can send a note from the web app's footer or the phone app with "Send feedback" (`apps/backend/src/feedback`). It stores the kind (bug, problem or idea), the message (1 to 4,000 characters), the route or screen, the app version and the platform (web, iOS or Android), linked to the user id (`apps/backend/src/entities/feedback-report.entity.ts`). Nothing else is collected: no figures, screenshots or app state. The form asks people to leave out account numbers and amounts unless they help. Sending is limited to 5 an hour (`feedbackSubmit`). The owner reads notes in the admin inbox with the sender's sign-in email, so he can reply. He may write his own summary of a note into a private GitHub issue or, later, a public Trello card. The inbox shows the note as sent beside a "Public summary" field he writes (not stored); "Make GitHub issue" is off until that summary is written and builds the link from the kind and the summary only, never the sender's identity or words (`apps/web/app/features/send-feedback/githubIssue.ts`, `FeedbackReportItem`). Notes are deleted 12 months after `created_at` by the daily retention purge (`apps/backend/src/feedback/retention-policies.ts`, policy `feedback_reports`, counted in `retention_runs`), or sooner when the owner deletes one or the person deletes their account. They are kept on a financial reset and included in the export (`USER_DATA_REGISTRY`).

Privacy notice 0.8 adds "Notes you send from the app" under "What we hold and why" (lawful basis: legitimate interest in finding and fixing faults and improving Flump, as for server logs and error reports), a line under "How long we keep it", the notes in the right to object, and a version line. GitHub and Trello are not listed as processors: they receive only what the owner writes, with no personal data intended, so the notice says we may write our own summary of a note in "our list of planned work" (kept on GitHub, maybe a public board later) in a summary that does not use the sender's words and leaves out identifiers. `ropa.md` row 15 and the `data-map.md` row follow. The notice applies on 11 December 2026, the day it was written, as earlier notice versions did; if it deploys later, the date moves to the deploy day in the version line, the registry's `updated` and `effectiveFrom`, and the tests that pin it. People who agreed under privacy 0.7 are asked to read 0.8 and continue.

Drafted by an agent on 11 December 2026 from the code on the Send feedback branches. An independent Fable decider, signed `fable-decider`, approved it with three changes on 11 December 2026, all applied verbatim. Not legal advice; Fable is not a solicitor.

Decider's notes: legitimate interest confirmed; no Article 9 condition needed for unsolicited text; 0.8 effective today works with the pair-in-force gate. Owner steps: strip identifiers before saving each issue, decide a review period for old notes, update the notice before a public board goes live.

Owner's changes, 11 December 2026, 11:15 PM: a fixed period replaces "until we delete them": notes are deleted 12 months after they are sent (retention purge), or sooner by the owner or with the account. The GitHub issue is built from the owner's own public summary, not the verbatim note: the retention line and the planned-work sentence in the notice were reworded to match ("for 12 months after you send them, or less if we delete them or you delete your account"; "We may write our own summary of a note in our list of planned work"). These answer the decider's "review period" step.

An independent Fable decider, signed `fable-decider`, approved the owner's revisions of 11 December 2026 (12-month period; issues from the owner's own summary) with two changes, applied verbatim. Article 13(2)(a) met. Owner steps: write every summary in your own words; update the notice before a public board goes live. Not legal advice; Fable is not a solicitor.

### Round 17: counting visits with self-hosted Umami (cookies 0.5, privacy notice 0.11)

Owner decision, 21 December 2026, 12:16 PM: count visits with Umami, self-hosted on Flump's Railway project ("let's just host it in railway instead"). One Umami service with its own Postgres, in Amsterdam, separate from Flump's database, serves the script, the collector and the dashboard (`docs/runbooks/umami.md`). It is off unless `UMAMI_URL` and `UMAMI_SITE_ID` (website, at build time) or `UMAMI_URL` and `UMAMI_APP_ID` (web app) are set and valid. When on, each page view sends the page address without query or hash, the site the person came from (kept only as its address without the page, on the website and in the app), browser, OS, device type, screen size and language; Umami looks up country, region and city from the IP address and does not store the address. Neither sends a page title. The web app also replaces ids in the path with `:id`. Page views are sent only by Flump's own code through its before-send hook (`data-auto-track="false"`), so nothing is sent if that code does not load. Named actions carry fixed data only: `waitlist` `{ page }` on the website; `setup-step` `{ step }`, `setup-done`, `check-in-done`, `ask-open`, `connect-ai-open` and `learn-open` `{ guide }` in the app. Nothing is sent when Global Privacy Control or Do Not Track is on or `umami.disabled` is set. The old server-side page counter (`apps/marketing/server/analytics.ts`, `ANALYTICS_MODE`) was removed.

PECR: Umami sets no cookie, but its script reads and sends from the device, so regulation 6 applies. Schedule A1 paragraph 5 (as substituted on 5 February 2026) exempts storage or access for statistical purposes, to improve a service the person uses or the website, when the controller does it itself or through a processor acting only for it, the person gets clear information, and there is a simple, free way to object. Here: Flump runs its own copy and Railway hosts it as a processor; no one else receives the data; the cookies page section "Counting visits" and the privacy notice explain it; and the "Don't count my visits" button on `/cookies`, the "Count my visits" switch in the app's Settings, and the browser's Do Not Track or Global Privacy Control setting each turn it off, free. So no consent and no banner. `umami.disabled` is a record of the person's choice, strictly necessary under paragraph 4, as for `flump-motion`. The cookies page keeps "no advertising cookies and no tracking or analytics cookies" and "No other company's trackers": both stay true.

UK GDPR: the visitor code is built from the IP address and browser with a salt that changes every day (`SALT_ROTATION=day`), so a person can be singled out within a day and the rows are personal data. Lawful basis: legitimate interests (Article 6(1)(f)), knowing which pages and parts of Flump are used, to improve them. The balance favours it: no cookie, no IP address kept, no account link, no figures, ids masked in the app, a one-day linking window, no sharing, and an easy objection. The notice names the purpose, the basis, the data, Railway as processor, 25 months and the right to object.

Open point: Umami keeps event-level rows, not only totals. The daily salt limits linking to one day, but the 25-month period the pages state needs a monthly clean-up job (the SQL is in `docs/runbooks/umami.md`). It is not in place: setting it up on Railway is the owner's step, due within 30 days of switching counting on.

Update, 21 December 2026: the clean-up is now built into the backend's daily retention run (`apps/backend/src/jobs/umami-retention.ts`) rather than a separate Railway cron service, so it costs nothing extra and runs daily, not monthly. It deletes every Umami row of visit data older than 25 months and fails loudly if Umami's tables change. The owner's step is now one variable, `UMAMI_DATABASE_URL` on the backend (`docs/runbooks/umami.md` "Retention: 25 months"), still due within 30 days of switching counting on.

Privacy notice 0.11 adds "Counting visits" under "What we hold and why", a retention line (25 months), counting visits in the right to object, and a version line. Cookies 0.5 adds a short-version bullet, replaces "Counting page views" with "Counting visits" with the button, lists `umami.disabled` in "Items Flump needs", and adds a version line. `ropa.md` row 19 and the `data-map.md` rows follow. Cookies 0.5 applies on 21 December 2026, the day it was written. Privacy 0.11 was written the same day as 0.10 and takes 0.10's date, 5 January 2027 (the registry needs each version on or after the one before): so 0.10 never applies on its own, and people who agree to 0.10 before then are asked to read 0.11 and continue on 5 January 2027. Counting must not be switched on until cookies 0.5 and the privacy notice 0.11 text are live.

DPIA screening: no full DPIA; none of the high-risk criteria apply (no profiling, no special category data, no large-scale monitoring, no matching with other data).

Drafted by an agent on 21 December 2026 from the code on branch `claude/project-thread-7a5orr`. Not legal advice; Fable is not a solicitor.

Fable decider sign-off: `fable-decider`, 21 December 2026: cookies 0.5 and privacy notice 0.11 approved with changes (referrer stripped to the site, "does not link", "no one else", round-17 corrections, DPIA screening line); counting stays off until the hook order is proven fail-closed (done: auto-track off, views sent from Flump's own code); retention job within 30 days of switch-on. Not legal advice.

### Round 18: counting visits in the phone app (cookies 0.5 and privacy notice 0.11, edited in place)

The phone app's counting is built but off until `EXPO_PUBLIC_UMAMI_URL` and `EXPO_PUBLIC_UMAMI_APP_ID` are set, and the owner must not set them until this wording is live in production and a build with the signed-out rule ships (`docs/runbooks/umami.md`, "The phone app").

Why: privacy notice 0.11 and cookies 0.5 said Flump counts visits to "our website and the Flump app", and both pages call the phone app "our phone app" elsewhere (privacy 0.6, 0.9). Read that way, "the Flump app" is the web app, and the phone app was not covered.

What the phone app sends, on the same basis as round 17 (legitimate interests; PECR Schedule A1 paragraph 5, first party, clear information, a simple free objection): per screen the route's name (such as `/budget` or `/accounts/:id`, never an id or a param), a blank title, no referrer, the phone's language, "mobile" or "tablet", and a fixed user agent naming only iOS or Android and the major system version. Umami works out the country, region and city from the internet address, which it does not keep. Fewer fields than the website: no screen size and no referring site. Same fixed named events as the web app. No install id, no device id, no cookie. On by default, as on the web; "Count my visits" on Settings, Data stops it at once, and the choice is kept on the phone. Nothing is sent while signed out, and nothing from the developer gallery.

Neither cookies 0.5 nor privacy notice 0.11 had been released, so both are edited in place: no 0.12 or 0.6. The dates stay: 21 December 2026, with privacy 0.11 applying from 5 January 2027. The changes, verbatim from the decider:

- Privacy notice, "Counting visits": the first sentence names "our website, to the Flump app and to our phone app"; a new paragraph after the list says what the phone app sends and that it "counts nothing until you sign in"; the objection paragraph names the Flump app, says the browser setting covers the website and the Flump app, and adds the phone app's switch, that the choice is kept on the phone and must be made again after a reinstall; the 0.11 version line and `legalChangeSummaries.ts` name "our website, the Flump app and our phone app".
- Cookies statement: the short version bullet and the "Counting visits" first sentence name the phone app; a new paragraph after "codes in page addresses are removed before anything is sent." says what the phone app sends, "and nothing until you sign in"; the Do Not Track bullet "covers this site and the Flump app"; a fourth bullet gives the phone app's switch and the reinstall line; the 0.5 version line names the phone app.

Fable decider sign-off: `fable-decider`, 21 December 2026, approved with changes (the wording above, applied verbatim). Engineering condition: the phone app sends nothing while signed out, neither screen views nor events; it counts only once signed in, and the signed-out routes (sign-in, `(signed-out)/tools`, `auth/callback`) never send. Met in `apps/mobile/src/navigation/useCountScreenViews.ts` and `apps/mobile/src/data/visitCounting.ts`, with tests. Store labels follow in `docs/legal/app-store-privacy-labels.md`. Not legal advice; Fable is not a solicitor.

### Round 19: the RevenueCat record on account deletion (privacy notice 0.11, edited in place)

Deleting an account now also deletes the person's RevenueCat customer (`apps/backend/src/billing/revenuecat-cleanup.ts`), so the notice no longer says "We do not yet delete the record RevenueCat holds". It also now says that the phone app gives RevenueCat the account reference at sign-in, bought or not (`apps/mobile/src/features/plus/usePlusIdentity.ts`): the earlier wording read as if that happened only on a purchase.

Privacy notice 0.11 had not been released (the last marketing release, 2.0.0, is of 21 December 2026, 10:56 UTC, without it), so it is edited in place, as in round 18: no 0.12, same dates. Changed: "Flump Plus and payments", "Who we share data with", "When you delete your account", the 0.11 version line and `legalChangeSummaries.ts`.

Conditions: the owner sets `REVENUECAT_SECRET_KEY` and `REVENUECAT_PROJECT_ID` on the backend before any phone build gets RevenueCat's app keys (`docs/runbooks/revenuecat.md`, steps 5 and 6). Open for the owner: the lawful basis for giving RevenueCat the user id of people who never buy (`ropa.md` item 9). Not checked: what else RevenueCat's SDK sends.

Fable decider sign-off: `fable-decider`, 22 December 2026, approved with changes (applied verbatim). Not legal advice; Fable is not a solicitor.

### Round 20: RevenueCat gets the account reference only when the plans are shown (privacy notice 0.11, edited in place)

The phone app no longer gives RevenueCat the Flump user id at sign-in. It does so when "Your plan" (Settings, Security) shows someone without Plus the plans for sale (`apps/mobile/src/features/plus/plusPurchases.ts`, `usePlusPurchase.ts`), so the app does not give RevenueCat the id of a person for whom it never asks for them. The id goes before the prices load, so a failed load still sends it. Account deletion sends RevenueCat the id of every erased user in the delete request, whether or not RevenueCat knew them. From then on the app logs them in to RevenueCat at each launch, until they sign out. This replaces the sign-in wording of round 19.

Privacy notice 0.11 is still unreleased, so it is edited in place: no 0.12, same dates. Changed: "Flump Plus and payments", "Who we share data with", "When you delete your account", the 0.11 version line and `legalChangeSummaries.ts`.

Conditions: round 19's still apply. Open for the owner: the lawful basis for people who look and do not buy (`ropa.md` item 9), as the prices load when someone opens Settings, Security for any reason; either record legitimate interests, or put the prices behind a "See plans" button. Not checked: what else RevenueCat's SDK sends, and whether `app-store-privacy-labels.md` must name it.

Fable decider sign-off: `fable-decider`, 22 December 2026, approved with changes (applied verbatim). Not legal advice; Fable is not a solicitor.

### Round 21: RevenueCat gets the account reference only when the person asks (privacy notice 0.12)

The owner chose a "See plans" button (22 December 2026): the phone app no longer reads the prices when someone opens Settings, Security. It gives RevenueCat the Flump user id only when the person presses "See plans" or "Restore purchases" there (`apps/mobile/src/features/plus/usePlusPurchase.ts`, `apps/mobile/src/components/PlanAction/PlanAction.tsx`). This answers round 20's open question on the lawful basis.

The release that publishes 0.11 goes first (owner, 22 December 2026), so this is a new version, 0.12, written 22 December 2026 and applying with 0.10 and 0.11 from 5 January 2027. 0.11's version line and summary stay as released. Changed: the same five places as round 20, and the lawful basis line. Conditions: round 19's still apply. From the first press the app logs the person in to RevenueCat at each launch until they sign out. Not checked: what else RevenueCat's SDK sends, and whether app-store-privacy-labels.md must name it.

Fable decider sign-off: `fable-decider`, 22 December 2026, approved with changes (applied verbatim), including the 0.12 wording for the case where the release goes first. Not legal advice; Fable is not a solicitor.

### Round 22: Flump Plus has no lifetime option (terms 0.5, and added to privacy notice 0.12)

The owner dropped the £149 lifetime option on 22 December 2026, before anything was sold: it would cost more to run than it brings in, as bank connections and AI answers cost money every month. Flump Plus is monthly or annual, and no lifetime plan could ever be bought.

The release of 22 December 2026 published terms 0.4 and privacy notice 0.11 with the lifetime option still in them, so the removal is a new version of the terms, 0.5, and part of the notice's unreleased 0.12 (round 21). Removed from the terms: the lifetime price line, the 14-day line for lifetime, "This includes lifetime", "including lifetime" and the no-refund line. Removed from the notice: lifetime among the plans we keep. The version lines and `legalChangeSummaries.ts` say so. The two signed key terms left on the Plus page are unchanged; the pricing page's note loses its lifetime sentence.

Terms 0.5 applies from 12 January 2027. 5 January was refused: it keeps the terms' 14 days' notice only if they are published on 22 December. The notice makes no such promise, so 0.12 keeps its 5 January date. Someone who does not agree early is asked on 5 January and again on 12 January. (Since 24 December 2026, someone who must agree again on 5 January is asked for the newest terms, so not again on 12 January; only someone already on terms 0.4 with an older notice is asked on both days.)

Condition: 0.5 is released by 29 December 2026, or its date moves to release day plus 14 on the terms page and in `NO_LIFETIME_EFFECTIVE_FROM`.

Privacy notice 0.12 released after 5 January 2027 applies from its release day, with its own date in `index.ts`.

Fable decider sign-off: `fable-decider`, 22 December 2026, approved with changes (applied verbatim). Not legal advice; Fable is not a solicitor.

### Round 23: the number of children for Child Benefit (privacy notice 0.13)

The Income page's Child Benefit section can save how many children a person gets Child Benefit for (owner, 22 December 2026: "Yes, and save number of children"). It is one number on their profile (`user_profiles.child_benefit_children`, 1 to 12 or empty), saved only on Save, with no names or ages. It is in the export, goes with account deletion, and is cleared by a financial data reset. The household and AI connections never read it.

A marketing release (2.1.0, 22 December 2026) has 0.11 in it, so this is a new version. 0.13 applies from 5 January 2027 with 0.10, 0.11 and 0.12, so people are asked to agree once. Changed: "The figures and details you enter" (one list item), "Age" (no longer "We do not knowingly hold data about children"), the version line and `legalChangeSummaries.ts`.

Conditions: the notice must be live on the marketing site no later than the app release that has Save. Until 5 January the notice in force says "Everything you type into Flump", and the field itself says what is saved. Open for the owner: the date 0.13 applies from. Not checked: `app-store-privacy-labels.md`, as the phone also keeps the number in its offline store.

0.12's change line is reworded too, on the page and in `legalChangeSummaries.ts` (0.12 is on main and in no release yet). The legal change email now carries the lines of every version applying on the same day (`changeSummary` in `legal-notices.service.ts`), so 0.12's "Also carries version 0.11's changes" repeated 0.11. It now says "This replaces version 0.11's line about prices." there, beside round 22's sentence on the lifetime plan. A summary never restates another version's changes. Text by `fable-decider`, approved by the owner on 22 December 2026.

Fable decider sign-off: `fable-decider`, 22 December 2026, wording supplied by the decider and applied verbatim. It signed this as 0.12; the "See plans" change reached main first as 0.12, so this took the next number, with the same words. Not legal advice; Fable is not a solicitor.

### Round 24: the company that runs Flump (terms 0.5 and privacy notice 0.12, both unreleased)

Flump Tech Ltd was registered at Companies House on 22 December 2026 (company number 17648881, registered office 124 City Road, London, EC1V 2NX; details confirmed by the owner that day). The pages named a stand-in, "Flump Finance Ltd", with a note that the name and address were placeholders. They now name the real company, so the note no longer shows. Both unreleased versions say so in their version lines and email summaries. The marketing and signed-out footers and the emails show the name, the part of the UK, the number and the registered office; the signed-in app footer shows the name only. Until 22 December 2026 the owner ran Flump as a sole trader. The only account then was the owner's, so nobody else's contract or data moved to the company. The name and address show from release, before 0.5 and 0.12 apply.

Condition: if anyone else has an account before release, tell them first (privacy notice, "new owner" line).

Fable decider sign-off: `fable-decider`, 22 December 2026, approved with changes (applied verbatim). Not legal advice; Fable is not a solicitor.

### Round 25: news and offers by email (privacy notice 0.13, unreleased)

People can ask for emails about new features, releases and offers (owner, 22 December 2026). The design is in [`email-and-mailing-list.md`](../audit/plans/email-and-mailing-list.md). It is behind the `mailingList` switch, which is off. The notice is ahead of it on purpose: 0.13 is on main and in no release, so it is edited in place and people are asked to read the notice once, on 5 January 2027 (owner's choice, 22 December 2026).

Changed: a new part, "News and offers by email", under "What we hold and why"; the Resend line; "How long we keep it"; "Withdraw a permission"; the list of uses a person can object to; the version line; `legalChangeSummaries.ts`.

This reverses one ruling of round 6. That round had no marketing consent on the terms page, because Flump sent no such email. The page may now show one box, in its own group marked "Optional", never ticked for the person, shown only at their first agreement, and with no effect on the agreement itself. Consent covers Flump's own news and prices only.

Consent wording, one versioned object: "Email me about new features, releases and offers from Flump" (owner's pick of two). "Optional. You can stop these emails at any time, from a link in each one or in Settings." On the website: "You can stop these emails at any time, from a link in each one. Our privacy notice says how we use your email address."

Conditions before the switch opens: 0.13 is in force; a website sign-up joins only after a confirm link, by a button on the page it opens; open and click tracking are off at Resend, for the domain and each send; a stop recorded at Resend always wins; leavers are removed after 12 months; the owner has checked that Resend's data agreement covers contact lists; each offer gives its full price and terms.

Fable decider sign-off: `fable-decider`, 22 December 2026, wording supplied by the decider and applied verbatim. It signed this as 0.14; 0.13 was still unreleased, so the same words joined it. Later the same day it also signed the one-way code that links a website sign-up to an account, on these conditions: the match is only with a sign-in address WorkOS reports as verified, only when the person opens Settings, changes the choice or deletes the account; a match writes the user id to the record; the code has a key of its own; no address of a person without an account is sent to WorkOS. Not legal advice; Fable is not a solicitor.

### Round 26: receipt reading (privacy notice 0.13, unreleased)

If a person turns it on and asks, Flump sends a receipt to Anthropic to fill in an expense ([`dpia-receipts.md`](./dpia-receipts.md)). It is behind the `receiptReading` key, which is off. 0.13 is in no release, so it is edited in place and keeps its dates.

Changed: a new part, "Receipt reading (preview)", under "What we hold and why"; Anthropic's entry; where data is kept; "How long we keep it"; the download, permission and objection lines under "Your rights"; the version line; `legalChangeSummaries.ts`. Both AI features now give Anthropic's longer keeping times in the same words: up to 2 years for a request its safety checks flag, or longer if the law requires.

Conditions before the key opens: 0.14 (round 29) is in force. The owner signed off item 2 of the DPIA addendum for now on 23 December 2026; the solicitor reviews it.

Fable decider sign-off: `fable-decider`, 22 December 2026, approved with changes (applied verbatim). Not legal advice; Fable is not a solicitor.

### Round 27: the data download as a spreadsheet (privacy notice 0.13, unreleased)

Settings gains "Download spreadsheet" beside the JSON download (owner, 22 December 2026). 0.13 is in no release, so it is edited in place and its date does not change.

Changed: "Get a copy" and "Take it elsewhere" under "Your rights"; the version line; `legalChangeSummaries.ts`. No new purpose, recipient or period, so the record of processing does not change.

Conditions: no release or email carries 0.13 before this text does, and the notice does not go live before the button.

Fable decider sign-off: `fable-decider`, 23 December 2026, signed with changes (applied verbatim). Not legal advice; Fable is not a solicitor.

### Round 28: Group expenses (privacy notice 0.14, terms 0.6 and cookies page 0.6)

People can keep a list of what a group spends, and show it by a link to people without an account ([`dpia-group-expenses.md`](./dpia-group-expenses.md)). It is behind the `splitCosts` key, which is off. First written into 0.13 and 0.5 while neither was in a release. The release of 23 December 2026 took both, so the same words became 0.14 and 0.6. Each applies on the date of the version before it (5 and 12 January 2027), so people are asked once each time. Terms 0.6 must be released by 29 December 2026 for 14 days' notice, or its date moves. Privacy notice 0.14 must be released, and its email sent, before 5 January 2027, or it takes a later date of its own. The cookies page goes from 0.5 to 0.6.

Changed in the notice: a new part, "Group expenses (preview)", under "What we hold and why"; a new section, "If someone added you to an expense group", which the look-only group page links to; people in your groups and Frankfurter under "Who we share data with"; "How long we keep it"; the download and objection lines under "Your rights"; the line on age; the version line; `legalChangeSummaries.ts`. In the terms: a new section, "Group expenses (preview)", and the version line. On the cookies page: `flump_split_link`.

Conditions before the key opens to anyone, testers included: `NAME_ENCRYPTION_MODE` is set, and all three versions are released and in force (the terms last, on 12 January 2027).

The decider found that the first draft said a link only lets people look. Someone with an account can also join by it, under a name nobody has taken, so the notice, the terms and the DPIA addendum now say so. The line "We do not knowingly hold a child's personal data" was older than this change and is now "We do not knowingly let a child have an account", because a group can name a child: the owner should see it.

Fable decider sign-off: `fable-decider`, 23 December 2026, signed with changes (applied verbatim); the new numbers and dates signed the same day by a second one, with one change (applied verbatim). Not legal advice; Fable is not a solicitor.

### Round 29: receipt reading takes images only (privacy notice 0.14)

The owner chose on 23 December 2026 not to read PDFs, so nothing is sent to Anthropic's token counting ([`dpia-receipts.md`](./dpia-receipts.md) items 4 and 5). 0.13 went out in the release of 23 December, so this joins Group expenses (round 28) in 0.14, which is in no release and applies from 5 January 2027. People are asked to agree once.

Changed: the PDF sentences in "Receipt reading (preview)" and in "Where your data is kept"; the version line; `legalChangeSummaries.ts`. It sends less than 0.13 describes: no new data, purpose, recipient or period.

Fable decider sign-off: `fable-decider`, 23 December 2026, signed with changes to the DPIA addendum (applied verbatim); the notice wording is signed as written. The combined 0.14 text (rounds 28 and 29) was confirmed the same day by a second one, as written. Not legal advice; Fable is not a solicitor.

### Round 30: Flump Plus for two (privacy notice 0.15, terms 0.7 and cookies page 0.7)

One person can pay for Flump Plus for a second, who has their own account. It is behind the `plusForTwo` key, which is off. The owner chose the price (22 December 2026), the full refund within 14 days of moving and the 14 days after a removal, and approved the wording (23 December 2026). It went into versions of its own because Group expenses took 0.14, 0.6 and cookies 0.6. Each applies on the date of the version before it (5 and 12 January 2027), so someone who has not yet agreed is asked once each time. Someone who agreed early to 0.6 or 0.14 is asked again for 0.7 or 0.15. Terms 0.7 must be released by 29 December 2026 and the notice before 5 January 2027, or their dates move.

Changed in the terms: a new section, "Flump Plus for two"; one sentence on moving in "Flump Plus"; one line in "Ending your account"; the version line. In the notice: a paragraph in "Flump Plus and payments"; "How long we keep it"; the version line. `legalChangeSummaries.ts` has both. On the cookies page: `flump_plus_invite`. The pricing page names the plan for two only once it is on sale to everyone.

Conditions before the key opens to anyone, testers included: all three versions are released and in force, and [`plus-for-two.md`](../runbooks/plus-for-two.md) is done. A solicitor should first say whether the 2024 Act's subscription rules apply yet and whether a move is a new contract ([`solicitor-questions.md`](./solicitor-questions.md)).

Fable decider sign-off: `fable-decider`, 23 December 2026, signed with changes to this record only (applied verbatim): page wording matches the approved draft, and the dates are signed on the condition above. Not legal advice; Fable is not a solicitor.

### Round 31: the privacy assessments in plain words

The owner asked on 23 December 2026 for the assessments (`dpia-*.md`) not to quote laws. The lawful basis stays, in plain words, and the exact references move to "The law behind the privacy assessments" in [`solicitor-questions.md`](./solicitor-questions.md). No risk rating, decision or sign-off changed. Signed by an independent Fable decider on 23 December 2026 with eight changes, all applied. It judged the law from its own knowledge and did not read the legislation again.

### Round 32: changing the sign-in email (privacy notice 0.16)

A person can change the email they sign in with (owner, 23 December 2026, `docs/audit/plans/decisions/2026-12-23-change-sign-in-email.md`). WorkOS sends the code and makes the change. Flump sends one notice to the old address through Resend, without the new address, and records `user.email_changed` with no address. Changed: a paragraph in "Your sign-in"; the example in "Security records"; "Emails we send you" in "How long we keep it"; the version line; `legalChangeSummaries.ts`. The decider first put these words in 0.15, and said they become 0.16, applying the same day, if 0.15 is released first; it is in the release of 23 December 2026. The feature does not wait for 5 January 2027: no new data, recipient or purpose. Fable decider sign-off: `fable-decider`, 23 December 2026, wording supplied by the decider. Not legal advice; Fable is not a solicitor.

### Round 33: Flump's own sign-in page (privacy notice 0.16 and cookies page 0.8)

Flump gets its own sign-in page, off until `OWN_SIGN_IN` is set. WorkOS still sends the code and holds the account.

- **What is new:** Cloudflare Turnstile checks that a visitor is a person and sees the IP address and browser details, not the email address. Two cookies: `flump_sign_in` for the code being typed (10 minutes) and `flump_sign_in_device`, a pass for a browser that has signed in before (180 days, kept after signing out, cleared when the account is deleted). Sign-in tries are counted under keyed digests.
- **"Sign in again":** `flump_sign_in_again` (10 minutes) holds one of three fixed pages to come back to. It goes with a repair to that button and is in use whichever sign-in page is on. It is treated as strictly necessary (PECR Schedule A1 paragraph 4), like the other two. Added after the round was signed, and signed separately on 23 December 2026 by an independent Fable decider, with changes (applied verbatim).
- **What changed:** three paragraphs on signing in, Cloudflare as a seventh provider, three retention lines and the sign-in checks under the right to object, in the privacy notice; both cookies, WorkOS and Cloudflare on the cookies page.
- **Lawful basis:** contract for sending and checking the code; legitimate interests for the human check, the counters and the pass.
- **Storage without consent:** both cookies and Cloudflare's check are treated as strictly necessary (PECR Schedule A1 paragraph 4), so there is still no banner. The pass is a question for the solicitor.
- **Cloudflare's role:** processor for the check, and controller when it uses what the check sees to improve its bot detection, by its own Turnstile privacy notice. The page says so.
- **Before the page is switched on:** the release with this text is live and both pages have been read there; anyone given an account before then has been told; Cloudflare's terms and role are in [`ropa.md`](./ropa.md) (done).
- **Told on:** nobody to tell. The owner confirmed on 23 December 2026 that Flump has no users yet.
- **Not checked:** the text of Schedule A1 was applied from the reviewer's knowledge; what Cloudflare stores and for how long, which its notice does not state; what WorkOS keeps about a code.

Signed by an independent Fable decider on 23 December 2026, approved with changes, all applied. Not legal advice; Fable is not a solicitor.

### Round 34: invites end (terms 0.8, with privacy notice 0.16 and cookies page 0.8)

The owner ended invite-only sign-up on 23 December 2026 and chose to delete the saved invite links and the member list (`DropBetaInvitesAndMembers1798540000000`). Nobody but the owner had an account, so there is nobody to tell.

- **Terms 0.8:** the line that said you need an invite to create an account is removed. Nothing else changes. It applies from 12 January 2027 with 0.5 to 0.7, so it must be released by 29 December 2026 or the date moves.
- **Privacy notice 0.16:** the "Invites" group, its retention line and its mention under your rights are removed, and the opening line now says "Flump is in a test phase." Flump holds less than before. Its history line says the invite records are gone. The history line, the summary and this text must be in one release.
- **Cookies page 0.8 (unreleased, edited in place):** `flump_invite` is removed, "use an invite" leaves the list of needed uses, and the onboarding seed says "Not used at the moment."
- `ropa.md` row 8 is marked as ended; `data-map.md` loses both tables and the cookie.
- **Not checked:** whether anyone joined the WorkOS waitlist, whether any manual database dump holds the two tables, and that the phone app has no released build.

Signed by an independent Fable decider on 23 December 2026, signed with changes, on the condition that the changes are applied verbatim. Not legal advice; Fable is not a solicitor.

### Round 35: AI answers taken out (terms 0.9 and privacy notice 0.17)

On 24 December 2026 the owner switched AI answers off for users, kept the code, and chose to take them out of both pages. Neither version that added them (terms 0.4, privacy notice 0.10) was in force yet, and only the owner had used them.

- **Terms 0.9:** the "AI answers (preview)" section and the Flump Plus allowance of 30 answers are removed. It applies from 12 January 2027 with 0.5 to 0.8, so it must be released by 29 December 2026 or the date moves.
- **Privacy notice 0.17:** the "AI answers (preview)" part, its three retention lines and its mentions under your rights are removed. Anthropic stays, for reading receipts only. It applies with 0.10 to 0.16, on 5 January 2027.
- **5 to 12 January 2027:** terms 0.4 are in force and still offer AI answers. Accepted: nobody outside can sign up yet. Anyone who must agree in that week is asked for 0.9, the newest text, not 0.4 (owner, 24 December 2026).
- **Asked early:** someone asked for 0.9 before 12 January agrees ahead of its date. "Applying from 12 January 2027" and the 14 days' notice stay true. The screen that asks says "They apply from 12 January 2027."
- **The log of AI questions:** the owner's own rows stay for up to 13 months and the notice does not mention them, because nobody else has any.
- **Before AI answers come back:** both pages must describe them again, in new versions with their notice period.
- **Not checked:** that no account but the owner's has rows in `ask_usage` in production.

Approved by an independent Fable decider on 24 December 2026 with one change to the 0.17 history line, applied. Not legal advice; Fable is not a solicitor.

### Round 36: one approval for an AI app (terms 0.10 and privacy notice 0.18)

The owner removed the separate "propose changes" switch on 24 December 2026 and set 90 days as how long the record of a disconnected AI app is kept (`docs/audit/plans/decisions/2026-12-24-connect-ai-guided-set-up.md`). The owner approved the sentences below on the same day.

- **Terms 0.10:** "You decide which AI apps to approve and what they can read." replaces the line that named a choice about proposing, and the next sentence now starts "Each app is run by another company". "An AI app you approve can also propose changes to your figures and records, including deletes." replaces "If you switch it on, your AI app can also propose changes…". It applies from 12 January 2027 with 0.5 to 0.9, so it must be released by 29 December 2026 or the date moves.
- **Privacy notice 0.18:** "An AI app you approve can also propose changes…" and "The AI connection can propose client details on a draft invoice." replace the lines that named the switch. How long we keep things now has two lines: the log and older access tokens, 13 months; the record of an app connected by signing in, 90 days after it is disconnected. The owner picked this wording on 24 December 2026. It applies from 5 January 2027 with 0.10 to 0.17.
- **Live from the release, before either date.** Apps approved earlier can propose from then. Nothing goes anywhere new and nothing is saved until the person saves it in Flump. Someone agreeing for the first time is shown the new text. Nobody but the owner had an approved AI app; the owner confirms this at release.
- Also added, under who is responsible for your data: "We are registered with the ICO, the UK's data protection regulator. Our registration number is ZC335894."
- The line about what a connection holds, access token included, stays: tokens made before 24 December 2026 still work.

Signed by an independent Fable decider on 24 December 2026, signed with changes, on the condition that the changes are applied verbatim and that both versions are released by 29 December 2026. It did not see the ICO's email or the public register. Not legal advice; Fable is not a solicitor.

### Round 37: past pay (privacy notice 0.19)

Flump keeps past pay from the release that adds it (owner, 24 December 2026, `docs/audit/plans/decisions/2026-12-24-pay-history.md`). When pay changes, the amount held before and the month the new amount began are kept in `pay_history`. The person sees them on the Income page and can add, correct or remove them. No AI app and no household view reads them.

- **Privacy notice 0.19:** the "your past pay" entry under what we hold; the version line; `legalChangeSummaries.ts`. The terms do not change.
- **Date:** it applies from 12 January 2027, with terms 0.10, so nobody is asked on a third day. Privacy 0.18 is in force from 5 to 11 January. Anyone asked in that week is shown 0.19 and is not asked again. It must be released before 12 January 2027, or it takes its release day.
- **Live from the release, before that date.** The purpose is the same and nothing goes anywhere new. The first change keeps the pay already held, so the text and the code go out in one release. The version line says "We keep these from the day this version is published." It names no start date, as the lines for 0.10 to 0.18.
- **Told on:** nobody to tell. The owner confirms at release that no one else has an account. If someone has, they are emailed before the release.
- **Emails:** once 0.19 is the newest version, the privacy email carries its summary only. The changes in 0.10 to 0.18 can no longer be emailed. Accepted while the owner is the only account.
- **Not checked:** accounts in production; that no build keeps past pay before the release with this text.

Signed by an independent Fable decider on 24 December 2026, signed with changes, on the condition that the changes are applied verbatim and that 0.19 is released before 12 January 2027. Not legal advice; Fable is not a solicitor.

### Round 38: sharing a household (privacy notice 0.20, terms 0.11 and cookies page 0.9)

The owner asked on 24 December 2026 for the notice and the cookies page to cover households, and then for households to be switched on. The [household DPIA](./dpia-household.md), section 10 items 5 and 9, asks for this first.

- **Privacy notice 0.20:** a new part, "Sharing a household", under "What we hold and why"; joining and leaving in "Security records"; the other person under "Who we share data with"; "How long we keep it"; what a copy has and leaves out under "Your rights" (DPIA 5.2); the joint accounts part no longer says Flump links nobody; the version line.
- **Terms 0.11:** a new section, "Sharing a household"; the line in "Flump Plus for two" that said neither person can see the other's figures now says the plan does not let them, because two people can have both; the version line.
- **Cookies page 0.9:** `flump_household_invite`. "Sign in again" can now return to more than three pages, so its line no longer gives a number.
- **Dates:** terms 0.11 and notice 0.20 apply from 12 January 2027, with terms 0.5 to 0.10 and notice 0.19, so people are asked once. Both must be released by 29 December 2026, or their dates move.
- **Before the switch goes on:** all three versions are released (the owner chose on 25 December 2026 not to wait until they are [in force](../audit/plans/decisions/2026-12-25-households-open.md)); the shared budget, shared check-in and two currencies the notice describes are on in that release, or the notice loses the words for what is not. The owner approved DPIA addenda 12C to 12F on 24 December 2026.
- **Told on:** nobody to tell. The owner said on 24 December 2026 that only the owner has an account, and confirms it again at release.
- **If a part misses the release:** without the shared check-in, the notice loses the item on matched accounts and the sentence on what a check-in offers. Without the budget in two currencies, the terms say that shared account balances are converted and that shared costs are not shown.
- **A reset of financial data** leaves the retirement estimate and Child Benefit switches on. The notice says so.
- **The kept retirement estimate (added later on 24 December 2026).** The owner approved DPIA addendum 12F with a limit: each sharing person's estimate is stored and worked out at most once every 30 days. The notice now says what the copy has, that the figures can be behind, how long it is kept, that a reset deletes it but keeps its date, and that a copy of the person's data has it without its date. If that change misses the release, these words come out again and the retirement paragraph goes back to its first form.
- The solicitor's E34 questions below are still open (owner, 22 December 2026: "Open without waiting").
- **Not checked:** accounts in production; the financial reset from end to end; the law's text.

Signed by an independent Fable decider on 24 December 2026, signed with changes (all applied verbatim), on the condition that the versions are released by 29 December 2026. The retirement copy wording was signed separately by an independent Fable decider the same day, with changes (applied verbatim). The owner approved the words on 24 December 2026 at 6:55 PM, from a card. The retirement copy wording was written after that card was posted, so it was put to the owner on its own card, and approved at 6:57 PM. Not legal advice; Fable is not a solicitor.

### Round 39: plainer sentences on the three pages (same versions)

Lines that read as clipped notes are now whole sentences. They go out in the versions of round 38, so those version lines and change summaries do not mention them.

- **Privacy notice 0.20:** the lawful basis for buying Flump Plus, the line above the list of companies, and the record of agreed versions.
- **Terms 0.11:** what happens to the account when somebody else's plan ends.
- **Cookies page 0.9:** the kind of each item loses a comma, the new `flump_household_invite` included, and four lifetimes are whole sentences.

An independent Fable decider checked on 24 December 2026 that each line keeps its meaning and that nobody needs an email about it. The owner approved the lines the same day at 9:38 PM ("Approve all of it"). Not legal advice; Fable is not a solicitor.

### Round 40: what the accessibility checks cover (accessibility statement 0.2)

The proof record for copy claims (owner, 24 December 2026, `docs/audit/plans/decisions/2026-12-24-proof-for-copy-claims.md`) found two lines in 0.1 that no longer held.

- **"Automated checks run on every change to Flump"** is now "Automated checks run on Flump as it changes". The component checks run on every pull request that can change what a component shows. The page checks (`.github/workflows/a11y-gate.yml`) run when a pull request opens and once a day, and not for changes to the phone app or the docs alone.
- **"We have not yet tested Flump with screen readers"** now makes one exception. Some phone screens have been tried: TalkBack on a Pixel 8 emulator with Android 17 (PRs 1501 and 1544: Reset, the menu, a picker, Retirement, fields, sections, switches and tick boxes). Not tried: a real phone, VoiceOver, NVDA, JAWS, and any screen of the website or the web app.
- **Three lines the decider made exact:** forced colours are checked at desktop width only; the keyboard walk covers the first 25 stops (`MAX_TAB_STOPS`); two stories (`ColorPalette`, `AccountDetails`) skip the colour contrast rule. When a waiver goes, so does that sentence.
- **Date:** it applies from the day it was written, as it asks nobody to do anything.

Signed by an independent Fable decider on 24 December 2026, signed with changes, which are applied verbatim. Not legal advice; Fable is not a solicitor.

### Round 41: looking around with an example (cookies page 0.10)

On the web, somebody with no account can look around Flump filled with example figures (`docs/audit/plans/decisions/2026-12-24-look-around-with-an-example.md`). The area is switched off. The cookies page must list its cookie before the area opens.

- **Cookies page 0.10:** `flump_example`, under "Items Flump needs", because it only keeps a choice the visitor makes. It is a session cookie (no `Max-Age`), HttpOnly, and is cleared on leaving the example and on signing in (`exampleCookie.server.ts`).
- **Nothing else changes:** the terms and the privacy notice stay as they are, because the cookie holds the example's name and nothing about the person.

The owner approved the words of the item on 25 December 2026, from a card. An independent Fable decider signed the page the same day with one change, applied verbatim: the version at the top of the page moves to 0.10 too. A test now holds the top of the page to its newest change. If the release is later than 25 December 2026, the date moves in all three places. Not legal advice; Fable is not a solicitor.

### Round 42: setting up with an AI app (privacy notice 0.21 and cookies page 0.11)

A person can set up from their own file with their AI app (`docs/audit/plans/decisions/2026-12-24-set-up-with-an-ai-app.md`). The owner opened it to testers on 25 December 2026, so two pages had to catch up.

- **Privacy notice 0.21:** the RevenueCat line no longer says "in Settings, under "Security"". The set-up screens on the phone have the same two buttons, "See plans" and "Restore purchases" (`apps/mobile/src/features/ai-set-up/usePlusStep.ts`), and the plan has moved to its own page in Settings. The line now names the buttons and no place. Also the version line and `legalChangeSummaries.ts`. What RevenueCat receives and why do not change, and it still starts only when one of the two buttons is pressed.
- **Cookies page 0.11:** `flump_ai_set_up`, under "Items Flump needs", because it only keeps the choices the person makes in the set-up they started. It is in sessionStorage and holds the account id, the app picked and which steps are done (`aiSetUpVisit.ts`). It is removed when the set-up is finished, on "Save and exit", when the person chooses the questions instead, on sign-out, and when the tab closes. The browser's own Back button does not remove it.
- **Dates:** the notice applies from 12 January 2027 with 0.19 and 0.20, so people are asked once. The cookies page applies from the day it was written. If the release is later than 25 December 2026, its date moves in all three places.
- **Before anybody else uses it:** both versions are released. The owner opened the switch to testers on 25 December 2026, before either was, and was the only tester known that day. No tester is added, and the switch is opened no wider, until both are released.
- **Told on:** nobody to tell. The owner is the only account known, and confirms it again at release.
- **Not checked:** accounts in production; who is on the list of testers; what else RevenueCat's SDK sends.

Signed by an independent Fable decider on 25 December 2026, signed with changes to this round only (applied verbatim). The words on the two pages were signed as written. The owner approved the words on 25 December 2026 at 2:39 PM, from a card. Not legal advice; Fable is not a solicitor.

### Round 43: view-only access (privacy notice 0.22, terms 0.12 and cookies page 0.12)

A person can let one named person, such as their accountant, look at parts of their finances for a set time ([decision](../audit/plans/decisions/2026-12-25-view-only-access.md)). It is switched off. The [DPIA](./dpia-view-only-access.md), section 5 item 3, asks for these pages first.

- **Privacy notice 0.22:** the words of DPIA section 6, unchanged: a new part, "View-only access", under "What we hold and why"; a new section, "If someone gave you view-only access"; a line each under "Details about your clients", "Who we share data with" and "How long we keep it"; what a copy has and what a person can object to under "Your rights"; the version line.
- **Terms 0.12:** a new section, "View-only access", in the words of DPIA section 6, and the version line.
- **Cookies page 0.12:** `flump_view_invite` and `flump_view_access_draft`, under "Items Flump needs". The first holds a link the person opened (`view-invite-cookie.server.ts`). The second keeps what the person ticked while they sign in again (`viewAccessDraft.ts`). It is in sessionStorage and never holds the other person's email address.
- **Dates:** terms 0.12 and notice 0.22 apply from 12 January 2027, with terms 0.5 to 0.11 and notice 0.19 to 0.21, so people are asked once. Both must be released by 29 December 2026, or their dates move. The cookies page applies from the day it was written. If the release is later than 25 December 2026, its date moves in all three places.
- **Before testers:** the three versions are released and the terms are in force, and the other items in DPIA section 5 marked "before testers" are done.
- **While it is switched off:** the three pages describe an area that nobody can open yet, as they did for households (round 38) and the example (round 41). They say more than Flump does, never less, and nothing is held until the area opens. A reader who looks in Settings before then finds nothing to stop. That is accepted.
- **PECR:** both items are strictly necessary, so neither needs consent. `flump_view_invite` carries the link the person opened through sign-in, as `flump_split_link` does. `flump_view_access_draft` keeps what the person entered through a sign-in Flump asked for.
- **The draft after 15 minutes:** it was no longer read, but it stayed in the tab until one of the other three events. The app now removes it at 15 minutes on any of its pages (`watchViewAccessDraft`), so the words are true as approved. On another site's page in the same tab, or in a tab the browser has put to sleep, it goes when the person comes back or closes the tab.
- **Told on:** nobody to tell. The owner is the only account known, and confirms it again at release. If anybody else has agreed to the terms by then, one email for the terms and one for the notice go out at release. Each gives the changes of every version that applies on 12 January 2027, and ends with view-only access, which is not open yet.
- **Not checked:** accounts in production; whether an email about terms 0.11 or notice 0.21 has already been sent; whether the sign-in service always passes on a confirmed email address; the law's text; the tests, which the decider did not run; the owner's cards, which the decider did not see. The solicitor's questions in DPIA section 5 are open.

Signed by an independent Fable decider on 25 December 2026, signed with changes to this round, the decision record and `data-map.md`, on the condition that the versions are released by 29 December 2026. After signing, the app was changed to remove the draft at 15 minutes; a second independent Fable decider checked the bullet on the draft and the `flump_view_access_draft` row of `data-map.md` against that code, by reading it. The words on the three pages were signed as written. The owner approved the notice and terms words on 25 December 2026 at 10:37 AM, and the two cookies items and the release of all three at 10:51 PM, from cards. The owner has not seen the cookies page's version line, which says only what the two items say. Not legal advice; Fable is not a solicitor.

### Round 44: no more "test phase" (privacy notice 0.23 and terms 0.13)

The owner chose on 26 December 2026, from a card, that both pages stop saying Flump is in a test phase as soon as possible, before Flump opens to everyone.

- **Terms 0.13:** the description and the introduction no longer mention it. "Flump is in a test phase" becomes "What you can expect from Flump", with the same two lines under it. The 30 days' notice for ending an account names "closing Flump" instead of "closing the test phase". "(preview)" goes from "The AI connection" and "Group expenses".
- **Privacy notice 0.23:** the sentence goes, and "(preview)" goes from three headings. What Flump holds and does is unchanged.
- **The note on every legal page** is now "Written and checked with AI tools. A solicitor has not reviewed this page." The cookies page and the accessibility statement keep their versions, because their own words do not change.
- **The calculators in both apps** say "Free to use" instead of "Free during the beta", as the marketing site has since 24 December 2026.
- **What we are responsible for is unchanged:** that section never relied on the test phase, and "Flump may change, have faults or be unavailable at times" stays.
- **Dates:** terms 0.13 and notice 0.23 apply from 12 January 2027, with terms 0.5 to 0.12 and notice 0.19 to 0.22, so people are asked once. Both must be released by 29 December 2026, or their dates move.
- **Accepted "for the beta" only, so still open before Flump opens to everyone:** the four points on the solicitor list that the owner accepted on 25 November 2026, the regulatory-status wording (owner step 5) and the provider contracts (owner step 1).
- **Told on:** nobody to tell. The owner is the only account known, and confirms it again at release.
- **Not checked:** accounts in production; the law's text; whether the provider contracts are signed.

Signed by an independent Fable decider on 26 December 2026, with changes, applied verbatim: the "(preview)" labels go too, and both version lines say so. The calculator lines were written after signing, in words the owner had already approved for the site. The owner approved all of the words above on 26 December 2026 at 12:25 AM, from a card. Not legal advice; Fable is not a solicitor.

### Round 45: the optional items go (cookies page 0.13)

Owner decision, 25 December 2026: no banner and one small "Privacy choices" link in place of the two switches in the web app's Settings (`docs/audit/plans/decisions/2026-12-26-privacy-choices-link.md`). The cookies page loses its "Optional items" section and switch, because scroll positions, which illustrations have played and the setup step count are now held in the page's memory only. `flump.section-open` moves to "Items Flump needs": it is written only when the person opens or closes a section, as `flump-theme` is when they pick a theme (PECR Schedule A1 paragraph 4, a record of selections made). `react-router-manifest-version`, which the routing library writes to stop repeated reloads after a release, is listed for the first time. Nothing rests on paragraph 6 any more. The way to stop visits being counted in the app is worded for the new link. The privacy notice says "switch off "Count my visits" in Settings", which stays true, so it does not change.

Signed by an independent Fable decider on 26 December 2026, signed with changes (applied verbatim): the line about reloading in the section's introduction, and a plain statement that the remembered sections can no longer be switched off. Not verified: production, and that the date on the page is the day it is released. If the release is later than 26 December 2026, the date moves on the page and in `legalPages.ts`. The decider signed this as 0.12; view-only access took that number first, so it is 0.13, with the same words. The owner approved the words, and that sections stay remembered with no switch, on 26 December 2026 at 1:44 AM, from a card. Not legal advice; Fable is not a solicitor.

### Round 46: which advert brought somebody (privacy notice 0.24 and cookies page 0.14)

The owner will run paid adverts and chose on 26 December 2026 to save the advert's name with a new account and to remember it in the browser, with consent (`docs/audit/plans/decisions/2026-12-26-measure-our-adverts.md`).

- **The question** is asked only of somebody who arrives by an advert's link, with "Reject" and "Accept" alike. It says that the name is saved with an account unless they reject.
- **Accept:** one cookie, `flump_advert`, for 30 days or until an account is created (consent, PECR regulation 6). **Reject:** the word "no" for 183 days, which records a choice (Schedule A1 paragraph 4), and nothing is saved with an account.
- **No answer:** nothing is stored in the browser. The name stays in the links they press and is saved with a new account, on legitimate interests. A "Reject" is the objection made in advance.
- **Global Privacy Control or Do Not Track:** not asked, and nothing carried or saved.
- **Replaced as no longer plainly true:** "Flump uses no advertising or tracking tools", in the notice and on the security page. "No other company's trackers are loaded" stays, and is still true.
- **Dates:** notice 0.24 applies from 12 January 2027 with 0.19 to 0.23, so people are asked once. It needs no 14 days' notice. Released on or after 12 January 2027, it takes its release day. Cookies 0.14 applies from the day it is released, so its date moves if that is later than 26 December 2026.
- **Weakest point, by the decider's own account:** somebody who ignores the question is treated as somebody who accepts, except for the cookie. Three questions are on the solicitor list. If a solicitor says that a name in a link needs consent, save it only after "Accept".

Signed by an independent Fable decider on 26 December 2026, signed with changes, applied verbatim: the question's second sentence, the notice's whole paragraph, "What we do not hold", the ways to withdraw and to object, two lines on the cookies page and the security page's line. Its conditions: a "Reject" is honoured where cookies are blocked (fixed, with a test), and the owner approves the changed lines. The owner chose the question's sentence on 26 December 2026 at 1:22 AM, from a card. The owner approved the page lines on 26 December 2026 at 1:45 AM, in a message. After signing, the status under the cookies page's button was made to speak of "this browser" only. Not verified: the law's text, the ICO's final guidance and production. Not legal advice; Fable is not a solicitor.

### Round 47: emails about a Flump Plus plan (privacy notice 0.25 and terms 0.14)

The UK subscription rules in the Digital Markets, Competition and Consumers Act 2024 start on 1 January 2027. The owner asked on 26 December 2026 for the reminders to be built, and chose a full refund when a yearly plan renews and somebody cancels within 14 days.

- **Key terms on the order form:** each of the six texts says when reminders go. The three annual ones add the new 14 days at each renewal. The Act asks for both before somebody pays (Schedule 23, paragraphs 10 and 11).
- **Terms 0.14:** the same two facts, in "Flump Plus".
- **Privacy notice 0.25:** a group for the emails and the record kept of them, and that record's time limit.
- **Dates:** both apply from 12 January 2027 with terms 0.5 to 0.13 and notice 0.19 to 0.24, so people are asked once. Both must be released by 29 December 2026, or their dates move. The key terms apply to each order from the day they are released.
- **Approved:** the owner approved the exact words on 26 December 2026 at 1:47 AM, from a card.
- **Checked:** an independent Fable decider read the words on 26 December 2026. Its changes to the terms, the notice and the renewal email are in. It asked for the first payment as the "previous amount" before a first renewal. That was not taken, because the Act asks only for the previous renewal payment, if there is one (Schedule 23, paragraph 32).
- **The reminder periods** are Flump's own. The Act asks the seller to state the period and to leave reasonable time before the last day to cancel (section 259).
- **Not checked:** no solicitor has read the emails or the new lines. Not legal advice; Fable is not a solicitor.

### Round 48: past pay and expense groups through an AI app (privacy notice 0.26)

The owner chose on 26 December 2026 that AI apps may read past pay, saved plans and expense groups. Notice 0.19 said that past pay is never shown to an AI app, and nothing said that a group could be read by one.

- **Past pay:** an AI app reads it only while "Income and profile details" is shared with it. The promise about the household stays.
- **Expense groups:** an AI app reads a group only while Group expenses is shared with it, a choice that starts off. Other people's names go only while "Show names and details" is on, as for clients' names. The section for someone added to a group says so too.
- **Saved plans:** no line changes, because the notice made no promise about them. "Your AI app" already says that the person chooses what the connection can read. `dpia-mcp.md` v0.34 says no app reads plans, and solicitor question 10 is open. Both are revisited before that read is built.
- **Nothing is sent before the notice applies.** The parts that read these are not built yet. Each stays closed until 12 January 2027.
- **Dates:** 0.26 applies from 12 January 2027 with 0.19 to 0.25, so people are asked once. The terms' 14 days do not cover the notice. The notice does promise to tell people before a change to data they have already given takes effect, and this is one. Released before 12 January 2027, the change email meets that. Released later, the reads stay closed until the email has gone.
- **Told on:** nobody to tell. The owner is the only account known, and confirms it again at release.
- **Conditions on the build:** while "Show names and details" is off, what a cost was for and the group's name are hidden too, since either can name a person. The dialog for that switch names other people's names in expense groups, in words the owner approves. `data-map.md` (pay history and expense group rows), `ropa.md` rows 3 and 22 and `dpia-mcp.md` change in the same pull request.
- **Approved:** the owner approved the exact words on 26 December 2026 at 8:16 AM, from two cards.
- **Checked:** an independent Fable decider read the words on 26 December 2026 and signed them with no change. Its changes to this record are in.
- **Not checked:** no solicitor has read the new lines. Not legal advice.

### Round 49: signing people out by themselves (cookies page 0.15)

The owner approved on 26 December 2026 that the website signs people out after 15 minutes without use, about a minute after they close it, and after 12 hours at most, unless they keep that browser signed in (`docs/audit/plans/decisions/2026-12-26-website-automatic-sign-out.md`).

- **Two new items**, both under "Items Flump needs": `flump_web_sign_in`, the signed record of the sign-in, and `flump_open`, which says that a tab is open. They exist only to protect the account of somebody who has signed in (PECR Schedule A1 paragraph 4). Nothing else reads them.
- **Shorter lives:** the session cookie and `flump_has_session` now go with the browser. They last up to 14 days only for a person who turns on "Keep me signed in on this browser".
- **Privacy notice and terms:** no line in either says how long a sign-in on the website lasts, so neither changes.
- **Date:** it applies from the day it is released, so its date moves if that is later than 26 December 2026.

Signed by an independent Fable decider on 26 December 2026, signed with changes, applied verbatim: the sign-in reference named in `flump_web_sign_in`, its kept life stated as up to 14 days, and the life of `flump_open` when a browser is kept signed in. Not verified: the WorkOS dashboard and production, and no solicitor has read the page. Not legal advice; Fable is not a solicitor.

### Round 50: approving an AI app as it signs in (cookies page 0.16)

A person can approve an AI app in the middle of its sign-in (`docs/audit/plans/decisions/2026-12-25-approve-during-sign-in.md`). It is off, and the page lists its cookie before it is switched on.

- **One new item**, under "Items Flump needs": `flump_app_sign_in`. It carries the sign-in the person started through to the question, as `flump_split_link` carries a link, so it is strictly necessary (PECR Schedule A1 paragraph 4). It holds no name, email or figure.
- **Privacy notice and terms:** neither says where an app is approved, so neither changes.
- **Date:** it applies from the day it is released, so its date moves if that is later than 26 December 2026.
- **Checked:** an independent Fable decider read the words on 26 December 2026 and signed them. Its one change, to the next line, is in.
- **Approved:** the owner approved the exact words on 26 December 2026 at 12:33 PM, from a card.
- **Not checked:** that `AI_APP_SIGN_IN` is off in production (the code treats unset as off), and no solicitor has read the page. Not legal advice.

## Judgement calls the reviewer made

- **Controller and processor for client details:** the user as controller and Flump as processor is the right split.
- **Responsibility section (Consumer Rights Act 2015, Part 2):** fair and transparent in its reading; nothing found that is likely to be unenforceable. There is no cap, so a sole trader carries unlimited foreseeable loss.
- **Acceptance of the terms:** recorded at sign-up since round 6, before onboarding and again when a version changes.
- **No cookie banner:** correct. Sign-in, invite, theme, "Reduce motion", the opt-out record and the onboarding seed are strictly necessary (PECR Schedule A1 paragraph 4). The four optional keys (three in sessionStorage, one in localStorage) rest on paragraph 6 and the switch is a sufficient simple, free means of objecting, on both sites.
- **No regulatory-status sentence in the terms:** acceptable for the beta (that wording is the owner's, E7). A launch risk the owner must decide, because users may assume complaint and compensation schemes apply.

## What could not be verified

- Whether the Railway DPA is signed and the Sentry DPA accepted; either company's Data Privacy Framework listing; Sentry's storage region.
- Railway's backup behaviour, what its logs hold and for how long; Sentry's retention period.
- That the request counters are swept without the retention job.
- That the session cookie is renewed on use ("up to 14 days after you last used Flump" holds as an upper bound either way).
- What cookies WorkOS's hosted sign-in pages set.
- Whether work log entries on issued invoices can be deleted.
- An accessibility gate run covering the four new routes (it runs on the pull request, and is advisory).
- The deployed state of AI imports.
- The ICO fee tiers and amounts (the ICO page read gave the duty, not the figures) and whether the fee is paid.

## Sources read on 25 November 2026

- legislation.gov.uk, latest revised text: PECR 2003 regulation 6, 6A and Schedule A1 (substituted 5 February 2026); Data Protection Act 2018 section 164A (fully in force 19 June 2026); UK GDPR Articles 13 and 14; Consumer Rights Act 2015 sections 33, 46, 48, 49, 57, 62, 64, 65, 68, 71 and Schedule 2; Equality Act 2010 sections 20 and 29; the Public Sector Bodies (Websites and Mobile Applications) (No. 2) Accessibility Regulations 2018, regulation 3.
- ico.org.uk: "What privacy information should we provide?"; the guidance on storage and access technologies (final, 29 April 2026) and its exceptions page; the data protection fee page.
- The providers' own data processing terms: Railway, WorkOS and Sentry.
- Not read: UK GDPR Articles 4 and 28 on legislation.gov.uk (Article 28(3) was applied from the reviewer's knowledge); the ICO's complaints guidance (the address tried returned 404).

## Business details on the pages

All in `packages/business-details/src/index.ts`, and all real since the company was registered on 22 December 2026. Each page prints a notice while any of the first three is a placeholder, and the launch guard refuses a public launch while any remains.

| Field | Shown as | Used on |
| --- | --- | --- |
| `legalName` | "Flump Tech Ltd" | Controller name in the privacy notice and the terms; footers |
| `registeredOffice` | "124 City Road, London, EC1V 2NX" | Controller address in the privacy notice and the terms; footers |
| `supportEmail` | `support@flump.io` | Every contact, rights, complaint and accessibility link |
| `companyNumber` | "17648881" | Footers only, not the legal pages |
| `icoRegistration` | "ZC335894" | Privacy notice, "Who is responsible for your data" |
| `securityContact` | `security@flump.io` | The security page only |

## Steps only the owner can take

1. **Before pointing real people at the pages:** sign the Railway DPA (DocuSign), accept the Sentry DPA, and check both companies' Data Privacy Framework listings. Record the dates in `ropa.md`.
2. **Before pointing real people at the pages:** fill the controller's name and address and a mailbox that is read. UK GDPR Article 13 and section 164A are not met while the address is unmonitored.
3. Done on 24 December 2026: registered with the ICO as Flump Tech Ltd, ZC335894, and the fee paid. It renews every year.
4. **By 3 December 2026:** confirm the first retention run after the deploy that schedules it in the backend (D5 revised on 25 November 2026; the Railway cron service is now optional). Then the backup job and its bucket rule, and state the backup period in the privacy notice.
5. Decide the regulatory-status wording for the terms before a public launch.
6. Decide whether to move hosting to EU West (`docs/runbooks/region-move.md`). The privacy notice and `ropa.md` change with it.
7. Delete the `TERMS_VERSION` variable from the Railway backend service if it is set. The backend no longer reads it (terms versions come from `LEGAL_PAGES`) and logs one warning at boot while it is there.
8. Withdrawn on 28 Nov 2026: the questions after a check-in were removed from the app, so no assessment or reading of answers is needed.
9. Email testers when the terms change by more than a wording fix, and 30 days before ending an account or closing Flump. The terms promise both, and nothing in the app sends email.
10. Answer privacy requests within one month and acknowledge complaints within 30 days.

## For a solicitor before public launch

Open items for the owner from the terms acceptance decider (round 6):

- Whether "agree or lose access" when the terms change is fair under the Consumer Rights Act 2015.
- No record of acceptance survives account deletion, so there is no evidence of what a deleted account agreed to.
- Nothing confirms that a person is 18 or over and lives in the UK, which the terms require.
- Whether a wording-only fix to the terms could skip asking everyone to agree again (today every new version asks).

**Owner decision, 25 November 2026:** the owner accepted these four points for the beta ("approve the points in terms of use", said to the coordinator session). This is the owner's decision to go ahead with them as they are during the test phase, not a solicitor's review. They stay on this list for a solicitor before public launch.

Earlier items:

- The financial regulation perimeter and the status wording.
- Uncapped responsibility for loss, and the trading form.
- The processor terms for client details, a transfer risk assessment and a data protection impact assessment.
- How the terms are incorporated, including gratuitous contracts in Scotland.
- The information duties that apply once Flump charges.
- The legitimate interest assessments behind the privacy notice.
- Remembered sections (round 43): whether `flump.section-open` is a record of selections made (paragraph 4) or appearance (paragraph 6). If paragraph 6, it needs a way to object or should last only for the visit.
- Counting visits (round 17): whether event-level rows with a daily-rotating visitor code, kept 25 months, fit PECR Schedule A1 paragraph 5; if not, cut retention to 13 months or less.
- The number of children for Child Benefit (round 23): whether one number with no names or ages needs any extra care as data about children, and whether its lawful basis is sound.
- News and offers by email (round 25): whether the consent wording and record meet PECR regulation 22, and whether keeping a leaver's address at Resend for 12 months is sound.
- Reminder emails: the PECR opinion that `docs/runbooks/email.md` waits for before `CHECK_IN_REMINDERS_ENABLED` is set.

Every list of questions for the solicitor, in this file and elsewhere, is indexed in [`solicitor-questions.md`](./solicitor-questions.md) (22 December 2026).

### E34 households (added 25 November 2026)

Questions from the draft household DPIA ([`dpia-household.md`](./dpia-household.md)), written by Claude Fable (an AI model). None is answered. The feature is built behind a switch that is off by default (owner, "Build it gated now", 25 November 2026), and the owner decided on 25 December 2026 to open it. The section numbers are the DPIA's.

1. **Roles (3).** Is Flump a separate controller for each member, with no joint controllership between Flump and the members or between the members? Does the personal or household exemption (Article 2(2)(a)) cover a member who views the other's shared items, including a self-employed member's business items?
2. **Lawful basis (4).** Is contract (Article 6(1)(b)) with the sharing member enough to show their item to the other member? What basis covers a joint item entered by one person before the other has joined?
3. **Special category data (4).** Does storing a link between two partners' accounts need an Article 9 condition?
4. **Joint items and erasure (5.1).** Each account has one owner, joint or not. The other member sees it only while its owner shares it; nothing is copied to them, their export does not hold it, and erasing the owner's data erases it. Does that meet both people's Article 15 and 17 rights where the account is held jointly, so that its balance is also the other holder's information? Must anything more be given to a joint holder who asks?
5. **Access requests about the other member (5.2).** May Flump refuse to give, and refuse to confirm or deny, the other member's shared items, the existence of unshared items, and the dates they joined or left, under Article 15(4) and the Data Protection Act 2018, Schedule 2, paragraph 16? What should the reply say so that it reveals nothing?
6. **Leaving without notice (5.5).** Is it fair and transparent to tell the remaining member nothing when the other leaves or stops sharing, if both were told in advance at joining and in the privacy notice?
7. **Retention (5.6).** Is deleting the membership and household rows on leaving, keeping only a joining and a leaving event on each person's own audit trail for 13 months, acceptable, or must anything be kept (for example to answer a later complaint)?
8. **A breach between members (6).** If a fault shows one member's unshared data to the other, what must each be told, and how, where telling one could put the other at risk?
9. **A partner's AI connection (7).** Does the item owner's opt-in switch change the role and lawful basis questions already open in `dpia-mcp.md` sections 3 and 4?
10. **Terms.** What must the terms say about joint items (each borrower's liability is unchanged by the share recorded), about a member's responsibility for what they share, and about Flump's responsibility if sharing is misused by a member?
11. **Duties around abuse.** Does naming a support service on the sharing screen, or knowing the feature can be misused, create any duty for a sole trader who is not FCA-regulated and has signed no code? Does anything in the Domestic Abuse Act 2021 bear on the design?
12. **Is the DPIA mandatory, and is ICO prior consultation (Article 36) needed** if the owner judges the risk to a coerced member remains high?
13. **A partner who never joins.** Is a person whose joint liability a user records, without their knowledge, owed a privacy notice of their own (Article 14)?
14. **Tax wording.** The Marriage Allowance line in "Assumptions and UK rules" (plan section 2) and the Child Benefit charge for two incomes: is one neutral line each, the same for every user, within the advice boundary? Also the Income page's Child Benefit estimate (December 2026): the amount, the charge at the income given, and the line that a person can claim and choose not to be paid.

## Follow-ups for engineering

- Remove the four terms-acceptance entries from `packages/api-contract/openapi-breaking-allowlist.json` in the first PR after terms acceptance merges; the checker fails on unused entries.
- The mobile app must handle 403 `terms_not_accepted` with its own acceptance screen before it is released (E12 parity log, 25 November 2026).

- Home screen figures (F4, built 23 December 2026, closed twice). Before the `homeWidget` area opens for anyone, or any build is made with `EXPO_PUBLIC_HOME_WIDGETS=on` for anyone but the owner: (1) the security page's "phone" fact becomes "On your phone, saved figures are encrypted, and you can lock the app and hide amounts. If you choose to show figures on your home screen, your phone keeps those outside Flump's encryption."; (2) the privacy notice, "Details about your clients", becomes "In the app on your phone, your clients' details are shown but not kept on the phone, with one exception. If you turn on a client's name for your home screen, your phone keeps that name outside Flump's encryption. It is replaced when you turn that off or sign out in the app.", with a version bump, a review round here and the change email; (3) the figure widgets are tried on an iPhone and an Android phone, including the lock screen and a backup and restore (still open: on 23 December 2026 an iPhone simulator, which has no passcode, still showed One figure's figure in Today View while locked, so the cover is unproven until tried on an iPhone with a passcode); (4) the solicitor question in `solicitor-questions.md` has an answer or a recorded decision to go ahead; (5) the Hide amounts hint says it covers the home screen too. Fable decider ruling, `fable-decider`, 23 December 2026. Not legal advice.
- Add the legal routes' visual baselines from the pull request's CI run.
- Add a row to this file, and bump the page's version, with every later change to the wording.
