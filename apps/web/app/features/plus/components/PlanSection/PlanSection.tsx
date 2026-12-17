import type { EntitlementsResponse } from "@flump/api-contract";
import { WalletCards } from "@flump/icons/web";
import { Button, Card, InlineAlert, PageSection } from "@repo/ui";
import type { FC } from "react";
import type { BillingOutcome } from "~/features/plus/billing";
import {
  FREE_PLAN_NAME,
  PLUS_PAGE_PATH,
  PLUS_PLAN_NAME,
  planStatusLine,
} from "~/features/plus/plusCopy";
import { usePlusOn } from "~/features/plus/usePlusOn";
import { planCard, planHint, planName, planRow, planStatus } from "./PlanSection.styles";

/** Said when the plan could not be read. */
export const PLAN_UNAVAILABLE = "We could not load your plan. Reload the page to try again.";
/** Said when the Stripe subscription page did not open. */
export const PORTAL_FAILED =
  "We could not open your subscription page. Nothing has changed. Try again.";
/** Said when there is no Stripe record to open (a plan Flump has to look at). */
export const PORTAL_NO_CUSTOMER =
  "We could not find your subscription with Stripe. Use Send feedback in the menu and we will look into it.";

export interface PlanSectionProps {
  /** The caller's entitlement, or null when it could not be read. */
  entitlements: EntitlementsResponse | null;
  /** Opens the Stripe customer portal. */
  onManage: () => void;
  /** True while the portal is opening. */
  managing?: boolean;
  /** Why the portal did not open, or null. */
  manageOutcome?: BillingOutcome | null;
}

/**
 * Settings' plan: "Flump" or "Flump Plus", with the date Plus runs to or "Lifetime". A Stripe plan
 * has "Manage subscription" (cancel, change plan, card and invoices are on Stripe's page); Flump
 * links to the Plus page; Plus from anywhere else has no button. Nothing while `plus` is off.
 */
export const PlanSection: FC<PlanSectionProps> = ({
  entitlements,
  onManage,
  managing = false,
  manageOutcome = null,
}) => {
  const plusOn = usePlusOn();
  if (!plusOn) {
    return null;
  }
  const status = entitlements ? planStatusLine(entitlements) : null;
  return (
    <PageSection
      description="The plan your account is on."
      headingId="settings-plan-heading"
      icon={WalletCards}
      id="settings-plan"
      title="Your plan"
      tone="neutral"
    >
      <Card grain="standard" className={planCard()}>
        {entitlements === null ? (
          <p className={planHint()} data-testid="plan-unavailable" id="plan-unavailable">
            {PLAN_UNAVAILABLE}
          </p>
        ) : (
          <div className={planRow()}>
            <div>
              <p className={planName()} data-testid="plan-name" id="plan-name">
                {entitlements.plus ? PLUS_PLAN_NAME : FREE_PLAN_NAME}
              </p>
              {status ? (
                <p className={planStatus()} data-testid="plan-status" id="plan-status">
                  {status}
                </p>
              ) : null}
            </div>
            {entitlements.plus && entitlements.source === "stripe" ? (
              <Button
                data-testid="plan-manage"
                id="plan-manage"
                pending={managing}
                size="sm"
                type="button"
                variant="outline"
                onClick={onManage}
              >
                Manage subscription
              </Button>
            ) : null}
            {entitlements.plus ? null : (
              <Button asChild size="sm" variant="outline">
                <a data-testid="plan-see-plus" id="plan-see-plus" href={PLUS_PAGE_PATH}>
                  See Flump Plus
                </a>
              </Button>
            )}
          </div>
        )}
        {entitlements?.plus && entitlements.source === "stripe" ? (
          <p className={planHint()}>
            Stripe&apos;s page is where you cancel, change plan, update your card or see invoices.
          </p>
        ) : null}
        {manageOutcome ? (
          <InlineAlert data-testid="plan-manage-error" id="plan-manage-error" tone="warning">
            {manageOutcome === "no_customer" ? PORTAL_NO_CUSTOMER : PORTAL_FAILED}
          </InlineAlert>
        ) : null}
      </Card>
    </PageSection>
  );
};
