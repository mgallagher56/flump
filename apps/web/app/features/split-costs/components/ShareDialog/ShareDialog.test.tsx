import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { IDLE, LINK_TOKEN } from "../../splitCosts.fixtures";
import { ShareDialog } from "./ShareDialog";
import type { ShareDialogProps } from "./ShareDialog";

const show = (props: Partial<ShareDialogProps> = {}) => {
  const calls = { onClose: vi.fn(), onMake: vi.fn(), onTurnOff: vi.fn() };
  const user = userEvent.setup();
  render(<ShareDialog open group="Lisbon" state={IDLE} token={LINK_TOKEN} {...calls} {...props} />);
  return { ...calls, user };
};
const button = (name: string) => screen.queryByRole("button", { name });
const url = `${window.location.origin}/split/${LINK_TOKEN}`;

const setShare = (value: unknown) =>
  Object.defineProperty(navigator, "share", { configurable: true, value });

describe("ShareDialog", () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, "share");
    vi.restoreAllMocks();
  });

  it("says who can see what before there is a link, then makes one", async () => {
    const { onMake, user } = show({ token: null });
    expect(screen.getByText(/can look at the names, costs and balances/)).toBeDefined();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(button("Turn off the link")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Make a link" }));
    expect(onMake).toHaveBeenCalledOnce();
  });

  it("copies the link, and says so", async () => {
    const { user, onTurnOff } = show();
    expect(screen.getByLabelText<HTMLInputElement>("Link to this group").value).toBe(url);
    await user.click(screen.getByRole("button", { name: "Copy link" }));
    expect(await navigator.clipboard.readText()).toBe(url);
    expect(button("Copied")).not.toBeNull();
    expect(button("Make a link")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Turn off the link" }));
    expect(onTurnOff).toHaveBeenCalledOnce();
  });

  it("says how to copy by hand when the browser refuses", async () => {
    const { user } = show();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));
    await user.click(screen.getByRole("button", { name: "Copy link" }));
    expect(screen.getByText(/Select it above and copy it yourself/)).toBeDefined();
  });

  it("offers the device's share sheet only where there is one", async () => {
    const first = show();
    expect(button("Send it")).toBeNull();
    // Closing the sheet without choosing rejects, which is not a fault.
    const share = vi.fn().mockRejectedValue(new DOMException("closed", "AbortError"));
    setShare(share);
    await first.user.click(screen.getByRole("button", { name: "Copy link" }));
    await first.user.click(screen.getByRole("button", { name: "Send it" }));
    expect(share).toHaveBeenCalledWith({
      title: "Lisbon",
      text: "Our shared costs for Lisbon",
      url,
    });
  });
});
