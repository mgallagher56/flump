import {
  selfEmployedPensionsDrawer,
  unusedPensionSavingsDrawer,
} from "../../features/retirement/rulesDrawers";
import type { RulesDrawerProps } from "./RulesDrawer";

/**
 * Named prop sets for the dev gallery and the tests (in place of Storybook stories): the
 * Retirement screen's two rule drawers, built as the screen builds them, every line the engine's.
 */
export const rulesDrawerStates = {
  /** On 20 November 2026, before the rules apply. */
  unusedPensionSavings: unusedPensionSavingsDrawer("2026-11-20"),
  selfEmployed: selfEmployedPensionsDrawer(),
} satisfies Record<string, RulesDrawerProps>;
