import { cva } from "../../../styled-system/css";

/**
 * A page's main action and its companion (button placement, owner option B, 10 Dec 2026).
 *
 * On the heading of the list or section the action acts on, from md. Below md it is not drawn:
 * the phone quick actions button's menu lists it under "On this page", so a phone never shows it
 * twice and never shows an in-page main button.
 *
 * The buttons wrap onto a second line rather than overflow, at 320px and at 200% text.
 */
export const pageActions = cva({
  base: {
    display: { base: "none", md: "flex" },
    flexWrap: "wrap",
    alignItems: "center",
    gap: "3",
    minWidth: "0",
    maxWidth: "100%",
  },
});
