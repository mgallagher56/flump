import { createElement } from "react";
import { Text } from "../Text/Text";
import type { ScreenProps } from "./Screen";

// A .ts file (the native file set), so the element is made without JSX.
const body = (words: string) => createElement(Text, null, words);

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const screenStates = {
  scrolling: { children: body("A screen that scrolls.") },
  centred: { children: body("Short content in the middle."), centred: true },
  fixed: { children: body("A screen that manages its own scrolling."), scroll: false },
  form: { children: body("A form above the keyboard."), keyboardAware: true },
  underHeader: { children: body("Under a stack header."), edges: ["right", "bottom", "left"] },
  stickyHeader: {
    children: body("Scrolls with the header above it."),
    stickyHeader: body("A header that scrolls with the page."),
  },
  stickyHeaderPinned: {
    children: body("Scrolls under the pinned header."),
    stickyHeader: body("A header pinned at the top."),
    stickyHeaderPinned: true,
  },
} satisfies Record<string, ScreenProps>;
