import type { EntitlementsResponse } from "@flump/api-contract";
import { PLAN, PLAN_ACTION, planStatusLine } from "@flump/copy/plan";
import { WalletCards } from "@flump/icons/web";
import { Button, Card, InlineAlert, PageSection, Switch } from "@repo/ui";
import type { FC } from "react";
import type { BillingOutcome } from "~/features/plus/billing";
import { PLUS_PAGE_PATH } from "~/features/plus/plusCopy";
import { usePlusOn } from "~/features/plus/usePlusOn";
import { RECENT_LOGIN_MESSAGE } from "~/features/settings/account";
import { SignInAgainButton } from "~/features/settings/components/SignInAgainButton/SignInAgainButton";
import { PLAN_SETTINGS_PATH } from "~/features/sign-in/returnPaths";
import {
  adminPlusDivider,
  planCard,
  planHint,
  planName,
  planRow,
  planStatus,
} from "./PlanSection.styles";

/** Said when the Stripe subscription page did not open. */
export const PORTAL_FAILED =
  "We could not open your subscription page. Nothing has changed. Try again.";
/** Said when there is no Stripe record to open (a plan Flump has to look at). */
export const PORTAL_NO_CUSTOMER =
  "We could not find your subscription with Stripe. Use Send feedback in the menu and we will look into it.";
/** Admin-only manual Plus switch label. */
export const ADMIN_PLUS_LABEL = "Give this account Plus";
/** Admin-only manual Plus switch helper copy. */
export const ADMIN_PLUS_HINT = "Admin only. Adds a free Plus grant to your own account.";
/** Said when the admin-only manual Plus switch fails to save. */
export const ADMIN_PLUS_FAILED = "We could not update your plan. Nothing has changed. Try again.";

export interface PlanSectionProps {
  /** The caller's entitlement, or null when it could not be read. */
  entitlements: EntitlementsResponse | null;
  /** Opens the Stripe customer portal. */
  onManage: () => void;
  /** True while the portal is opening. */
  managing?: boolean;
  /** Why the portal did not open, or null. */
  manageOutcome?: BillingOutcome | null;
  /** Beta-admin manual Plus toggle state, passed only for beta admins. */
  adminPlus?: {
    checked: boolean;
    pending: boolean;
    failed: boolean;
    signInAgain?: boolean;
    onToggle: (enabled: boolean) => void;
  };
}

/**
 * Settings' plan: "Flump" or "Flump Plus", with the date Plus runs to or "No end date". A Stripe plan
 * has "Manage subscription" (cancel, change plan, card and invoices are on Stripe's page); Flump
 * links to the Plus page; Plus from anywhere else has no button. Nothing while `plus` is off.
 */
export const PlanSection: FC<PlanSectionProps> = ({
  entitlements,
  onManage,
  managing = false,
  manageOutcome = null,
  adminPlus,
}) => {
  const plusOn = usePlusOn();
  if (!plusOn) {
    return null;
  }
  const status = entitlements ? planStatusLine(entitlements) : null;
  return (
    <PageSection
      description={PLAN.description}
      headingId="settings-plan-heading"
      icon={WalletCards}
      id="settings-plan"
      title={PLAN.title}
      tone="teal"
    >
      <Card grain="standard" className={planCard()}>
        {entitlements === null ? (
          <p className={planHint()} data-testid="plan-unavailable" id="plan-unavailable">
            {PLAN.unavailableWeb}
          </p>
        ) : (
          <div className={planRow()}>
            <div>
              <p className={planName()} data-testid="plan-name" id="plan-name">
                {entitlements.plus ? PLAN.plusName : PLAN.freeName}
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
                {PLAN_ACTION.manageSubscription}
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
          <InlineAlert data-testid="plan-manage-error" id="plan-manage-error" tone="danger">
            {manageOutcome === "no_customer" ? PORTAL_NO_CUSTOMER : PORTAL_FAILED}
          </InlineAlert>
        ) : null}
        {adminPlus && entitlements !== null ? (
          <div className={adminPlusDivider()} data-testid="plan-admin-plus">
            <Switch
              checked={adminPlus.checked}
              disabled={adminPlus.pending}
              hint={ADMIN_PLUS_HINT}
              id="admin-plus-switch"
              label={ADMIN_PLUS_LABEL}
              onChange={(event) => adminPlus.onToggle(event.currentTarget.checked)}
            />
            {adminPlus.failed ? (
              <InlineAlert
                action={
                  adminPlus.signInAgain ? (
                    <SignInAgainButton returnPath={PLAN_SETTINGS_PATH} />
                  ) : undefined
                }
                data-testid="plan-admin-plus-error"
                id="plan-admin-plus-error"
                tone="danger"
              >
                {adminPlus.signInAgain ? RECENT_LOGIN_MESSAGE : ADMIN_PLUS_FAILED}
              </InlineAlert>
            ) : null}
          </div>
        ) : null}
      </Card>
    </PageSection>
  );
};
