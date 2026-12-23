import { cva } from "@repo/ui/styled-system/css";

export const disclosureSection = cva({ base: { display: "grid", gap: "6" } });

/** The heading at one end and the address at the other, over a rule. */
export const disclosureIntro = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "baseline",
    justifyContent: "space-between",
    columnGap: "8",
    rowGap: "3",
    pb: "6",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border.subtle",
  },
});

export const disclosureTitle = cva({
  base: { textStyle: "heading.lg", color: "text.primary", margin: 0 },
});

export const disclosureBody = cva({
  base: { textStyle: "body.md", color: "text.secondary", margin: 0 },
});

// Links are teal in light and mint in dark (Midnight and Mint).
export const disclosureLink = cva({
  base: {
    color: "primary",
    textDecoration: "underline",
    textUnderlineOffset: "3px",
    overflowWrap: "anywhere",
    _hover: { color: "primary.emphasis" },
  },
});

export const disclosurePlaceholder = cva({
  base: { color: "text.muted" },
});
