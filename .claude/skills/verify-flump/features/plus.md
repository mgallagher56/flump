# Flump Plus

The Flump Plus page shows what Plus adds, with an example household's charts and plans, then the ways to pay, the key terms of the one chosen, and a payment button that stays off until the person ticks that they agree. Settings shows which plan the account is on.

## Sub-features

- `plus-offer` each part shows only while its own area is on, and every "Get Flump Plus" leads to the form.
- `plus-terms` each way to pay shows its own key terms.
- `plus-agree` payment needs a tick, and changing plan needs a new one.
- `plus-no-stripe` when payment cannot open, the page says nothing was paid.
- `plus-have` with Plus, the Plus pages and Settings all say so.

## How to get to it (user POV)

- Open `/app/plus`, or sign up from "Get Flump Plus" on the pricing page, or the plan tab in Settings, `/app/settings?tab=plan`.
- After paying, Stripe sends the person to `/app/plus/return`.

## Driving it with verify-flump

Preconditions:

- Start the run with `V up --admin`, then switch the area on: `openArea(j, "Flump Plus", "/app/plus")` from `scripts/lib.ts` does it from the Rollout page (`/app/features`) and waits for the page to open. Any UK persona works. Shipped journey: `V drive plus <run-id>`.

- **Offer.** Scroll to the table `What is on each plan`: `getByTestId("plus-buy-bar")` shows. Its link moves focus to the heading `Choose your plan` and the bar goes. Charts need `openArea(j, "Home charts", …)` first.
- **From the pricing page.** `/app/plus?order=1`, where sign-up sends somebody who pressed "Get Flump Plus" there, becomes `/app/plus#plus-order` with the heading `Choose your plan` in view.
- **Choose.** Before a choice, `getByTestId("plus-checkout")` is disabled and the page says `Choose how you pay to continue.` Choose radio `Monthly`: `getByTestId("plus-key-terms")` starts `Flump Plus monthly.`
- **Agree.** Tick `getByTestId("plus-tick")`. The button turns on. Choose radio `Annual`: the terms change, the tick is cleared and the button is off again.
- **No Stripe.** Tick and choose the button. `getByTestId("plus-checkout-error")` says `You have not paid anything.`
- **Give Plus.** On `/app/settings?tab=plan` choose switch `Give this account Plus`. `getByTestId("plan-name")` changes from `Flump` to `Flump Plus` and stays after a reload.
- **Have Plus.** `/app/plus/return` has the h1 `You have Flump Plus`, and `/app/plus` shows `getByTestId("plus-current")` with no payment button.
- **Take it away.** Choose the switch again. The plan is `Flump` and the payment button is back.

## Gotchas

- This stack has no Stripe key, so no payment is made, real or test. A passing journey does not prove checkout, renewal, refunds or webhooks.
- The failed payment leaves one 503 on `/app/plus.data` in `problems.jsonl`. That one is expected.
- The switch moves only when the server answers. Use `click()` and wait for `plan-name`; `check()` fails.
- The switch shows only on a run started with `--admin`.
