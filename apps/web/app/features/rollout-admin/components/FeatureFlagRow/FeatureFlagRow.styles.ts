import { cva } from "@repo/ui/styled-system/css";

export const flagRow = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    paddingBlock: "2",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border.subtle",
    _last: { borderBottomWidth: "0" },
  },
});

/**
 * The name, the steps and the state: one line from `md`, on a phone the state under the other two.
 * The name wraps between words to stay beside the steps; the steps drop under it only when its
 * longest word does not fit.
 */
export const flagRowLine = cva({
  base: {
    display: "flex",
    flexWrap: { base: "wrap", md: "nowrap" },
    alignItems: "center",
    columnGap: "3",
  },
});

export const flagName = cva({
  base: { flex: "1 1 min-content", minWidth: "min-content" },
});

export const flagSteps = cva({
  base: { flexShrink: "0", fontVariantNumeric: "tabular-nums" },
});

export const flagState = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: "3",
    flexShrink: "0",
    width: { base: "full", md: "auto" },
    // Under the name, past the tick box, on a phone.
    paddingInlineStart: { base: "{sizes.touch}", md: "0" },
  },
});

/** "Saving…" then "Saved": on a wide screen it keeps its room, so the controls never move. */
export const flagSaveNote = cva({
  base: {
    textStyle: "body.sm",
    color: "text.secondary",
    minWidth: { md: "16" },
    textAlign: { md: "end" },
    order: { md: "-1" },
    _empty: { display: { base: "none", md: "block" } },
  },
});

export const flagChevron = cva({
  base: {
    display: "inline-flex",
    _motionSafe: {
      transitionProperty: "transform",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
    },
  },
  variants: { open: { true: { transform: "rotate(180deg)" }, false: {} } },
});

export const flagDetails = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    paddingBlock: "3",
    paddingInlineStart: { md: "{sizes.touch}" },
  },
});

/** The default and when the state was set: dates in tabular figures. */
export const flagMeta = cva({
  base: {
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
    margin: "0",
  },
});

export const flagSubheading = cva({
  base: { textStyle: "heading.sm", color: "text.primary", margin: "0" },
});

export const flagBlock = cva({
  base: { display: "flex", flexDirection: "column", gap: "2" },
});
