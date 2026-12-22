import { cva } from "@repo/ui/styled-system/css";

export const joinCard = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    width: "100%",
    maxWidth: "32rem",
    marginX: "auto",
  },
});

export const joinText = cva({ base: { textStyle: "body.md", color: "text.secondary", margin: 0 } });

export const joinActions = cva({ base: { display: "flex", flexWrap: "wrap", gap: "3" } });
