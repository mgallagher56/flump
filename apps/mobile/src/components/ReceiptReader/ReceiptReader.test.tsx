import type { ReadReceiptResponse } from "@flump/api-contract";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { fail } from "../../data/fakeApi";
import { focusScreenReader } from "../../device/focusScreenReader";
import { onPlatform } from "../../testing/platformOs";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ReceiptReader } from "./ReceiptReader";
import type { ReceiptReaderProps } from "./ReceiptReader";
import { receiptReaderClient, receiptReaderStates } from "./ReceiptReader.states";

jest.mock("../../device/focusScreenReader", () => ({ focusScreenReader: jest.fn() }));

/** Checks that a screen reader's focus last went to the view with this test id. */
const expectFocusOn = (id: string) =>
  expect(focusScreenReader).toHaveBeenLastCalledWith(
    expect.objectContaining({
      props: expect.objectContaining({ testID: `receipt-reader-${id}` }),
    }),
  );

const FILLED = "Filled in the name, amount, date and category. Check them before you save.";

const mockClient = (optedIn = true) => {
  const base = receiptReaderClient(optedIn);
  return {
    status: jest.fn(base.status),
    setConsent: jest.fn(base.setConsent),
    read: jest.fn(base.read),
  };
};

async function show(props: Partial<ReceiptReaderProps> = {}) {
  const onRead = jest.fn(() => FILLED);
  const onReadingChange = jest.fn();
  await render(
    <ThemeProvider scheme="light">
      <ReceiptReader
        {...receiptReaderStates.turnedOn}
        onRead={onRead}
        onReadingChange={onReadingChange}
        {...props}
      />
    </ThemeProvider>,
  );
  await act(async () => {});
  return { onRead, onReadingChange };
}

const press = (id: string) => userEvent.setup().press(screen.getByTestId(`receipt-reader-${id}`));
const line = () => screen.getByTestId("receipt-reader-line");

describe("ReceiptReader", () => {
  it("reads the receipt on a press only, and says what was filled in", async () => {
    const client = mockClient();
    const { onRead } = await show({ client });
    expect(client.read).not.toHaveBeenCalled();
    await press("fill");
    expect(client.read.mock.calls).toEqual([
      [receiptReaderStates.turnedOn.file, "self-employed", expect.any(AbortSignal)],
    ]);
    expect(onRead).toHaveBeenCalledTimes(1);
    expect(line()).toHaveTextContent(FILLED);
    expect(client.setConsent).not.toHaveBeenCalled();
  });

  it("asks first, sends nothing on Not now, and reads once turned on", async () => {
    const client = mockClient(false);
    await show({ client });
    await press("fill");
    expect(screen.getByRole("header", { name: "Turn on receipt reading" })).toBeOnTheScreen();
    expect(screen.getByText(/^Anthropic, which runs Claude, in the US/)).toBeOnTheScreen();
    expectFocusOn("heading");
    await press("not-now");
    expectFocusOn("fill");
    expect(client.setConsent).not.toHaveBeenCalled();
    expect(client.read).not.toHaveBeenCalled();
    await press("fill");
    await press("turn-on");
    expect(client.setConsent.mock.calls).toEqual([[true]]);
    expect(client.read).toHaveBeenCalledTimes(1);
    // Not the button, which is busy while it reads.
    expectFocusOn("line");
    expect(line()).toHaveTextContent(FILLED);
  });

  it("sends nothing when turning it on fails", async () => {
    const client = mockClient(false);
    client.setConsent.mockRejectedValueOnce(new Error("down"));
    await show({ client });
    await press("fill");
    await press("turn-on");
    expect(line()).toHaveTextContent(
      "We could not turn on receipt reading. Nothing was sent. Try again.",
    );
    expect(client.read).not.toHaveBeenCalled();
  });

  it("says a PDF is not read, and offers no button", async () => {
    const client = mockClient();
    await show({ ...receiptReaderStates.pdf, client });
    expect(line()).toHaveTextContent(
      "AI reads photos of receipts, not PDFs. Fill in the form yourself.",
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(client.read).not.toHaveBeenCalled();
  });

  it("asks again when it was turned off somewhere else", async () => {
    const client = mockClient();
    client.read.mockImplementationOnce(async () =>
      fail("client", 403, "receipt_reading_consent_required"),
    );
    await show({ client });
    await press("fill");
    expect(screen.getByRole("header", { name: "Turn on receipt reading" })).toBeOnTheScreen();
  });

  it.each<[string, () => Promise<ReadReceiptResponse>, string]>([
    [
      "is not a receipt",
      async () => ({ status: "not_receipt" }),
      "This does not look like a receipt. Fill in the form yourself, or try another photo.",
    ],
    [
      "is one too many today",
      async () => ({ status: "unread", reason: "limit" }),
      "No more receipts can be read today. Try again tomorrow, or fill in the form yourself.",
    ],
    [
      "meets a closed area",
      async () => fail("not-found", 404, "feature_disabled"),
      "Receipt reading is not available just now. Fill in the form yourself.",
    ],
    ["gets no answer", async () => fail("unavailable"), "We could not get an answer. Try again."],
  ])("leaves the form alone and says why when the file %s", async (_what, read, words) => {
    const client = mockClient();
    client.read.mockImplementationOnce(read);
    const { onRead } = await show({ client });
    await press("fill");
    expect(line()).toHaveTextContent(words);
    expect(onRead).not.toHaveBeenCalled();
  });

  it("drops a read still on its way when the receipt goes, and refuses a second press", async () => {
    let finish: ((answer: ReadReceiptResponse) => void) | undefined;
    const client = mockClient();
    client.read.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const { onRead, onReadingChange } = await show({ client });
    await press("fill");
    expect(line()).toHaveTextContent("Reading your receipt");
    // The form is told to wait.
    expect(onReadingChange.mock.calls).toEqual([[true]]);
    await press("fill");
    expect(client.read).toHaveBeenCalledTimes(1);
    await screen.unmount();
    expect(client.read.mock.calls[0]?.[2].aborted).toBe(true);
    expect(onReadingChange).toHaveBeenLastCalledWith(false);
    await act(async () =>
      finish?.(
        await receiptReaderClient(true).read(
          receiptReaderStates.turnedOn.file,
          "rental",
          new AbortController().signal,
        ),
      ),
    );
    expect(onRead).not.toHaveBeenCalled();
  });

  it("two presses at once read the receipt once", async () => {
    const client = mockClient();
    await show({ client });
    const onClick: (event: unknown) => void =
      screen.getByTestId("receipt-reader-fill").props.onClick;
    await act(async () => {
      // Both before React draws again, as two quick taps can be.
      onClick({ nativeEvent: {} });
      onClick({ nativeEvent: {} });
    });
    expect(client.read).toHaveBeenCalledTimes(1);
  });

  it("closing during a read takes the button away, and the focus to the line that says so", async () => {
    const client = mockClient();
    client.read.mockImplementationOnce(async () => fail("not-found", 404, "feature_disabled"));
    await show({ client });
    await press("fill");
    expect(screen.queryByTestId("receipt-reader-fill")).toBeNull();
    expectFocusOn("line");
  });

  it("reads the line once: by the focus it was given, or else as a live line", async () => {
    const client = mockClient(false);
    const { promise: answered, resolve: answer } = Promise.withResolvers<null>();
    const base = client.read.getMockImplementation();
    client.read.mockImplementationOnce(async (...args) => {
      await answered;
      return base ? base(...args) : Promise.reject(new Error("no reader"));
    });
    await show({ client });
    await press("fill");
    await press("turn-on");
    // The focus has just moved to the line, which reads it.
    expectFocusOn("line");
    expect(line().props.accessibilityLiveRegion).toBe("none");
    await act(async () => answer(null));
    expect(line()).toHaveTextContent(FILLED);
    expect(line().props.accessibilityLiveRegion).toBe("polite");
  });

  it("closing just after consent has the line read itself out, as it holds the focus already", async () => {
    const client = mockClient(false);
    const { promise: answered, resolve: answer } = Promise.withResolvers<null>();
    client.read.mockImplementationOnce(async () => {
      await answered;
      return fail("not-found", 404, "feature_disabled");
    });
    await show({ client });
    await press("fill");
    await press("turn-on");
    expectFocusOn("line");
    jest.mocked(focusScreenReader).mockClear();
    await act(async () => answer(null));
    expect(screen.queryByTestId("receipt-reader-fill")).toBeNull();
    expect(focusScreenReader).not.toHaveBeenCalled();
    expect(line().props.accessibilityLiveRegion).toBe("polite");
  });

  it("shows nothing while the backend says it is closed, or before it has been asked offline", async () => {
    await show({
      client: { ...mockClient(), status: async () => ({ enabled: false, optedIn: false }) },
    });
    expect(screen.queryByTestId("receipt-reader")).toBeNull();
    await screen.unmount();
    const client = mockClient();
    await show({ client, offline: true });
    expect(client.status).not.toHaveBeenCalled();
    expect(screen.queryByTestId("receipt-reader")).toBeNull();
  });

  it("on iOS reads out the result; on Android the line's live region does", async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});
    await onPlatform("ios", async () => {
      await show();
      await press("fill");
    });
    expect(announce).toHaveBeenLastCalledWith(FILLED);
    announce.mockClear();
    await screen.unmount();
    await onPlatform("android", async () => {
      await show();
      await fireEvent.press(screen.getByTestId("receipt-reader-fill"));
    });
    expect(announce).not.toHaveBeenCalled();
    expect(line().props.accessibilityLiveRegion).toBe("polite");
  });

  it.each(Object.entries(receiptReaderStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<ReceiptReader {...props} />, {
      ready: async () => {
        await act(async () => {});
      },
    });
  });
});
