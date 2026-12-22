import { act, screen } from "@testing-library/react-native";
import type { userEvent } from "@testing-library/react-native";
import type { ReceiptSource } from "../data/receiptFiles";

/**
 * Presses a source in a form's receipt sheet and lets the sheet finish closing. iOS says
 * so once it has slid away; the test renderer has no native side, so its handler is called here.
 */
export async function chooseReceiptSource(
  user: ReturnType<typeof userEvent.setup>,
  source: ReceiptSource,
  receiptField = "tax-record-form-receipt",
) {
  const sheet = `${receiptField}-source`;
  const { onDismiss }: { onDismiss?: () => void } = screen.getByTestId(sheet).props;
  await user.press(screen.getByTestId(`${sheet}-${source}`));
  await act(async () => onDismiss?.());
}
