import { cva } from "@repo/ui/styled-system/css";

/** The lead line, then any note about the figures under it. */
export const notes = cva({
  base: { display: "flex", flexDirection: "column", gap: "1" },
});

export const leadRow = cva({
  base: { margin: 0, display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: "1" },
});

/** "Unverified estimate": the notice's one visible words, in the secondary ink of a quiet note. */
export const lead = cva({
  base: { fontWeight: "medium", color: "text.secondary" },
});

/** The rates and share notes: plain sentences, the share note's link inline. */
export const noteLine = cva({
  base: { margin: 0 },
});
