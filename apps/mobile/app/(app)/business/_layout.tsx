import { Stack } from "expo-router";
import { useMemo } from "react";
import { AppHeader } from "../../../src/components/AppHeader/AppHeader";
import { BUSINESS_PAGES } from "../../../src/navigation/navItems";
import { orbAreaFor } from "../../../src/navigation/orbArea";
import { useSidebarNav } from "../../../src/navigation/sidebarMode";
import { useSpaces } from "../../../src/navigation/spaces";
import { useStackScreenOptions } from "../../../src/navigation/stackOptions";
import type { StackHeaderProps } from "../../../src/navigation/stackOptions";

export const unstable_settings = { anchor: "(bar)" };

export default function BusinessLayout() {
  const { hasBusiness } = useSpaces();
  const isPlace = useSidebarNav() && hasBusiness;
  const base = useStackScreenOptions();
  const screenOptions = useMemo(
    () => ({
      ...base,
      header: ({ options, navigation, route }: StackHeaderProps) => (
        <AppHeader
          title={options.title ?? ""}
          onBack={isPlace ? undefined : () => navigation.goBack()}
          orbArea={orbAreaFor("business")}
          routeKey={route.key}
        />
      ),
    }),
    [base, isPlace],
  );
  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="(bar)" options={{ headerShown: false }} />
      {BUSINESS_PAGES.map((page) => (
        <Stack.Screen
          key={page.key}
          name={page.key}
          dangerouslySingular
          options={{ title: page.label }}
        />
      ))}
    </Stack>
  );
}
