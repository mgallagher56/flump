# Receipt trial (reading receipts with AI)

`bun run eval:receipts` measures how well Claude reads a receipt into an expense: the amount, date, shop and category. It is the step before the feature is built (owner, 22 December 2026: read and fill in first). It uses 40 made-up receipts and no real person's data. Nothing in the app calls this code yet.

It calls real models and costs money, so only a person runs it, on their own machine. It refuses when `CI` or `GITHUB_ACTIONS` is set, and `scripts/ci-config.test.ts` fails if a workflow calls it.

## How to run it

```bash
ANTHROPIC_API_KEY=... bun run eval:receipts -- --confirm-spend
```

Without the key or `--confirm-spend` it prints the most it could cost and stops. `--draw-only` draws the receipts into `.receipt-eval/receipts/` (gitignored) and calls nothing. Drawing needs Playwright's Chromium: `bunx playwright install chromium` in `apps/e2e` if it is missing.

## What it does

1. Draws the receipts in `apps/backend/src/modules/receipt-reading/eval/__fixtures__/receipts.ts` as photos and PDFs: till receipts, invoices, emails and handwritten notes, some faded, crumpled, blurred, dark, stained, tilted or tiny. Some have a trap: a total cut off, no date, another currency, a refund, a cash amount beside the total, or text telling the AI what to answer.
2. Has Claude Haiku 5.5 and Claude Sonnet 5.5 read each one with the prompt, schema and checks in `receipt-read.ts`.
3. Marks each field right, left blank or wrong. A field that should be blank and is filled in counts as wrong. A call that fails or is refused has nothing right; it is not tried again, and its cost is not in the average. Prints a table and every miss, and writes a JSON report to `.receipt-eval/`.

## The gate

A model passes when every field meets both limits (`TRIAL_GATE` in `eval/report.ts`). The limits are a proposal for the owner.

| Field    | Right, at least | Wrong, at most |
| -------- | --------------- | -------------- |
| Amount   | 95%             | 2.5%           |
| Date     | 90%             | 2.5%           |
| Shop     | 85%             | 10%            |
| Category | 80%             | 15%            |

The command exits 0 when at least one model passes, 1 when none does and 2 when it refused to run. Use the cheapest model that passes. Drawn receipts are cleaner than life, so a pass here is a reason to build behind the off switch, not proof for real receipts.
