import { useWindowDimensions } from "react-native";
import { useTheme } from "./ThemeProvider/ThemeProvider";

/**
 * The text size multiple in force: the phone's own setting, or the dev gallery's or a test's
 * preview scale, which turns the phone's setting off (as `Text` does).
 */
export function useTextScale(): number {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  return theme.textScale !== 1 ? theme.textScale : fontScale;
}

/**
 * From this text size up (150%) side-by-side content stacks, so 200% text never squeezes a column
 * until its words split: KpiStrip's cards and an account row's balance under its name.
 */
export const LARGE_TEXT_SCALE = 1.5;

/** Whether the text size in force is large enough for side-by-side content to stack. */
export function useLargeText(): boolean {
  return useTextScale() >= LARGE_TEXT_SCALE;
}
