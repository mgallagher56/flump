import { Tabs } from "expo-router";
import { AppHeader } from "../../../src/components/AppHeader/AppHeader";
import { TabBar } from "../../../src/components/TabBar/TabBar";
import { ACCOUNTS } from "../../../src/copy/accounts";
import { BUDGET } from "../../../src/copy/budget";
import { MORTGAGE } from "../../../src/copy/mortgage";
import { PAY } from "../../../src/copy/pay";
import { PENSION } from "../../../src/copy/pension";
import { RETIREMENT_PAGE } from "../../../src/copy/retirement";
import { SAVINGS } from "../../../src/copy/savings";
import { findMorePage } from "../../../src/navigation/navItems";
import { orbAreaFor } from "../../../src/navigation/orbArea";
import { ALL_TAB_ROUTES, usePhoneTabs } from "../../../src/navigation/phoneTabs";
import { useShell } from "../../../src/navigation/shell";
import { useTheme } from "../../../src/theme/ThemeProvider/ThemeProvider";

const MORE_ROUTE = "more";

/**
 * A tab whose page title is web's own, not its tab label: "Your accounts" over the Accounts tab,
 * "Take-home pay" over the Pay tab, "Cards and loans" over the Debt tab, etc.
 */
const PAGE_TITLES: Readonly<Partial<Record<string, string>>> = {
  accounts: ACCOUNTS.pageTitle,
  budget: BUDGET.title,
  taxAndPay: PAY.title,
  tax: findMorePage("tax")?.label,
  savings: SAVINGS.title,
  pension: PENSION.title,
  retirement: RETIREMENT_PAGE.heading,
  debt: findMorePage("debt")?.label,
  mortgage: MORTGAGE.title,
};

/**
 * The tab bar (E12 S4, plan 9.7): Home, the three resolved middle tabs from the person's profile
 * (`phoneTabs`, defaulting to Accounts, Budget and Pay), plus More, drawn by our own `TabBar` so
 * its roles, targets and large-text layout are ours and tested. Every candidate tab route is
 * declared without `href: null` (Expo Router 58 redirects focused `href: null` routes to `index`);
 * our custom `TabBar` draws only the five active tabs while unpicked tab routes (`/accounts`,
 * `/budget?setup=common`, `/pay?edit=1`) remain reachable with `activeKey === ""`.
 */
export default function TabsLayout() {
  const theme = useTheme();
  const shell = useShell();
  const { items, profile } = usePhoneTabs();
  // While cold-start offline restore is reading the sealed cache, wait before drawing the bar so
  // custom saved tabs do not flash from the defaults.
  const restoringTabs = shell.offline && shell.restoringSaved && profile.data === undefined;

  return (
    <Tabs
      screenOptions={({ navigation, route }) => ({
        sceneStyle: { backgroundColor: theme.colors["surface.canvas"] },
        header: ({ options }) => (
          <AppHeader
            title={options.title ?? ""}
            orbArea={orbAreaFor(route.name)}
            routeKey={route.key}
            onOpenMenu={
              route.name === MORE_ROUTE ? undefined : () => navigation.navigate(MORE_ROUTE)
            }
          />
        ),
      })}
      tabBar={({ state, navigateToTab }) =>
        restoringTabs ? null : (
          <TabBar
            items={items}
            activeKey={
              items.find((tab) => tab.routeName === state.routes[state.index]?.name)?.key ?? ""
            }
            onSelect={(key) => {
              const name = items.find((t) => t.key === key)?.routeName;
              const route = state.routes.find((r) => r.name === name);
              if (route) {
                navigateToTab(route.key);
              }
            }}
          />
        )
      }
    >
      {ALL_TAB_ROUTES.map((tab) => (
        <Tabs.Screen
          key={tab.key}
          name={tab.routeName}
          options={{ title: PAGE_TITLES[tab.key] ?? tab.label }}
        />
      ))}
    </Tabs>
  );
}
