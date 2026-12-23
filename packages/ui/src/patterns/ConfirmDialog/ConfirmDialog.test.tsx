import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { css } from "../../../styled-system/css";
import { CONFIRM_ARMING_DELAY_MS, ConfirmDialog } from "./ConfirmDialog";
import type { ConfirmDialogProps } from "./ConfirmDialog";
import { confirmContent, confirmOverlay } from "./ConfirmDialog.styles";

// The single-item arming delay is measured with Date.now: fake the clock so a test can step past it.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
});
afterEach(() => {
  vi.useRealTimers();
});
/** Steps past the arming delay after opening. */
const arm = () => vi.setSystemTime(Date.now() + CONFIRM_ARMING_DELAY_MS + 1);

function setup(overrides: Partial<ConfirmDialogProps> = {}) {
  const onOpenChange = vi.fn();
  const onConfirm = vi.fn();
  render(
    <ConfirmDialog
      open
      onOpenChange={onOpenChange}
      title="Delete 2024?"
      description="This removes all monthly balances for 2024."
      confirmLabel="Delete year"
      onConfirm={onConfirm}
      scope="single"
      {...overrides}
    />,
  );
  return { onOpenChange, onConfirm };
}

/**
 * jsdom never scrolls, so the spy stands in for a browser that scrolls the dialog to the
 * focused button: it records which button took focus and sets the dialog's scrollTop to 120.
 * The dialog must then put it back to 0.
 */
const spyOnFocus = () => {
  let scrollTop = 0;
  const focused: Array<string> = [];
  const focus = vi.spyOn(HTMLButtonElement.prototype, "focus").mockImplementation(function (
    this: HTMLButtonElement,
  ) {
    focused.push(this.textContent ?? "");
    const dialog = this.closest<HTMLElement>('[role="alertdialog"]');
    if (dialog && !Object.hasOwn(dialog, "scrollTop")) {
      Object.defineProperty(dialog, "scrollTop", {
        configurable: true,
        get: () => scrollTop,
        set: (value: number) => {
          scrollTop = value;
        },
      });
    }
    scrollTop = 120;
  });
  return { focus, focused, scrollTop: () => scrollTop };
};

const press = () => fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Enter" });

describe("ConfirmDialog", () => {
  it("renders role alertdialog named by the title", () => {
    setup();
    expect(screen.getByRole("alertdialog", { name: "Delete 2024?" })).toBeDefined();
    expect(screen.getByText("This removes all monthly balances for 2024.")).toBeDefined();
  });

  it("is labelled by its title and described by its description", () => {
    setup();
    const dialog = screen.getByRole("alertdialog");
    const labelId = dialog.getAttribute("aria-labelledby") ?? "";
    const descId = dialog.getAttribute("aria-describedby") ?? "";
    expect(document.getElementById(labelId)?.textContent).toBe("Delete 2024?");
    expect(document.getElementById(descId)?.textContent).toBe(
      "This removes all monthly balances for 2024.",
    );
  });

  it("marks the confirm button busy and swaps its copy while pending", () => {
    setup({ pending: true, pendingLabel: "Deleting" });
    const confirm = screen.getByRole("button", { name: "Deleting" });
    expect(confirm.getAttribute("aria-busy")).toBe("true");
  });

  it("does not close on Escape while pending", () => {
    const { onOpenChange } = setup({ pending: true });
    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("shows a failure as an inline alert and keeps the dialog open", () => {
    setup({ error: "We couldn't reach the server. Please try again." });
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe("We couldn't reach the server. Please try again.");
    expect(screen.getByRole("alertdialog")).toBeDefined();
  });

  it("renders no alert without an error", () => {
    setup();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("focuses the confirm button initially, so the focus ring shows what Enter does", () => {
    setup();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Delete year" }));
  });

  it("focuses Cancel initially when the dialog needs typed text", () => {
    setup({ requireText: "DELETE", confirmLabel: "Delete" });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel" }));
  });

  it("Cancel and Escape call onOpenChange(false) and not onConfirm", () => {
    const { onOpenChange, onConfirm } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });
    expect(onOpenChange).toHaveBeenCalledTimes(2);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("returns focus to the element that opened it when closed", async () => {
    const opener = document.createElement("button");
    document.body.append(opener);
    opener.focus();
    const props: ConfirmDialogProps = {
      scope: "single",
      open: true,
      onOpenChange: vi.fn(),
      title: "Delete?",
      description: "Sure?",
      confirmLabel: "Delete",
      onConfirm: vi.fn(),
    };
    const { rerender } = render(<ConfirmDialog {...props} />);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Delete" }));
    rerender(<ConfirmDialog {...props} open={false} />);
    await waitFor(() => expect(document.activeElement).toBe(opener));
    opener.remove();
  });

  it("returns focus to returnFocusTo when its opener has gone", async () => {
    const opener = document.createElement("button");
    const fallback = document.createElement("button");
    document.body.append(opener, fallback);
    opener.focus();
    const props: ConfirmDialogProps = {
      scope: "single",
      open: true,
      onOpenChange: vi.fn(),
      title: "Delete?",
      description: "Sure?",
      confirmLabel: "Delete",
      onConfirm: vi.fn(),
      returnFocusTo: () => fallback,
    };
    const { rerender } = render(<ConfirmDialog {...props} />);
    // The opener goes while the dialog is open (another dialog that opened this one, say).
    opener.remove();
    rerender(<ConfirmDialog {...props} open={false} />);
    await waitFor(() => expect(document.activeElement).toBe(fallback));
    fallback.remove();
  });

  it("calls onConfirm once from the confirm button", () => {
    const { onConfirm } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Delete year" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("confirms on Enter (owner item 27), once only", () => {
    const { onConfirm } = setup({ tone: "danger" });
    arm();
    const dialog = screen.getByRole("alertdialog");
    fireEvent.keyDown(document.activeElement ?? dialog, { key: "Enter" });
    fireEvent.keyUp(document.activeElement ?? dialog, { key: "Enter" });
    fireEvent.keyDown(document.activeElement ?? dialog, { key: "Enter" });
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("handles Enter itself, so the browser cannot also click the focused button", () => {
    setup({ tone: "danger" });
    const confirm = screen.getByRole("button", { name: "Delete year" });
    // fireEvent returns false when the handler called preventDefault.
    expect(fireEvent.keyDown(confirm, { key: "Enter" })).toBe(false);
  });

  it("ignores a repeating Enter from a held key", () => {
    const { onConfirm } = setup({ tone: "danger" });
    arm();
    const confirm = screen.getByRole("button", { name: "Delete year" });
    fireEvent.keyDown(confirm, { key: "Enter", repeat: true });
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("ignores Enter still held from the press that opened it until it is released", () => {
    const onConfirm = vi.fn();
    const props: ConfirmDialogProps = {
      scope: "single",
      open: false,
      onOpenChange: vi.fn(),
      title: "Delete?",
      description: "Sure?",
      confirmLabel: "Delete",
      onConfirm,
    };
    const { rerender } = render(<ConfirmDialog {...props} />);
    arm();
    // Enter goes down on the page's Delete button and opens the dialog.
    fireEvent.keyDown(document.body, { key: "Enter" });
    rerender(<ConfirmDialog {...props} open />);
    arm();
    const confirm = screen.getByRole("button", { name: "Delete" });
    fireEvent.keyDown(confirm, { key: "Enter" });
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.keyUp(confirm, { key: "Enter" });
    fireEvent.keyDown(confirm, { key: "Enter" });
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("cancels on Enter when the person has moved focus to Cancel", () => {
    const { onConfirm, onOpenChange } = setup({ tone: "danger" });
    arm();
    const cancel = screen.getByRole("button", { name: "Cancel" });
    cancel.focus();
    fireEvent.keyDown(cancel, { key: "Enter" });
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("does not confirm on Enter while pending", () => {
    const { onConfirm } = setup({ pending: true, keepFocusWhilePending: true });
    arm();
    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Enter" });
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("confirms on Enter from the confirm button of a type-to-confirm dialog once the text matches", () => {
    const { onConfirm } = setup({ requireText: "DELETE", confirmLabel: "Delete" });
    arm();
    const confirm = screen.getByRole("button", { name: "Delete" });
    fireEvent.keyDown(confirm, { key: "Enter" });
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "delete" } });
    fireEvent.keyDown(confirm, { key: "Enter" });
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("bulk: focus starts on Cancel, and Enter confirms only from Confirm", () => {
    const { onConfirm } = setup({ scope: "bulk", confirmLabel: "Delete all records" });
    arm();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Enter" });
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole("button", { name: "Delete all records" }), { key: "Enter" });
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("single: Enter on Confirm waits out the arming delay after opening", () => {
    const { onConfirm } = setup();
    const confirm = screen.getByRole("button", { name: "Delete year" });
    // A quick second press on the button that opened the dialog lands within the delay.
    fireEvent.keyDown(confirm, { key: "Enter" });
    fireEvent.keyUp(confirm, { key: "Enter" });
    expect(onConfirm).not.toHaveBeenCalled();
    arm();
    fireEvent.keyDown(confirm, { key: "Enter" });
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("single: Space on Confirm is held back during the arming delay and when repeating", () => {
    setup();
    const confirm = screen.getByRole("button", { name: "Delete year" });
    // fireEvent returns false when the handler prevented the browser's own click.
    expect(fireEvent.keyDown(confirm, { key: " " })).toBe(false);
    expect(fireEvent.keyUp(confirm, { key: " " })).toBe(false);
    arm();
    expect(fireEvent.keyDown(confirm, { key: " " })).toBe(true);
    expect(fireEvent.keyDown(confirm, { key: " ", repeat: true })).toBe(false);
  });

  it("single: a Space press begun while arming and released after it does not confirm", () => {
    const { onConfirm } = setup();
    const confirm = screen.getByRole("button", { name: "Delete year" });
    expect(fireEvent.keyDown(confirm, { key: " " })).toBe(false);
    arm();
    // Released after the delay: still held back, because the press began inside it.
    expect(fireEvent.keyUp(confirm, { key: " " })).toBe(false);
    expect(onConfirm).not.toHaveBeenCalled();
    // The next press, begun after the delay, is the button's own again.
    expect(fireEvent.keyDown(confirm, { key: " " })).toBe(true);
    expect(fireEvent.keyUp(confirm, { key: " " })).toBe(true);
  });

  it("leaves Enter on any other control alone, such as Sign in again", () => {
    const { onConfirm } = setup({
      error: "Your session has ended.",
      errorAction: <button type="button">Sign in again</button>,
    });
    const other = screen.getByRole("button", { name: "Sign in again" });
    // Not prevented, so the browser still clicks it; and it never confirms the delete.
    expect(fireEvent.keyDown(other, { key: "Enter" })).toBe(true);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("can confirm with Enter again after a failed attempt ends, even with the same error", () => {
    const onConfirm = vi.fn();
    const props: ConfirmDialogProps = {
      scope: "single",
      open: true,
      onOpenChange: vi.fn(),
      title: "Delete?",
      description: "Sure?",
      confirmLabel: "Delete",
      onConfirm,
      error: "Couldn't delete",
    };
    const { rerender } = render(<ConfirmDialog {...props} />);
    arm();
    press();
    rerender(<ConfirmDialog {...props} pending />);
    rerender(<ConfirmDialog {...props} pending={false} />);
    press();
    expect(onConfirm).toHaveBeenCalledTimes(2);
  });

  it("does not confirm on Enter when pending or requireText does not match", () => {
    const { onConfirm } = setup({ requireText: "DELETE", confirmLabel: "Delete" });
    arm();
    const input = screen.getByRole("textbox");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: "delete" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("disables both buttons while pending", () => {
    setup({ pending: true });
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Cancel" }).disabled).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Delete year" }).disabled).toBe(
      true,
    );
  });

  it("can keep the confirm button focusable while pending", () => {
    const { onConfirm } = setup({ pending: true, keepFocusWhilePending: true });
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Cancel" }).disabled).toBe(true);
    const confirm = screen.getByRole<HTMLButtonElement>("button", { name: "Delete year" });
    expect(confirm.disabled).toBe(false);
    expect(confirm.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(confirm);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("shows an error action next to the error only", () => {
    const action = <button type="button">Sign in again</button>;
    setup({ errorAction: action });
    expect(screen.queryByRole("button", { name: "Sign in again" })).toBeNull();
    cleanup();
    setup({ error: "Sign in first", errorAction: action });
    expect(screen.getByRole("alert").textContent).toBe("Sign in first");
    expect(screen.getByRole("button", { name: "Sign in again" })).toBeDefined();
  });

  it("requires matching text (case-insensitive) before confirming", () => {
    const { onConfirm } = setup({ requireText: "RESET", confirmLabel: "Reset" });
    const confirm = screen.getByRole<HTMLButtonElement>("button", { name: "Reset" });
    expect(confirm.disabled).toBe(true);
    const input = screen.getByRole<HTMLInputElement>("textbox");
    fireEvent.change(input, { target: { value: "rese" } });
    expect(confirm.disabled).toBe(true);
    fireEvent.change(input, { target: { value: "reset" } });
    expect(confirm.disabled).toBe(false);
    fireEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("clears typed text when the parent closes and reopens the dialog", () => {
    const props: ConfirmDialogProps = {
      scope: "single",
      open: true,
      onOpenChange: vi.fn(),
      title: "Reset data?",
      description: "This cannot be undone.",
      confirmLabel: "Reset",
      onConfirm: vi.fn(),
      requireText: "RESET",
    };
    const { rerender } = render(<ConfirmDialog {...props} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "RESET" } });
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Reset" }).disabled).toBe(false);
    rerender(<ConfirmDialog {...props} open={false} />);
    rerender(<ConfirmDialog {...props} open />);
    expect(screen.getByRole<HTMLInputElement>("textbox").value).toBe("");
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Reset" }).disabled).toBe(true);
  });

  const dangerBg = css({ bg: "status.danger.solid" });
  const primaryBg = css({ bg: "primary" });

  it("uses Button's destructive variant for tone danger, with no competing background", () => {
    setup({ tone: "danger" });
    const button = screen.getByRole("button", { name: "Delete year" });
    expect(button.className).toContain(dangerBg);
    expect(button.className).not.toContain(primaryBg);
  });

  it("uses Button's primary variant otherwise", () => {
    setup();
    const button = screen.getByRole("button", { name: "Delete year" });
    expect(button.className).toContain(primaryBg);
    expect(button.className).not.toContain(dangerBg);
  });

  it("renders through a portal on document.body", () => {
    setup();
    expect(screen.getByRole("alertdialog").closest("body")).toBe(document.body);
    expect(document.body.querySelector('[role="alertdialog"]')?.parentElement).toBe(document.body);
  });

  describe("opens at its title, without scrolling the dialog (P09)", () => {
    it("single: Confirm takes focus with preventScroll and the dialog is back at the top", () => {
      const spy = spyOnFocus();
      setup({ scope: "single" });
      expect(spy.focus).toHaveBeenCalledWith({ preventScroll: true });
      expect(spy.focused).toEqual(["Delete year"]);
      expect(screen.getByRole("alertdialog").scrollTop).toBe(0);
      spy.focus.mockRestore();
    });

    it("bulk: Cancel takes focus with preventScroll and the dialog is back at the top", () => {
      const spy = spyOnFocus();
      setup({ scope: "bulk" });
      expect(spy.focus).toHaveBeenCalledWith({ preventScroll: true });
      expect(spy.focused).toEqual(["Cancel"]);
      expect(screen.getByRole("alertdialog").scrollTop).toBe(0);
      spy.focus.mockRestore();
    });

    it("type to confirm: Cancel takes focus, as for bulk", () => {
      const spy = spyOnFocus();
      setup({ scope: "single", requireText: "delete" });
      expect(spy.focused).toEqual(["Cancel"]);
      expect(screen.getByRole("alertdialog").scrollTop).toBe(0);
      spy.focus.mockRestore();
    });
  });

  it("sets the type-to-confirm field at 16px so iOS does not zoom (P09)", () => {
    setup({ requireText: "delete" });
    const input = screen.getByRole("textbox");
    // fontSizes.md is the 16px step; sm (14px) made iOS zoom on focus.
    expect(input.className).toContain("fs_md");
    expect(input.className).not.toContain("fs_sm");
    expect(input.className).toContain("[@media_(pointer:_coarse)]:h_touch");
  });
});

describe("ConfirmDialog keys held from before it opened", () => {
  const props = (onConfirm = vi.fn()): ConfirmDialogProps => ({
    scope: "single",
    open: false,
    onOpenChange: vi.fn(),
    title: "Delete?",
    description: "Sure?",
    confirmLabel: "Delete",
    onConfirm,
  });

  it("confirms on Enter when the Enter that came before opening was released", () => {
    const onConfirm = vi.fn();
    const { rerender } = render(<ConfirmDialog {...props(onConfirm)} />);
    fireEvent.keyDown(document.body, { key: "Enter" });
    fireEvent.keyUp(document.body, { key: "Enter" });
    rerender(<ConfirmDialog {...props(onConfirm)} open />);
    arm();
    fireEvent.keyDown(screen.getByRole("button", { name: "Delete" }), { key: "Enter" });
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("is not held back by another key that is down when it opens", () => {
    const onConfirm = vi.fn();
    const { rerender } = render(<ConfirmDialog {...props(onConfirm)} />);
    fireEvent.keyDown(document.body, { key: "Shift" });
    rerender(<ConfirmDialog {...props(onConfirm)} open />);
    arm();
    fireEvent.keyDown(screen.getByRole("button", { name: "Delete" }), { key: "Enter" });
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("keeps a held Enter held back when another key is released", () => {
    const onConfirm = vi.fn();
    const { rerender } = render(<ConfirmDialog {...props(onConfirm)} />);
    fireEvent.keyDown(document.body, { key: "Enter" });
    rerender(<ConfirmDialog {...props(onConfirm)} open />);
    arm();
    const confirm = screen.getByRole("button", { name: "Delete" });
    fireEvent.keyUp(confirm, { key: "Tab" });
    fireEvent.keyDown(confirm, { key: "Enter" });
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("forgets a held Enter when the window loses focus, since its release is never seen", () => {
    const onConfirm = vi.fn();
    const { rerender } = render(<ConfirmDialog {...props(onConfirm)} open />);
    fireEvent.keyDown(document.body, { key: "Enter" });
    rerender(<ConfirmDialog {...props(onConfirm)} open={false} />);
    rerender(<ConfirmDialog {...props(onConfirm)} open />);
    fireEvent.blur(window);
    arm();
    fireEvent.keyDown(screen.getByRole("button", { name: "Delete" }), { key: "Enter" });
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("does not treat Enter as still held at the next opening after the window lost focus", () => {
    const onConfirm = vi.fn();
    const { rerender } = render(<ConfirmDialog {...props(onConfirm)} />);
    fireEvent.keyDown(document.body, { key: "Enter" });
    fireEvent.blur(window);
    rerender(<ConfirmDialog {...props(onConfirm)} open />);
    arm();
    fireEvent.keyDown(screen.getByRole("button", { name: "Delete" }), { key: "Enter" });
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe("ConfirmDialog keyboard edges", () => {
  it("can confirm with Enter again when a new error arrives without a pending phase", () => {
    const onConfirm = vi.fn();
    const props: ConfirmDialogProps = {
      scope: "single",
      open: true,
      onOpenChange: vi.fn(),
      title: "Delete?",
      description: "Sure?",
      confirmLabel: "Delete",
      onConfirm,
    };
    const { rerender } = render(<ConfirmDialog {...props} />);
    arm();
    press();
    rerender(<ConfirmDialog {...props} error="Couldn't delete" />);
    press();
    expect(onConfirm).toHaveBeenCalledTimes(2);
  });

  it("does not confirm twice when an error is cleared without a new attempt", () => {
    const onConfirm = vi.fn();
    const props: ConfirmDialogProps = {
      scope: "single",
      open: true,
      onOpenChange: vi.fn(),
      title: "Delete?",
      description: "Sure?",
      confirmLabel: "Delete",
      onConfirm,
      error: "Couldn't delete",
    };
    const { rerender } = render(<ConfirmDialog {...props} />);
    arm();
    press();
    rerender(<ConfirmDialog {...props} error={undefined} />);
    press();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("ignores spaces and case at both ends of the typed text and the text asked for", () => {
    const { onConfirm } = setup({ requireText: "Delete ", confirmLabel: "Remove" });
    const confirm = screen.getByRole<HTMLButtonElement>("button", { name: "Remove" });
    fireEvent.change(screen.getByRole("textbox"), { target: { value: " DELETE  " } });
    expect(confirm.disabled).toBe(false);
    fireEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("leaves an Enter that another handler already took", () => {
    const { onConfirm } = setup();
    arm();
    const confirm = screen.getByRole("button", { name: "Delete year" });
    // A native listener on the button runs before React's, as a nested widget's handler would.
    confirm.addEventListener("keydown", (event) => event.preventDefault());
    fireEvent.keyDown(confirm, { key: "Enter" });
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("leaves Space on Cancel alone while arming, so Cancel still works at once", () => {
    setup();
    const cancel = screen.getByRole("button", { name: "Cancel" });
    expect(fireEvent.keyDown(cancel, { key: " " })).toBe(true);
    expect(fireEvent.keyUp(cancel, { key: " " })).toBe(true);
  });

  it("does not hold back the release of Enter on Confirm while arming", () => {
    setup();
    const confirm = screen.getByRole("button", { name: "Delete year" });
    expect(fireEvent.keyUp(confirm, { key: "Enter" })).toBe(true);
  });

  it("keeps holding back a Space begun while arming when the key repeats after the delay", () => {
    const { onConfirm } = setup();
    const confirm = screen.getByRole("button", { name: "Delete year" });
    fireEvent.keyDown(confirm, { key: " " });
    arm();
    fireEvent.keyDown(confirm, { key: " ", repeat: true });
    expect(fireEvent.keyUp(confirm, { key: " " })).toBe(false);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("does not confirm or swallow other keys pressed on Confirm", () => {
    const { onConfirm } = setup();
    arm();
    const confirm = screen.getByRole("button", { name: "Delete year" });
    expect(fireEvent.keyDown(confirm, { key: "a" })).toBe(true);
    expect(fireEvent.keyDown(confirm, { key: "ArrowDown" })).toBe(true);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("leaves Enter on another control alone in a type-to-confirm dialog too", () => {
    const { onConfirm } = setup({
      requireText: "DELETE",
      confirmLabel: "Delete",
      error: "Your session has ended.",
      errorAction: <button type="button">Sign in again</button>,
    });
    arm();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "DELETE" } });
    const other = screen.getByRole("button", { name: "Sign in again" });
    expect(fireEvent.keyDown(other, { key: "Enter" })).toBe(true);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("shows no text field unless typed text is asked for", () => {
    setup();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("is not busy when nothing is pending", () => {
    setup();
    expect(
      screen.getByRole("button", { name: "Delete year" }).getAttribute("aria-busy"),
    ).toBeNull();
  });

  it("with keepFocusWhilePending, enables Confirm when idle and the text matches, and not before", () => {
    setup({ keepFocusWhilePending: true, requireText: "DELETE", confirmLabel: "Delete" });
    const confirm = screen.getByRole<HTMLButtonElement>("button", { name: "Delete" });
    expect(confirm.disabled).toBe(true);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "delete" } });
    expect(confirm.disabled).toBe(false);
  });
});

describe("ConfirmDialog motion (owner A4, 20 December 2026)", () => {
  it("fades the scrim and scales the panel out on close, not only in on open", () => {
    expect(confirmOverlay.raw()._motionSafe?._closed?.animationName).toBe("fadeOut");
    const content = confirmContent.raw()._motionSafe;
    expect(content?.animationName).toBe("scaleIn");
    expect(content?._closed?.animationName).toBe("scaleOut");
  });
});

const confirm = () => screen.getByRole("button", { name: "Delete year" });

const dialog = (open: boolean, onConfirm: () => void) => (
  <>
    <input aria-label="Search" />
    <ConfirmDialog
      confirmLabel="Delete year"
      description="Sure?"
      open={open}
      scope="single"
      title="Delete?"
      onConfirm={onConfirm}
      onOpenChange={vi.fn()}
    />
  </>
);

/** The control stops its keys on itself, before they reach the page. */
const quiet = () => {
  const search = screen.getByLabelText("Search");
  for (const type of ["keydown", "keyup"]) {
    search.addEventListener(type, (event) => event.stopPropagation());
  }
  return search;
};

describe("ConfirmDialog keys at the edges", () => {
  it("confirms on Enter from exactly the end of the arming delay", () => {
    const { onConfirm } = setup();
    vi.setSystemTime(Date.now() + CONFIRM_ARMING_DELAY_MS - 1);
    fireEvent.keyDown(confirm(), { key: "Enter" });
    expect(onConfirm).not.toHaveBeenCalled();
    vi.setSystemTime(Date.now() + 1);
    fireEvent.keyDown(confirm(), { key: "Enter" });
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("holds back only the release of a Space that was pressed while arming", () => {
    setup();
    fireEvent.keyDown(confirm(), { key: " " });
    arm();
    // fireEvent answers false when the key was held back.
    expect(fireEvent.keyUp(confirm(), { key: " " })).toBe(false);
    expect(fireEvent.keyUp(confirm(), { key: " " })).toBe(true);
  });

  it("does not hold back the release of a Space pressed before it opened, once armed", () => {
    setup();
    arm();
    expect(fireEvent.keyUp(confirm(), { key: " " })).toBe(true);
  });

  describe("beside a control that keeps its keys to itself", () => {
    it("still knows Enter was held from there when it opens", () => {
      const onConfirm = vi.fn();
      const { rerender } = render(dialog(false, onConfirm));
      fireEvent.keyDown(quiet(), { key: "Enter" });
      rerender(dialog(true, onConfirm));
      arm();
      fireEvent.keyDown(confirm(), { key: "Enter" });
      expect(onConfirm).not.toHaveBeenCalled();
    });

    it("still knows Enter was let go there", () => {
      const onConfirm = vi.fn();
      const { rerender } = render(dialog(false, onConfirm));
      const search = quiet();
      fireEvent.keyDown(search, { key: "Enter" });
      fireEvent.keyUp(search, { key: "Enter" });
      rerender(dialog(true, onConfirm));
      arm();
      fireEvent.keyDown(confirm(), { key: "Enter" });
      expect(onConfirm).toHaveBeenCalledTimes(1);
    });
  });

  it("leaves no key or window listener behind", () => {
    const added = [vi.spyOn(document, "addEventListener"), vi.spyOn(window, "addEventListener")];
    const removed = [
      vi.spyOn(document, "removeEventListener"),
      vi.spyOn(window, "removeEventListener"),
    ];
    const view = render(
      <ConfirmDialog
        confirmLabel="Delete"
        description="Sure?"
        open={false}
        scope="single"
        title="Delete?"
        onConfirm={vi.fn()}
        onOpenChange={vi.fn()}
      />,
    );
    const own = ["keydown", "keyup", "blur"];
    const listening = added.flatMap((spy) => spy.mock.calls).filter(([type]) => own.includes(type));
    expect(listening.map(([type]) => type)).toEqual(own);
    view.unmount();
    const stopped = removed.flatMap((spy) => spy.mock.calls).filter(([type]) => own.includes(type));
    expect(stopped).toEqual(listening);
    vi.restoreAllMocks();
  });
});
