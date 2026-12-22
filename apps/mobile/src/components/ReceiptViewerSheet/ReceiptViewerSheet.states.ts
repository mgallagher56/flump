import { createElement } from "react";
import { Button } from "../Button/Button";
import type { ReceiptViewerSheetProps } from "./ReceiptViewerSheet";

const receipt = {
  path: "/business/payments/1/receipt",
  recordName: "Hosting",
  filename: "railway.pdf",
  mimeType: "application/pdf",
};

export const receiptViewerSheetStates = {
  default: {
    children: (view) =>
      createElement(Button, {
        label: "View receipt",
        variant: "secondary",
        disabled: !view,
        testID: "view",
        onPress: () => view?.(receipt),
      }),
  },
} satisfies Record<string, ReceiptViewerSheetProps>;
