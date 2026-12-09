import { sva } from "../../../styled-system/css";

/** E17 5A: a section is its header, then its content 12px below. Sections sit 36px apart. */
export const pageSection = sva({
  slots: ["root", "content"],
  base: {
    root: {
      display: "flex",
      flexDirection: "column",
      gap: "3",
      minWidth: "0",
    },
    content: {
      display: "flex",
      flexDirection: "column",
      gap: "4",
      minWidth: "0",
    },
  },
  variants: {
    collapsible: {
      true: {
        content: {
          // A fade in on opening, only under motion-safe (STYLE-GUIDE 11).
          _motionSafe: {
            animationName: "fadeIn",
            animationDuration: "base",
            animationTimingFunction: "enter",
          },
          // Closed hides the content on screen; printing shows every section.
          _hidden: { display: "none", _print: { display: "flex" } },
        },
      },
      false: {},
    },
  },
  defaultVariants: { collapsible: false },
});
