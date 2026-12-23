import type { EntitlementsResponse } from "@flump/api-contract";
import type { FC } from "react";
import { useFetcher } from "react-router";
import { ADMIN_PLUS_INTENT } from "~/features/plus/adminPlus";
import type { AdminPlusActionData } from "~/features/plus/adminPlus";
import { PlanSection } from "~/features/plus/components/PlanSection/PlanSection";
import { useBillingSession } from "~/features/plus/useBillingSession";
import { planTab } from "./PlanTab.styles";

export interface PlanTabProps {
  /** The Flump Plus entitlement: null when it could not be read. */
  plan: EntitlementsResponse | null;
  /**
   * For a beta admin, whether their own manual Plus grant exists (GET /beta/admin/plus): the
   * switch's state. Null or absent: no switch.
   */
  adminPlusEnabled?: boolean | null;
}

/**
 * Settings' Plan tab: the plan the account is on (Flump or Flump Plus), wired to the billing action
 * that opens Stripe's customer portal. The tab exists only while the `plus` area is on.
 */
export const PlanTab: FC<PlanTabProps> = ({ plan, adminPlusEnabled = null }) => {
  const billing = useBillingSession();
  const adminPlusFetcher = useFetcher<AdminPlusActionData>();
  const pendingEnabled = adminPlusFetcher.formData?.get("enabled");
  const adminChecked =
    typeof pendingEnabled === "string" ? pendingEnabled === "true" : adminPlusEnabled === true;
  return (
    <div className={planTab()} id="settings-plan-tab" data-testid="settings-plan-tab">
      <PlanSection
        adminPlus={
          adminPlusEnabled !== null
            ? {
                checked: adminChecked,
                pending: adminPlusFetcher.state !== "idle",
                failed:
                  adminPlusFetcher.state === "idle" &&
                  adminPlusFetcher.data !== undefined &&
                  !adminPlusFetcher.data.ok,
                onToggle: (enabled) => {
                  void adminPlusFetcher.submit(
                    { intent: ADMIN_PLUS_INTENT, enabled: String(enabled) },
                    { method: "post" },
                  );
                },
              }
            : undefined
        }
        entitlements={plan}
        manageOutcome={billing.outcome}
        managing={billing.pending}
        onManage={() => billing.start("portal")}
      />
    </div>
  );
};
