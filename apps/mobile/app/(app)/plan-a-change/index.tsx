import { PLAN_A_CHANGE } from "@flump/copy/planAChange";
import { router, Stack } from "expo-router";
import { AreaGate } from "../../../src/navigation/areaGate";
import { useOpenPage } from "../../../src/navigation/openPage";
import { useOpenTab } from "../../../src/navigation/openTab";
import { FocusedScreen } from "../../../src/navigation/screenFocus";
import { SavedPlansReading } from "../../../src/navigation/sectionPages";
import { useShell } from "../../../src/navigation/shell";
import { PlanAChange } from "../../../src/screens/PlanAChange/PlanAChange";

const openPlan = (id: string) => router.push({ pathname: "/plan-a-change/[id]", params: { id } });

export default function PlanAChangeRoute() {
  const shell = useShell();
  const openTab = useOpenTab();
  const openPage = useOpenPage();
  return (
    <AreaGate pageKey="plans" stacked>
      <Stack.Screen options={{ title: PLAN_A_CHANGE.title }} />
      <FocusedScreen>
        <SavedPlansReading>
          <PlanAChange
            offline={shell.offline}
            onSignOut={shell.signOut}
            marketingOrigin={shell.marketingOrigin}
            onOpenBudget={() => openTab("/budget")}
            onNewPlan={() => openPlan("new")}
            onOpenPlan={openPlan}
            onOpenPage={openPage}
            onOpenPlus={() => router.push("/settings/plan")}
          />
        </SavedPlansReading>
      </FocusedScreen>
    </AreaGate>
  );
}
