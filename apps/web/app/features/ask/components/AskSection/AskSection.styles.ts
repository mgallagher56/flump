import { sva } from "@repo/ui/styled-system/css";

/**
 * "Ask about this page" at the foot of the page help: a rule above it, the heading, the questions
 * as plain buttons and one quiet line under them. No icon, bubble or banner (design 19 Dec 2026).
 */
export const askSectionRecipe = sva({
  slots: [
    "root",
    "heading",
    "questions",
    "line",
    "link",
    "consent",
    "consentHeading",
    "consentList",
    "consentTerm",
    "consentText",
    "buttons",
  ],
  base: {
    root: {
      display: "flex",
      flexDirection: "column",
      gap: "3",
      minWidth: 0,
      borderTopWidth: "1px",
      borderTopStyle: "solid",
      borderTopColor: "border.subtle",
      paddingTop: "4",
    },
    heading: { margin: 0, textStyle: "heading.sm", color: "text.primary" },
    questions: {
      margin: 0,
      padding: 0,
      listStyleType: "none",
      display: "flex",
      flexWrap: "wrap",
      gap: "2",
    },
    line: {
      margin: 0,
      textStyle: "body.sm",
      color: "text.secondary",
      fontVariantNumeric: "tabular-nums",
    },
    link: { color: "primary", textDecoration: "underline", textUnderlineOffset: "2px" },
    consent: { display: "flex", flexDirection: "column", gap: "3" },
    consentHeading: { margin: 0, textStyle: "label.md", color: "text.primary" },
    consentList: { margin: 0, display: "flex", flexDirection: "column", gap: "2" },
    consentTerm: { textStyle: "label.sm", color: "text.primary" },
    consentText: { margin: 0, textStyle: "body.sm", color: "text.secondary" },
    buttons: { display: "flex", flexWrap: "wrap", gap: "2" },
  },
});
