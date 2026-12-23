import { BILLING_PLANS } from "@flump/api-contract";
import type { BillingPlan, EntitlementsResponse } from "@flump/api-contract";
import { BACK_TO_FILE } from "@flump/copy/aiSetUpPlus";
import { PLUS_PAGE, plusBenefitsOn } from "@flump/copy/plusBenefits";
import { PLUS_FOR_TWO_CHOICE } from "@flump/copy/plusForTwo";
import { Card, Heading, PageBody, RadioCardGroup } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { BackLink } from "~/components/navigation/BackLink/BackLink";
import { AI_SET_UP_ROUTE } from "~/features/intro/introRoutes";
import type { BillingOutcome } from "~/features/plus/billing";
import {
  PLUS_FOR_TWO_KEY_TERMS,
  PLUS_KEY_TERMS,
  PLUS_MOVE_TO_TWO_KEY_TERMS,
  PLUS_MOVE_TO_TWO_TICK_LABEL,
  PLUS_TICK_LABEL,
} from "~/features/plus/plusKeyTerms";
import type { PlanPeople } from "~/features/plus/plusPlans";
import { usePlusForTwoOn, usePlusOn } from "~/features/plus/usePlusOn";
import { PLAN_SETTINGS_PATH } from "~/features/sign-in/returnPaths";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useCountry } from "~/hooks/useUkRules";
import { isFeatureOn } from "~/utils/rollout";
import { PlusBenefits } from "../PlusBenefits/PlusBenefits";
import { PLUS_ORDER_ID, PlusBuyBar } from "../PlusBuyBar/PlusBuyBar";
import { PlusCompare } from "../PlusCompare/PlusCompare";
import { MintOrbs, PlusHero } from "../PlusHero/PlusHero";
import { mintPanel } from "../PlusHero/PlusHero.styles";
import { CHECKOUT_FAILED, PlusOrder } from "../PlusOrder/PlusOrder";
import type { PlusOrderProps } from "../PlusOrder/PlusOrder";
import { endNote, orderCard, plusCard, plusNote, plusSections } from "./PlusPage.styles";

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
  /** Their main work is their own: what Plus adds for that comes first. */
  worksForSelf?: boolean;
  /** The pages and switches they have on, which decide the charts Home offers them. */
  enabledPages?: ReadonlyArray<string> | null;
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
 * The Plus page: what Flump Plus adds, with pictures of an example household, then the ways to pay,
 * and for the chosen one its signed key terms right above the button, which stays off until the tick
 * box is ticked. Someone who already has Plus is told so. Someone who pays for one can move to two,
 * and someone whose Plus another person pays for can still have their own. Nothing while the `plus`
 * area is off.
 */
export const PlusPage: FC<PlusPageProps> = ({
  entitlements,
  canMoveTo = [],
  onCheckout,
  onMoveToTwo,
  pending = false,
  outcome = null,
  cameFromSetUp = false,
  worksForSelf = false,
  enabledPages = null,
}) => {
  const plusOn = usePlusOn();
  const forTwoOn = usePlusForTwoOn();
  const features = useRolloutFeatures();
  const country = useCountry();
  if (!plusOn) {
    return null;
  }
  const canMove = forTwoOn && onMoveToTwo !== undefined && canMoveTo.length > 0;
  // No second way to pay while a payment waits to be confirmed.
  const canBuy = !entitlements.plus && outcome !== "plus_confirming";
  const on = plusBenefitsOn((area) => isFeatureOn(features, area), { country, enabledPages });
  const newPlan = (
    <NewPlan forTwoOn={forTwoOn} outcome={outcome} pending={pending} onCheckout={onCheckout} />
  );

  return (
    <PageBody className={plusSections()}>
      {cameFromSetUp ? (
        <BackLink to={AI_SET_UP_ROUTE}>{BACK_TO_FILE}</BackLink>
      ) : (
        <BackLink to={PLAN_SETTINGS_PATH}>Back to settings</BackLink>
      )}
      <PlusHero canBuy={canBuy} entitlements={entitlements} on={on} />

      {canMove ? (
        <Card grain="standard" className={plusCard()} data-testid="plus-move" id="plus-move">
          <Heading size="sm">{PLUS_FOR_TWO_CHOICE.moveTitle}</Heading>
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

      {entitlements.shared ? (
        <Card grain="standard" className={plusCard()}>
          <Heading size="sm">{PLUS_FOR_TWO_CHOICE.ownTitle}</Heading>
          <p className={plusNote()}>{PLUS_FOR_TWO_CHOICE.ownHint}</p>
          {newPlan}
        </Card>
      ) : null}

      <PlusBenefits canBuy={canBuy} on={on} worksForSelf={worksForSelf} />

      <PlusCompare canBuy={canBuy} on={on} />
      <p className={endNote()}>{PLUS_PAGE.everythingElse}</p>

      {entitlements.plus ? null : (
        <section aria-labelledby={PLUS_ORDER_ID} className={mintPanel()} id="plus-choose">
          <MintOrbs tone="violet" />
          <Card grain="standard" className={orderCard()} padding="lg">
            <Heading id={PLUS_ORDER_ID} size="xl" tabIndex={-1}>
              {PLUS_PAGE.choose}
            </Heading>
            {newPlan}
          </Card>
        </section>
      )}
      {canBuy ? <PlusBuyBar offeredBy={["plus-hero", "plus-choose"]} /> : null}
    </PageBody>
  );
};
