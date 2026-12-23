import { EXPORT } from "@flump/copy/accountData";
import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { DownloadDataSheet } from "./DownloadDataSheet";
import type { DownloadDataSheetProps } from "./DownloadDataSheet";
import { downloadDataSheetStates } from "./DownloadDataSheet.states";

async function setup(overrides: Partial<DownloadDataSheetProps> = {}) {
  const onDownload = jest.fn();
  const props = {
    ...downloadDataSheetStates.idle,
    onClose: jest.fn(),
    onDownload,
    ...overrides,
  };
  await render(
    <ThemeProvider scheme="light">
      <DownloadDataSheet {...props} />
    </ThemeProvider>,
  );
  return { onClose: props.onClose, onDownload };
}

describe("DownloadDataSheet", () => {
  it("offers both files under its title, after what sharing one means", async () => {
    const { onDownload, onClose } = await setup();
    expect(screen.getByRole("header", { name: "Download your data" })).toBeOnTheScreen();
    expect(screen.getByText(EXPORT.beforeSharing)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("export-data-button"));
    await fireEvent.press(screen.getByTestId("export-spreadsheet-button"));
    expect(onDownload.mock.calls).toEqual([["json"], ["csv"]]);
    // It stays, so the person can take both files and see what happened.
    expect(onClose).not.toHaveBeenCalled();
  });

  it.each(["shared", "rateLimited", "failed"] as const)(
    "%s is said above the files, so the sheet grows upwards and the files stay put",
    async (state) => {
      await setup({ state });
      const sheet = within(screen.getByTestId("download-data-sheet"));
      const drawn = sheet.getAllByRole(/^(alert|button)$/).map((node) => node.props);
      expect(drawn[0]?.accessibilityRole).toBe("alert");
      expect(drawn.slice(1).map(({ testID }) => String(testID))).toEqual([
        "export-spreadsheet-button",
        "export-data-button",
        "download-data-close",
      ]);
    },
  );

  it.each([
    ["Close", () => fireEvent.press(screen.getByRole("button", { name: "Close" }))],
    [
      "a tap outside",
      () =>
        fireEvent.press(screen.getByTestId("download-data-scrim", { includeHiddenElements: true })),
    ],
    ["the back button", () => fireEvent(screen.getByTestId("download-data"), "requestClose")],
  ])("%s closes it", async (_name, close) => {
    const { onClose } = await setup();
    await close();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it.each(Object.entries(downloadDataSheetStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<DownloadDataSheet {...props} />);
  });
});
