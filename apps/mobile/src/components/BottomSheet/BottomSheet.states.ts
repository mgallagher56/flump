import { createElement } from "react";
import { Text } from "../Text/Text";
import type { BottomSheetProps } from "./BottomSheet";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const bottomSheetStates = {
  short: {
    visible: true,
    title: "What counts in your net worth",
    onClose: () => undefined,
    children: createElement(Text, null, "Each change saves as you make it."),
    testID: "bottom-sheet",
  },
} satisfies Record<string, BottomSheetProps>;
