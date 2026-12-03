import { useThemePreference } from "@repo/ui";
import type { ThemePreferenceState } from "@repo/ui";
import { createContext, useContext } from "react";
import type { FC, ReactNode } from "react";

export type ThemeContextValue = ThemePreferenceState;

const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  preference: "system",
  setPreference: () => {},
  setTheme: () => {},
  toggleTheme: () => {},
});

export function useThemeContext(): ThemeContextValue {
  return useContext(ThemeContext);
}

/**
 * Theme state from the shared `useThemePreference` hook (same storage key, options and pre-paint
 * script as the web app). The marketing server renders the light theme, so "system" assumes light
 * until the real operating-system theme is read after mount.
 */
export const ThemeProvider: FC<{ children: ReactNode }> = ({ children }) => {
  const value = useThemePreference({ serverTheme: "light" });
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};
