import type { ChecklistStepKey } from "@flump/finance-engine/onboarding";
import { router } from "expo-router";

/**
 * Where each setup checklist step opens in the app (E12 S15): web's `href`s, on the app's own
 * pages. Budget and Accounts are tabs; the rest are section pages.
 */
export function openSetupStep(key: ChecklistStepKey): void {
  if (key === "setup") {
    router.push("/onboarding");
    return;
  }
  if (key === "budget" || key === "accounts") {
    router.navigate(key === "budget" ? "/budget" : "/accounts");
    return;
  }
  router.push({ pathname: "/page/[key]", params: { key } });
}
