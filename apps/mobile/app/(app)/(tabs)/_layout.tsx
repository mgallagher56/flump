import { Tabs } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { AppHeader } from "../../../src/components/AppHeader/AppHeader";
import { TabBar } from "../../../src/components/TabBar/TabBar";
import { clearViewState } from "../../../src/features/clear-view/clearViewState";
import { areaPagesRowFor } from "../../../src/navigation/areaPages";
import { orbAreaFor } from "../../../src/navigation/orbArea";
import { pageHelpFor } from "../../../src/navigation/pageHelp";
import { pageTitleFor } from "../../../src/navigation/pageTitles";
import { ALL_TAB_ROUTES, barPlaceFor, usePhoneTabs } from "../../../src/navigation/phoneTabs";
import { QuickActionsHost } from "../../../src/navigation/quickActionsHost";
import { useSidebarNav } from "../../../src/navigation/sidebarMode";
import { SpaceSwitchHere, useSpaces } from "../../../src/navigation/spaces";
import { useTheme } from "../../../src/theme/ThemeProvider/ThemeProvider";

const HOME_ROUTE = "index";
const MORE_ROUTE = "more";
const PERSONAL_SWITCH = <SpaceSwitchHere current="personal" />;

/**
 * The tab bar (E12 S4, plan 9.7): Home, the three resolved middle tabs from the person's profile
 * (`phoneTabs`, defaulting to Budget, Pay and Savings), plus More, drawn by our own `TabBar` so
 * its roles, targets and large-text layout are ours and tested. Every candidate tab route is
 * declared without `href: null` (Expo Router 58 redirects focused `href: null` routes to `index`);
 * our custom `TabBar` draws only the five active tabs while unpicked tab routes (`/accounts`,
 * `/budget?setup=common`, `/pay?edit=1`) remain reachable with `activeKey === ""`. The other seven
 * send a page off the bar to `/page/<key>` (`useOnBarTab`), unless the bar has the tab of their
 * area's first page, which is then marked for them (`barPlaceFor`). Until the profile says which tabs are
 * on the bar (`usePhoneTabs().waiting`) no bar is drawn, so the defaults never flash; a profile
 * that cannot be read draws the defaults. The quick actions plus (`QuickActionsHost`) floats above
 * the bar on every tab, at the bar's measured height. With the tablet sidebar (`useSidebarNav`, see
 * `useSidebarWidth`) there is no bar, no plus and no menu button: the sidebar beside the stack
 * (`app/(app)/_layout.tsx`) does their work. While Clear view stands in for Home, its header has
 * no bubbles and no Home help (both pages are "Your money"). Switching keeps the same tabs mounted.
 */
export default function TabsLayout() {
  const theme = useTheme();
  const { items, waiting, profile, features } = usePhoneTabs();
  const clearView = clearViewState(profile.data, features, waiting) !== "off";
  const sidebar = useSidebarNav();
  const { hasBusiness } = useSpaces();
  const [barHeight, setBarHeight] = useState<number | null>(null);

  return (
    <QuickActionsHost under={barHeight}>
      <Tabs
        screenOptions={({ navigation, route }) => ({
          sceneStyle: { backgroundColor: theme.colors["surface.canvas"] },
          // With the sidebar the navigation sits to the left, outside the tabs: no bar is drawn
          // and the pages are told of no bar below them (height 0).
          tabBarPosition: sidebar ? "left" : "bottom",
          header: ({ options }) => (
            <AppHeader
              title={options.title ?? ""}
              orbArea={clearView && route.name === HOME_ROUTE ? undefined : orbAreaFor(route.name)}
              help={clearView && route.name === HOME_ROUTE ? undefined : pageHelpFor(route.name)}
              areaPages={areaPagesRowFor(route.name)}
              routeKey={route.key}
              // Beside the sidebar, the switch is in the sidebar.
              spaceSwitch={hasBusiness && !sidebar ? PERSONAL_SWITCH : undefined}
              onOpenMenu={
                sidebar || route.name === MORE_ROUTE
                  ? undefined
                  : () => navigation.navigate(MORE_ROUTE)
              }
            />
          ),
        })}
        tabBar={({ state, navigateToTab }) => {
          if (waiting || sidebar) {
            return null;
          }
          const place = barPlaceFor(state.routes[state.index]?.name, items);
          return (
            <View
              onLayout={(event) => {
                const next = event.nativeEvent.layout.height;
                setBarHeight((now) => (now === next ? now : next));
              }}
            >
              <TabBar
                items={items}
                activeKey={place.key}
                activeAtRoot={place.atRoot}
                onSelect={(key) => {
                  const name = items.find((t) => t.key === key)?.routeName;
                  const route = state.routes.find((r) => r.name === name);
                  if (route) {
                    navigateToTab(route.key);
                  }
                }}
              />
            </View>
          );
        }}
      >
        {ALL_TAB_ROUTES.map((tab) => (
          <Tabs.Screen
            key={tab.key}
            name={tab.routeName}
            options={{ title: pageTitleFor(tab.key) ?? tab.label }}
          />
        ))}
      </Tabs>
    </QuickActionsHost>
  );
}
