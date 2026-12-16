import { sva } from "@repo/ui/styled-system/css";

/** A section's first-visit intro: the section's stamp over its heading and two points. */
export const sectionIntroRecipe = sva({
  slots: ["body"],
  base: {
    body: { display: "flex", flexDirection: "column", gap: "5" },
  },
});
