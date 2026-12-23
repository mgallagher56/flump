import { BILLING_PLANS } from "@flump/api-contract";
import type { BillingPlan, EntitlementsResponse } from "@flump/api-contract";
import { planStatusLine } from "@flump/copy/plan";
import { PLUS_FOR_TWO_CHOICE } from "@flump/copy/plusForTwo";
import {
  Button,
  Card,
  Checkbox,
  InlineAlert,
  PageBody,
  PageHeader,
  RadioCardGroup,
} from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { BackLink } from "~/components/navigation/BackLink/BackLink";
import type { BillingOutcome } from "~/features/plus/billing";
import { PLAN_SETTINGS_PATH } from "~/features/plus/plusCopy";
import {
  PLUS_FOR_TWO_KEY_TERMS,
  PLUS_KEY_TERMS,
  PLUS_MOVE_TO_TWO_KEY_TERMS,
  PLUS_MOVE_TO_TWO_TICK_LABEL,
  PLUS_TICK_LABEL,
} from "~/features/plus/plusKeyTerms";
import {
  FREE_INVOICES_PER_MONTH,
  FREE_RECEIPTS_PER_TAX_YEAR,
  isBillingPlan,
  PLUS_PLAN_OPTIONS,
  plusPriceLine,
} from "~/features/plus/plusPlans";
import type { PlanPeople } from "~/features/plus/plusPlans";
import { usePlusForTwoOn, usePlusOn } from "~/features/plus/usePlusOn";
import { useUkRules } from "~/hooks/useUkRules";
import {
  checkoutAction,
  checkoutWhy,
  factList,
  keyTerms,
  keyTermsHeading,
  keyTermsText,
  plusCard,
  plusNote,
  price,
  sectionHeading,
} from "./PlusPage.styles";

/** Said when Checkout did not open. */
export const CHECKOUT_FAILED =
  "We could not open the payment page. You have not paid anything. Try again.";

export interface PlusPageProps {
  /** The caller's entitlement: with Plus, the page says so instead of offering it. */
  entitlements: EntitlementsResponse;
  /** The plans for two the caller's own Stripe plan can move to; none unless they pay for one. */
  canMoveTo?: ReadonlyArray<BillingPlan>;
  /** Opens Stripe Checkout for the chosen plan. */
  onCheckout: (plan: BillingPlan, people: PlanPeople) => void;
  /** Opens Stripe's page that confirms the move from a plan for one to a plan for two. */
  onMoveToTwo?: (plan: BillingPlan) => void;
  /** True from the click until the browser leaves for Stripe. */
  pending?: boolean;
  /** Why Stripe's page did not open, or null. */
  outcome?: BillingOutcome | null;
}

interface PlusOrderProps {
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
const PlusOrder: FC<PlusOrderProps> = ({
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
            description: <span className={price()}>{plusPriceLine(option.plan, people)}</span>,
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

/** Buying Plus: for one or, while the plan for two is on sale, for two. */
const NewPlan: FC<
  Pick<PlusOrderProps, "pending" | "outcome"> &
    Pick<PlusPageProps, "onCheckout"> & { forTwoOn: boolean }
> = ({ forTwoOn, onCheckout, pending, outcome }) => {
  const [people, setPeople] = useState<PlanPeople>(1);
  return (
    <>
      {forTwoOn ? (
        <RadioCardGroup
          legend={PLUS_FOR_TWO_CHOICE.legend}
          name="plus-people"
          options={[
            { value: "1", label: PLUS_FOR_TWO_CHOICE.one },
            {
              value: "2",
              label: PLUS_FOR_TWO_CHOICE.two,
              description: PLUS_FOR_TWO_CHOICE.twoHint,
            },
          ]}
          value={String(people)}
          onValueChange={(value) => setPeople(value === "2" ? 2 : 1)}
        />
      ) : null}
      {/* Keyed: a tick agrees to one plan's terms, so it does not follow a change of who it is for. */}
      <PlusOrder
        key={people}
        button="Continue to payment"
        failed={CHECKOUT_FAILED}
        outcome={outcome}
        pending={pending}
        people={people}
        plans={BILLING_PLANS}
        terms={people === 2 ? PLUS_FOR_TWO_KEY_TERMS : PLUS_KEY_TERMS}
        tickLabel={PLUS_TICK_LABEL}
        onContinue={(plan) => onCheckout(plan, people)}
      />
    </>
  );
};

/**
 * The Plus page: what Flump Plus adds, the ways to pay, and for the chosen one its signed key terms
 * right above the button, which stays off until the tick box is ticked. Someone who already has Plus
 * is told so. Someone who pays for one can move to two, and someone whose Plus another person pays
 * for can still have their own. Nothing while the `plus` area is off.
 */
export const PlusPage: FC<PlusPageProps> = ({
  entitlements,
  canMoveTo = [],
  onCheckout,
  onMoveToTwo,
  pending = false,
  outcome = null,
}) => {
  const plusOn = usePlusOn();
  const forTwoOn = usePlusForTwoOn();
  const ukRules = useUkRules();
  if (!plusOn) {
    return null;
  }
  const canMove = forTwoOn && onMoveToTwo !== undefined && canMoveTo.length > 0;

  return (
    <PageBody>
      <BackLink to={PLAN_SETTINGS_PATH}>Back to settings</BackLink>
      <PageHeader
        description="What Flump Plus adds, and the ways to pay for it."
        title="Flump Plus"
      />

      <Card grain="standard" className={plusCard()}>
        <h2 className={sectionHeading()}>What Plus adds</h2>
        <ul className={factList()} data-testid="plus-facts" id="plus-facts">
          <li>Connect AI: connect an AI assistant to Flump.</li>
          <li>
            No monthly limit on issuing invoices. On the free plan you can issue{" "}
            {FREE_INVOICES_PER_MONTH} a month.
          </li>
          {/* Receipts belong to Self Assessment, which is only for the UK. */}
          {ukRules ? (
            <li>
              No yearly limit on tax receipts. On the free plan you can attach{" "}
              {FREE_RECEIPTS_PER_TAX_YEAR} each tax year.
            </li>
          ) : null}
        </ul>
        <p className={plusNote()}>
          Everything else in Flump stays free. Exporting and deleting your data is always free.
        </p>
      </Card>

      {entitlements.plus ? (
        <Card grain="standard" className={plusCard()} data-testid="plus-current" id="plus-current">
          <h2 className={sectionHeading()}>You have Flump Plus</h2>
          <p className={plusNote()} data-testid="plus-current-status" id="plus-current-status">
            {planStatusLine(entitlements)}
          </p>
          <div>
            <Button asChild size="sm" variant="outline">
              <a href={PLAN_SETTINGS_PATH}>Your plan in Settings</a>
            </Button>
          </div>
        </Card>
      ) : null}

      {canMove ? (
        <Card grain="standard" className={plusCard()} data-testid="plus-move" id="plus-move">
          <h2 className={sectionHeading()}>{PLUS_FOR_TWO_CHOICE.moveTitle}</h2>
          <p className={plusNote()}>{PLUS_FOR_TWO_CHOICE.moveHint}</p>
          <PlusOrder
            button={PLUS_FOR_TWO_CHOICE.moveButton}
            failed={PLUS_FOR_TWO_CHOICE.moveFailed}
            outcome={outcome}
            pending={pending}
            people={2}
            plans={canMoveTo}
            terms={PLUS_MOVE_TO_TWO_KEY_TERMS}
            tickLabel={PLUS_MOVE_TO_TWO_TICK_LABEL}
            onContinue={onMoveToTwo}
          />
        </Card>
      ) : null}

      {!entitlements.plus || entitlements.shared ? (
        <Card grain="standard" className={plusCard()}>
          {entitlements.shared ? (
            <>
              <h2 className={sectionHeading()}>{PLUS_FOR_TWO_CHOICE.ownTitle}</h2>
              <p className={plusNote()}>{PLUS_FOR_TWO_CHOICE.ownHint}</p>
            </>
          ) : null}
          <NewPlan
            forTwoOn={forTwoOn}
            outcome={outcome}
            pending={pending}
            onCheckout={onCheckout}
          />
        </Card>
      ) : null}
    </PageBody>
  );
};
