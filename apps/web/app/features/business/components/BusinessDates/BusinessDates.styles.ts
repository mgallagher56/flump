import { cva } from "@repo/ui/styled-system/css";

/** The link to GOV.UK under a common date. */
export const starterLink = cva({
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "1",
    minHeight: "6",
    color: "primary",
    textDecoration: "underline",
  },
});

export const starterLines = cva({
  base: { display: "flex", flexDirection: "column", alignItems: "flex-start" },
});

export const srOnly = cva({ base: { srOnly: true } });
