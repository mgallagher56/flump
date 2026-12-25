import { router, Tabs, useNavigation, useRoute } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { AppHeader } from "../../../src/components/AppHeader/AppHeader";
import { TabBar } from "../../../src/components/TabBar/TabBar";
import { areaPagesRowFor } from "../../../src/navigation/areaPages";
import { BUSINESS_PAGES, BUSINESS_TABS } from "../../../src/navigation/navItems";
import { orbAreaFor } from "../../../src/navigation/orbArea";
import { isMoreRowListed } from "../../../src/navigation/pageSwitches";
import { usePhoneTabs } from "../../../src/navigation/phoneTabs";
import { QuickActionsHost } from "../../../src/navigation/quickActionsHost";
import { useSidebarNav } from "../../../src/navigation/sidebarMode";
import { isRightOverTabs } from "../../../src/navigation/signedInStackOptions";
import { SpaceSwitchHere, useBusinessSetUp, useSpaces } from "../../../src/navigation/spaces";
import { useTheme } from "../../../src/theme/ThemeProvider/ThemeProvider";

const MORE_ROUTE = "more";
/** With Business switched off, the person's own More is one Back away. */
const PAGES_ONLY = BUSINESS_TABS.filter((tab) => tab.routeName !== MORE_ROUTE);
const BUSINESS_SWITCH = <SpaceSwitchHere current="business" />;

/**
 * The business's own tabs (owner, 24 December 2026): Home, Costs, Payments and More, pushed over the
 * person's, so Back from Home goes back to them. Until the business has a name there is nothing to
 * switch between, so it is one ordinary page with Back, beside the other Income pages. A named one
 * that is switched off in Settings has Back too, and a bar of three pages, which no menu lists.
 * Money in and Dates are not on the bar: they are under More, and Home has a button to each.
 */
export default function BusinessLayout() {
  const theme = useTheme();
  const { hasBusiness } = useSpaces();
  const sidebar = useSidebarNav();
  const navigation = useNavigation();
  const route = useRoute();
  const [barHeight, setBarHeight] = useState<number | null>(null);
  const setUp = useBusinessSetUp();
  // The tablet's menu lists the pages of a business there is a switch to.
  const bar = hasBusiness ? !sidebar : setUp;
  const tabs = hasBusiness ? BUSINESS_TABS : PAGES_ONLY;
  // As every stacked page: opened from its row in the sidebar it is a place, with no Back.
  const { profile, features } = usePhoneTabs();
  const isPlace =
    sidebar &&
    isMoreRowListed("business", profile.data?.enabledPages, {
      features,
      country: profile.data?.country,
    }) &&
    isRightOverTabs(navigation.getState()?.routes ?? [], route.key);
  const back = !hasBusiness && !isPlace;

  const tabOf = (name: string | undefined) => tabs.find((tab) => tab.routeName === name);

  return (
    <QuickActionsHost business under={bar ? barHeight : null}>
      <Tabs
        // As one stacked page, Back leaves from any of its pages.
        backBehavior={hasBusiness ? "firstRoute" : "none"}
        screenOptions={({ route: tab }) => ({
          sceneStyle: { backgroundColor: theme.colors["surface.canvas"] },
          // With no bar the pages are told of none below them (`(tabs)/_layout`).
          tabBarPosition: bar ? "bottom" : "left",
          header: ({ options }) => (
            <AppHeader
              title={options.title ?? ""}
              onBack={back ? () => navigation.goBack() : undefined}
              spaceSwitch={bar && hasBusiness ? BUSINESS_SWITCH : undefined}
              orbArea={orbAreaFor("business")}
              areaPages={hasBusiness ? undefined : areaPagesRowFor("business")}
              routeKey={tab.key}
              onOpenMenu={
                bar && hasBusiness && tab.name !== MORE_ROUTE
                  ? () => router.navigate("/business/more")
                  : undefined
              }
            />
          ),
        })}
        tabBar={({ state, navigateToTab }) =>
          bar ? (
            <View
              testID="business-bar"
              onLayout={(event) => {
                const next = event.nativeEvent.layout.height;
                setBarHeight((now) => (now === next ? now : next));
              }}
            >
              <TabBar
                items={tabs}
                activeKey={tabOf(state.routes[state.index]?.name)?.key ?? MORE_ROUTE}
                activeAtRoot={tabOf(state.routes[state.index]?.name) !== undefined}
                onSelect={(key) => {
                  const name = BUSINESS_TABS.find((tab) => tab.key === key)?.routeName;
                  const next = state.routes.find((tab) => tab.name === name);
                  if (next) {
                    navigateToTab(next.key);
                  }
                }}
              />
            </View>
          ) : null
        }
      >
        {BUSINESS_TABS.map((tab) => (
          <Tabs.Screen key={tab.key} name={tab.routeName} options={{ title: tab.label }} />
        ))}
        {BUSINESS_PAGES.map((page) => (
          <Tabs.Screen key={page.key} name={page.key} options={{ title: page.label }} />
        ))}
      </Tabs>
    </QuickActionsHost>
  );
}
