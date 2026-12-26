import type { BillingPlan } from "@flump/api-contract";
import { PLAN_ACTION } from "@flump/copy/plan";
import { Button, Checkbox, InlineAlert, RadioCardGroup } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import type { BillingOutcome } from "~/features/plus/billing";
import {
  formatPlusPrice,
  isBillingPlan,
  PLUS_PLAN_OPTIONS,
  plusPaidLine,
} from "~/features/plus/plusPlans";
import type { PlanPeople } from "~/features/plus/plusPlans";
import { PLAN_SETTINGS_PATH } from "~/features/sign-in/returnPaths";
import { PlusConfirming } from "../PlusConfirming/PlusConfirming";
import {
  checkoutAction,
  checkoutWhy,
  keyTerms,
  keyTermsHeading,
  keyTermsText,
  price,
} from "./PlusOrder.styles";

/** Said when Checkout did not open. */
export const CHECKOUT_FAILED =
  "We could not open the payment page. You have not paid anything. Try again.";

export interface PlusOrderProps {
  /** The plans offered; one is chosen already when it is the only one. */
  plans: ReadonlyArray<BillingPlan>;
  people: PlanPeople;
  /** The signed key terms for each plan. */
  terms: Readonly<Record<BillingPlan, string>>;
  tickLabel: string;
  button: string;
  /** Said when Stripe's page did not open. */
  failed: string;
  pending: boolean;
  outcome: BillingOutcome | null;
  onContinue: (plan: BillingPlan) => void;
}

/** Choosing how to pay, then its key terms, the tick and the button to Stripe. */
export const PlusOrder: FC<PlusOrderProps> = ({
  plans,
  people,
  terms,
  tickLabel,
  button,
  failed,
  pending,
  outcome,
  onContinue,
}) => {
  const [chosen, setChosen] = useState<BillingPlan | null>(null);
  const [ticked, setTicked] = useState(false);
  const plan = chosen ?? (plans.length === 1 ? (plans[0] ?? null) : null);
  const choose = (value: string) => {
    if (isBillingPlan(value) && value !== plan) {
      setChosen(value);
      // The tick agrees to one plan's terms: a new plan needs a new tick.
      setTicked(false);
    }
  };
  if (outcome === "plus_confirming") {
    return <PlusConfirming />;
  }
  const chooseFirst = plan === null ? "Choose how you pay to continue." : null;
  const whyOff = chooseFirst ?? (ticked ? null : "Tick the box above to continue.");
  return (
    <>
      <RadioCardGroup
        legend="How you pay"
        name="plus-plan"
        options={PLUS_PLAN_OPTIONS.filter((option) => plans.includes(option.plan)).map(
          (option) => ({
            value: option.plan,
            label: option.label,
            description: (
              <>
                <strong className={price()}>{formatPlusPrice(option.plan, people)}</strong>{" "}
                {PLAN_ACTION.plans[option.plan].period}
                <br />
                {plusPaidLine(option.plan, people)}
              </>
            ),
          }),
        )}
        value={plan ?? ""}
        onValueChange={choose}
      />
      {plan ? (
        <>
          <section aria-labelledby="plus-key-terms-heading" className={keyTerms()}>
            <h3 className={keyTermsHeading()} id="plus-key-terms-heading">
              Key terms
            </h3>
            <p className={keyTermsText()} data-testid="plus-key-terms" id="plus-key-terms">
              {terms[plan]}
            </p>
          </section>
          <Checkbox
            checked={ticked}
            data-testid="plus-tick"
            id="plus-tick"
            label={tickLabel}
            required
            onChange={(event) => setTicked(event.currentTarget.checked)}
          />
          {outcome === "already_plus" ? (
            <InlineAlert data-testid="plus-already" id="plus-already" tone="neutral">
              You already have Flump Plus. <a href={PLAN_SETTINGS_PATH}>See it in Settings</a>
            </InlineAlert>
          ) : null}
          {outcome !== null && outcome !== "already_plus" ? (
            <InlineAlert data-testid="plus-checkout-error" id="plus-checkout-error" tone="danger">
              {failed}
            </InlineAlert>
          ) : null}
        </>
      ) : null}
      {/* Shown before a plan is chosen, so the next step is known from the start. */}
      <div className={checkoutAction()}>
        <Button
          aria-describedby={whyOff ? "plus-checkout-why" : undefined}
          data-testid="plus-checkout"
          id="plus-checkout"
          disabled={plan === null || !ticked}
          pending={pending}
          type="button"
          onClick={() => {
            if (plan !== null) {
              onContinue(plan);
            }
          }}
        >
          {button}
        </Button>
        {whyOff ? (
          <p className={checkoutWhy()} id="plus-checkout-why">
            {whyOff}
          </p>
        ) : null}
      </div>
    </>
  );
};
