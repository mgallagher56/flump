import { useMemo } from "react";
import { AppHeader } from "../components/AppHeader/AppHeader";
import { useTheme } from "../theme/ThemeProvider/ThemeProvider";
import { orbAreaFor } from "./orbArea";
import { pageHelpFor } from "./pageHelp";

/** The stack header and page colours from the theme, for the root stack and the signed-in one. */
export function useStackScreenOptions() {
  const theme = useTheme();
  return useMemo(
    () => ({
      contentStyle: { backgroundColor: theme.colors["surface.canvas"] },
      headerStyle: { backgroundColor: theme.colors["surface.canvas"] },
      headerTintColor: theme.colors["text.primary"],
      headerShadowVisible: false,
    }),
    [theme],
  );
}

/** What the stack hands its `header`, as far as the header reads it. */
interface StackHeaderProps {
  options: { title?: string };
  navigation: { goBack(): void };
  route: { key: string; name: string; params?: { key?: unknown } };
  back?: unknown;
}

/** A More page's key from its route's params (`page/[key]`). */
const pageKey = (params: { key?: unknown } | undefined): string | undefined => {
  const key = params?.key;
  return typeof key === "string" ? key : undefined;
};

/**
 * More pages whose title scrolls with the page at every text size: Mortgage estimates' title wraps
 * to two lines beside its orbs, and pinned it hid the tools' results above the keyboard (S22 device
 * check).
 */
const TITLE_ALWAYS_SCROLLS: ReadonlySet<string> = new Set(["mortgage-estimates"]);

/**
 * The signed-in pages stacked over the tabs draw the tabs' own header, with Back, not the
 * platform's (device check, 26 November 2026). A page opened cold by a link still has the tabs
 * beneath (`anchor`), so Back is always there.
 */
export function useSignedInStackOptions() {
  const base = useStackScreenOptions();
  return useMemo(
    () => ({
      ...base,
      header: ({ options, navigation, route, back }: StackHeaderProps) => (
        <AppHeader
          title={typeof options.title === "string" ? options.title : ""}
          onBack={back ? () => navigation.goBack() : undefined}
          orbArea={orbAreaFor(route.name, pageKey(route.params))}
          help={pageHelpFor(route.name, pageKey(route.params))}
          routeKey={route.key}
          titleAlwaysScrolls={TITLE_ALWAYS_SCROLLS.has(pageKey(route.params) ?? "")}
        />
      ),
    }),
    [base],
  );
}

/**
 * Stack options for the signed-out calculators group (E12 S17): Back returns inside the group when
 * a tool was opened from the list, or exits back to sign-in (`onExit`) from the first screen.
 */
export function useSignedOutStackOptions(onExit: () => void) {
  const base = useStackScreenOptions();
  return useMemo(
    () => ({
      ...base,
      header: ({ options, navigation, route, back }: StackHeaderProps) => (
        <AppHeader
          title={typeof options.title === "string" ? options.title : ""}
          onBack={back ? () => navigation.goBack() : onExit}
          orbArea="other"
          routeKey={route.key}
        />
      ),
    }),
    [base, onExit],
  );
}
