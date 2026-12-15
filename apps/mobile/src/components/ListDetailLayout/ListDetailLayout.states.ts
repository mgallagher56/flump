import { cloneElement, createElement } from "react";
import { Card } from "../Card/Card";
import { ListRow } from "../ListRow/ListRow";
import { Screen } from "../Screen/Screen";
import { Text } from "../Text/Text";
import type { ListDetailLayoutProps } from "./ListDetailLayout";

// A .ts file (the native file set), so the elements are made without JSX. cloneElement gives a
// component its own props apart from its children, which go in as arguments.
const noop = () => {};
const PAGES = ["Profile", "Preferences", "This phone"] as const;

const list = (picked: string | null) =>
  cloneElement(
    createElement(
      Card,
      null,
      ...PAGES.map((label) =>
        createElement(ListRow, {
          key: label,
          label,
          accessibilityRole: "button",
          selected: label === picked,
          onPress: noop,
        }),
      ),
    ),
    { variant: "glass", padding: "sm" },
  );

const page = (words: string) =>
  cloneElement(
    createElement(Screen, null, createElement(Card, null, createElement(Text, null, words))),
    {
      edges: ["right", "bottom", "left"],
      testID: "detail-page",
    },
  );

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const listDetailLayoutStates = {
  /** A row picked: its page in the detail, scrolling on its own. */
  picked: { list: list("Preferences"), detail: page("Preferences: how Flump behaves.") },
  /** Nothing picked yet. */
  empty: {
    list: list(null),
    detail: null,
    emptyDetail: createElement(Text, { color: "secondary" }, "Pick a page from the list."),
  },
  /** A narrower list. */
  narrowList: {
    list: list("Profile"),
    detail: page("Profile: who you are."),
    listWidth: 280,
  },
} satisfies Record<string, ListDetailLayoutProps>;
