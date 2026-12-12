import type { ThemeSwitchProps } from "./ThemeSwitch";

/**
 * Named prop sets for the dev gallery and the tests (in place of Storybook stories). The choice
 * itself comes from the app's ThemeProvider, so the gallery shows the one in use.
 */
export const themeSwitchStates = {
  default: {},
} satisfies Record<string, ThemeSwitchProps>;
