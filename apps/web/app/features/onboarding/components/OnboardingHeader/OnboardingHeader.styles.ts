import { sva } from "@repo/ui/styled-system/css";

export const onboardingHeaderRecipe = sva({
  slots: ["root", "text", "title", "lead", "exit"],
  base: {
    root: {
      display: "flex",
      alignItems: "center",
      gap: "3",
      pb: "3",
      borderBottomWidth: "1px",
      borderBottomStyle: "solid",
      borderBottomColor: "border.subtle",
    },
    text: { display: "flex", flexDirection: "column", gap: "0.5", minWidth: 0, flex: "1 1 auto" },
    // One line beside "Save and exit" at 320: a step smaller on a phone, never wrapped (P58).
    title: { textStyle: { base: "heading.sm", sm: "heading.md" }, whiteSpace: "nowrap" },
    // On a phone the lead line would wrap beside the button; the heading says enough there.
    lead: { display: { base: "none", sm: "block" } },
    exit: { flex: "none", alignSelf: "center" },
  },
  variants: {
    size: {
      compact: {},
      page: {
        // Keeps h1 >= step h2 at every breakpoint and uses pageTitle (never marketing display).
        title: {
          textStyle: { base: "heading.md", sm: "heading.lg", md: "pageTitle" },
          whiteSpace: { base: "nowrap", md: "normal" },
        },
        lead: { textStyle: "body.md" },
      },
    },
  },
  defaultVariants: { size: "compact" },
});
