import { createElement } from "react";
import { Text } from "../Text/Text";
import type { SheetModalProps } from "./SheetModal";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const sheetModalStates = {
  pageSheet: {
    visible: true,
    presentationStyle: "pageSheet",
    testID: "sheet-modal",
    children: createElement(Text, null, "A sheet's page"),
  },
} satisfies Record<string, SheetModalProps>;
