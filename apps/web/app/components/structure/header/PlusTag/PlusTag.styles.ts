import { cva } from "@repo/ui/styled-system/css";

// Measured with every control a signed-in person has. The narrowest phones, and any at large text,
// have room for the logo alone, and from navWide to 72rem the area links fill the row.
const TOO_NARROW = "@container top-bar (max-width: 20.99rem)";
const LINKS_FILL_THE_BAR = "@media screen and (min-width: 64rem) and (max-width: 71.998rem)";
// The same beside the switch, whose word needs the room up to 75rem and again once the wide
// controls start.
const SWITCH_FILLS_THE_BAR =
  "@media screen and (min-width: 72rem) and (max-width: 74.998rem), screen and (min-width: 84rem) and (max-width: 95.998rem)";

export const plusTag = cva({
  base: {
    display: "inline-flex",
    flexShrink: "0",
    ml: "2",
    px: "2",
    py: "0.5",
    borderRadius: "full",
    backgroundColor: "primary.solid",
    color: "primary.foreground",
    textStyle: "label.sm",
    fontWeight: "semibold",
    [TOO_NARROW]: { display: "none" },
    [LINKS_FILL_THE_BAR]: { display: "none" },
  },
  variants: {
    // On a phone the Personal and business switch takes all the room the bar has.
    besideSwitch: {
      true: {
        display: "none",
        _navInline: { display: "inline-flex" },
        [SWITCH_FILLS_THE_BAR]: { display: "none" },
      },
      false: {},
    },
  },
});
