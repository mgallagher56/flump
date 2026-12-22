import { act, screen } from "@testing-library/react-native";
import type { userEvent } from "@testing-library/react-native";
import type { ReceiptSource } from "../data/receiptFiles";

const SHEET = "tax-record-form-receipt-source";

/**
 * Presses a source in the record form's receipt sheet and lets the sheet finish closing. iOS says
 * so once it has slid away; the test renderer has no native side, so its handler is called here.
 */
export async function chooseReceiptSource(
  user: ReturnType<typeof userEvent.setup>,
  source: ReceiptSource,
) {
  const { onDismiss }: { onDismiss?: () => void } = screen.getByTestId(SHEET).props;
  await user.press(screen.getByTestId(`${SHEET}-${source}`));
  await act(async () => onDismiss?.());
}
