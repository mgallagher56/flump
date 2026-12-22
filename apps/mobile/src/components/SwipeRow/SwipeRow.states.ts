import { createElement } from "react";
import { Text } from "../Text/Text";
import type { SwipeRowProps } from "./SwipeRow";

const noop = () => {};

const shared = {
  actions: [
    { id: "update", label: "Update balance", onPress: noop },
    { id: "edit", label: "Edit", onPress: noop },
  ],
  onOpenChange: noop,
  children: createElement(Text, null, "Easy access savings"),
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const swipeRowStates = {
  closed: { ...shared, open: false },
  open: { ...shared, open: true },
} satisfies Record<string, SwipeRowProps>;
