import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { CloseAccount } from "./CloseAccount";
import type { CloseAccountProps } from "./CloseAccount";

const setup = (props: Partial<CloseAccountProps> = {}) => {
  const calls = { onClose: vi.fn(), onReopen: vi.fn(), onDismiss: vi.fn() };
  render(
    <CloseAccount
      accountName="Holiday saver"
      closedOn={null}
      error={null}
      status="idle"
      {...calls}
      {...props}
    />,
  );
  return calls;
};

describe("CloseAccount", () => {
  it("asks first, saying what changes and what stays, and closes only on the answer", async () => {
    const calls = setup();
    await userEvent.click(screen.getByRole("button", { name: "Close account" }));
    const dialog = screen.getByRole("alertdialog", { name: "Close Holiday saver?" });
    expect(dialog.textContent).toContain(
      "Its balance and monthly amount go to £0 today. Any budget line linked to it goes to £0 and is unlinked. Its past months stay in your net worth history. You can reopen it later, starting from £0.",
    );
    expect(dialog.textContent).not.toContain("household");
    expect(calls.onDismiss).toHaveBeenCalledTimes(1);
    expect(calls.onClose).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Close account" }));
    expect(calls.onClose).toHaveBeenCalledTimes(1);
    expect(calls.onReopen).not.toHaveBeenCalled();
  });

  it("says that sharing with the household ends, for an account that is shared", async () => {
    setup({ sharedWithHousehold: true });
    await userEvent.click(screen.getByRole("button", { name: "Close account" }));
    expect(screen.getByRole("alertdialog").textContent).toContain(
      "You can reopen it later, starting from £0. It also stops being shared with your household, and stays private if you reopen it.",
    );
  });

  it("Cancel closes the question and nothing else", async () => {
    const calls = setup();
    await userEvent.click(screen.getByRole("button", { name: "Close account" }));
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(calls.onClose).not.toHaveBeenCalled();
  });

  it("keeps the question open with the reason when closing fails", async () => {
    setup({ error: "We could not save that.", status: "failed" });
    await userEvent.click(screen.getByRole("button", { name: "Close account" }));
    expect(screen.getByRole("alert").textContent).toContain("We could not save that.");
  });

  it("says when a closed account closed, and opens it again without asking", async () => {
    const calls = setup({ closedOn: "2026-12-22" });
    expect(
      screen.getByText(
        "Closed on 22 Dec 2026. Its past months stay in your net worth history. To delete it, reopen it first.",
      ),
    ).toBeDefined();
    expect(screen.queryByRole("button", { name: "Close account" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Reopen account" }));
    expect(calls.onReopen).toHaveBeenCalledTimes(1);
    expect(calls.onClose).not.toHaveBeenCalled();
  });

  it("does not ask again, unasked, once closed and opened again", async () => {
    const props = {
      accountName: "Holiday saver",
      error: null,
      status: "idle",
      onClose: vi.fn(),
      onReopen: vi.fn(),
      onDismiss: vi.fn(),
    } as const;
    const { rerender } = render(<CloseAccount {...props} closedOn={null} />);
    await userEvent.click(screen.getByRole("button", { name: "Close account" }));
    expect(screen.getByRole("alertdialog")).toBeDefined();
    rerender(<CloseAccount {...props} closedOn="2026-12-22" />);
    rerender(<CloseAccount {...props} closedOn={null} />);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByRole("button", { name: "Close account" })).toBeDefined();
  });

  it("shows why reopening failed beside the button", () => {
    setup({ closedOn: "2026-12-22", error: "We could not reach Flump.", status: "failed" });
    expect(screen.getByRole("alert").textContent).toContain("We could not reach Flump.");
  });
});
