import { render, screen, userEvent } from "@testing-library/react-native";
import { chooseReceiptSource } from "../../testing/receiptSource";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ReceiptField } from "./ReceiptField";
import type { ReceiptFieldProps } from "./ReceiptField";
import { receiptFieldStates } from "./ReceiptField.states";

const show = (props: ReceiptFieldProps) =>
  render(
    <ThemeProvider scheme="light">
      <ReceiptField {...props} />
    </ThemeProvider>,
  );

// Picking, replacing, removing and letting files go are tested through the tax record's form.
describe("ReceiptField", () => {
  it("is not there in a build without the pickers", async () => {
    const { draft } = receiptFieldStates.none;
    await show({ ...receiptFieldStates.none, draft: { ...draft, offered: false } });
    expect(screen.queryByTestId("receipt")).toBeNull();
  });

  it("opens only the stored receipt, not one just chosen", async () => {
    const onView = jest.fn();
    const saved = { ...receiptFieldStates.saved, onView };
    const { rerender } = await show(saved);
    await userEvent.setup().press(screen.getByTestId("receipt-view"));
    expect(onView).toHaveBeenCalledTimes(1);
    const file = { uri: "file:///cache/new.jpg", name: "new.jpg", mimeType: "image/jpeg" as const };
    await rerender(
      <ThemeProvider scheme="light">
        <ReceiptField {...saved} draft={{ ...saved.draft, saved: null, file }} />
      </ThemeProvider>,
    );
    expect(screen.getByText("new.jpg")).toBeOnTheScreen();
    expect(screen.queryByTestId("receipt-view")).toBeNull();
  });

  it("closes the choice of where from once one is picked", async () => {
    const pick = jest.fn(async () => undefined);
    const { none } = receiptFieldStates;
    await show({ ...none, draft: { ...none.draft, pick } });
    const user = userEvent.setup();
    await user.press(screen.getByTestId("receipt-add"));
    await chooseReceiptSource(user, "files", "receipt");
    expect(pick).toHaveBeenCalledWith("files");
    expect(screen.queryByTestId("receipt-source")).toBeNull();
  });

  it.each(Object.entries(receiptFieldStates))("holds at 200% text: %s", async (_name, props) => {
    await expectHoldsAtDoubleText(<ReceiptField {...props} />);
  });
});
