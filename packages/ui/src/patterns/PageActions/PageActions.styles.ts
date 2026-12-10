import { cva } from "../../../styled-system/css";

/**
 * A page's main action and its companion (button placement, owner option B, 10 Dec 2026).
 *
 * - `section`: on the heading of the list or section the action acts on, from md. Below md it is
 *   not drawn: a phone gets the action elsewhere (the page header for now, the quick actions
 *   button once it lands), so a phone never shows it twice.
 * - `header`: the page header's copy below md only, until the phone quick actions button takes the
 *   action over. From md the section spot has it.
 *
 * The buttons wrap onto a second line rather than overflow, at 320px and at 200% text.
 */
export const pageActions = cva({
  base: {
    flexWrap: "wrap",
    alignItems: "center",
    gap: "3",
    minWidth: "0",
    maxWidth: "100%",
  },
  variants: {
    placement: {
      section: { display: { base: "none", md: "flex" } },
      header: { display: { base: "flex", md: "none" } },
    },
  },
  defaultVariants: { placement: "section" },
});
