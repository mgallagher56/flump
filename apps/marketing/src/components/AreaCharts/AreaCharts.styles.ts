import { css, cva } from "@repo/ui/styled-system/css";

/** One card on its own fills the band; two share it, or the first takes the wider part. */
export const cards = cva({
  base: { display: "grid", gap: "clamp(16px, 2vw, 28px)" },
  variants: {
    columns: {
      one: {},
      even: { "@media (min-width: 60rem)": { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" } },
      firstWider: {
        "@media (min-width: 60rem)": {
          gridTemplateColumns: "minmax(0, 1.4fr) minmax(0, 1fr)",
        },
      },
      three: {
        "@media (min-width: 60rem)": { gridTemplateColumns: "repeat(3, minmax(0, 1fr))" },
      },
    },
  },
});

export const quiet = css({ textStyle: "body.sm", color: "text.secondary", margin: 0 });

export const said = css({ textStyle: "body.md", color: "text.primary", margin: 0 });

export const estimateLabel = css({ textStyle: "body.sm", color: "text.primary" });

/** Pictures of the two answers, not buttons. */
export const answers = css({ display: "flex", gap: "2.5", mt: "3" });

export const answer = cva({
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "1.5",
    px: "3.5",
    py: "1.5",
    borderRadius: "full",
    borderWidth: "1.5px",
    borderStyle: "solid",
    borderColor: "primary",
    textStyle: "body.sm",
    fontWeight: "bold",
  },
  variants: {
    kind: {
      save: { bg: "primary.solid", borderColor: "primary.solid", color: "primary.foreground" },
      discard: { color: "primary" },
    },
  },
});
