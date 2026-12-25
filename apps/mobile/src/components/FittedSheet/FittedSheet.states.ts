import { createElement } from "react";
import { Text } from "../Text/Text";
import type { FittedSheetProps } from "./FittedSheet";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const fittedSheetStates = {
  short: {
    visible: true,
    onRequestClose: () => undefined,
    header: createElement(Text, { textStyle: "heading.lg" }, "How Home works"),
    children: createElement(Text, null, "One short point."),
    testID: "fitted-sheet",
    pageTestID: "fitted-page",
  },
} satisfies Record<string, FittedSheetProps>;
