import { cva } from "@repo/ui/styled-system/css";

/** The opposite of the page in both themes, so it reads as something over the app, not part of it. */
export const exampleBar = cva({
  base: { backgroundColor: "text.primary", color: "surface.card" },
});

/** The app shell adds its height, as drawn, to the header's (`--app-header-offset` in `root.tsx`). */
export const exampleBarInner = cva({
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    // The button drops below the words when text is enlarged on a phone.
    flexWrap: "wrap",
    // Close at the sides on a phone, so the words keep to two lines on the narrowest (320px).
    gap: "2",
    minHeight: "3.25rem",
    py: "1",
    px: { base: "3", md: "6" },
    maxWidth: "1536px",
    marginX: "auto",
  },
});

export const exampleBarWords = cva({
  base: {
    display: "flex",
    flex: "1 1 8rem",
    flexWrap: "wrap",
    columnGap: "3",
    textStyle: "body.sm",
  },
});

export const exampleBarTitle = cva({ base: { fontWeight: "semibold" } });

export const exampleBarAction = cva({ base: { flexShrink: 0 } });
