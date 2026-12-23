import type { ReadReceiptResponse, ReceiptReading } from "@flump/api-contract";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { BackendError } from "~/services/backend-error";
import type { ReceiptReadingClient } from "../../receiptReading";
import { ReceiptReader } from "./ReceiptReader";

const FILE = new File(["receipt"], "till.jpg", { type: "image/jpeg" });
const READING: ReceiptReading = {
  merchant: "Bell Hardware",
  date: "2026-07-14",
  amount: 29.74,
  currency: "GBP",
  category: null,
};
const FILL = { name: "Fill in from receipt" };
const refusal = (status: number, code?: BackendError["code"]) => {
  const error = new BackendError("client", "/tax-records/read-receipt", status);
  error.code = code;
  return error;
};

function setup(
  over: Partial<ReceiptReadingClient> = {},
  status = { enabled: true, optedIn: true },
  file = FILE,
) {
  const client = {
    status: vi.fn<ReceiptReadingClient["status"]>(async () => status),
    setConsent: vi.fn<ReceiptReadingClient["setConsent"]>(async (enabled) => ({
      enabled: true,
      optedIn: enabled,
    })),
    read: vi.fn<ReceiptReadingClient["read"]>(async () => ({ status: "read", reading: READING })),
    ...over,
  };
  const onReadingChange = vi.fn<(reading: boolean) => void>();
  const onRead = vi.fn<(reading: ReceiptReading) => string>(() => "Filled in the name.");
  const view = render(
    <ReceiptReader
      client={client}
      file={file}
      source="rental"
      onRead={onRead}
      onReadingChange={onReadingChange}
    />,
  );
  return { client, onReadingChange, onRead, ...view };
}
const message = () => screen.getByRole("status").textContent;

describe("<ReceiptReader />", () => {
  it("reads the receipt on a press only, and says what the form filled in", async () => {
    const { client, onReadingChange, onRead } = setup();
    const button = await screen.findByRole("button", FILL);
    expect(client.read).not.toHaveBeenCalled();
    await userEvent.click(button);
    await waitFor(() => expect(message()).toBe("Filled in the name."));
    expect(client.read).toHaveBeenCalledExactlyOnceWith(FILE, "rental", expect.any(AbortSignal));
    // The form is told to wait, and then that it can save.
    expect(onReadingChange.mock.calls).toEqual([[true], [false]]);
    expect(onRead).toHaveBeenCalledExactlyOnceWith(READING);
    expect(client.setConsent).not.toHaveBeenCalled();
  });

  it("asks first, sends nothing on Not now, and reads once turned on", async () => {
    const { client } = setup({}, { enabled: true, optedIn: false });
    await userEvent.click(await screen.findByRole("button", FILL));
    const heading = screen.getByRole("heading", { name: "Turn on receipt reading" });
    expect(document.activeElement).toBe(heading);
    expect(screen.getByText(/^Anthropic, which runs Claude, in the US/)).toBeDefined();

    await userEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(document.activeElement).toBe(screen.getByRole("button", FILL));
    expect(client.setConsent).not.toHaveBeenCalled();
    expect(client.read).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", FILL));
    await userEvent.click(screen.getByRole("button", { name: "Turn on and send" }));
    await waitFor(() => expect(message()).toBe("Filled in the name."));
    expect(client.setConsent).toHaveBeenCalledExactlyOnceWith(true);
    expect(client.read).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(screen.getByRole("button", FILL));
  });

  it("sends nothing when turning it on fails", async () => {
    const { client } = setup(
      { setConsent: () => Promise.reject(new Error("down")) },
      { enabled: true, optedIn: false },
    );
    await userEvent.click(await screen.findByRole("button", FILL));
    await userEvent.click(screen.getByRole("button", { name: "Turn on and send" }));
    await waitFor(() =>
      expect(message()).toBe("We could not turn on receipt reading. Nothing was sent. Try again."),
    );
    expect(client.read).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Turn on and send" })).toBeDefined();
  });

  it("says a PDF is not read, and offers no button", async () => {
    const pdf = new File(["receipt"], "till.pdf", { type: "application/pdf" });
    const { client } = setup({}, { enabled: true, optedIn: false }, pdf);
    await waitFor(() =>
      expect(message()).toBe("AI reads photos of receipts, not PDFs. Fill in the form yourself."),
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(client.read).not.toHaveBeenCalled();
  });

  it("asks again when it was turned off somewhere else", async () => {
    setup({ read: () => Promise.reject(refusal(403, "receipt_reading_consent_required")) });
    await userEvent.click(await screen.findByRole("button", FILL));
    expect(await screen.findByRole("heading", { name: "Turn on receipt reading" })).toBeDefined();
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
      "is one too many this hour",
      () => Promise.reject(refusal(429)),
      "No more receipts can be read just now. Try again in an hour.",
    ],
    [
      "meets an ended session",
      () => Promise.reject(refusal(401)),
      "Your session has ended. Sign in again to read a receipt.",
    ],
    [
      "gets no answer",
      () => Promise.reject(new Error("lost")),
      "We could not get an answer. Try again.",
    ],
  ])("leaves the form alone and says why when the file %s", async (_what, read, line) => {
    const { onRead } = setup({ read });
    await userEvent.click(await screen.findByRole("button", FILL));
    await waitFor(() => expect(message()).toBe(line));
    expect(onRead).not.toHaveBeenCalled();
  });

  it("drops a read still on its way when the receipt is removed", async () => {
    let finish: ((answer: ReadReceiptResponse) => void) | undefined;
    const read = vi.fn<ReceiptReadingClient["read"]>(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const { onRead, unmount } = setup({ read });
    await userEvent.click(await screen.findByRole("button", FILL));
    expect(message()).toBe("Reading your receipt");
    // A second press while it is read does nothing.
    await userEvent.click(screen.getByRole("button", FILL));
    expect(read).toHaveBeenCalledTimes(1);
    unmount();
    expect(read.mock.calls[0]?.[2].aborted).toBe(true);
    await act(async () => finish?.({ status: "read", reading: READING }));
    expect(onRead).not.toHaveBeenCalled();
  });

  it("shows nothing while the backend says it is closed", async () => {
    const { client } = setup({}, { enabled: false, optedIn: false });
    await waitFor(() => expect(client.status).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("says so, and keeps the focus, when it closes during a read", async () => {
    setup({ read: () => Promise.reject(refusal(404, "feature_disabled")) });
    await userEvent.click(await screen.findByRole("button", FILL));
    await waitFor(() =>
      expect(message()).toBe(
        "Receipt reading is not available just now. Fill in the form yourself.",
      ),
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(document.activeElement).toBe(screen.getByTestId("receipt-reader"));
  });

  it("cannot be pressed while offline", async () => {
    setup();
    const button = await screen.findByRole<HTMLButtonElement>("button", FILL);
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    fireEvent(window, new Event("offline"));
    expect(button.disabled).toBe(true);
    await waitFor(() => expect(message()).toBe("Needs a connection"));
    vi.restoreAllMocks();
  });
});
