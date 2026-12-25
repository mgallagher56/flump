import { BILLING_PLANS } from "@flump/api-contract";
import type { BillingPlan, EntitlementsResponse } from "@flump/api-contract";
import { AI_SET_UP } from "@flump/copy/aiSetUp";
import { planStatusLine } from "@flump/copy/plan";
import { PLUS_FOR_TWO_CHOICE } from "@flump/copy/plusForTwo";
import { Button, Card, PageBody, PageHeader, RadioCardGroup } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { BackLink } from "~/components/navigation/BackLink/BackLink";
import { AI_SET_UP_ROUTE } from "~/features/intro/introRoutes";
import type { BillingOutcome } from "~/features/plus/billing";
import { PLAN_SETTINGS_PATH } from "~/features/plus/plusCopy";
import {
  PLUS_FOR_TWO_KEY_TERMS,
  PLUS_KEY_TERMS,
  PLUS_MOVE_TO_TWO_KEY_TERMS,
  PLUS_MOVE_TO_TWO_TICK_LABEL,
  PLUS_TICK_LABEL,
} from "~/features/plus/plusKeyTerms";
import { FREE_INVOICES_PER_MONTH, FREE_RECEIPTS_PER_TAX_YEAR } from "~/features/plus/plusPlans";
import type { PlanPeople } from "~/features/plus/plusPlans";
import { usePlusForTwoOn, usePlusOn } from "~/features/plus/usePlusOn";
import { useUkRules } from "~/hooks/useUkRules";
import { CHECKOUT_FAILED, PlusOrder } from "../PlusOrder/PlusOrder";
import type { PlusOrderProps } from "../PlusOrder/PlusOrder";
import { factList, plusCard, plusNote, sectionHeading } from "./PlusPage.styles";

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
  cameFromSetUp?: boolean;
}

/** Buying Plus: for one or, while the plan for two is on sale, for two. */
const NewPlan: FC<
  Pick<PlusOrderProps, "pending" | "outcome"> &
    Pick<PlusPageProps, "onCheckout"> & { forTwoOn: boolean }
> = ({ forTwoOn, onCheckout, pending, outcome }) => {
  const [people, setPeople] = useState<PlanPeople>(1);
  return (
    <>
      {forTwoOn && outcome !== "plus_confirming" ? (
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
  cameFromSetUp = false,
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
      {cameFromSetUp ? (
        <BackLink to={AI_SET_UP_ROUTE}>{AI_SET_UP.backToFile}</BackLink>
      ) : (
        <BackLink to={PLAN_SETTINGS_PATH}>Back to settings</BackLink>
      )}
      <PageHeader
        description="See what Flump Plus adds and how to pay for it."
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
