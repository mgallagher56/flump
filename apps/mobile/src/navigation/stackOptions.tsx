import { useMemo } from "react";
import { AppHeader } from "../components/AppHeader/AppHeader";
import { useTheme } from "../theme/ThemeProvider/ThemeProvider";
import { useExample } from "./exampleMode";

/**
 * The stack header and page colours from the theme, for the root stack and the signed-in one.
 *
 * `statusBarStyle` is set on the screens themselves, not only on the root `<StatusBar>`: on iOS
 * every native-stack screen answers the system's status bar question itself, and a screen with no
 * style of its own reads "auto" from the system setting, not from the in-app Light or Dark pick.
 * So with Dark picked while the system was light, the text stayed black on every page (iPad device
 * pass, 20 December 2026). The style is the text colour: light text on the dark canvas.
 * Android asks the top screen too, so in an example every screen says light: the example's bar, dark
 * in both colour themes, is what the clock and signal icons sit on.
 */
export function useStackScreenOptions() {
  const theme = useTheme();
  const onDark = useExample() !== null || theme.scheme === "dark";
  return useMemo(
    () => ({
      contentStyle: { backgroundColor: theme.colors["surface.canvas"] },
      headerStyle: { backgroundColor: theme.colors["surface.canvas"] },
      headerTintColor: theme.colors["text.primary"],
      headerShadowVisible: false,
      statusBarStyle: onDark ? ("light" as const) : ("dark" as const),
    }),
    [theme, onDark],
  );
}

/** What the stack hands its `header`, as far as the header reads it. */
export interface StackHeaderProps {
  options: { title?: string };
  navigation: {
    goBack(): void;
    getState(): { routes: ReadonlyArray<{ key: string; name: string }> };
  };
  route: { key: string; name: string; params?: { key?: unknown } };
  back?: unknown;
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
          largeTitle={route.name === "tools/index"}
          routeKey={route.key}
        />
      ),
    }),
    [base, onExit],
  );
}
