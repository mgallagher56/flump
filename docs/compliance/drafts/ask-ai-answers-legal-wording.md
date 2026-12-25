# AI answers ("Ask about this page"): privacy notice and terms wording

Status: shipped, 21 December 2026, agent-drafted. Decisions: accepted on 21 December 2026 (owner: privacy 0.10 and terms 0.4 both apply from 5 January 2027). The wording below is on the live pages as privacy notice 0.10 and terms of use 0.4, both written 21 December 2026 and applying from 5 January 2027.

This file holds the wording for the privacy notice (`apps/marketing/src/pages/PrivacyPage/PrivacyPage.tsx`) and the terms of use (`apps/marketing/src/pages/TermsPage/TermsPage.tsx`) that cover in-app AI answers. It was kept off the pages until the owner chose the date: adding a version to `LEGAL_PAGES` (`packages/business-details/src/index.ts`) fires the terms acceptance gate on that version's date (see "Version handling" below). The placeholders are filled: privacy version 0.10, terms version 0.4, written date 21 December 2026, applying date 5 January 2027, allowances 3 and 30 (`AI_QUESTIONS_PER_MONTH`).

Internal records changed in the same PR: [`docs/legal/ropa.md`](../../legal/ropa.md) (row 18, Anthropic as a processor), [`docs/legal/dpia-ask.md`](../../legal/dpia-ask.md) (the DPIA addendum) and [`docs/legal/data-map.md`](../../legal/data-map.md).

## Facts the wording rests on

Checked in the code at `origin/main` `d7a278c64` on 21 December 2026.

- **Switch.** Rollout key `ask`, `off` by default (`apps/backend/src/features/feature-flags.ts`). `testers` means the admins in `BETA_ADMIN_USER_IDS` only (`packages/api-contract/src/domains/features.ts`). The server also needs `ASK_ENABLED=true` and an `ANTHROPIC_API_KEY` (`apps/backend/src/config/ask.config.ts`).
- **Opt-in.** Nothing is sent until the person turns on AI answers, on the page help's consent step or the "AI answers" switch in Settings (web: "Privacy and browser storage"; phone: Data). The opt-in is an open `consents` row of kind `ai_answers` (`PUT /v1/me/ask-consent`). Turning it off withdraws the consent and deletes every saved answer in one transaction (`AskStore.setOptedIn`, `apps/backend/src/modules/ask/ask.store.ts`).
- **Questions.** Two, on the Budget page: "How can I improve my budget?" and "How could I make my budget easier to keep to?" (`packages/finance-engine/src/ask/questions.ts`; advice boundary policy v1.1).
- **What is sent.** The budget figure pack (`packages/finance-engine/src/ask/figure-pack.ts`): totals, up to 8 categories and up to 6 lines not marked Essential, monthly amounts rounded to the nearest £10, and yes or no flags. Custom names are replaced by Flump's neutral labels ("Bills 2"). No name, email, account name or number, note or typed text. Debt and mortgage lines and categories recognised by name have no slot of their own; their payments stay inside the group totals.
- **To whom and where.** Anthropic's Claude API: `claude-sonnet-5-5` writes the answer, `claude-haiku-5-5` checks it (`apps/backend/src/modules/ask/ask-cost.ts`). `inference_geo: "us"` (`ask-model.client.ts`). Anthropic's published commercial terms: API inputs and outputs deleted within 30 days by default, not used for training; DPA with the UK Addendum.
- **Answer checks.** The model writes slot ids, never digits; Flump fills in the person's own figures. Word lists (`ADVICE_PATTERNS`, `ASK_JUDGEMENT_PATTERNS`, `ASK_IDEAS_FORBIDDEN`) and the topic fence run on the model's text, then the second model can veto. An answer that fails is not shown (`packages/finance-engine/src/ask/answer.ts`).
- **What Flump keeps.** `ask_answers`: the latest answer to each question, text and slot ids only, no amounts. Deleted when answers are turned off, by a financial reset and with the account. `ask_usage`: one row per question (question, month, tokens, cost, outcome, reason, time), no figures or text, 13 months (`apps/backend/src/modules/ask/retention-policies.ts`), kept on a financial reset, deleted with the account. Both are in the data export (`apps/backend/src/modules/ask/user-data.ts`).
- **Allowance.** Free 3 questions a calendar month, Flump Plus 30 (`FREE_AI_QUESTIONS_PER_MONTH`, `PLUS_AI_QUESTIONS_PER_MONTH`, `apps/backend/src/billing/plan.service.ts`; since 21 December 2026 read from `AI_QUESTIONS_PER_MONTH` in `@flump/business-details`). A fallback answer never counts. A daily cap and a daily spend breaker answer "busy" or "try again tomorrow" (`ASK_COPY.failed`).

## Privacy notice wording

### New subsection in "What we hold and why", after "The AI connection (preview)"

> **AI answers (preview)**
>
> If you turn on AI answers, you can ask Flump's questions on the Budget page, such as "How can I improve my budget?". An AI model writes the answer from your figures.
>
> To write it, we send Anthropic, which runs the AI model Claude, the figures that question needs. That is your budget's totals and some of its categories and lines. Each amount is rounded to the nearest £10. Flump's own labels, such as "Bills 2", replace the names you gave them.
>
> We never send your name, your email address, account names or numbers, notes or any words you typed. Lines and categories that Flump recognises as debt or mortgage payments are not sent on their own.
>
> A second Claude model checks each answer before you see it, and so do Flump's own checks. Flump shows no answer that fails a check. The AI model does not write amounts: Flump adds them from your own figures.
>
> Answers are general ideas about your budget, not advice. What you change is up to you.
>
> We keep the latest answer to each question so that you can read it again. It is kept as text with no amounts. We also keep a log of each question you ask: which question, when, how it ended, and its size and cost to us. The log holds no figures and no answer text. It counts how many questions you have left this month.
>
> Lawful basis: your consent for sending your figures to Anthropic and keeping your answers. Our contract with you for counting your questions. Our legitimate interest in limiting cost and misuse for the rest of the log.
>
> You can turn AI answers off in Settings at any time. Your saved answers are deleted at once. We cannot take back what was already sent, but Anthropic deletes it within 30 days, unless the law or its safety rules make it keep it longer.

### "Who we share data with": new item in the list of processors

> **Anthropic** (Anthropic, PBC, a US company) writes AI answers, if you turn them on. It receives the rounded figures and labels described above, never your name or email address. It does not use them to train its AI models.

### "Where your data is kept": first paragraph, replacing it

> Our servers and database are in the EU, in the Netherlands. All six providers above are United States companies. They can handle your data in the United States. Anthropic writes AI answers in the United States. Stripe also handles data in the United States. So your data leaves the UK.

### "Where your data is kept": second paragraph, first sentence replaced (21 December 2026)

> UK law recognises the EU as protecting personal data adequately, so data kept in the Netherlands needs no extra safeguard. Data that reaches a United States company does need one. For each provider it is one of two things.

Hosting corrected 21 December 2026: Railway region `europe-west4-drams3a` (EU West, Amsterdam) for the web, backend and Postgres services and the Postgres volume, checked in Railway 21 December 2026. The earlier draft said the United States.

### "How long we keep it": new items

> - **AI answers:** the latest answer to each question, until you turn AI answers off, delete your financial data or delete your account.
> - **The log of AI questions:** 13 months, or until you delete your account if that is sooner. Deleting your financial data does not delete it.
> - **What we send Anthropic for an AI answer:** Anthropic deletes it within 30 days, unless the law or its safety rules make it keep it longer.

### "Your rights": changed items

> - **Get a copy.** (add at the end) The file includes your saved AI answers and the log of AI questions.
> - **Withdraw a permission.** Remove an AI connection in Settings and it stops working at once. Turn off AI answers in Settings and we stop sending your figures and delete your saved answers.

In the bold objection paragraph, "notes you send from the app and emails about this notice" becomes "notes you send from the app, the cost part of the log of AI questions and emails about this notice".

### "Changes to this notice": new version line, and the change summary

> Version 0.10, 21 December 2026: adds AI answers, what we send Anthropic to write them, and how long we keep answers and the log of AI questions. Adds Anthropic.

`packages/business-details/src/legalChangeSummaries.ts`, `privacy`: "Adds AI answers, what we send Anthropic to write them, and how long we keep answers and the log of AI questions. Adds Anthropic. Corrects where our servers and database are: the EU (the Netherlands), not the United States."

## Terms of use wording

The terms cover AI features ("The AI connection (preview)") and say what each plan includes ("Flump Plus"). AI answers add a monthly allowance on both plans, so the terms need a version too.

### New section after "The AI connection (preview)", id `ai-answers`

> **AI answers (preview)**
>
> - If you turn on AI answers, an AI model writes answers to Flump's questions from your figures.
> - Answers are general ideas, not advice. They can be wrong or leave things out. What you change is up to you.
> - Flump checks each answer and shows none that fails a check. Amounts in an answer come from your own figures, not from the AI model.
> - The free plan includes 3 questions a calendar month and Flump Plus includes 30. A question we could not answer does not count.
> - We may pause questions for a while, for example when demand is high.
> - You can turn AI answers off in Settings at any time. The privacy notice says what we send and keep.

### "Flump Plus": first list item, replacing it

> Flump Plus removes those limits, includes the AI connection and gives you 30 AI answers a calendar month.

The allowances come from one home (AGENTS.md section 16): `AI_QUESTIONS_PER_MONTH` next to `FREE_PLAN_LIMITS` in `@flump/business-details`. The backend enforces them from there (`plan.service.ts`) and the terms page quotes the same constant. `FREE_PLAN_LIMITS`'s comment changed with it.

### Version line and change summary

> Version 0.4, 21 December 2026, applying from 5 January 2027: adds AI answers, which are general ideas and not advice, and how many questions each plan includes.

`legalChangeSummaries.ts`, `terms`: "Adds AI answers, which are general ideas and not advice, and how many questions each plan includes."

## Version handling: the evidence

1. **Every privacy version fires the gate.** `TermsAcceptanceService` (`apps/backend/src/modules/profile/terms-acceptance.service.ts`) requires an agreement whose `privacyNoticeVersionShown` is the privacy version in force or newer. On the day a new privacy version's `effectiveFrom` comes, everyone who has not been shown it gets `403 terms_not_accepted` until they agree again. Earlier privacy versions applied the day they were written (owner, 11 December 2026), with no notice period: the notice is information.
2. **Terms need 14 days.** The terms promise the new version on the page "at least 14 days before it applies", and an email for any change beyond a wording fix. Until then the gate only offers it early (`hasUpcomingAcceptanceChange`).
3. **Terms 0.3 is pending.** It applies from 3 January 2027 (`TERMS_PLUS_EFFECTIVE_FROM`). A terms version written on 21 December 2026 could apply from 4 January 2027 at the earliest. Changing 0.3 itself is not open: people may already have agreed to it early.
4. **The privacy notice promises notice before a change "affects how we use data you have already given us".** AI answers send existing budget figures to a new processor, but only after each person's opt-in.
5. **The feature is off.** `ask` is `off`. `testers` reaches only the admins. Nobody else's data is sent until the owner sets it to `on`.
6. **Emails.** Each version with a change summary is emailed when an admin starts a send (ROPA row 17).

Owner decision, 21 December 2026: privacy 0.10 and terms 0.4 ship now, both applying from 5 January 2027, so a person who must agree again does so once for the pair. Terms 0.4, written 21 December, gets the 14 days' notice (4 January at the earliest). What stays for the owner: whether to send the change emails, and when `ask` goes `on`. See "Owner decisions" in [`dpia-ask.md`](../../legal/dpia-ask.md).
