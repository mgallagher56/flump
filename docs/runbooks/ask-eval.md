# Ask eval (in-app AI questions)

`bun run eval:ask` asks every in-app AI question for a fixed set of seeded personas through the production model path, then reports and gates on the result. It is the "run every question against seeded personas" step of the in-app AI questions design: run it before testers see a change.

It calls the real model and costs money. Only a person runs it, on their own machine. It never runs in CI: it refuses when `CI` or `GITHUB_ACTIONS` is set, and `scripts/ci-config.test.ts` fails if a workflow, action or CI script calls it.

## When to run it

- Before the `ask` flag first turns on for testers.
- After any change to `ask-prompts.ts` (prompts, schemas or `ASK_PROMPT_VERSION`), the models in `ask-cost.ts`, the figure pack (`packages/finance-engine/src/ask/figure-pack.ts`) or the checks (`answer.ts`, `questions.ts`).
- When fallbacks in `ask_usage` rise and you want to see which rule fires.

## How to run it

```bash
ANTHROPIC_API_KEY=... bun run eval:ask -- --confirm-spend
```

Flags:

- `--confirm-spend` is required. Without it, or without `ANTHROPIC_API_KEY`, the eval prints its estimated maximum cost and stops before any call.
- `--runs N` asks each persona and question N times (default 3, at most 20).
- `--threshold P` is the lowest pass rate, in percent, that passes the gate (default 90).
- `--min-counted P` is the lowest share, in percent, of asked answers that must be counted, that is not rate limited (`busy`), overall and for each question (default 80). Below it the gate fails, since a pass rate over a few counted answers proves little.
- `--out FILE` is where the JSON report goes (default `.ask-eval/ask-eval-<time>.json` at the repo root, which is gitignored). A relative path resolves against `apps/backend`, because the script runs through `bun run --cwd`, not against where you typed the command.

The estimated maximum holds every question at its worst cost with a repair try: the answer and the review at their worst, twice (`ASK_QUESTION_MAX_COST_MICRO_USD`, about 13 cents). With the defaults that is 42 questions, about 5.29 US dollars; a real run usually costs a small part of that.

## What it does

1. Builds each persona's figure pack from its saved budget rows with the production assembler (`loadFinancialPicture`, then `buildAskFigurePack`). The personas are in `apps/backend/src/modules/ask/eval/personas.ts`: a short budget, a surplus, irregular self-employed income, many named lines, debt, a line named after a lender, essentials only, no income and no budget. The last two must give a missing pack and make no call.
2. Asks each question through `askModelAndReview` (`apps/backend/src/modules/ask/ask-model-run.ts`), the same function `AskService` uses: the answer model, the shape and `checkAskAnswer`, then the review model's veto. An answer that fails the shape, a check or the veto is written once more, with a note naming the rule it broke (never its text), then checked and reviewed again in full. If the repair fails too, the question falls back as before. A busy model, a refusal, a cut-off, a timeout or a review that did not finish gets no repair, and neither does an answer with too little of the 30 second model budget left. The client is the production `EnvAskModelSource`.
3. Prints a Markdown report and writes the JSON one: per persona and question the pass rate, refusals, the rules that fired (the rule each first answer broke before a repair, and the reason of each question not shown), repairs (shown after a repair over repairs tried), answers with digits or forbidden topics in the model's own text, latency, tokens and cost (from `ask-cost.ts`). Latency, tokens and cost include the repair.

## The gate

The eval exits 1 when any of these holds, 0 when none does, and 2 when it refused to run:

- An answer that passed every check has a digit or a forbidden topic (`ASK_IDEAS_FORBIDDEN`) in the model's own text. The checks should make this impossible, so it means a check is broken. After a repair, the answer scanned is the repaired one, the one shown.
- The pass rate, overall or for any one question, is below the threshold. Pass rate is shown answers over answers counted. An answer shown after its repair counts as passed, since it passed every check and the review. A `busy` fallback (the API turned the call away before the model ran) is not counted; every other fallback, refusal or veto counts as not passed.
- A persona's pack was built when it should be missing, or the other way round.
- Nothing was counted.

When the gate fails, read the rules fired column and the `attempts` in the JSON report (each holds the model's own text, with a space where each slot sits), fix the prompt or the check at the cause, and run it again.
