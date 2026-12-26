import { router, Tabs } from "expo-router";
import { Business } from "../screens/Business/Business";
import type { BusinessPageName, BusinessProps } from "../screens/Business/Business";
import { AreaGate } from "./areaGate";
import { FocusedScreen } from "./screenFocus";
import { useShell } from "./shell";

const HREF = {
  home: "/business",
  costs: "/business/costs",
  payments: "/business/payments",
  "money-in": "/business/money-in",
  dates: "/business/dates",
} as const satisfies Record<BusinessPageName, string>;

/** One of the business's pages in its tab. In a closed area it says it is coming soon. */
export function BusinessTab({ page }: Pick<BusinessProps, "page">) {
  const shell = useShell();
  return (
    <AreaGate pageKey="business" stacked>
      <FocusedScreen>
        <Business
          page={page}
          offline={shell.offline}
          onRetry={shell.retry}
          onSignOut={shell.signOut}
          onOpenPage={(next) => router.navigate(HREF[next])}
          header={(title) => <Tabs.Screen options={{ title }} />}
        />
      </FocusedScreen>
    </AreaGate>
  );
}
