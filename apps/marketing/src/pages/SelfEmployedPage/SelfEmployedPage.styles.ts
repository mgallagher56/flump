import { css, cva } from "@repo/ui/styled-system/css";

const gap = "clamp(18px, 2vw, 28px)";

export const mainContent = css({ flex: "1", _focus: { outline: "none" } });

/** The four steps: one, two or four to a row, so no step is ever left alone in one. */
export const steps = css({
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "grid",
  gap: "4",
  gridTemplateColumns: "minmax(0, 1fr)",
  "& > li": { display: "grid", minWidth: 0 },
  "@media (min-width: 48rem)": { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" },
  "@media (min-width: 75rem)": { gridTemplateColumns: "repeat(4, minmax(0, 1fr))" },
});

export const stepPicture = css({
  flex: "1",
  minHeight: "190px",
  display: "flex",
  flexDirection: "column",
  justifyContent: "center",
});

/** A row of cards, by what is open: a card alone takes the full width. */
export const cards = cva({
  base: { display: "grid", gap, gridTemplateColumns: "minmax(0, 1fr)" },
  variants: {
    columns: {
      one: {},
      even: {
        "@media (min-width: 60rem)": { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" },
      },
      firstWider: {
        "@media (min-width: 60rem)": {
          gridTemplateColumns: "minmax(0, 1.45fr) minmax(0, 1fr)",
        },
      },
    },
  },
});

export const text = css({ textStyle: "body.md", color: "text.secondary", margin: 0 });

export const quiet = css({
  textStyle: "body.sm",
  color: "text.secondary",
  fontVariantNumeric: "tabular-nums",
});

export const underSteps = css({ textStyle: "body.sm", color: "text.secondary", mt: "5", mb: 0 });

export const amount = css({ textStyle: "heading.lg", fontVariantNumeric: "tabular-nums" });

export const estimateLabel = css({ textStyle: "body.sm", color: "text.primary" });

export const paidPill = css({
  display: "inline-flex",
  alignItems: "center",
  alignSelf: "flex-start",
  gap: "2",
  mt: "2.5",
  px: "3",
  py: "1.5",
  borderRadius: "full",
  borderWidth: "1.5px",
  borderStyle: "solid",
  borderColor: "primary",
  color: "primary",
  textStyle: "body.sm",
  fontWeight: "bold",
  fontVariantNumeric: "tabular-nums",
});

/** The receipt, then what was read from it. */
export const reading = css({
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr) auto minmax(0, 1.25fr)",
  gap: "3",
  alignItems: "center",
});

/** A printed receipt: white paper in both themes, as the app's printed documents are. */
export const receipt = css({
  bg: "material.document.paper",
  color: "material.document.ink",
  borderRadius: "md",
  p: "3.5",
  transform: "rotate(-3deg)",
  boxShadow: "raised",
  textStyle: "body.sm",
  fontVariantNumeric: "tabular-nums",
});

export const readMark = css({ color: "primary" });

export const years = css({
  display: "grid",
  gap,
  "@media (min-width: 40rem)": { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" },
  "& > div": { display: "flex", flexDirection: "column" },
});

export const companyRow = css({
  display: "grid",
  gap,
  alignItems: "center",
  "@media (min-width: 60rem)": { gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.45fr)" },
});

export const companyWords = css({ display: "grid", gap: "4" });

export const companyTitle = css({ textStyle: "heading.xl", margin: 0, color: "text.primary" });
