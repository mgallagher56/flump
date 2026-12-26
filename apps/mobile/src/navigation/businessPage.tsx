import { router, Stack, Tabs } from "expo-router";
import { useContext } from "react";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { Business } from "../screens/Business/Business";
import type { BusinessPageName, BusinessProps } from "../screens/Business/Business";
import { AreaGate } from "./areaGate";
import { QuickActionsHost } from "./quickActionsHost";
import { FocusedScreen } from "./screenFocus";
import { useShell } from "./shell";

const HREF = {
  home: "/business",
  costs: "/business/costs",
  payments: "/business/payments",
  "money-in": "/business/money-in",
  dates: "/business/dates",
  people: "/business/people",
} as const satisfies Record<BusinessPageName, string>;

function BusinessPage({ page, header }: Pick<BusinessProps, "page" | "header">) {
  const shell = useShell();
  return (
    <AreaGate pageKey="business" stacked>
      <FocusedScreen>
        <Business
          page={page}
          offline={shell.offline}
          onRetry={shell.retry}
          onSignOut={shell.signOut}
          webAppOrigin={shell.webAppOrigin}
          onOpenPage={(next) => router.navigate(HREF[next])}
          header={header}
        />
      </FocusedScreen>
    </AreaGate>
  );
}

/** One of the business's pages in its tab. In a closed area it says it is coming soon. */
export function BusinessTab({ page }: Pick<BusinessProps, "page">) {
  return <BusinessPage page={page} header={(title) => <Tabs.Screen options={{ title }} />} />;
}

export function BusinessStackedPage({ page }: Pick<BusinessProps, "page">) {
  const bottomInset = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  return (
    <QuickActionsHost business under={bottomInset} pageReachesBottom>
      <BusinessPage page={page} header={(title) => <Stack.Screen options={{ title }} />} />
    </QuickActionsHost>
  );
}
