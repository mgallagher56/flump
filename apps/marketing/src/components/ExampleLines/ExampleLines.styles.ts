import { css, cva } from "@repo/ui/styled-system/css";

/** `ruleAbove`: a rule over the first line too, where the list follows a picture. */
export const lines = cva({
  base: { margin: 0 },
  variants: {
    ruleAbove: { true: {}, false: { "& > div:first-child": { borderTopWidth: "0" } } },
  },
});

export const line = css({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "3",
  py: "2.5",
  borderTopWidth: "1px",
  borderTopStyle: "solid",
  borderTopColor: "border.subtle",
  textStyle: "body.sm",
  color: "text.primary",
  fontVariantNumeric: "tabular-nums",
  "& dd": { margin: 0, fontWeight: "bold", textAlign: "right" },
});

export const lineLabel = css({ display: "flex", alignItems: "center", gap: "2" });

export const lineNote = css({
  display: "flex",
  alignItems: "center",
  gap: "1",
  fontSize: "xs",
  color: "text.secondary",
});

export const swatch = cva({
  base: {
    width: "3",
    height: "3",
    flexShrink: 0,
    borderRadius: "sm",
    backgroundColor: "currentColor",
  },
  variants: { faint: { true: { opacity: "0.2" }, false: {} } },
});

/** The same stroke as LineChart draws, long enough to tell the two apart. */
export const lineSwatch = cva({
  base: {
    width: "7",
    height: "3",
    flexShrink: 0,
    stroke: "currentColor",
    strokeWidth: "3",
    strokeLinecap: "round",
  },
  variants: {
    dash: { dotted: { strokeDasharray: "1 7" }, dashed: { strokeDasharray: "8 7" } },
  },
});
