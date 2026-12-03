import { cva } from "@repo/ui/styled-system/css";

/** One quiet row: icon, one line, one button. Wraps the button under the line at 320px. */
export const row = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "3",
    paddingX: "4",
    paddingY: "2.5",
    minWidth: 0,
    backgroundColor: "surface.card",
    borderRadius: "panel",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border",
    boxShadow: "depth",
    backgroundImage: "var(--grain-standard, none), var(--gradients-sheen)",
    "--colors-text-secondary": "var(--colors-text-on-card-secondary)",
    _motionSafe: {
      transitionProperty: "border-color, box-shadow",
      transitionDuration: "fast",
    },
    _motionReduce: { transition: "none" },
    ":root[data-motion='reduce'] &": { transition: "none" },
    "&[data-pointer-lit='true']:where(:root:not([data-motion='reduce']) *)": {
      "@media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)": {
        backgroundImage:
          "var(--gradients-pointer-light), var(--grain-standard, none), var(--gradients-sheen)",
        boxShadow: "depthHover",
      },
    },
    "&:has(:focus-visible)": {
      "--light-x": "50%",
      "--light-y": "0%",
      backgroundImage:
        "var(--gradients-pointer-light), var(--grain-standard, none), var(--gradients-sheen)",
      boxShadow: "depthHover",
    },
    _highContrast: {
      backgroundImage: "none",
      boxShadow: "none",
    },
    "@media print": {
      backgroundImage: "none",
      boxShadow: "none",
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
