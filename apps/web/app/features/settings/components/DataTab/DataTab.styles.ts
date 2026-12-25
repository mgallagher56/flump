import { cva } from "@repo/ui/styled-system/css";

export const wipeList = cva({
  base: { paddingLeft: "5", listStyle: "disc", display: "flex", flexDirection: "column", gap: "1" },
});

export const dialogBody = cva({
  base: { display: "flex", flexDirection: "column", gap: "2" },
});

/** Holds the view-only access section's place while its code loads. */
export const viewAccessPlaceholder = cva({ base: { minHeight: "32" } });
