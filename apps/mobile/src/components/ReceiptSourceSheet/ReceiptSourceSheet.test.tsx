import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { onPlatform } from "../../testing/platformOs";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ReceiptSourceSheet } from "./ReceiptSourceSheet";
import type { ReceiptSourceSheetProps } from "./ReceiptSourceSheet";
import { receiptSourceSheetStates } from "./ReceiptSourceSheet.states";

async function setup(overrides: Partial<ReceiptSourceSheetProps> = {}) {
  const props = {
    ...receiptSourceSheetStates.open,
    onClose: jest.fn(),
    onChoose: jest.fn(),
    ...overrides,
  };
  await render(
    <ThemeProvider scheme="light">
      <ReceiptSourceSheet {...props} />
    </ThemeProvider>,
  );
  return props;
}

describe("ReceiptSourceSheet", () => {
  it("offers the camera, the photos and the files under its title, with one Cancel", async () => {
    await setup();
    expect(screen.getByRole("header", { name: "Add receipt" })).toBeOnTheScreen();
    expect(screen.getAllByRole("button").map((b) => String(b.props.accessibilityLabel))).toEqual([
      "Take a photo",
      "Choose a photo",
      "Choose a file",
      "Cancel",
    ]);
  });

  it("on iOS closes first, and hands over the source once it has gone", async () => {
    const { onClose, onChoose } = await setup();
    await userEvent.setup().press(screen.getByRole("button", { name: "Take a photo" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    // A camera opened while the sheet is still closing never appears.
    expect(onChoose).not.toHaveBeenCalled();
    await fireEvent(screen.getByTestId("receipt-source"), "dismiss");
    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(onChoose).toHaveBeenCalledWith("camera");
  });

  it("on Android, which says nothing when a sheet has closed, hands it over at once", async () => {
    await onPlatform("android", async () => {
      const { onClose, onChoose } = await setup();
      await fireEvent.press(screen.getByRole("button", { name: "Choose a file" }));
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onChoose).toHaveBeenCalledWith("files");
    });
  });

  it.each([
    ["Cancel", () => userEvent.setup().press(screen.getByRole("button", { name: "Cancel" }))],
    [
      "a tap outside",
      () =>
        fireEvent.press(
          screen.getByTestId("receipt-source-scrim", { includeHiddenElements: true }),
        ),
    ],
    ["the back button", () => fireEvent(screen.getByTestId("receipt-source"), "requestClose")],
  ])("%s closes it and chooses nothing", async (_name, act) => {
    const { onClose, onChoose } = await setup();
    await act();
    await fireEvent(screen.getByTestId("receipt-source"), "dismiss");
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onChoose).not.toHaveBeenCalled();
  });

  it("draws nothing while closed", async () => {
    await setup({ visible: false });
    expect(screen.queryByTestId("receipt-source")).toBeNull();
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<ReceiptSourceSheet {...receiptSourceSheetStates.open} />);
  });
});
