import { css, cva } from "@repo/ui/styled-system/css";

export const rows = css({ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "5" });

export const words = css({
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: "3",
  minHeight: "6",
  mb: "1.5",
  textStyle: "body.sm",
  color: "text.primary",
});

export const always = css({ fontSize: "xs", color: "text.secondary" });

export const hidden = css({ srOnly: true });

/** A drawing of the app's own switch, not a control. */
export const toggle = cva({
  base: {
    display: "flex",
    alignItems: "center",
    flexShrink: 0,
    width: "10",
    height: "6",
    p: "1",
    borderRadius: "full",
    borderWidth: "1.5px",
    borderStyle: "solid",
  },
  variants: {
    on: {
      true: { bg: "primary.solid", borderColor: "primary.solid", justifyContent: "flex-end" },
      false: { borderColor: "border.strong", justifyContent: "flex-start" },
    },
  },
});

export const knob = cva({
  base: { width: "3.5", height: "3.5", borderRadius: "full" },
  variants: { on: { true: { bg: "surface.card" }, false: { bg: "border.strong" } } },
});

export const track = css({ display: "block", width: "full", height: "2.5" });

export const trackFill = css({ fill: "text.primary", opacity: "0.08" });

export const counted = css({ fill: "currentColor" });
