import * as SplashScreen from "expo-splash-screen";
import * as SystemUI from "expo-system-ui";
import { useCallback, useEffect, useRef } from "react";
import { useTheme } from "./ThemeProvider/ThemeProvider";

/**
 * Keeps the splash screen up until the first screen has laid out (called once, at module scope in
 * `app/_layout.tsx`). Without it the splash hid as soon as React mounted, and iOS showed its plain
 * white or black root view for up to a second before the first route drew (device check, 9 Dec 2026).
 */
export function holdSplashScreen(): void {
  void SplashScreen.preventAutoHideAsync().catch(() => undefined);
}

/**
 * The root view's hand-off from the splash screen: the native root takes the theme's canvas, so
 * anything behind the first screen matches the splash background, and the splash hides on the root
 * view's first layout. Returns the `onLayout` for that view.
 */
export function useSplashHandoff(): () => void {
  const canvas = useTheme().colors["surface.canvas"];
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(canvas).catch(() => undefined);
  }, [canvas]);
  const hidden = useRef(false);
  return useCallback(() => {
    if (!hidden.current) {
      hidden.current = true;
      SplashScreen.hide();
    }
  }, []);
}
