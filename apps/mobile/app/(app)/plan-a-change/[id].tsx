import { PLAN_A_CHANGE } from "@flump/copy/planAChange";
import { PLAN_TRIES } from "@flump/finance-engine/plans";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { AreaGate } from "../../../src/navigation/areaGate";
import { LeaveGuard } from "../../../src/navigation/leaveGuard";
import { useOpenPage } from "../../../src/navigation/openPage";
import { useOpenTab } from "../../../src/navigation/openTab";
import { FocusedScreen } from "../../../src/navigation/screenFocus";
import { SavedPlansReading } from "../../../src/navigation/sectionPages";
import { useShell } from "../../../src/navigation/shell";
import { OfflineReading } from "../../../src/screens/OfflineReading/OfflineReading";
import { PlanEditor } from "../../../src/screens/PlanEditor/PlanEditor";

const openPlans = () => (router.canGoBack() ? router.back() : router.replace("/plan-a-change"));

export default function PlanRoute() {
  const shell = useShell();
  const openPage = useOpenPage();
  const openTab = useOpenTab();
  const {
    id = "",
    try: asked,
    start,
  } = useLocalSearchParams<{
    id: string;
    try?: string;
    start?: string;
  }>();
  const [unsaved, setUnsaved] = useState(false);
  const Reading = id === "new" ? OfflineReading : SavedPlansReading;
  return (
    <AreaGate pageKey="plans" stacked>
      <Stack.Screen options={{ title: PLAN_A_CHANGE.title }} />
      <LeaveGuard unsaved={unsaved} />
      <FocusedScreen>
        <Reading>
          <PlanEditor
            key={id}
            id={id === "new" ? null : id}
            tryOption={PLAN_TRIES.find((option) => option === asked) ?? null}
            asksNextYear={id === "new" && start === "next-year"}
            offline={shell.offline}
            onSignOut={shell.signOut}
            marketingOrigin={shell.marketingOrigin}
            onOpenPlans={openPlans}
            onUnsaved={setUnsaved}
            onOpenBudget={() => openTab("/budget")}
            onOpenRetirement={() => openPage("retirement")}
            onOpenChildcare={() =>
              router.push({
                pathname: "/calculators/[slug]",
                params: { slug: "childcare-cost-calculator" },
              })
            }
            onOpenIncome={() => openTab({ pathname: "/pay", params: { edit: "1" } })}
            onOpenMortgage={() =>
              router.push({ pathname: "/page/[key]", params: { key: "mortgage" } })
            }
            onOpenAccount={(account) =>
              router.push({ pathname: "/accounts/[id]", params: { id: account } })
            }
          />
        </Reading>
      </FocusedScreen>
    </AreaGate>
  );
}
