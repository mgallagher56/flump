import { sva } from "../../../styled-system/css";

/** `PageSection`'s spacing (E17 5A): the header, then the content 12px below. */
export const collapsibleSection = sva({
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
      // Closed hides the content on screen; printing shows every section.
      "&[data-state='closed']": { display: "none", _print: { display: "flex" } },
      // A fade when the reader opens a section, only under motion-safe (STYLE-GUIDE 11).
      "&[data-animate][data-state='open']": {
        _motionSafe: {
          animationName: "fadeIn",
          animationDuration: "base",
          animationTimingFunction: "enter",
        },
      },
    },
  },
});
