import type { ReceiptSourceSheetProps } from "./ReceiptSourceSheet";

const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const receiptSourceSheetStates = {
  open: { visible: true, onClose: noop, onChoose: noop },
} satisfies Record<string, ReceiptSourceSheetProps>;
