import { cva } from "@repo/ui/styled-system/css";

// Measured with every control a signed-in person has. The narrowest phones, and any at large text,
// have room for the logo alone (`_plusTagNarrow`), and from navWide to 72rem the area links fill the
// row. Beside the switch, whose word needs the room, they fill it up to 75rem and again once the wide
// controls start (`_plusTagFull`).
const LINKS_FILL_THE_BAR = "@media screen and (min-width: 64rem) and (max-width: 71.998rem)";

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
    _plusTagNarrow: { display: "none" },
    [LINKS_FILL_THE_BAR]: { display: "none" },
  },
  variants: {
    // On a phone the Personal and business switch takes all the room the bar has.
    besideSwitch: {
      true: {
        display: "none",
        _navInline: { display: "inline-flex" },
        _plusTagFull: { display: "none" },
      },
      false: {},
    },
  },
});
