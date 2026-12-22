import type { ReceiptReadingStatusResponse } from "@flump/api-contract";
import { RECEIPT_READING_SETTING } from "@flump/copy/receiptReading";
import { act, render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ReceiptReadingSetting } from "./ReceiptReadingSetting";
import { receiptReadingSettingStates } from "./ReceiptReadingSetting.states";

const mockClient = (status: ReceiptReadingStatusResponse) => ({
  status: jest.fn(async () => status),
  setConsent: jest.fn(async (enabled: boolean) => ({ ...status, optedIn: enabled })),
});

async function show(client: ReturnType<typeof mockClient>, offline = false) {
  await render(
    <ThemeProvider scheme="light">
      <ReceiptReadingSetting client={client} offline={offline} />
    </ThemeProvider>,
  );
  await act(async () => {});
}

const toggle = () => screen.getByRole("switch", { name: RECEIPT_READING_SETTING.label });

describe("ReceiptReadingSetting", () => {
  it("says what is sent and to whom, then turns receipt reading on and off", async () => {
    const client = mockClient({ enabled: true, optedIn: false });
    await show(client);
    expect(toggle().props.accessibilityHint).toBe(RECEIPT_READING_SETTING.hintOff);
    await userEvent.setup().press(toggle());
    expect(screen.getByTestId("receipt-reading-message")).toHaveTextContent(
      "Receipt reading turned on.",
    );
    await userEvent.setup().press(toggle());
    expect(client.setConsent.mock.calls).toEqual([[true], [false]]);
    expect(toggle().props.accessibilityState.checked).toBe(false);
  });

  it("a save that fails keeps the switch as it was", async () => {
    const client = mockClient({ enabled: true, optedIn: true });
    client.setConsent.mockRejectedValueOnce(new Error("network"));
    await show(client);
    await userEvent.setup().press(toggle());
    expect(toggle().props.accessibilityState.checked).toBe(true);
    expect(screen.getByTestId("receipt-reading-message")).toHaveTextContent(
      "We could not save this choice. Nothing has changed. Try again.",
    );
  });

  it("is not shown while closed to someone who has it off", async () => {
    await show(mockClient({ enabled: false, optedIn: false }));
    expect(screen.queryByTestId("settings-receipt-reading")).toBeNull();
  });

  it("can still be turned off while closed, says so, and cannot be turned on again", async () => {
    const client = mockClient({ enabled: false, optedIn: true });
    await show(client);
    await userEvent.setup().press(toggle());
    expect(client.setConsent.mock.calls).toEqual([[false]]);
    expect(screen.getByTestId("receipt-reading-message")).toHaveTextContent(
      "Receipt reading turned off.",
    );
    expect(toggle()).toBeDisabled();
  });

  it("offline: reads nothing and shows nothing", async () => {
    const client = mockClient({ enabled: true, optedIn: true });
    await show(client, true);
    expect(client.status).not.toHaveBeenCalled();
    expect(screen.queryByTestId("settings-receipt-reading")).toBeNull();
  });

  it.each(Object.entries(receiptReadingSettingStates))(
    "%s holds at 200%% text",
    async (_n, props) => {
      await expectHoldsAtDoubleText(<ReceiptReadingSetting {...props} />, {
        ready: async () => {
          await act(async () => {});
        },
      });
    },
  );
});
