import type { TextStyle, ViewStyle } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { inputTextStyle, scaledTextStyle } from "../Text/Text.styles";

/**
 * How a number field looks. `box` (the default) is the boxed field every form uses. `line` is a
 * figure written at the end of its row over a rule, and `hero` is the one large figure a step is
 * about, both on the set-up form's paper (owner, 24 December 2026).
 */
export type FieldLook = "box" | "line" | "hero";

const RULE = 2;
const LINE_WIDTH = 132;

const figure = (key: "numeric.lg" | "numeric.result", theme: Theme): TextStyle => {
  // No line height, as `inputTextStyle`: iOS drops a single line to the foot of a taller one.
  const { lineHeight: _dropped, ...style } = scaledTextStyle(key, theme);
  return { ...inputTextStyle(theme), ...style };
};

/** The rule in place of a box, the same for each look but its figure and room. */
export const writtenLook = (theme: Theme) => {
  const rule: ViewStyle = {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing["1"],
    minHeight: theme.sizes["control.lg"],
    borderBottomWidth: RULE,
    borderColor: theme.colors["border.input"],
  };
  const input: TextStyle = {
    flex: 1,
    alignSelf: "stretch",
    minHeight: theme.sizes["control.lg"],
    padding: 0,
    color: theme.colors["text.primary"],
    fontVariant: ["tabular-nums"],
  };
  return {
    lineBox: { ...rule, minWidth: LINE_WIDTH, paddingHorizontal: theme.spacing["1"] },
    lineInput: { ...input, ...figure("numeric.lg", theme), textAlign: "right" },
    heroBox: { ...rule, alignSelf: "stretch" },
    heroInput: { ...input, ...figure("numeric.result", theme) },
  } as const satisfies Record<string, ViewStyle | TextStyle>;
};
