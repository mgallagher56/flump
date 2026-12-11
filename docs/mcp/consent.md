# AI connection consent and disclosure copy (E17-N19)

> **DRAFT, agent-drafted, unreviewed, not legal advice; owner reviews and signs later.**
> Do not ship this wording until the owner has signed it. Placeholders are marked `[PLACEHOLDER]`.

Used at token creation (AI connections) and on any future OAuth consent page.

## 1. Consent screen copy

**Title:** Connect an AI assistant to Flump

**Body:**

You are about to let **[CLIENT NAME]** read parts of your Flump data. It will be able to see:

| Data category         | What the assistant can see                                                                                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Accounts              | Account balances and types, and whether each is connected to a bank. Account names are replaced with generic labels.                                                           |
| Budget                | Your budget summary and entries. Free-text notes are not sent. Bank names and account numbers are removed from entry names; the rest of the name is sent.                      |
| Tax records           | Your tax records for a tax year and the totals worked out from them. Notes and receipts are never sent.                                                                        |
| Balance history       | Your recorded monthly balances for each account, and which months have no balance recorded.                                                                                    |
| Savings goals         | The account, target amount and target date of each goal. What a goal is for only with full read access, cleaned and cut to 60 characters.                                      |
| Debts                 | Debts, rates and payments.                                                                                                                                                     |
| Forecast and planning | Net worth forecasts, your retirement plan, and pension and mortgage inputs you have saved.                                                                                     |
| Profile basics        | Region, birth year, employment, salary, pension, student loan plans, housing cost and similar planning inputs. Never your name, email or picture.                              |
| Invoices              | Invoice numbers, status, dates, VAT rate and totals, and which work log entries are on each. Client names only with full read access. Client email and address are never sent. |
| Work log              | Dates, hours, hourly rates and amounts of your work log entries, and whether each is on an invoice. Client names and notes are never sent.                                     |
| Work log descriptions | Only with full read access, cleaned and cut to 60 characters. Without it, descriptions are not sent.                                                                           |

**If you let this connection propose changes:** it can prepare accounts and month-end balances as an import, and propose adding, changing and deleting your work log entries, Self Assessment records and budget entries. It can also propose new draft invoices, changes to drafts, deleting drafts and changes to your invoicing settings. It can propose adding, changing and deleting month-end balances and savings goals, changing an account's type, rate, limit and other figures, and deleting an account with its balance history and goals. It cannot rename an account or set what a goal is for. On an account connected to your bank, it cannot delete the account or its balances, or change its type or change a past month's balance. It cannot change a bank connection. It can propose changes to your retirement plan and to the financial details in your profile: birth year, employment, salary, take-home pay, pension, tax region, student loan plans and housing cost. It cannot change your name, email or picture, or any other setting. It cannot issue, send, mark paid or void an invoice, or change one that is no longer a draft. It cannot change your business name, email, address or VAT number. It cannot attach, change or read receipts, cannot delete a Self Assessment record that has a receipt, and cannot link a record or a budget entry to an account. Nothing is saved until you review the changes and save them in Flump. You confirm any delete yourself. You can undo a saved set of changes for 30 days; an entry you have changed since is left as it is. A deleted draft invoice comes back only if its number has not been used again and at least one of its work log entries is still there and not on another invoice.

**Client:** [CLIENT NAME] (the app or tool holding this token). Only connect clients you trust.

**Revocation stops future access only.** When you revoke this connection, the assistant can no longer read your Flump data. Anything it has already read stays with that assistant and its provider, and Flump cannot take it back.

Flump does not control what the AI provider does with data it has read, including training or retention.

**Guidance, not advice.** Flump gives information and guidance. It is not regulated financial advice. [PLACEHOLDER: wording to match the E29 disclaimer.]

For how we handle your data, see the privacy policy: [PLACEHOLDER: privacy policy URL].

**Buttons:** Connect, Cancel

## 2. Token creation confirmation

"Your token is shown once. Copy it now. You can revoke it at any time under AI connections."

## 3. Notes for the owner

- The data categories must match what the live tools and resources return. The table was re-checked on 2026-11-14 against the surface after the E17 re-plan prune (#637); re-check it before signing.
- Staged data entry is built (E17 re-plan PRs C to E). The web token card already has its own copy for the opt-in `write:stage` scope: an unticked toggle, "Let this connection propose changes for you to review", with a hint that the assistant can propose adding, changing and deleting records and nothing is saved until the user reviews and saves them in Flump (`apps/web/app/features/ai-connections/components/McpConnectionCard/McpConnectionCard.tsx:54-56`). This file does not record that copy as signed. Check it against the proposed terms line in `docs/legal/fca-perimeter-brief.md` and the DPIA addendum (`docs/legal/dpia-mcp.md` section 11) before signing. The consent table in section 1 lists what the assistant can read, including the work log (`packages/mcp/src/tools/read/listWorkLog.ts`; columns at `apps/backend/src/modules/agent/agent-data.service.ts:270-279`). The paragraph under it says what a staging connection can propose: work log, Self Assessment record and budget entry adds, edits and deletes through `stage_changes` (`packages/mcp/src/tools/write/stageChanges.ts`). The tax and budget kinds take the app's own request schemas without receipt fields or account links (`packages/api-contract/src/domains/tax.ts`, `packages/api-contract/src/domains/budget.ts`), and a delete of a record with a receipt is refused (`apps/backend/src/modules/tax/tax-record-change.handler.ts`). Budget entries are read with ids through `list_budget_entries` (`packages/mcp/src/tools/read/listBudgetEntries.ts`), which never sends notes or the linked account. The web hint now adds "You confirm any delete yourself." (`McpConnectionCard.tsx:55-56`). Added 2026-12-10 by an agent; not reviewed.
- Anonymising does not fully scrub free-text notes or transaction descriptions (see the E17 plan). Decide whether to disclose that here.
- The privacy link waits for the privacy page ticket.
- N18 shows this copy in the web UI and depends on this file being signed.
- Draft invoices and invoicing settings were added to staging (E17 re-plan PR F). The consent table row for invoices matches `list_invoices` (`packages/mcp/src/tools/read/listInvoices.ts`; columns at `apps/backend/src/modules/agent/agent-data.service.ts:236-249`). Staging refuses any invoice that is not a draft (`apps/backend/src/modules/invoicing/invoice-change.handler.ts`) and a settings change that could reuse an invoice number (`apps/backend/src/modules/invoicing/invoicing-settings-change.handler.ts`). The web token card hint does not yet name invoices. Added 2026-12-11 by an agent; not reviewed.
- Accounts, month-end balances and savings goals were added to staging (E17 re-plan PR G). The new consent table row matches `list_savings_goals` (`packages/mcp/src/tools/read/listSavingsGoals.ts`); balances with ids come from `list_balances` (`packages/mcp/src/tools/read/listBalances.ts`). An account edit takes only financial fields (`UpdateAccountChangeRequest`, `packages/api-contract/src/domains/accounts.ts`). Deletes of bank-connected accounts and of a connected account's balances are refused (`apps/backend/src/modules/finance/account-writes.ts`, `accountDeleteRefusal`; `apps/backend/src/modules/snapshots/balance-change.handler.ts`). Undoing an account delete restores its balance history and goals with their ids. The DPIA section is 11.2.4 of `docs/legal/dpia-mcp.md`. Added 2026-12-11 by an agent; not reviewed.
- Bank month rule (owner decision pending; the recommended option is built, 2026-12-11): on an account connected to a bank, an agent may add or edit only the current month's balance on the London calendar, the month the account page's Update balance writes. Past months are refused at staging, review and commit (`bank_month_locked`, `isBankMonthLocked` in `apps/backend/src/modules/snapshots/balance-change.handler.ts`). If the owner allows past months, drop "or change a past month's balance" from the copy above (and put "and" before "change its type"). Added by an agent; not reviewed.
- Bank-owned account fields (2026-12-11, after security review): an agent cannot change the type of an account connected to a bank, because the bank sync sets it (`BANK_OWNED_FIELDS` in `apps/backend/src/modules/finance/account-change.handler.ts`). The Accounts row says whether each account is connected to a bank, and the Savings goals row says a goal's label is cleaned and cut to 60 characters. Added by an agent; not reviewed.
- The retirement plan and the financial details of the profile were added to staging (E17 re-plan PR H), with the read `get_profile_and_plan` (`packages/mcp/src/tools/read/getProfileAndPlan.ts`), which sends no name, email, picture or preference. A profile change takes only eleven financial fields (`PROFILE_FINANCE_FIELDS`, `packages/api-contract/src/domains/profile.ts`) and refuses every other field by name (owner ruling: an agent never changes the name, email or picture). A plan change takes the plan details form's fields, with a typed target only, never budget line targets or the accounts left out of the plan (`AgentUpdateRetirementPlanRequest`, `packages/api-contract/src/domains/retirement.ts`). The Profile basics and Forecast and planning rows now name what the read sends. The DPIA section is 11.2.5 of `docs/legal/dpia-mcp.md`. Added 2026-12-11 by an agent; not reviewed.
- After review (2026-12-11): an agent cannot change the business name, email, address or VAT number in the invoicing settings (`AgentUpdateInvoicingSettingsRequest`, `packages/api-contract/src/domains/invoicing.ts`). This is the recommended option of an owner decision still pending. Undoing the delete of a draft invoice is not guaranteed: it is not restored if its number has been used again or all its entries have gone elsewhere (`apps/backend/src/modules/invoicing/invoice-change.handler.ts`, `restore`). Added by an agent; not reviewed.
