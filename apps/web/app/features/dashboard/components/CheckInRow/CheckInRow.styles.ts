import { cva } from "@repo/ui/styled-system/css";

/** One quiet row: icon, one line, one button. Wraps the button under the line at 320px. */
export const row = cva({
  base: {
    position: "relative",
    isolation: "isolate",
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "3",
    paddingX: "4",
    paddingY: "2.5",
    minWidth: 0,
    // Keep surface.card here: CheckInRow omits data-surface="default" so Midnight does not lift it.
    backgroundColor: "surface.card",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border",
    _motionSafe: {
      transitionProperty: "border-color, box-shadow",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
    },
    _motionReduce: { transition: "none" },
    ":root[data-motion='reduce'] &": { transition: "none" },
    _before: {
      content: '""',
      position: "absolute",
      inset: "0",
      zIndex: "-1",
      borderRadius: "inherit",
      pointerEvents: "none",
      opacity: "0",
      backgroundImage: "token(gradients.pointerLight)",
      _motionSafe: {
        transitionProperty: "opacity",
        transitionDuration: "fast",
        transitionTimingFunction: "standard",
      },
      _motionReduce: { transition: "none" },
      ":root[data-motion='reduce'] &": { transition: "none" },
      _highContrast: { display: "none", backgroundImage: "none" },
      "@media print": { display: "none", backgroundImage: "none" },
    },
    "@media screen and (forced-colors: none) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)":
      {
        "&[data-pointer-lit='true']:where(:root:not([data-motion='reduce']) *)": {
          boxShadow: "depthHover",
          _before: { opacity: "1" },
        },
      },
    "@media screen and (forced-colors: none)": {
      "&:has(:focus-visible)": {
        "--light-x": "50%",
        "--light-y": "0%",
        boxShadow: "depthHover",
        _before: { opacity: "1", transition: "none" },
      },
    },
    _highContrast: {
      "&[data-card]": {
        backgroundImage: "none",
        boxShadow: "none",
      },
    },
    "@media print": {
      "&[data-card]": {
        backgroundImage: "none",
        boxShadow: "none",
      },
    },
  },
});

export const rowIcon = cva({
  base: { display: "inline-flex", color: "text.secondary", flexShrink: 0 },
});

export const rowText = cva({
  base: {
    flex: "1 1 200px",
    minWidth: 0,
    margin: 0,
    textStyle: "body.sm",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
  },
});
