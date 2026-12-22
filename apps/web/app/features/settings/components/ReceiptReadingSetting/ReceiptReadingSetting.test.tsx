import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import type { ReceiptReadingClient } from "~/features/tax/receiptReading";
import { ReceiptReadingSetting } from "./ReceiptReadingSetting";

const setup = (
  status = { enabled: true, optedIn: true },
  setConsent: ReceiptReadingClient["setConsent"] = async (optedIn) => ({ enabled: true, optedIn }),
) => {
  const client = {
    status: vi.fn<ReceiptReadingClient["status"]>(async () => status),
    setConsent: vi.fn(setConsent),
  };
  render(<ReceiptReadingSetting client={client} />);
  return client;
};
const control = () => screen.findByRole<HTMLInputElement>("switch", { name: "Receipt reading" });
const message = () => screen.getByRole("status").textContent;

describe("<ReceiptReadingSetting />", () => {
  it("turns receipt reading off, and on", async () => {
    const client = setup();
    const toggle = await control();
    expect(toggle.checked).toBe(true);
    await userEvent.click(toggle);
    await waitFor(() => expect(message()).toBe("Receipt reading turned off."));
    expect(client.setConsent).toHaveBeenLastCalledWith(false);
    expect(toggle.checked).toBe(false);
    await userEvent.click(toggle);
    await waitFor(() => expect(message()).toBe("Receipt reading turned on."));
    expect(client.setConsent).toHaveBeenLastCalledWith(true);
  });

  it("keeps the choice as it was when saving fails", async () => {
    setup(undefined, () => Promise.reject(new Error("down")));
    const toggle = await control();
    await userEvent.click(toggle);
    await waitFor(() =>
      expect(message()).toBe("We could not save this choice. Nothing has changed. Try again."),
    );
    expect(toggle.checked).toBe(true);
  });

  it("shows nothing while it is closed to someone who has not turned it on", async () => {
    const client = setup({ enabled: false, optedIn: false });
    await waitFor(() => expect(client.status).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("switch")).toBeNull();
  });

  it("can still be turned off while it is closed, says so, and cannot be turned on again", async () => {
    const client = setup({ enabled: false, optedIn: true }, async (optedIn) => ({
      enabled: false,
      optedIn,
    }));
    await userEvent.click(await control());
    await waitFor(() => expect(message()).toBe("Receipt reading turned off."));
    expect((await control()).disabled).toBe(true);
    expect(client.setConsent).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("says what is sent and who to before it is turned on", async () => {
    setup({ enabled: true, optedIn: false });
    await control();
    expect(
      screen.getByText(/The whole receipt.*Anthropic.*in the US.*within 30 days/),
    ).toBeDefined();
  });
});
